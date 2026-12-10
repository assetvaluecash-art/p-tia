# Pulse ingestion bundle (v6 draft)

Everything here is a draft for your pipeline team. The Pulse loader was never supplied, so nothing has been run against it.

## 1_replace_pulse_files  (replace the four frozen Pulse files)
| New file | Replaces | Notes |
|---|---|---|
| ontology_v6_proposed.yaml | ontology.yaml | Same format; 4 domains, 26 product lines, 108 Functions, 1,031 SubFunctions. Names only. |
| extraction_policy_v6.yaml | extraction_policy.yaml | id+description rule, 4 confidence bands (pass >0.90), examples across domains, Process/Control/Rule/Regulation/Requirement decision procedure. |
| prompts_v6.py | prompts.py | Same prompt keys (ie_text, ie_vision). |
| model_v6_proposed.yaml | model.yaml | Frozen model plus the ANCHORED_TO relationship. |

## 2_spine_preload  (load once into Neo4j and Weaviate)
- spine_preload.tsv: one row per SubFunction: domain, product_line, function, subfunction, description, BIAN, ISO, FIBO.
- spine_v5_productlines.jsonl, spine_v5_functions.jsonl, spine_v5_subfunctions.jsonl: same spine as records with ids and description_for_llm.

## 3_context_hook  (fills {ontology_context} in the prompt)
- capability_context_v6.jsonl: 1,165 records (product line, Function, SubFunction) with description and BIAN/ISO/FIBO provenance.
- ontology_context_hook.py: build_ontology_context(product_line, block_text) returns the text. Product line and all Functions always shown; SubFunction text only for the top 3 Functions for the block. Keyword ranking; swap in embeddings if you have them.

## 4_post_step  (after extraction)
- derive_anchored_to.py: derives ANCHORED_TO edges from spine_node for nodes above 0.90. The model must not emit ANCHORED_TO. Your graph writer must accept this edge type.

## 5_evidence
- SIM_REPORT_V6.md: simulation on the supplied documents (haiku stand-in, no gold labels).
- POLICY_V6_NOTES.md: design notes and four-eye review findings. KEY_RENAME_NOTES.md: expanded attribute keys.

## Known open items
- Graph writer support for ANCHORED_TO and the Pulse loader are untested.
- Open policy gaps from review: DataEntity vs instrument boundary, gating between block category and node types.
