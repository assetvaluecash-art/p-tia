# KF-V6-fixed: what changed from KF-V6

`KF-V6-fixed` is a copy of `KF-V6` with the defects from the 2026-12-06 review fixed. `KF-V6` is untouched, so the two can be compared run for run. Paths below are relative to `ingestion/KFabric-Ingestion-V6/kbfabric_ingest/` unless they start with `retriever/`.

## Fixes

| # | Defect in KF-V6 | Fix | Main files |
|---|---|---|---|
| 1 | V6 prompt, capability context and spine anchoring were wired into single-pass IE only. The default `two_pass` mode used the 2.5 Pass-2 prompt (bare-ID values, confidence "0..1", example `0.9`) and hard-coded `spine_node="domain_root"`. | Pass 2 now includes the V6 rule text verbatim (shared constant `V6_SHARED_RULES`), the four bands, `spine_node` in the output schema and the same per-block capability context. `spine_node` is parsed, merged and passed to the writer. | `ingest/lane2_two_pass.py`, `llm/prompts.py`, `ingest/models.py` |
| 2 | The per-block capability context (31k–98k chars) was cut at 12,000 chars. For all 108 Functions the most relevant SubFunctions were cut off. | The context is built in priority order inside a 16,000-char budget: every Function and SubFunction name first, then definitions for the top-ranked Functions, then BIAN names. No line is cut. | `ingest/v6_context/ontology_context_hook.py`, `llm/prompts.py` |
| 3 | The active LLM client never checked prompt size (V6 single-pass ≈ 51k tokens), and text limits used `max(text, vision)`. | `LLMClient.ensure_prompt_fits()` runs before every text call. Single-pass batches are split, and a block that still does not fit fails loudly (`PromptTooLargeError`) instead of being silently truncated. Text uses the text limit. | `llm/client.py`, `ingest/lane2_two_pass.py` |
| 4 | Items at 0.75 were deleted at extraction, although the prompt promises human review. The 0.90 threshold was hard-coded in three places. | `ingest/confidence_bands.py` is the single source. Values are rounded down to 0.95 / 0.75 / 0.55 / 0.30. 0.95 is written; a 0.75 entity goes to HITL (execution gate returns `HITL_REQUIRED`, approval writes it); 0.75 relationships are withheld and counted (`relationships_review_band`); 0.55 and lower are dropped. A missing confidence counts as 0.75. | `ingest/confidence_bands.py`, `ingest/ie_client.py`, `ingest/ontology_admission.py`, `ingest/execution_gate.py`, `ingest/ingestion_service.py`, `ingest/kg_writer.py` |
| 5 | The retriever never followed `ANCHORED_TO`, because every intent filters on a relationship list without it. | `ANCHORED_TO` is added to `knowledge_discovery` and `business_function_scoping`, and its verb to the retriever ontology. A hub guard forbids node → SubFunction ← sibling walks, so one SubFunction cannot flood the path limit. Deep intents (`change_impact`, `regression_scope`) are unchanged. | `retriever/config/retrieval_patterns.yaml`, `retriever/config/enterprise_banking_ontology.yaml`, `retriever/kbfabric_hybrid_retriever/hybrid_retriever.py` (same guard in `retrieval/hybrid_retriever.py`) |
| 6 | Anchoring in the graph writer used a fuzzy word-overlap fallback, anchored every node type, and re-anchored every node in the domain on every run. | It is now the single writer of `ANCHORED_TO`, with these rules: exact SubFunction name only; no edge for Function-level, unknown or empty anchors; only the 7 anchorable types; only nodes written in this batch; the entity's own `spine_node` beats the block's; one anchor per node (a different proposal is logged and stored in `anchor_conflicts`). | `ingest/kg_writer.py` (`link_content_to_spine`) |
| 7 | Derived `ANCHORED_TO` edges added during extraction were withheld at admission, because spine nodes are never batch entities. | The extraction-side append is removed. `derive()` is kept as a pure helper. | `ingest/ie_client.py`, `ingest/v6_anchoring.py` |
| 8 | 265 of 1,031 SubFunction names got a different id in the relationship writer than at seeding (commas, hyphens, "APIs" → "ap is"), which risked phantom spine nodes. | Spine lookups register the writer-normalized name too. Spine names are no longer re-cased. The writers never create a spine node; a miss is skipped and logged. | `ingest/kg_writer.py` |
| 9 | Image IE had no spine context and no `spine_node`, and its ontology text was the first ~15k chars of a ~190k-char prompt. | The image prompt asks for `spine_node` and gets the capability context and a compact ontology contract (node types, allowed triples, categories). The prompt cap is 48k chars, overridable with `ollama.vision.max_prompt_chars`. | `llm/client.py`, `llm/prompts.py`, `ingest/ontology_prompt.py` |
| 10 | The orphan safety net did not count `ANCHORED_TO`, so an anchored node with no other edge also got `PART_OF` → "Unlinked". | `ANCHORED_TO` and every ontology relationship type now count. | `ingest/kg_writer.py` |
| 11 | With `GRAPH_LEAN_MODE=false`, content nodes carry `source_blocks` but no `source_block_id`. Anchoring looked only at `source_block_id`, so it never saw the model's `spine_node`. | Anchoring uses `source_block_id` when present, else the node's `source_blocks` in the current batch. | `ingest/kg_writer.py` |

## How it was verified

| Check | Result |
|---|---|
| Ingestion test suite (`tests/`, 763 tests), original V6 vs fixed, same local env | 721 passed / 36 failed / 5 errors in both. The only difference was one test asserting `spine_node == "domain_root"` (fix 1), updated in the fixed tree. The other failures need live services or are already broken. |
| `../test-fixed/` (V6 acceptance suite pointed at this tree, plus `test_v6_fixes.py`) | 104 passed, 2 skipped (V6's live reseed checks). Five acceptance assertions that encoded the defects were updated; each has a comment. |
| `../test-fixed/test_v6_fixes_neo4j.py` against a disposable Neo4j 5.26 | 3 passed. Anchoring rules, idempotent re-run, conflict recording, orphan net and retriever hub guard ran as real Cypher. |
| Original vs fixed anchoring on the same seeded graph | Original: no new anchors (it could not find any node's block). Fixed: the two correct anchors, one conflict kept, Function-level / non-anchorable / other-batch nodes untouched. |

Not verified yet: an end-to-end ingestion with a real LLM, and the 2.5 vs V6 retriever comparison. Both need an LLM endpoint.

## Settings for a run

- `INGESTION_TEXT_IE_MODE=two_pass` (both modes now carry the V6 rules).
- `OLLAMA_TEXT_NUM_CTX` and `OLLAMA_TEXT_MAX_CONTEXT_TOKENS` ≥ 65536. The largest Pass-2 prompt is ~26k tokens before the V6 rules, block and capability context. Single-pass needs ~55k+.
- `OLLAMA_TEXT_BATCH_SIZE` 1–2 for single-pass.
- The code also requires these variables, which are missing from `env.example`: `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND`, `DEPLOYMENT_ENV`, `KBFABRIC_API_HOST`, `KBFABRIC_API_PORT`, `KBFABRIC_API_URL`, `KBFABRIC_CORS_ORIGINS`, `OTEL_ENABLED`, `OTEL_EXPORTER_OTLP_ENDPOINT`, `RAY_DASHBOARD_URL`. `PyJWT` is imported but not in `requirements.txt`.

## Known limits

- A 0.75 relationship between two new 0.95 entities is withheld and counted, not queued. The existing HITL executor can only write relationships backed by persisted context-resolution candidates.
- Anchor conflicts are logged and stored on the node (`anchor_conflicts`). They are not added to the HITL queue.
- The retriever still has no customer scoping (unchanged; same in 2.5).
