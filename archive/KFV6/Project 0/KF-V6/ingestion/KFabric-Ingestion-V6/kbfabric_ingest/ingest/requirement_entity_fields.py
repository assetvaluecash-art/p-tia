"""Helpers for Requirement entity value/description separation in deterministic IE."""

from __future__ import annotations

import re
from typing import Any

_DESCRIPTION_COL_PATTERNS = re.compile(
    r"(?<![\w-])description(?![\w-])|requirement[\s_-]?text|requirement[\s_-]?statement|"
    r"requirement[\s_-]?desc|statement|detail|summary|requirement[\s_-]?details",
    re.IGNORECASE,
)
_ID_COL_PATTERNS = re.compile(
    r"\bid\b|identifier|ref[\s_-]?no|number",
    re.IGNORECASE,
)


def parse_kv_pairs(text: str) -> dict[str, str]:
    """Parse Key=Value or Key: Value pairs from a table row text."""
    pairs: dict[str, str] = {}
    for segment in re.split(r",\s*(?=[A-Za-z][A-Za-z0-9 _-]*[:=])", text):
        key = ""
        val = ""
        if "=" in segment:
            key, _, val = segment.partition("=")
        elif ":" in segment:
            key, _, val = segment.partition(":")
        else:
            continue
        key = key.strip()
        val = val.strip()
        if key and val:
            pairs[key] = val
    return pairs


def extract_requirement_description_from_text(text: str, req_value: str) -> str | None:
    """Derive human-readable requirement text from block text, keeping ID in value."""
    block = (text or "").strip()
    value = (req_value or "").strip()
    if not block:
        return None

    if value:
        id_prefix = re.compile(
            rf"^\s*{re.escape(value)}\s*[:\-–—]\s*(.+)$",
            re.IGNORECASE | re.DOTALL,
        )
        match = id_prefix.match(block)
        if match:
            desc = match.group(1).strip()
            if desc and desc.lower() != value.lower():
                return desc[:2000]

        for line in block.splitlines():
            line = line.strip()
            if not line:
                continue
            line_match = re.match(
                rf"^\s*{re.escape(value)}\s*[:\-–—]\s*(.+)$",
                line,
                re.IGNORECASE,
            )
            if line_match:
                desc = line_match.group(1).strip()
                if desc and desc.lower() != value.lower():
                    return desc[:2000]

        redacted = re.sub(
            re.escape(value),
            " ",
            block,
            count=1,
            flags=re.IGNORECASE,
        ).strip()
        redacted = re.sub(r"^[:\-–—\s]+", "", redacted).strip()
        if len(redacted) >= 20 and redacted.lower() != value.lower():
            return redacted[:2000]

    lowered = block.lower()
    if lowered.startswith("system shall") or lowered.startswith("the system shall"):
        return block[:2000]

    return None



_DESCRIPTION_PREFIX_RE = re.compile(
    r"^\s*(?:description|details?|summary|statement|requirement|rule|control|regulation|"
    r"acceptance criteria|user story)\s*[:\-–—]\s*",
    re.IGNORECASE,
)


def extract_entity_description_from_text(
    text: str,
    entity_type: str,
    value: str,
    *,
    primary: bool = True,
    configured_fields: Any = None,
) -> str | None:
    """Return source text explicitly associated with an entity identity.

    This intentionally avoids using an arbitrary surrounding paragraph as a
    description. Type-specific semantics are supplied in the extraction prompt;
    this helper only handles explicit ID/title prefixes and labeled fields.

    ``primary`` states whether the entity is the main subject of ``text``.
    Block-level labeled fields (``Description:``, ``Scenario:``, ``Title:`` ...)
    describe the block's primary entity, so they are only used when
    ``primary`` is true. A non-primary (cross-referenced) entity may only take
    text that is explicitly bound to its own identity (``ID: text``).
    ``configured_fields`` is the optional ontology ``description_fields`` value
    for ``entity_type``.
    """
    block = (text or "").strip()
    identity = (value or "").strip()
    if not block or not identity:
        return None

    for line in block.splitlines():
        candidate = line.strip()
        if not candidate:
            continue
        match = re.match(
            rf"^\s*{re.escape(identity)}\s*[:\-–—]\s*(.+)$",
            candidate,
            re.IGNORECASE,
        )
        if match and match.group(1).strip().lower() != identity.lower():
            return match.group(1).strip()[:2000]

    if not primary:
        return None

    labeled_fields = parse_labeled_fields(block)
    if labeled_fields:
        resolved = resolve_description_from_kv(
            labeled_fields,
            entity_type,
            value=identity,
            configured_fields=configured_fields,
        )
        if resolved:
            return resolved

    for line in block.splitlines():
        candidate = line.strip()
        if not candidate:
            continue
        labeled = _DESCRIPTION_PREFIX_RE.match(candidate)
        if labeled:
            description = candidate[labeled.end():].strip()
            if description and description.lower() != identity.lower():
                return description[:2000]

    if (entity_type or "").lower() == "requirement":
        return extract_requirement_description_from_text(block, identity)
    return None


# ---------------------------------------------------------------------------
# Generic, ontology-aware description field resolution
# ---------------------------------------------------------------------------
#
# Source documents name their description columns differently per entity type
# ("Scenario" for a TestCase, "Summary" for a Defect, "Process Details" for a
# Process ...). Resolution is therefore driven by ordered *tiers* of
# normalized field names:
#
#   configured (ontology ``description_fields``) > explicit > summary > title
#
# * explicit - a field that is literally a description ("Description",
#   "<Type> Description", "<Type> Details").
# * summary  - a short explanatory field ("Scenario", "Summary", "Objective").
# * title    - a short heading, used only when nothing richer exists.
#
# Aliases derived from the entity type name make new ontology entities work
# without code changes; ``_TYPE_DESCRIPTION_ALIASES`` only lists *extra*
# vocabulary for types that have well-known column names, and an ontology node
# type can add or replace field names through ``description_fields``.

_TIERS = ("explicit", "summary", "title")

_PLACEHOLDER_DESCRIPTIONS = frozenset({
    "n/a", "na", "none", "null", "nil", "tbd", "tba", "-", "--", "---",
    "not applicable", "not available", "to be defined", "to be determined",
})

# Entity types whose title/name column is the entity's own name rather than an
# explanation of it, so a "Title" fallback would mislabel or duplicate it.
_NO_TITLE_FALLBACK_TYPES = frozenset({"requirement", "process"})

_TYPE_DESCRIPTION_ALIASES: dict[str, dict[str, tuple[str, ...]]] = {
    "requirement": {
        "explicit": (
            "requirement description", "requirement text", "requirement statement",
            "requirement desc", "requirement details", "statement",
        ),
    },
    "testcase": {
        "explicit": (
            "test case description", "testcase description", "test description",
            "tc description", "test case desc", "test case details",
        ),
        "summary": (
            "test scenario", "scenario", "scenario description", "test objective",
            "objective", "test case summary", "test summary",
        ),
        "title": (
            "test case title", "testcase title", "test title", "tc title",
            "test case name", "testcase name", "test name", "tc name",
        ),
    },
    "defect": {
        "explicit": (
            "defect description", "bug description", "issue description",
            "defect details", "bug details", "issue details",
        ),
        "summary": ("defect summary", "bug summary", "issue summary"),
        "title": ("defect title", "bug title", "issue title"),
    },
    "incident": {
        "explicit": ("incident description", "incident details"),
        "summary": ("incident summary",),
        "title": ("incident title",),
    },
    "userstory": {
        "explicit": (
            "story description", "user story description", "user story",
            "story", "story details",
        ),
        "summary": ("story summary", "user story summary"),
        "title": ("story title", "user story title"),
    },
    "process": {
        "explicit": ("process description", "process details", "process detail"),
        "summary": ("process summary", "process overview"),
    },
    "acceptancecriteria": {
        "explicit": (
            "acceptance criteria description", "acceptance criteria",
            "criteria description", "criteria",
        ),
    },
    "rule": {
        "explicit": (
            "rule description", "rule text", "rule statement", "rule details",
            "business rule",
        ),
    },
}
# Entity types produced by ID-signal / header detection that share another
# type's column vocabulary.
_TYPE_ALIAS_OF = {"testscenario": "testcase"}

_LABELED_SEGMENT_MAX_LABEL_WORDS = 6
_LABELED_SEGMENT_MAX_LABEL_CHARS = 48


def _norm_label(label: Any) -> str:
    """Lower-case a column label; spaces, underscores, hyphens and punctuation collapse."""
    return re.sub(r"[^a-z0-9]+", " ", str(label or "").lower()).strip()


def _compact_type(entity_type: Any) -> str:
    return re.sub(r"[^a-z0-9]+", "", str(entity_type or "").lower())


def _type_words(entity_type: Any) -> str:
    """``TestCase`` -> ``test case``; used to derive ``<type> description`` aliases."""
    spaced = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", str(entity_type or ""))
    return _norm_label(spaced)


def _as_name_list(value: Any) -> list[str]:
    if value is None or value is False:
        return []
    if isinstance(value, str):
        value = [value]
    if not isinstance(value, (list, tuple, set)):
        return []
    names: list[str] = []
    for item in value:
        name = _norm_label(item)
        if name and name not in names:
            names.append(name)
    return names


def normalize_description_fields(configured: Any) -> dict[str, Any]:
    """Normalize an ontology ``description_fields`` value.

    Accepted shapes::

        description_fields: [Scenario, Test Scenario]       # highest priority
        description_fields:
          explicit: [Test Case Description]
          summary: [Scenario]
          title: [Test Case Title]
          use_defaults: false                               # optional, default true
    """
    result: dict[str, Any] = {"configured": [], "tiers": {}, "use_defaults": True}
    if isinstance(configured, dict):
        for tier in _TIERS:
            result["tiers"][tier] = _as_name_list(configured.get(tier))
        result["configured"] = _as_name_list(configured.get("fields"))
        if configured.get("use_defaults") is False:
            result["use_defaults"] = False
    else:
        result["configured"] = _as_name_list(configured)
    return result


def description_fields_from_ontology(ontology: Any, entity_type: str) -> Any:
    """Return the ``description_fields`` configured for ``entity_type`` (or ``None``).

    ``ontology`` is a composed runtime ontology (``node_types`` list) or a single
    node-type definition / guidance dict.
    """
    if not isinstance(ontology, dict) or not entity_type:
        return None
    if "node_types" not in ontology:
        return ontology.get("description_fields")
    wanted = str(entity_type).strip().casefold()
    for node_type in ontology.get("node_types") or []:
        if isinstance(node_type, dict) and str(node_type.get("name") or "").strip().casefold() == wanted:
            return node_type.get("description_fields")
    return None


def description_field_tiers(
    entity_type: str | None, configured_fields: Any = None
) -> list[list[str]]:
    """Ordered alias tiers (highest priority first) for ``entity_type``."""
    config = normalize_description_fields(configured_fields)
    tiers: list[list[str]] = []
    if config["configured"]:
        tiers.append(list(config["configured"]))

    compact = _compact_type(entity_type)
    compact = _TYPE_ALIAS_OF.get(compact, compact)
    specific = _TYPE_DESCRIPTION_ALIASES.get(compact, {})
    words = _type_words(entity_type)
    use_defaults = config["use_defaults"]

    generic = {
        "explicit": (
            [f"{words} description", f"{words} desc", f"{words} details", f"{words} detail"]
            if words else []
        ) + ["description", "desc", "details", "detail", "long description"],
        "summary": ([f"{words} summary"] if words else []) + ["summary", "short description", "overview"],
        "title": ([f"{words} title"] if words else []) + ["title"],
    }
    for tier in _TIERS:
        if tier == "title" and compact in _NO_TITLE_FALLBACK_TYPES:
            names = list(config["tiers"].get(tier, []))
        else:
            names = list(config["tiers"].get(tier, []))
            if use_defaults:
                names += _as_name_list(specific.get(tier, ())) + _as_name_list(generic[tier])
        deduped: list[str] = []
        for name in names:
            if name not in deduped and not any(name in existing for existing in tiers):
                deduped.append(name)
        if deduped:
            tiers.append(deduped)
    return tiers


def clean_description(candidate: Any, value: str | None = None) -> str | None:
    """Return a usable description or ``None``.

    Rejects blanks, placeholders (``N/A``, ``TBD`` ...), the entity's own
    name/ID, and strips an ``ID :`` prefix some sources repeat in the text.
    """
    text = re.sub(r"\s+", " ", str(candidate or "")).strip()
    identity = (value or "").strip()
    if identity:
        prefixed = re.match(rf"^{re.escape(identity)}\s*[:\-–—]\s*(.+)$", text, re.IGNORECASE)
        if prefixed:
            text = prefixed.group(1).strip()
    if not text or text.casefold() in _PLACEHOLDER_DESCRIPTIONS:
        return None
    if identity and text.casefold() == identity.casefold():
        return None
    return text[:2000]


def resolve_description_from_kv(
    kv: dict[str, Any],
    entity_type: str | None,
    *,
    value: str | None = None,
    configured_fields: Any = None,
) -> str | None:
    """Pick the best description for ``entity_type`` from a row's columns.

    Matching is case-insensitive and tolerant of spaces/underscores/hyphens.
    Only columns that name this entity type's description are considered
    (``Requirement Description`` is never used for a TestCase); ID columns can
    not match, and a value equal to the entity's own name/ID is ignored.
    """
    if not kv:
        return None
    columns = _columns_by_label(kv)
    for tier in description_field_tiers(entity_type, configured_fields):
        description = _first_described(columns, tier, value)
        if description:
            return description
    return None


def _columns_by_label(kv: dict[str, Any]) -> dict[str, Any]:
    columns: dict[str, Any] = {}
    for col_name, col_val in kv.items():
        columns.setdefault(_norm_label(col_name), col_val)
    return columns


def _first_described(columns: dict[str, Any], aliases: list[str], value: str | None) -> str | None:
    for alias in aliases:
        if alias not in columns:
            continue
        description = clean_description(columns[alias], value)
        if description:
            return description
    return None


def parse_labeled_fields(text: str) -> dict[str, str]:
    """Parse ``Label: value`` / ``Label = value`` fields from free text.

    Handles newline-, pipe- and comma-separated layouts. Sentence-like prefixes
    (long labels) are ignored so prose is never mistaken for a field.
    """
    fields: dict[str, str] = {}
    for segment in re.split(r"[\r\n|]+", text or ""):
        segment = segment.strip()
        if not segment:
            continue
        for key, val in parse_kv_pairs(segment).items():
            if (
                len(key) > _LABELED_SEGMENT_MAX_LABEL_CHARS
                or len(key.split()) > _LABELED_SEGMENT_MAX_LABEL_WORDS
                or not key[:1].isalpha()
            ):
                continue
            fields.setdefault(key, val)
    return fields


def description_from_kv_pairs(
    kv: dict[str, str],
    entity_type: str | None = None,
    *,
    value: str | None = None,
    configured_fields: Any = None,
) -> str | None:
    """Return description text from a structured table row's KV columns.

    Called with only ``kv`` it keeps the original Requirement-oriented
    behavior. With ``entity_type`` it resolves that type's description columns
    (see :func:`resolve_description_from_kv`); Requirement additionally keeps
    its original broad column matching as a fallback.
    """
    if entity_type is not None and configured_fields:
        # Ontology-configured fields outrank the legacy Requirement matching.
        config = normalize_description_fields(configured_fields)
        configured_names = list(config["configured"])
        for tier in _TIERS:
            configured_names += config["tiers"].get(tier, [])
        configured = _first_described(_columns_by_label(kv), configured_names, value)
        if configured:
            return configured

    if entity_type is None or _compact_type(entity_type) == "requirement":
        for col_name, col_val in kv.items():
            val = str(col_val or "").strip()
            if not val:
                continue
            if _ID_COL_PATTERNS.search(col_name) and not _DESCRIPTION_COL_PATTERNS.search(col_name):
                continue
            if _DESCRIPTION_COL_PATTERNS.search(col_name):
                return val[:2000]
        if entity_type is None:
            return None

    return resolve_description_from_kv(
        kv, entity_type, value=value, configured_fields=configured_fields
    )


def fill_missing_description(entity: dict[str, Any], description: str | None) -> bool:
    """Set ``entity['description']`` only when it is currently blank. Returns True if set."""
    if not isinstance(entity, dict):
        return False
    existing = entity.get("description")
    if isinstance(existing, str) and existing.strip():
        return False
    cleaned = clean_description(description, str(entity.get("value") or ""))
    if not cleaned:
        return False
    entity["description"] = cleaned
    return True


def entity_with_optional_fields(
    entity_type: str,
    value: str,
    confidence: float,
    *,
    description: str | None = None,
    aliases: list[str] | None = None,
) -> dict[str, Any]:
    """Build a rule-based entity dict preserving optional description/aliases."""
    entity: dict[str, Any] = {
        "type": entity_type,
        "value": value,
        "confidence": confidence,
    }
    if description and description.strip():
        entity["description"] = description.strip()[:2000]
    if aliases:
        cleaned = [str(a).strip() for a in aliases if str(a).strip()]
        if cleaned:
            entity["aliases"] = cleaned[:10]
    return entity
