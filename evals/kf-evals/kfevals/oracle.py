"""Oracle model: stands in for the LLM behind KF's lane-2 two-pass extraction.

KF calls its model through one function, ``(system_prompt, user_content) -> (text, meta)``.
The oracle implements that function from Layer B gold, so KF's own prompt building, JSON
parsing, validation, policy checks, admission and writers all run unchanged. It behaves like
a perfect extractor that obeys KF's prompts:

* Pass 1 (classify): returns the categories of the gold facts anchored in the block.
* Pass 2 (extract, one call per category): returns the gold entities named in the block and
  the gold relationships anchored in it, restricted to the entity types and relationship
  triples KF's prompt pack allows for that category. Anything the pack forbids is logged as
  "inexpressible", never emitted.

The oracle matches against the block's raw text (looked up by block_id), not the PII-masked
text KF sends, so masking can never hide a fact from it. Every call is recorded for scoring.
"""

from __future__ import annotations

import json
import re
from typing import Any, Callable

from .gold import TYPE_TO_CATEGORY, Entity, Pack, Relationship, norm_key

CONFIDENCE = 0.95
_BLOCK_ID_RE = re.compile(r"^block_id:\s*(\S+)\s*$", re.MULTILINE)
_CATEGORY_RE = re.compile(r"^Known block_category:\s*(.+?)\s*$", re.MULTILINE)
_TEXT_RE = re.compile(r"\nTEXT:\n(.*)\Z", re.DOTALL)


def _mentions(text_key: str, name: str) -> bool:
    key = norm_key(name)
    if not key:
        return False
    return re.search(r"(?<![\w-])" + re.escape(key) + r"(?![\w-])", text_key) is not None


class OracleModel:
    def __init__(self, pack: Pack, customer: str, prompt_provider: Any,
                 raw_text_for_block: Callable[[str], str | None], *,
                 include_singular_category: bool = True) -> None:
        """include_singular_category: KF's pass-1 prompt requires a ``categories`` list and says a
        singular ``category`` MAY be added "for backward compatibility". KF 2.5's parser reads only
        the singular field, so a strictly prompt-conformant answer (False) yields no extraction.
        True adds the optional field, equal to the primary category, as the prompt allows."""
        self.pack = pack
        self.customer = customer
        self.provider = prompt_provider
        self.raw_text_for_block = raw_text_for_block
        self.include_singular_category = include_singular_category
        self.entities: list[Entity] = pack.entities_for(customer)
        self.relationships: list[Relationship] = pack.relationships_for(customer)
        self.calls: list[dict[str, Any]] = []

    # -- helpers --------------------------------------------------------------------------
    def _block_text(self, user_content: str) -> tuple[str, str]:
        m = _BLOCK_ID_RE.search(user_content)
        block_id = m.group(1) if m else ""
        raw = self.raw_text_for_block(block_id) if block_id else None
        if raw is None:
            t = _TEXT_RE.search(user_content)
            raw = t.group(1) if t else user_content
        return block_id, raw

    def _anchored(self, text_key: str) -> tuple[list[Entity], list[Relationship]]:
        ents = [e for e in self.entities if norm_key(e.anchor) in text_key]
        rels = [r for r in self.relationships if norm_key(r.anchor) in text_key]
        return ents, rels

    def _pack_for(self, category: str) -> tuple[set[str], set[tuple[str, str, str]], set[str]]:
        pack = self.provider.get_prompt(category)
        types = set(pack.allowed_entity_types or [])
        triples = {tuple(t) for t in (pack.allowed_relationship_triples or [])}
        rel_types = set(pack.allowed_relationship_types or [])
        return types, triples, rel_types

    # -- the model call -------------------------------------------------------------------
    def __call__(self, system_prompt: str, user_content: str) -> tuple[str, dict[str, Any]]:
        if "node reconciliation adjudicator" in (system_prompt or ""):
            out, record = self._pass3(user_content)
            self.calls.append(record)
            return json.dumps(out), {"duration_ms": 0.0, "token_usage": None, "oracle": True}
        block_id, raw = self._block_text(user_content)
        text_key = norm_key(raw)
        cat_match = _CATEGORY_RE.search(user_content)
        if cat_match is None:
            out, record = self._pass1(text_key)
        else:
            out, record = self._pass2(cat_match.group(1).strip(), text_key)
        record.update({"block_id": block_id})
        self.calls.append(record)
        return json.dumps(out), {"duration_ms": 0.0, "token_usage": None, "oracle": True}

    def _pass1(self, text_key: str) -> tuple[dict[str, Any], dict[str, Any]]:
        ents, rels = self._anchored(text_key)
        weight: dict[str, int] = {}
        for e in ents:
            c = TYPE_TO_CATEGORY.get(e.type)
            if c:
                weight[c] = weight.get(c, 0) + 1
        for r in rels:
            c = TYPE_TO_CATEGORY.get(self.pack.entities[r.src].type)
            if c:
                weight[c] = weight.get(c, 0) + 1
        # Primary first: the category carrying the most anchored facts (stable on ties).
        cats = sorted(weight, key=lambda c: (-weight[c], list(weight).index(c)))
        if not cats:
            out = {"categories": [], "unmatched": True, "confidence": 0.0,
                   "reasoning_summary": "No gold fact anchored in this block."}
            if self.include_singular_category:
                out["category"] = None
        else:
            out = {"categories": [{"category": c, "confidence": CONFIDENCE if i == 0 else 0.9}
                                  for i, c in enumerate(cats)],
                   "unmatched": False, "confidence": CONFIDENCE,
                   "reasoning_summary": "Gold facts anchored in this block."}
            if self.include_singular_category:
                out["category"] = cats[0]
        return out, {"pass": 1, "categories": cats,
                     "anchored_entities": [e.id for e in ents], "anchored_relationships": [
                         f"{r.src}|{r.rel}|{r.dst}" for r in rels]}

    def _gold_identity(self, node_type: str, name: str) -> str | None:
        key = norm_key(name)
        for e in self.entities:
            if e.type == node_type and norm_key(e.name) == key:
                return e.id
        return None

    def _pass3(self, user_content: str) -> tuple[dict[str, Any], dict[str, Any]]:
        """Entity-resolution adjudication: SAME only for the same gold entity, else DIFFERENT."""
        try:
            payload = json.loads(user_content)
        except ValueError:
            payload = {}
        incoming = payload.get("incoming") or {}
        candidates = payload.get("candidates") or []
        mine = self._gold_identity(str(incoming.get("node_type") or ""), str(incoming.get("name") or ""))
        selected = None
        for c in candidates:
            theirs = self._gold_identity(str(c.get("kg_node_type") or ""), str(c.get("name") or ""))
            if mine is not None and theirs == mine:
                selected = c.get("entity_id")
                break
        out = {"decision": "SAME" if selected else "DIFFERENT", "selected_candidate_id": selected,
               "confidence": CONFIDENCE,
               "explanation_summary": "Gold identity match." if selected else "No candidate is the same gold entity."}
        return out, {"pass": 3, "block_id": incoming.get("block_id"), "incoming": f"{incoming.get('node_type')}|{incoming.get('name')}",
                     "gold_entity": mine, "candidate_count": len(candidates), "decision": out["decision"],
                     "selected_candidate_id": selected}

    def _pass2(self, category: str, text_key: str) -> tuple[dict[str, Any], dict[str, Any]]:
        types, triples, rel_types = self._pack_for(category)
        _, rels = self._anchored(text_key)
        emitted_rels: list[dict[str, Any]] = []
        inexpressible: list[str] = []
        endpoint_ids: set[str] = set()
        for r in rels:
            a, b = self.pack.entities[r.src], self.pack.entities[r.dst]
            triple = (a.type, r.rel, b.type)
            ok = (triple in triples) if triples else (r.rel in rel_types)
            if ok and a.type in types and b.type in types:
                emitted_rels.append({"from_type": a.type, "from_value": a.name, "rel_type": r.rel,
                                     "to_type": b.type, "to_value": b.name, "confidence": CONFIDENCE})
                endpoint_ids.update({a.id, b.id})
            else:
                inexpressible.append(f"{r.src}|{r.rel}|{r.dst}")
        emitted_ents: list[dict[str, Any]] = []
        for e in self.entities:
            if e.type not in types:
                continue
            if e.id in endpoint_ids or _mentions(text_key, e.name):
                emitted_ents.append({"type": e.type, "value": e.name, "confidence": CONFIDENCE})
        out = {"entities": emitted_ents, "relationships": emitted_rels, "confidence": CONFIDENCE,
               "provenance": "kf-evals oracle (gold Layer B)"}
        return out, {"pass": 2, "category": category, "allowed_entity_types": sorted(types),
                     "emitted_entities": [f"{x['type']}|{x['value']}" for x in emitted_ents],
                     "emitted_relationships": [
                         f"{x['from_type']}|{x['from_value']}|{x['rel_type']}|{x['to_type']}|{x['to_value']}"
                         for x in emitted_rels],
                     "inexpressible_relationships": inexpressible}
