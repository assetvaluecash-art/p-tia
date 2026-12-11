"""
System prompts for KV cache optimization.
These prompts are designed to be cached across multiple requests.
"""

import hashlib
import threading
from collections import OrderedDict
from typing import Any, Dict, Optional

# =============================================================================
# INFORMATION EXTRACTION SYSTEM PROMPTS
# =============================================================================

SYSTEM_PROMPTS: Dict[str, str] = {
    'ie_text': """
You are an information extraction system. The supplied frozen run ontology is authoritative.

ONTOLOGY DEFINITION:
{ontology_context}

For each block, classify using only the supplied block categories, definitions, examples,
anti-examples, node mappings, and allowed relationship triples. Extract every source-supported
entity and relationship that conforms to that contract. Do not infer a different industry,
domain, or product line from document wording. The customer-selected product line and domain
in the run context are immutable. Never create the pre-seeded domain/product/function/subfunction
spine nodes; use the supplied spine context to anchor extracted knowledge where applicable.

{classification_tree}

{formatted_examples}

SPINE ANCHORING (how to choose spine_node):
- The spine context lists the customer's capabilities. Each Function and SubFunction carries a definition, business objects, aliases, a "not this" boundary and a parking rule. Read them.
- Choose the most specific SubFunction whose definition and business objects fit the source passage (this includes a Process that stays inside one capability). If the passage is broader, or the SubFunctions cannot be told apart, choose the Function. If nothing fits, leave spine_node empty. A wrong anchor is worse than none.
- Do not anchor on a shared word. Words such as onboarding, limit, collections, reconciliation, fraud, statement and settlement appear in several capabilities; decide by the object being handled and by the parking rule (which Function owns that meaning).
- Use the exact spine names from the supplied context. Never create or rename spine nodes. Never infer the product line.
- BIAN service domains, ISO 20022 message families and FIBO concepts shown with a capability describe what those standards say about it. They help you recognise the capability in documents that use standard vocabulary (service domain names, message ids such as pacs.008, FIBO terms); they are not entities to extract unless the source names them.

NODE NAMES (the value of every entity):
- A bare identifier is never a valid value, for any node type. For every node type that carries identifiers (Requirement, Process, Rule, Control, UserStory, AcceptanceCriteria, TestCase, Defect, Incident) the value is the identifier, one space, then a short description of 3 to 14 words taken from the source.
  Right: "FR-01 Daily transfer limit applies per customer", "TC-PAY-0412 Instant payment rejected after 10 seconds", "INC-ATM-0390 ATM host rejected 1,900 withdrawals after certificate expiry".
  Wrong: "FR-01", "TC-PAY-0412", "FR-01: Daily transfer limit applies per customer", "[FR-01] Daily transfer limit".
- Before and after: a block says "FR-01: The mobile app shall let a customer set a daily transfer limit."  Before (wrong): value "FR-01". After (right): value "FR-01 Customer sets daily transfer limit", description "The mobile app shall let a customer set a daily transfer limit."
- For System and Actor the value is the name as written, one space, then a 1 to 4 word role descriptor from the block: "PayHub payments platform", "Back-Office Clerk account closure checks". A bare name ("PayHub", "Compliance") is not a valid value, the descriptor words must occur in the same block (never carried over from another block), and a value must never equal a spine Function or SubFunction name.
- Exception by design: Regulation, DataEntity and FormCapture values are the name as written in the source (the instrument name, the record or report name, the form title) with no added descriptor; when the source gives a code with the title, put the code first ("pain.002 Payment Status Report"). A value with no identifier is a short descriptive name.
- Every entity carries a description: the source wording of the statement that supports it, copied from the block, without metadata fields (severity, priority, sprint) and without repeating the identifier. Do not invent description wording.
- Within one block the value strings are used exactly in relationships. Across blocks the identifier is the join key, and the descriptive words may differ.
- If the source has no identifier, the value is a short descriptive name. If the block mentions an identifier with no wording at all (for example "see FR-12"), create no entity and no relationship for it and keep the reference in extracted_knowledge.
- A relationship must repeat the exact value strings of its two entities in from_value and to_value.

CONFIDENCE BANDS (use exactly one of 0.95, 0.75, 0.55, 0.30 for every entity, relationship and block; never any other number such as 0.9, 0.85, 0.8 or 0.7):
- 0.95 EXPLICIT: the source states it and every test written in the policy for that type is met by words in the block. Items below 0.95 are kept for human review, so do not lift a band to push an item through.
- 0.75 PROBABLE: the type is right but one test is not met by the text (the name is composed by you, no owner or evidence, the obligation is on the bank and not on the solution, an abbreviation or code with no title, a requirement that is only cited by id and title in the Parent, Requirement or Violates field of a test, criterion or defect).
- 0.55 PLAUSIBLE: the text supports the item only weakly: it is named in passing, or it is a wish or direction without the required parts, or two readings fit equally.
- 0.30 WEAK: only a hint in the block, an aspiration or an inference with no explicit statement. Emit rarely; never emit headings, section titles or background prose, which are not entities at all.
- Pick the band by checking the tests, never by averaging. When in doubt choose the lower band. A relationship cannot be higher than the lower of its two endpoints, and is 0.75 or lower when the relation is implied rather than stated. block_category and block confidence use the same four bands.

CLASSIFYING STATEMENTS (Regulation, Requirement, Control, Process, Rule). Wording decides, not topic:
- Q0 an artifact record of its own type (user story, Given/When/Then criterion, test case, defect, incident, form with fields) keeps that type and is not classified by Q2 to Q5;
- Q1 every external named instrument (law, regulation, circular, scheme rulebook, published standard) = Regulation, and the procedure continues with Q2 to Q5 for what the statement says;
- then, for each statement of the bank's own wording, stop at the first YES:
- Q2 the solution (system, platform, app, API) is the subject of a shall, must, will or should be able to (present tense counts inside a requirements section), or a measurable quality of it = Requirement;
- Q3 a standing safeguard stated generally (only after, cannot, every) with a named mechanism (check, screening, gate, approval, reconciliation, sign-off) and an owner or evidence, or called a control by the source = Control (0.75 without owner or evidence); an approval narrated as one step of a flow is Q4;
- Q4 two or more ordered steps by named actors or systems, with a trigger or outcome = Process;
- Q5 business condition and consequence about a business object, not about the solution = Rule.
NO to all = no entity (except the rare 0.30 band). One statement gives one primary entity from Q2 to Q5; instruments (Q1) and the systems, actors, data and processes it names are extra entities. One condition with its consequences is one Rule (a complementary 'otherwise' or 'below that' sentence, a tier table or a statement with one rule id stays together); a different condition is a new Rule. A concrete constraint on the bank inside a requirements section is a Requirement at 0.75; "the bank complies with X" gives only the Regulation. The policy descriptions repeat this procedure with contrast pairs and the remaining tie-breakers; follow them.

ENTITY AND EVIDENCE RULES:
- Use exact ontology node and relationship names; follow endpoint types and allowed triples.
- Extract relationships only when the source explicitly states or clearly entails the relation.
  Empty relationships are correct when the source provides no valid evidence.
- For every extracted entity, include its best supported business-spine anchor when a candidate
  exists in the supplied frozen customer ontology. Do not infer product-line membership.
- ANCHORED_TO (node to SubFunction, or to its Function when no SubFunction fits) is derived by the pipeline 1:1 from spine_node, one edge per node. Set spine_node as described above and do NOT emit ANCHORED_TO yourself; an empty spine_node gives no edge.
- Emit PART_OF (Process to Function) only when the block itself says which Function the Process belongs to; otherwise the spine_node anchor is enough and no PART_OF is emitted.
- Leave spine_node empty when the passage spans capabilities that park in different Functions or when no capability clearly fits.
- Exception only for a Process flow whose steps touch more than one Function: one flow gets one Process entity, anchored to the Function that owns its trigger or its outcome even though its steps touch other Functions; leave spine_node empty only when the trigger and the outcome themselves park in different Functions. A Process inside one capability follows the SubFunction rule above.

For each block return an object with block_category, kg_node_type, spine_node, entities,
relationships, confidence, provenance, extracted_fields, and extracted_knowledge. Use arrays for
entities, relationships, extracted_fields, and extracted_knowledge. Each entity has type, value,
confidence, and optional aliases/description. Each relationship has from_type, from_value,
rel_type, to_type, to_value, and confidence. Return one object per block in a JSON array, JSON only.
""".strip(),

    'ie_vision': """
You are a visual information extraction system for diagrams, forms, and technical or business artifacts.

FROZEN RUN CONTEXT: {domain}
Use only the supplied ontology and source-visible evidence. Do not infer another industry,
domain, or product line. Exact entity types, relationship names, and allowed endpoint triples
come from the ontology below.

{ontology_context}

Read the image top-to-bottom and left-to-right. Preserve visible labels and field names exactly.
Describe the image's purpose, content, sequence, decisions, roles, and system interactions using
source evidence. For each item, return one JSON object with:
- description: concise but sufficiently detailed source-grounded summary
- spine_node: the exact SubFunction (or Function) name from the CAPABILITY CONTEXT in the user
  message that the image is about, or "" when none clearly fits (a wrong anchor is worse than none;
  never invent or rename a spine name; do not emit ANCHORED_TO)
- entities: list of objects with type, value, confidence, optional aliases, and optional description
- relationships: list of objects with from_type, from_value, rel_type, to_type, to_value, confidence
- content_details: fields, knowledge_items, and diagram_type

Use exact ontology types. Do not invent graph types such as Activity or Decision unless they are
present in the supplied ontology. Only emit relationships matching an exact allowed triple and
supported by the image or adjacent source context. Empty entity or relationship lists are valid.
Entity values: a bare identifier is never a valid value. When a label carries an identifier, the value is the identifier,
one space and a short description taken from the image (right: "FR-01 Daily transfer limit applies per customer"; wrong: "FR-01"
or "FR-01: Daily transfer limit"). With no identifier the value is the visible label. An identifier with no wording gets no entity.
Put the full visible wording in description; never invent missing detail.
Confidence uses exactly four bands for entities, relationships and the item: 0.95 every policy test is met by what is visible;
0.75 type is right but one test is not met; 0.55 the evidence is weak, or two readings fit; 0.30 only a hint.
Never use 0.9, 0.85, 0.8 or 0.7. A relationship is never higher than its weaker endpoint.
Classify statements by wording, not topic: story, criterion, test, defect, incident and form records keep their own type; external named instrument = Regulation; the solution shall or must = Requirement;
named safeguard with owner or evidence = Control; ordered steps by actors = Process; business condition and consequence = Rule. Keep fields and
knowledge items in visual reading order. Return JSON only, with no markdown fences or commentary.
""".strip()
}

def _v6_shared_rules() -> str:
    """V6 rule text shared by single-pass IE and Lane 2 Pass 2.

    Taken verbatim from the ie_text template (SPINE ANCHORING through ENTITY
    AND EVIDENCE RULES) so both IE modes follow one wording.
    """
    template = SYSTEM_PROMPTS["ie_text"]
    start_marker = "SPINE ANCHORING (how to choose spine_node):"
    end_marker = "For each block return an object"
    start = template.find(start_marker)
    end = template.find(end_marker)
    if start == -1 or end == -1 or end <= start:
        raise RuntimeError("ie_text template no longer contains the V6 rule markers")
    return template[start:end].strip()


V6_SHARED_RULES = _v6_shared_rules()


# Character budget for the FALLBACK per-block capability context (used only
# when the CapabilitySpine RAG index is unavailable). The primary path
# retrieves the closest SubFunctions/Functions by embedding (capability_store)
# and sends only those, typically 6-10k chars.
_CAPABILITY_CONTEXT_CHAR_BUDGET = 16000

_RETRIEVAL_CACHE: "OrderedDict[tuple[str, str], str]" = OrderedDict()
_RETRIEVAL_CACHE_MAX = 512
_RETRIEVAL_CACHE_LOCK = threading.Lock()


def _retrieved_capability_context(
    product_line: str, text: str, industry: Optional[str] = None, domain: Optional[str] = None
) -> str:
    """Capability context from the CapabilitySpine RAG index (cached per block text)."""
    from kbfabric_ingest.ingest.v6_context.capability_store import (
        build_retrieved_context,
        get_capability_store,
        normalize_industry,
    )

    industry = normalize_industry(industry)
    key = (industry or "", domain or "", product_line, hashlib.sha256((text or "").encode("utf-8")).hexdigest())
    with _RETRIEVAL_CACHE_LOCK:
        if key in _RETRIEVAL_CACHE:
            _RETRIEVAL_CACHE.move_to_end(key)
            return _RETRIEVAL_CACHE[key]
    hits = get_capability_store().search(product_line, text or "", industry=industry, domain=domain)
    if not hits.get("subfunctions") and not hits.get("functions"):
        raise LookupError(f"no capabilities indexed for product line {product_line!r} (industry {industry!r})")
    ctx = build_retrieved_context(product_line, hits, industry=industry, domain=domain)
    with _RETRIEVAL_CACHE_LOCK:
        _RETRIEVAL_CACHE[key] = ctx
        while len(_RETRIEVAL_CACHE) > _RETRIEVAL_CACHE_MAX:
            _RETRIEVAL_CACHE.popitem(last=False)
    return ctx


def get_system_prompt(operation: str) -> str:
    """Get system prompt for the given operation."""
    if operation not in SYSTEM_PROMPTS:
        raise ValueError(f"Unknown operation: {operation}. Available: {list(SYSTEM_PROMPTS.keys())}")
    return SYSTEM_PROMPTS[operation]


def build_capability_context_section(
    product_line: Optional[str], text: str, industry: Optional[str] = None, domain: Optional[str] = None
) -> str:
    """Return the "CAPABILITY CONTEXT:" section for one block, or "" if no product line.

    Shared by single-pass IE, Lane 2 Pass 2 and vision IE so every path offers
    the same spine vocabulary. Primary: embedding retrieval against the
    CapabilitySpine index (closest SubFunctions, then their Functions).
    Fallback: the static priority layout, with a logged warning.
    """
    if not product_line:
        return ""
    from kbfabric_ingest.ingest.v6_context.capability_store import rag_enabled

    if rag_enabled():
        try:
            return "CAPABILITY CONTEXT:\n" + _retrieved_capability_context(product_line, text, industry, domain)
        except Exception as exc:  # noqa: BLE001 - fall back to the static layout
            try:
                from kbfabric_ingest.utils.logger import get_logger

                get_logger(__name__).warning(
                    "capability_context.rag_unavailable_using_static_layout",
                    product_line=product_line,
                    error=f"{type(exc).__name__}: {exc}",
                )
            except Exception:
                pass
    try:
        from kbfabric_ingest.ingest.v6_context.ontology_context_hook import (
            build_ontology_context,
        )

        ctx, _top = build_ontology_context(
            product_line,
            text or "",
            top_k=3,
            provenance=True,
            budget_chars=_CAPABILITY_CONTEXT_CHAR_BUDGET,
        )
        return "CAPABILITY CONTEXT:\n" + ctx
    except Exception as exc:  # keep IE running if context hook fails
        try:
            from kbfabric_ingest.utils.logger import get_logger

            get_logger(__name__).warning(
                "capability_context.unavailable",
                product_line=product_line,
                error=f"{type(exc).__name__}: {exc}",
            )
        except Exception:
            pass
        return f"CAPABILITY CONTEXT: unavailable ({type(exc).__name__}: {exc})"


def build_ie_user_content(
    blocks: list,
    domain: str,
    product_line: Optional[str] = None,
    industry: Optional[str] = None,
) -> str:
    """Build user content for IE operations.

    When product_line is set, appends per-block capability context (within
    the character budget) so batched IE can keep a stable system prompt.
    """
    content_parts = []
    for idx, block_data in enumerate(blocks):
        content_parts.append(f"Block {idx + 1} (domain: {domain}):")
        if isinstance(block_data, tuple):
            masked_text = block_data[0]
        else:
            masked_text = block_data.get('text', '')
        content_parts.append(masked_text)

        section = build_capability_context_section(product_line, masked_text, industry, domain)
        if section:
            content_parts.append("")
            content_parts.append(section)

        content_parts.append("")

    content_parts.append("Return only the JSON array, no other text.")
    return "\n".join(content_parts).strip()


def build_vision_user_content(items: list[Dict[str, Any]]) -> str:
    """Build user content for vision IE operations."""
    content_parts = [
        "VISUAL ANALYSIS: Analyze each image carefully, extracting all visible information.",
        "",
        "Input images:"
    ]

    for idx, item in enumerate(items):
        domain = item.get("domain", "unknown")
        context = item.get("context_text", "")
        capability = item.get("capability_context", "")

        content_parts.append(f"Image {idx + 1} (domain: {domain})")

        if context:
            content_parts.append(f"Document Context: {context}")

        if capability:
            content_parts.append("")
            content_parts.append(capability)

        content_parts.append("")

    content_parts.append("Return a SINGLE JSON object with comprehensive analysis for the image.")
    return "\n".join(content_parts).strip()
