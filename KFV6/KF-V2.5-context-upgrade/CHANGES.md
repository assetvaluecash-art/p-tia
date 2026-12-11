# KF-V2.5 context upgrade: what changed

This tree was called KF-V6.2-fixed until 10 Dec 2026; the steps below keep the names they had then.

Three steps, newest first:

1. [KF-V6.2 to KF-V6.2-fixed](#1-kf-v62-to-kf-v62-fixed-10-dec-2026) (10 Dec 2026): this tree.
2. [KF-V6-fixed to KF-V6.2](#2-kf-v6-fixed-to-kf-v62-as-received): the 7 files changed in the V6.2 zip.
3. [KF-V6 to KF-V6-fixed](#3-kf-v6-to-kf-v6-fixed-6-and-7-dec-2026) (6 and 7 Dec 2026): the earlier review.

The plan behind step 1 is Part A of `production/PLAN-KF-V6.2-AND-TIA-UPGRADES.md`. The V6.2 zip
(`production/KFV6/KF-V6.2.zip`) and `Project 0/KF-V6-fixed` are untouched.

Paths below are relative to `ingestion/KFabric-Ingestion-V6.2/` unless they start with `retriever/`.

---

## 1. KF-V6.2 to KF-V6.2-fixed (10 Dec 2026)

### What the zip left out, now put back

The V6.2 zip had 258 files. 189 files of KF-V6-fixed were missing, copied back unchanged:

- **Tests:** the ingestion suite (`tests/`, 130 files), the retriever tests, `pytest.ini`, and
  `scripts/evaluation/`.
- **Documents:** `docs/`, the READMEs and `.gitignore` files, and `start_ingest_api_dev.sh`.
- **Four data files the code uses:** `kbfabric_ingest/ingest/v6_context/capability_context_v6.jsonl`
  and `config/industries/banking/spine_v6/spine_v5_{functions,productlines,subfunctions}.jsonl`.
  The zip had no `.jsonl` file at all, so the packaging step probably excludes `*.jsonl`.

What the missing capability file did to V6.2 as zipped (tested):

- the capability search indexed the 1,165 banking capabilities by name only, without definitions;
- the fallback capability text in the extraction prompt shrank to 270 characters, after a
  `capability_context.unavailable` warning;
- 19 of the KF-V6-fixed acceptance checks (`Project 0/test-fixed`) fail on it.

Nothing crashed, which is why it went unnoticed.

### Fixes

| # | Problem in KF-V6.2 | Fix | Main files |
|---|---|---|---|
| A1 | A resumed run gave every picture back as its base64 text, so the vision model read garbage. V6.2 stored bytes as plain base64 text, and the resume path rebuilt blocks with `model_validate`, which turned the text itself into bytes. (V6 and V6-fixed could not save such pictures at all: `PydanticSerializationError`.) | Checkpoints (now `schema_version` 2) store bytes as `{"$bytes_b64": ...}`, and `read_checkpoint_artifact` returns real bytes. Version-1 files written by V6.2 are still read correctly. A value with no JSON form is refused when writing (`CheckpointValueError`, naming where it is), instead of V6.2's `default=str`, which changed its type on resume. `stable_digest` is unchanged, so existing run records stay valid. | `ingest/checkpoints.py`, `scripts/run_ingestion_job.py` |
| A2 | Without the spaCy English model, PII masking silently switched to an empty model, so names, addresses and dates of birth were stored unmasked. The Ray image never installs the model, and the zip shipped the generated `.spacy_blank_en/`, so this did run on the machine that built it. | PII refuses to start without an English model, as before V6.2, unless `PII_ALLOW_PATTERN_ONLY=true` (optional setting, default false). When allowed, the empty pipeline is built in the temp folder, never the package. Every run reports `pii_mode` (`ner:<model>` or `pattern_only`) and the types it could not detect: worker console, run summary, job summary, and a section of the IE audit report (red warning when pattern-only). `Dockerfile.ray-ingest` installs `en_core_web_lg` 3.8.0 (from `pip_deps/` or `SPACY_MODEL_WHEEL`) and checks it loads. `.spacy_blank_en/` is deleted and ignored. | `ingest/pii.py`, `_common/env_config.py`, `ingest/ingestion_service.py`, `reports/ie_audit.py`, `Dockerfile.ray-ingest`, `../env.example` |
| A3 | The LLM pre-flight check refused valid model names: `llama3.1` against Ollama's `llama3.1:latest`. | Names are compared after normalising (no tag means `:latest`; a registry port is not a tag), against both `name` and `model` from `/api/tags`. V6.2's good change is kept: no test prompt is sent. The vision model had the same name bug in its own check (`llm/vision_health_check.py`), which skipped every picture for a tagless name; fixed, and the vision model is now also checked before parsing: a missing one is printed and recorded in the run summary (`vision_model`), without stopping the run. | `llm/ollama_names.py` (new), `ingest/ingestion_service.py`, `llm/vision_health_check.py` |
| A4 | `POST /jobs` accepted any folder. With Ray on another machine, V6.2 copied it onto the same path there, deleting same-named subfolders first, in one upload that Ray refuses above 100 MiB. It used the raw request path, and never checked the copy. | `POST /jobs` reads only `drop_zone`, `uploads` and folders listed in `KBFABRIC_INPUT_ROOTS`; anything else gets 400. A worker that cannot see the API's files reads a new per-job copy (`<worker root>/uploads/mirror_<job id>`): nothing is overwritten or deleted, batches stay at 90 MiB or less, and a single file over 99 MiB or more than 2 GiB in total gets 413. Before parsing, the worker compares every file with the size and SHA-256 recorded at submission. A successful run deletes its copy; a failed one keeps it for resume until `KBFABRIC_MIRROR_RETENTION_HOURS` (default 72) pass, after which the next copy removes it, together with unfinished `.partial-*` copies. `KBFABRIC_RAY_SHARED_STORAGE=auto\|true\|false`; under `auto`, the worker refuses to run unless it sees the API's `.kf_root_id`. A failed copy marks the run FAILED. Upload file names keep only their own name (`../../x.pdf` stays inside the job folder). | `scheduler/worker_mirror.py` (new), `ingest/source_manifest.py` (new), `scheduler/api.py`, `scripts/run_ingestion_job.py` |
| A5 | On a remote Ray machine every job looked for `<worker root>/worker.env`, which nothing provided, so every job died at start. On one machine, the API's `KBF_ENV_FILE` (e.g. `env.test`) was no longer passed on, so workers read `env`. | `KBF_WORKER_ENV_FILE`, else `<worker root>/worker.env` on a remote worker, else `worker.env` when present, else the API's own `KBF_ENV_FILE` / `KBF_ENV` (as V6-fixed did). The first copy job checks that the settings file exists, so a missing file fails the submission with 503. Setup steps are in `docs/DEPLOY-REMOTE-RAY.md`. | `scheduler/api.py`, `docs/DEPLOY-REMOTE-RAY.md` |
| A6 | Tests and documents were not shipped. | Restored (above). `.dockerignore` now leaves out `tests/`, `docs/`, `scripts/evaluation/` and `.spacy_blank_en/`, so they stay in the repository and out of the image. `scripts/run_checks.py` runs the suite and compares failures with `tests/known_failures.txt` (the 41 known failures); `--test-fixed` also runs the acceptance checks. | `.dockerignore`, `scripts/run_checks.py`, `tests/known_failures.txt` |
| A7 | The Neo4j password and the 192.168.68.17 addresses are defaults in the retriever, so every shared zip carries them. | **Kept as they are, by decision (10 Dec 2026):** the next deployment uses them. `retriever/config/kbfabric.yaml`, `retriever/scripts/start_retriever.py` and `retriever/start_hybrid_retriever.sh` are the V6.2 files unchanged; environment variables still override them. The password is not rotated. | none |
| A8 | Leftovers. | `llm/prompts.py.old1` deleted. `/security/report` keeps its original route, as V6.2 does; the `/report/v2` rename exists only in the on-disk `Project 0/KF-V6-fixed`. | |

### New tests

| File | Tests | What they prove |
|---|---|---|
| `tests/ingest/test_checkpoint_roundtrip.py` | 11 | Real PNG bytes survive write and resume (also through `commit_blocks_checkpoint` then `restore_latest_blocks_checkpoint`); V6.2's version-1 files are read correctly; common value types; unknown values are refused with their location; stable digests |
| `tests/ingest/test_pii_model_policy.py` | 5 | No model: refused; pattern-only only when allowed, with the types it cannot find; names masked with the model; the switch is optional and defaults to false; the audit report shows the mode |
| `tests/ingest/test_ollama_health_check.py` | 16 | Tagless names pass; unlisted names, HTTP errors and timeouts fail; no generation request is sent |
| `tests/scheduler/test_remote_worker_inputs.py` | 22 (one skipped where symbolic links cannot be created) | The copy scripts run for real, with a local stand-in for Ray: per-job target, batches, never overwrite, settings-file check. Also the API rules (allowed roots, resolved paths, failed copy, uploads, file names), the worker checks (shared root, file list, clean-up) and the settings-file choice |

### How it was checked (10 Dec 2026, this laptop)

| Check | Result |
|---|---|
| Ingestion suite on V6.2, with tests and data put back, before any fix | 722 passed, 41 failed or errored: the same 41 as KF-V6 and KF-V6-fixed |
| Ingestion suite on V6.2-fixed | 775 passed (53 new), 6 skipped, and the same 41 known failures, none new (`scripts/run_checks.py`: OK) |
| `Project 0/test-fixed` against V6.2-fixed (`KF_TEST_KF_ROOT`), live Neo4j 5.26 container | 118 passed, including 4 live Neo4j checks; 3 skipped: live capability search (run separately) and 2 checks that need the team's Postgres |
| `test-fixed/test_capability_rag.py` against V6.2-fixed, with a live Weaviate 1.25.4 container | 11 passed, including the live capability-search test |
| `Project 0/test-fixed` against V6.2 exactly as zipped | 19 failures, all from the missing data files |
| Retriever unit tests on V6.2-fixed | 19 passed (the retriever code is V6.2's, unchanged); the two script-style tests pass (13 and 7 checks) |

**Not run here:**
- The Docker image build for the `Dockerfile.ray-ingest` change.
- An end-to-end run with an LLM.
- The rehearsal on the real API and Ray machines. It needs the team's machines; the six steps
  are at the end of `docs/DEPLOY-REMOTE-RAY.md`.

### Settings added

| Setting | Default | Meaning |
|---|---|---|
| `PII_ALLOW_PATTERN_ONLY` | false | Allow a run without the spaCy English model; then names, addresses and written dates are not masked |
| `KBFABRIC_INPUT_ROOTS` | none | Extra folders `POST /jobs` may read, separated by `os.pathsep` |
| `KBFABRIC_RAY_SHARED_STORAGE` | auto | Whether the API and Ray share the project folder |
| `KBF_WORKER_ENV_FILE` | none | The workers' settings file as the worker sees it |
| `KBFABRIC_MIRROR_MAX_BYTES` | 2 GiB | Largest total input copy to a remote worker |
| `KBFABRIC_MIRROR_TIMEOUT_SEC` | 180 | Time allowed per copy job |
| `KBFABRIC_MIRROR_RETENTION_HOURS` | 72 | How long a failed run's copy on a remote worker is kept for resume |

### Changed behaviour to note

- **`POST /jobs` reads only allowed folders.** A run that used another folder must add it to
  `KBFABRIC_INPUT_ROOTS`.
- **PII masking stops without the English model.** A machine without it must install it, or set
  `PII_ALLOW_PATTERN_ONLY=true` knowingly.
- **Unknown checkpoint values are refused.** A checkpoint holding a value with no JSON form now
  fails loudly. The suite found none; any that appears gets an explicit conversion in
  `checkpoint_jsonable`.

### Not changed here

- **Passwords in Ray's job records:** passwords are passed to workers in Ray's `runtime_env.env_vars`,
  which Ray's job records show. Kept as they are by decision (10 Dec 2026): the next deployment uses
  the current set-up.
- **Dev-server address in retriever tests:** four integration tests in `retriever/tests/integration/`
  still call the development server at its LAN address. It is an address, not a secret.
- **Open items from the V6 review** are unchanged: CLS pooling and query prefix, customer aliases
  in the capability index, the "parks elsewhere" text, the DOCX/PDF heading bug,
  cross-product-line anchoring, and customer scoping in the retriever (section 3).

---

## 2. KF-V6-fixed to KF-V6.2 (as received)

The V6.2 zip held KF-V6-fixed byte for byte, with all its fixes and the capability search, plus
these 7 changed files, and without the files listed in section 1:

| File | Change in V6.2 | Outcome in V6.2-fixed |
|---|---|---|
| `ingest/checkpoints.py`, `scripts/run_ingestion_job.py`, `ingest/ingestion_service.py` | Pictures stored as base64 text in checkpoints | Kept and completed (A1) |
| `ingest/pii.py` (+ generated `.spacy_blank_en/`) | Empty language model when no English model is installed | Replaced (A2) |
| `ingest/ingestion_service.py` | LLM check lists models instead of sending a test prompt | Kept, name comparison fixed (A3) |
| `scheduler/api.py` | Script path for the worker; copy of uploads to a remote Ray; Ollama settings passed to workers; `worker.env` | Script path and Ollama settings kept; copy and settings file replaced (A4, A5) |
| `_common/env_config.py`, `scripts/demo_lane2_multi_entity_mapping.py` | Comment text | Kept |

---

## 3. KF-V6 to KF-V6-fixed (6 and 7 Dec 2026)

This is the change note of `Project 0/KF-V6-fixed` (formerly `V6_FIXES.md`), with its test
numbers corrected to the final runs. Paths in this section are relative to `kbfabric_ingest/`
unless they start with `retriever/`.

### 7 Dec: capability RAG and two-level anchoring (review with Sriram)

**Layering.** `config/canonical/model.yaml` is the ontology and is the same for every industry.
Per industry, two files change: the taxonomy (`config/industries/<industry>/ontology.yaml`,
ProductLine / Function / SubFunction) and the extraction policy. The capability knowledge base
indexes the taxonomy, keyed by `industry_id` and `domain`.

**Capability knowledge base.** Every industry's capability taxonomy is embedded once into its own
Weaviate class, `CapabilitySpine`, using the same embedding model as the chunks. Searches filter on
industry, domain and product line.

- Banking uses `ingest/v6_context/capability_context_v6.jsonl` (26 product lines, 108 Functions,
  1,031 SubFunctions, with descriptions).
- Any industry can drop in `config/industries/<industry>/capability_context.jsonl` (SME-authored,
  same schema).
- Otherwise the taxonomy names are used (insurance 1,010 records, healthcare 298, marked names
  only).
- Objects have deterministic ids and a content hash, so a re-run embeds only new or changed records.
- The same capability text is written onto the seeded Neo4j spine nodes (`capability_id`,
  `definition`, `capability_text`, `disambiguation`, `excludes`) by `KGWriter.pre_seed_spine`.
- Module: `ingest/v6_context/capability_store.py`. Preload: `scripts/load_capability_store.py`.
  Ingestion also loads it on first use in each process.

**Per-block retrieval.** Each block is embedded and searched against `CapabilitySpine` inside the
run's product line. The 5 closest SubFunctions, the 3 closest Functions and every candidate's own
Function go to the LLM, about 6-10k characters, and the LLM sets `spine_node` from that short list.

- The same retrieved context goes to single-pass IE, two-pass step 2 and image IE.
- If Weaviate or the embedding model is unavailable, the static 16k layout is used with a logged
  warning. `KBFABRIC_CAPABILITY_RAG=off` forces the static layout.

**Two levels.** `ANCHORED_TO` goes to the SubFunction when one fits, else to the Function, never to a
ProductLine.

- The edge carries `level`.
- A Function anchor is upgraded when a later block resolves to one of its SubFunctions.
- A Function proposal for a node already anchored to one of its SubFunctions changes nothing.

**Proof on four real blocks** (local Weaviate and Neo4j, no LLM):

- The index holds 2,473 records: banking 1,165, insurance 1,010, healthcare 298.
- Retrieval ranked the correct SubFunction first for one block. For another it ranked the correct
  Function first and the right SubFunction second.
- One block (sanctions screening) belongs to another product line, so it cannot anchor correctly in
  a run frozen to Wealth Management.
- Similarities sit in a narrow band (0.43-0.60), so the LLM's choice from the shortlist is still
  needed.

### 6 Dec: fixes

| # | Defect in KF-V6 | Fix |
|---|---|---|
| 1 | The V6 prompt, capability context and spine anchoring were wired into single-pass IE only. The default `two_pass` mode used the 2.5 Pass-2 prompt and hard-coded `spine_node="domain_root"`. | Pass 2 includes the V6 rules (`V6_SHARED_RULES`), the four bands, `spine_node` and the same capability context. |
| 2 | The capability context was cut at 12,000 characters, so relevant SubFunctions were cut off. | Priority layout: every name first, then definitions for the top-ranked Functions. Later replaced by the capability RAG. |
| 3 | The LLM client never checked prompt size, and text limits used `max(text, vision)`. | `LLMClient.ensure_prompt_fits()` before every text call; batches split; `PromptTooLargeError` instead of silent truncation. |
| 4 | Items at 0.75 were deleted at extraction although the prompt promises review; 0.90 was hard-coded in three places. | `ingest/confidence_bands.py`: 0.95 written, a 0.75 entity goes to HITL, 0.75 relationships withheld and counted, 0.55 and below dropped. |
| 5 | The retriever never followed `ANCHORED_TO`. | Added to `knowledge_discovery` and `business_function_scoping`, with a hub guard against node, SubFunction, sibling walks. |
| 6 | Anchoring used a fuzzy fallback, anchored every type and re-anchored the whole domain on every run. | The graph writer is the single writer: exact names, two levels, the 7 anchorable types, this batch only, one anchor per node (conflicts stored in `anchor_conflicts`). |
| 7 | Derived `ANCHORED_TO` edges were withheld at admission. | The extraction-side append is removed. |
| 8 | 265 of 1,031 SubFunction names got a different id in the relationship writer than at seeding. | Spine lookups register the writer-normalised name; writers never create spine nodes. |
| 9 | Image IE had no spine context and a truncated ontology. | Capability context, `spine_node` and a compact ontology contract; prompt cap 48k characters. |
| 10 | The orphan safety net ignored `ANCHORED_TO`. | `ANCHORED_TO` and every ontology relationship count. |
| 11 | With `GRAPH_LEAN_MODE=false` anchoring never saw the model's `spine_node`. | Uses `source_blocks` of the batch when `source_block_id` is absent. |
| 12 | Non-ASCII console prints crashed on Windows cp1252; every DOCX image counted as a failed conversion. | The 12 prints are ASCII; 46 of 46 images convert. |

### How KF-V6-fixed was checked (final runs)

| Check | Result |
|---|---|
| Ingestion suite, original V6 and V6-fixed, same local environment | 722 passed and the same 41 failed or errored in both |
| `Project 0/test-fixed` against V6-fixed | 118 passed, including 4 live Neo4j checks; the live capability-search test passed separately |
| Original vs fixed anchoring on the same seeded graph | Original: no new anchors. Fixed: the two correct anchors, one conflict kept, other nodes untouched |

### Settings for a run

- `INGESTION_TEXT_IE_MODE=two_pass`.
- `OLLAMA_TEXT_NUM_CTX` and `OLLAMA_TEXT_MAX_CONTEXT_TOKENS` 65536 or more; `OLLAMA_TEXT_BATCH_SIZE`
  1-2 for single-pass.
- The code also requires variables missing from `env.example`: `CELERY_BROKER_URL`,
  `CELERY_RESULT_BACKEND`, `DEPLOYMENT_ENV`, `KBFABRIC_API_HOST`, `KBFABRIC_API_PORT`,
  `KBFABRIC_API_URL`, `KBFABRIC_CORS_ORIGINS`, `OTEL_ENABLED`, `OTEL_EXPORTER_OTLP_ENDPOINT`,
  `RAY_DASHBOARD_URL`. `PyJWT` is imported but not in `requirements.txt`.

### Known limits (unchanged)

- **Withheld review-band relationships.** A 0.75 relationship between two new entities is withheld
  and counted, not queued for review.
- **Anchor conflicts are not queued.** They are stored on the node but not added to the HITL queue.
- **No customer scoping in the retriever.** Same in 2.5.
- **DOCX and PDF headings are never detected.** The parser checks `element.metadata.category`
  instead of `element.category`.
- **Capability descriptions exist for banking only.** Other industries use names until SME files
  exist.
- **Embedding mismatch.** The ingestion and retriever embedding clients use mean pooling with no
  query prefix, while the model expects CLS pooling and `query: `. Fixing this means re-embedding.
