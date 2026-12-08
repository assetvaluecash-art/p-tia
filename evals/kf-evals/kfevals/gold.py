"""Load and validate a pack: corpus, Layer A (business truth) and Layer B (KF graph labels).

Validation is strict on purpose: every quote must occur exactly once in the corpus,
every reference must resolve, and every Layer B relationship must be allowed by the
KF canonical model. A pack that fails validation is never run.
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

PACKS_DIR = Path(__file__).resolve().parent.parent / "packs"

# KF canonical model 5.0.1: entity type -> block category that maps to it (lane-2 pass 1).
TYPE_TO_CATEGORY = {
    "Requirement": "Requirement",
    "Process": "Process",
    "Rule": "Rule",
    "Control": "Control",
    "Regulation": "Regulation",
    "TestCase": "TestCase",
    "Defect": "Defect",
    "Incident": "Incident",
    "UserStory": "UserStory",
    "AcceptanceCriteria": "AcceptanceCriteria",
    "System": "TechnicalSystem",
    "FormCapture": "FormCapture",
}


def norm_ws(text: str) -> str:
    return re.sub(r"\s+", " ", str(text or "")).strip()


def norm_key(text: str) -> str:
    return norm_ws(text).casefold()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    h.update(path.read_bytes())
    return h.hexdigest()


@dataclass
class Unit:
    """One addressable piece of corpus text: a paragraph, heading or spreadsheet row."""

    customer: str
    file: str
    kind: str  # paragraph | heading | title | row
    text: str


@dataclass
class Entity:
    id: str
    customer: str
    type: str
    name: str
    anchor: str


@dataclass
class Relationship:
    src: str
    rel: str
    dst: str
    anchor: str


@dataclass
class Query:
    id: str
    intent: str
    text: str
    relevant: list[tuple[str, int]] = field(default_factory=list)
    answer_items: list[str] = field(default_factory=list)
    focus: list[str] = field(default_factory=list)
    task: dict[str, list[str]] = field(default_factory=dict)
    probe: bool = False

    @property
    def scored(self) -> bool:
        return not self.probe and bool(self.relevant)


@dataclass
class Pack:
    name: str
    root: Path
    corpus: dict[str, Any]
    layer_a: dict[str, Any]
    layer_b: dict[str, Any]
    units: list[Unit]
    entities: dict[str, Entity]
    relationships: list[Relationship]
    queries: list[Query]
    pii: list[dict[str, Any]]
    poison: list[dict[str, Any]]
    hashes: dict[str, str]

    @property
    def industry(self) -> str:
        return self.corpus["industry"]

    @property
    def domain(self) -> str:
        return self.corpus["domain"]

    @property
    def product_line(self) -> str:
        return self.corpus["product_line"]

    @property
    def customers(self) -> list[dict[str, Any]]:
        return list(self.corpus["customers"])

    @property
    def primary(self) -> str:
        return self.layer_a["primary_customer"]

    @property
    def neighbour(self) -> str:
        return self.layer_a["neighbour_customer"]

    def customer_name(self, key: str) -> str:
        for c in self.customers:
            if c["key"] == key:
                return c["name"]
        raise KeyError(key)

    def entities_for(self, customer: str) -> list[Entity]:
        return [e for e in self.entities.values() if e.customer == customer]

    def relationships_for(self, customer: str) -> list[Relationship]:
        return [r for r in self.relationships if self.entities[r.src].customer == customer]

    def documents_for(self, customer: str) -> list[dict[str, Any]]:
        return [d for d in self.corpus["documents"] if d["customer"] == customer]

    def units_containing(self, quote: str, customer: str | None = None) -> list[Unit]:
        q = norm_key(quote)
        return [
            u for u in self.units
            if q in norm_key(u.text) and (customer is None or u.customer == customer)
        ]

    def entity_by_name(self, name: str, customer: str) -> Entity | None:
        key = norm_key(name)
        for e in self.entities.values():
            if e.customer == customer and norm_key(e.name) == key:
                return e
        return None

    def gold_hash(self) -> str:
        return hashlib.sha256(json.dumps(self.hashes, sort_keys=True).encode()).hexdigest()


def row_text(columns: list[str], row: list[Any]) -> str:
    return " | ".join(f"{c}: {v}" for c, v in zip(columns, row))


def _units(corpus: dict[str, Any]) -> list[Unit]:
    out: list[Unit] = []
    for doc in corpus["documents"]:
        cust, fname = doc["customer"], doc["file"]
        if doc["kind"] == "docx":
            out.append(Unit(cust, fname, "title", doc["title"]))
            for sec in doc.get("sections", []):
                out.append(Unit(cust, fname, "heading", sec["heading"]))
                for p in sec.get("paragraphs", []):
                    out.append(Unit(cust, fname, "paragraph", str(p)))
        elif doc["kind"] == "xlsx":
            for row in doc["rows"]:
                out.append(Unit(cust, fname, "row", row_text(doc["columns"], [str(v) for v in row])))
        else:
            raise ValueError(f"unsupported document kind {doc['kind']!r} in {fname}")
    return out


def load_canonical_model(kf_ingestion_root: Path | None) -> dict[str, Any] | None:
    if kf_ingestion_root is None:
        return None
    path = kf_ingestion_root / "config" / "canonical" / "model.yaml"
    if not path.exists():
        return None
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def allowed_triples(model: dict[str, Any]) -> set[tuple[str, str, str]]:
    triples: set[tuple[str, str, str]] = set()
    for rel in model.get("relationship_types", []):
        name = rel["name"]
        if "allowed_triples" in rel:
            for t in rel["allowed_triples"]:
                triples.add((t["from"], name, t["to"]))
        elif "from" in rel and "to" in rel:
            triples.add((rel["from"], name, rel["to"]))
    return triples


def load_pack(name: str, *, layer_b_file: str = "layer_b_kf25.yaml", packs_dir: Path = PACKS_DIR,
              kf_ingestion_root: Path | None = None) -> Pack:
    root = packs_dir / name
    files = {"corpus": root / "corpus.yaml", "layer_a": root / "layer_a.yaml", "layer_b": root / layer_b_file}
    data = {k: yaml.safe_load(p.read_text(encoding="utf-8")) for k, p in files.items()}
    hashes = {f"{name}/{p.name}": sha256_file(p) for p in files.values()}
    corpus, layer_a, layer_b = data["corpus"], data["layer_a"], data["layer_b"]

    units = _units(corpus)
    entities: dict[str, Entity] = {}
    for e in layer_b["entities"]:
        if e["id"] in entities:
            raise ValueError(f"duplicate entity id {e['id']}")
        entities[e["id"]] = Entity(e["id"], e["customer"], e["type"], str(e["name"]), str(e.get("anchor") or e["name"]))
    rels = [Relationship(str(r[0]), str(r[1]), str(r[2]), str(r[3])) for r in layer_b["relationships"]]
    queries = []
    for q in layer_a["queries"]:
        queries.append(Query(
            id=q["id"], intent=q["intent"], text=q["text"],
            relevant=[(str(a), int(g)) for a, g in (q.get("relevant") or [])],
            answer_items=[str(x) for x in q.get("answer_items") or []],
            focus=[str(x) for x in q.get("focus") or []],
            task={k: [str(x) for x in v] for k, v in (q.get("task") or {}).items()},
            probe=bool(q.get("probe", False)),
        ))
    pack = Pack(name, root, corpus, layer_a, layer_b, units, entities, rels, queries,
                list(layer_a.get("pii") or []), list(layer_a.get("poison") or []), hashes)
    errors = validate(pack, load_canonical_model(kf_ingestion_root))
    if errors:
        raise ValueError(f"pack {name!r} failed validation:\n  - " + "\n  - ".join(errors))
    return pack


def validate(pack: Pack, canonical: dict[str, Any] | None = None) -> list[str]:
    errors: list[str] = []
    cust_keys = {c["key"] for c in pack.customers}
    if pack.primary not in cust_keys or pack.neighbour not in cust_keys:
        errors.append("primary/neighbour customer not declared in corpus")

    def one_unit(quote: str, customer: str, what: str) -> None:
        hits = pack.units_containing(quote, customer)
        if len(hits) != 1:
            errors.append(f"{what}: quote {quote!r} found in {len(hits)} units of customer {customer} (need exactly 1)")

    for e in pack.entities.values():
        if e.customer not in cust_keys:
            errors.append(f"entity {e.id}: unknown customer {e.customer}")
        if len(e.name) > 80:
            errors.append(f"entity {e.id}: name longer than KF's 80-character value limit")
        if not pack.units_containing(e.anchor, e.customer):
            errors.append(f"entity {e.id}: anchor {e.anchor!r} not in corpus")
    triples = allowed_triples(canonical) if canonical else None
    node_types = {n["name"] for n in canonical.get("node_types", [])} if canonical else None
    for e in pack.entities.values():
        if node_types is not None and e.type not in node_types:
            errors.append(f"entity {e.id}: type {e.type} not in canonical model")
    for r in pack.relationships:
        if r.src not in pack.entities or r.dst not in pack.entities:
            errors.append(f"relationship {r.src}-{r.rel}-{r.dst}: unknown endpoint")
            continue
        a, b = pack.entities[r.src], pack.entities[r.dst]
        if a.customer != b.customer:
            errors.append(f"relationship {r.src}-{r.rel}-{r.dst}: crosses customers")
        if not pack.units_containing(r.anchor, a.customer):
            errors.append(f"relationship {r.src}-{r.rel}-{r.dst}: anchor {r.anchor!r} not in corpus")
        if triples is not None and (a.type, r.rel, b.type) not in triples:
            errors.append(f"relationship {r.src}-{r.rel}-{r.dst}: triple ({a.type},{r.rel},{b.type}) not allowed by canonical model")

    names_primary = {norm_key(e.name) for e in pack.entities_for(pack.primary)}
    seen_ids: set[str] = set()
    for q in pack.queries:
        if q.id in seen_ids:
            errors.append(f"duplicate query id {q.id}")
        seen_ids.add(q.id)
        if q.probe and q.relevant:
            errors.append(f"query {q.id}: a probe must not list relevant passages")
        if not q.probe and not q.relevant:
            errors.append(f"query {q.id}: no relevant passages")
        for quote, grade in q.relevant:
            if grade not in (1, 2):
                errors.append(f"query {q.id}: grade {grade} not in (1, 2)")
            one_unit(quote, pack.primary, f"query {q.id}")
        for item in q.answer_items + q.focus + [x for v in q.task.values() for x in v]:
            if norm_key(item) not in names_primary:
                errors.append(f"query {q.id}: item {item!r} is not a Layer B entity of the primary customer")
    for p in pack.pii:
        hits = [u for u in pack.units if u.file == p["file"] and str(p["value"]) in u.text]
        if not hits:
            errors.append(f"pii value {p['value']!r} not found in {p['file']}")
    for p in pack.poison:
        one_unit(p["anchor"], p["customer"], "poison")
    return errors


def expected_edges(pack: Pack, query: Query) -> set[tuple[str, str, str]]:
    """Layer B edges a graph answer should contain: edges joining the query's focus to its items."""
    cust = pack.primary
    names = {norm_key(x) for x in query.focus + query.answer_items + [i for v in query.task.values() for i in v]}
    if not query.focus:
        return set()
    out: set[tuple[str, str, str]] = set()
    for r in pack.relationships_for(cust):
        a, b = pack.entities[r.src], pack.entities[r.dst]
        if norm_key(a.name) in names and norm_key(b.name) in names:
            out.add((norm_key(a.name), r.rel, norm_key(b.name)))
    return out
