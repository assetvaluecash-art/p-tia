# Plan: fix KF-V6.2, upgrade TIA's OpenAPI reading, make TIA's PR results right

Written 10 Dec 2026.

**Status (10 Dec 2026): all three parts are built.**

**Part A** is in `KFV6/KF-V2.5-context-upgrade` (named KF-V6.2-fixed below); see its `CHANGES.md`.
- Built after the first pass: the vision-model check before parsing (A3), and how long a failed run's input copy is kept on the
  Ray machine (A4, `KBFABRIC_MIRROR_RETENTION_HOURS`).
- **Decided by you:** the retriever keeps its Neo4j password and .17 addresses, because the next deployment uses them. A7 was
  reverted to the V6.2 files, the password is not rotated, and passwords stay in Ray's job settings (A5 hardening dropped).
- **Not runnable here:** the A9 rehearsal on the real API and Ray machines (six steps in `DEPLOY-REMOTE-RAY.md`), the Docker image
  build, and a run with an LLM.

**Parts B and C** are in `production/tia`, shipped as one TIA release with one forced re-scan.
- The extractor versions are now `py-12`, `java-10` and `oa-1`. Also moved: graph schema `gs-4`, graph builder `b4`, severity
  config `sev-2`. The release note is `docs/RELEASE-NOTE-2026-12-10.md`.
- Every item is built, including B6b (consumer status checks), C6 (Python projects as services), and the C1 and C5 extraction parts.
  Deviations from the text below are listed at the end of Part C ("Part C as built") and in the release note.
- **C7:** the KF part of the 8 Dec landscape was rebuilt locally as git repositories (KF-V6-fixed with the `/report/v2` change,
  plus KF-2.5). Its result with the old TIA matches the 8 Dec server run exactly; the new TIA's result is at the end of Part C.
  The server's other repositories are not available here.
- **Full TIA suite** (1,789 tests, about 52 minutes here): 1,751 passed, 30 skipped, 8 failed. All 8 fail on the old code too:
  - 3 in `test_testscope` and 2 in `test_testerpack`: front-end component code now shows as "changed code without an entry point";
  - `test_reportpage::test_page_shows_the_whole_report`;
  - `test_tutorial::test_every_example_is_placed_and_real`: the running example has no unresolved call any more;
  - `test_ingest::test_auth_goes_through_env_not_args_and_is_redacted`: the git user name is now `pat`, changed in the 01:26
    commit.

  Generated documents that had fallen behind the code were regenerated with the project's own tools: the API reference,
  `openapi.json`, the architecture document, the graph schema, the KF ontology, the tutorial and production's copy.
- **KF:** `scripts/run_checks.py` gives 775 passed with the 41 known failures only; the acceptance checks give 114 passed and 0
  failed; 19 retriever tests pass.

Based on the 10 Dec review of `KFV6/KF-V6.2.zip` and `TODO-UPGRADE.md`, plus TIA's 8 Dec analysis of the KF code
(`KFV6/Project 0/tia-kf-analyse-results.md`). Every claim is marked **tested** (a test or script ran), **read** (from reading
the code) or **not run** (needs infrastructure that is not available on this laptop). Evidence and how to re-run it: appendix.

Sizes: **S** = up to half a day, **M** = 1-2 days, **L** = 3 days or more, for a developer who knows the code.

---

## 0. The plan on one page

| Part | What | Why it matters | Size | Needs from outside |
|---|---|---|---|---|
| **A** | KF-V6.2 becomes KF-V6.2-fixed | PII masking can silently stop finding names and addresses; a resumed run corrupts every picture; one API request can overwrite folders on the Ray machine | about 6 days | the team's Ray machine (.17) and an LLM for the final rehearsal (A9) |
| **B** | TIA reads OpenAPI documents fully (the TODO-UPGRADE.md items, with 7 refinements) | testers get error responses, negative tests and operation descriptions; specification files with any name are read | about 12 to 15 days | none |
| **C** | TIA's pull-request results are right | today: 0 tests linked by import on the KF code, unrelated tests listed, "41 low" for a breaking public endpoint, fake links between two copies of one service | about 10 to 12 days | none |

**Order.** A first: A1, A2 and A4 are live risks in a version that may already be deployed. Then C, because it affects every
pull-request result. Then B, which is new capability. A and C can run at the same time with two developers (D). B and C both
change TIA's extractor; ship them as one TIA release so that customers re-scan once (E).

## 1. Ground rules

- **Copies, not edits in place.** KF work happens in `production/KFV6/KF-V6.2-fixed/`, unzipped from `KF-V6.2.zip`. The zip,
  `KF-V6`, `KF-V6-fixed` and `KF-2.5` stay untouched. TIA work happens in `production/tia/` as usual.
- **Every change ships with a test that fails before the change and passes after it.**
- **Honest status.** Each progress report says which items are tested, which were only read, and which were not run.
- **No push.** Claude does not commit or push. New files under `production/` are not in git until you commit them (they were lost
  once before).

---

## Part A. KF-V6.2 to KF-V6.2-fixed

### What V6.2 is (read)

- KF-V6-fixed, byte for byte (all 12 fixes and the capability search), **plus 7 changed files** so the API can run on one machine
  and Ray on another (the Mac and .17).
- **Dropped:** `tests/` (130 files), `pytest.ini`, `docs/`, `README.md`, `.gitignore`, `.gitattributes`, `scripts/evaluation/`,
  `start_ingest_api_dev.sh`, and the empty runtime folders `logs/`, `progress/`, `reports/`, `uploads/`.
- **Added:** `.spacy_blank_en/`, a generated empty English language model (see A2).

| V6.2 change | File | Part A item |
|---|---|---|
| pictures stored as base64 text in progress checkpoints | `ingest/checkpoints.py`, `scripts/run_ingestion_job.py`, `ingest/ingestion_service.py` | A1 |
| empty language model when no English model is installed | `ingest/pii.py` | A2 |
| LLM health check lists models instead of sending a test prompt | `ingest/ingestion_service.py` | A3 |
| copy uploaded folders to a Ray machine that cannot see them | `scheduler/api.py` | A4 |
| workers read `<worker root>/worker.env`; Ollama settings passed to workers | `scheduler/api.py` | A5 |
| comment and docstring text | `_common/env_config.py`, `scripts/demo_lane2_multi_entity_mapping.py` | none |

### A0. Set up (S)

1. Unzip `KF-V6.2.zip` into `production/KFV6/KF-V6.2-fixed/`.
2. Copy back from KF-V6-fixed: `tests/`, `pytest.ini`, `.gitignore`, `.gitattributes`, `README.md`, `docs/`,
   `scripts/evaluation/`, `start_ingest_api_dev.sh`.
3. Make `Project 0/test-fixed/conftest.py` choose its target through an environment variable `KF_TEST_KF_ROOT`. The default stays
   KF-V6-fixed. It must also accept the package folder name `KFabric-Ingestion-V6.2`, not only `KFabric-Ingestion-V6`.
4. **Baseline before any fix.** Run the ingestion suite on V6.2 exactly as delivered. Expected: 722 passed and the same 41 known
   failures as V6 and V6-fixed (appendix C). A new failure means V6.2 broke something; look into it before A1.

Done when: the baseline numbers are written in `CHANGES.md` (A6).

### A1. A resumed run corrupts every picture (P0, S)

**In plain words.** When a run stops and is resumed, each picture comes back as text, so the vision model reads garbage.

**Evidence (tested).** The script `v62_checkpoint_roundtrip.py` (appendix A) saves a block with PNG bytes the V6.2 way and reads it
back the way the resume code does. The restored bytes are the base64 text of the PNG (`iVBORw0K...`), not the PNG. The same
script shows that V6 and V6-fixed crash instead (`PydanticSerializationError: invalid utf-8`) when saving progress for any
document with a picture. V6.2's write side is therefore a real fix; only the read side is missing.

**Cause (read).** `checkpoint_jsonable()` in `ingest/checkpoints.py` writes bytes as base64 text.
`restore_latest_blocks_checkpoint()` in `scripts/run_ingestion_job.py` (line 322) rebuilds blocks with
`CanonicalBlock.model_validate(dict)`. Pydantic 2.10.4 turns a text value for a `bytes` field into the bytes of that text.

**Change.**
1. `ingest/checkpoints.py`: write bytes as a tagged object `{"$bytes_b64": "<base64>"}`. Add `checkpoint_restore()`, which turns
   tagged objects back into bytes, and call it inside `read_checkpoint_artifact()` so every reader gets real bytes. Raise the
   artifact `schema_version` from 1 to 2.
2. Old files: a version-1 artifact written by V6.2 holds untagged base64 in `image_bytes`. Decode that key only, as a
   compatibility step that can be removed after one release. Version-1 files from V6 or V6-fixed never contain pictures, because
   writing them crashed.
3. Replace `default=str` in `write_checkpoint_artifact()` with a strict default that raises
   `TypeError("checkpoint cannot store <type> at <key>")`. Today any unknown value (a set, a Decimal, a numpy number) silently
   becomes a string and comes back as a different type on resume. Run the end-to-end fixture with checkpoints on, and add an
   explicit conversion for each type that shows up.

**Tests** (`tests/ingest/test_checkpoint_roundtrip.py`):
- PNG bytes that are not valid UTF-8: write, read, identical bytes, for `CanonicalBlock` and for `EnrichedBlock` (nested).
- A version-1 file in V6.2's format is restored correctly.
- datetime, UUID, Enum and Path values come back as the same values.
- An unknown type gives a clear `TypeError` when writing.
- The same payload written twice gives the same SHA-256.
- `commit_blocks_checkpoint()` then `restore_latest_blocks_checkpoint()`, with a temporary folder and a fake repository, gives
  equal blocks, pictures included.

Done when: the tests pass, and in the A9 rehearsal a resumed run's pictures have the same SHA-256 as before the stop.

### A2. PII masking silently loses names, addresses and dates of birth (P0, S to M)

**In plain words.** If the English language model is not installed, V6.2 carries on with an empty one. Names, addresses and dates
of birth are then stored unmasked in Neo4j and Weaviate. Before V6.2 the run stopped instead.

**Evidence (tested).** The script `v62_pii_blank.py` (appendix A) builds the same empty model and runs Presidio with V6.2's
default entity list on one sentence. Not found: "John Smith", "221B Baker Street, London", "12 March 1984". Found: the email,
the phone number and the card number, because those use patterns, not the language model.

**Why the Ray machine hits this (read).**
- `Dockerfile.ray-ingest` installs `requirements.txt`, which has no English model.
- The model appears only in `ray_job_requirements.txt`, as the local file `./pip_deps/en_core_web_lg-3.8.0-py3-none-any.whl`, and
  `pip_deps/` is not in the zip.
- Jobs use `<worker root>/.venv_ray/bin/python` if it exists, otherwise the image's `python` (`_get_ray_python_path()` in
  `scheduler/api.py`).
- The `.spacy_blank_en/` folder is only written when no model is found, so this fallback did run on the machine that built the zip.

**Change.**
1. Image: install the model in `Dockerfile.ray-ingest`, from the `pip_deps/` wheel or an internal package mirror, and add a build
   check: `python -c "import spacy; spacy.load('en_core_web_lg')"`.
2. `PIIService.__init__` in `ingest/pii.py`: with no English model, stop with a clear error saying which Python ran, which models
   were looked for and how to install one. This is the pre-V6.2 behaviour. The only exception is the new setting
   `PII_ALLOW_PATTERN_ONLY=true`.
3. When that setting is on: build the empty pipeline in memory or a temporary folder (never inside the package), set
   `self.mode = "pattern_only"`, and list the configured entity types it cannot find (PERSON, LOCATION, DATE_TIME and any other
   type that needs the language model).
4. Make it visible: `pii_mode` (`ner:<model>` or `pattern_only`) in the job's statistics line, in the run record and at the top of
   the IE audit report (`reports/ie_audit.py`).
5. Check PII readiness in the pre-flight checks in `ingest/ingestion_service.py` (around line 1043, beside Ollama, Weaviate and
   Neo4j), so a job stops before parsing rather than mid-run.
6. Wiring: map `PII_ALLOW_PATTERN_ONLY` to `pii.allow_pattern_only` (bool) in `_common/env_config.py` (beside the other `PII_`
   settings, line 167), add it to the worker settings list in `_get_ray_runtime_env()` in `scheduler/api.py`, and add it to
   `env.example`.
7. Delete `.spacy_blank_en/` from the package and add it to `.gitignore` and `.dockerignore`.

**Tests.**
- No model and the setting off: an error that names the missing model.
- No model and the setting on: the service starts, `mode == "pattern_only"`, a warning is logged, the statistics show it.
- Model present (skipped if not installed): "John Smith" is masked.
- Pattern-only: email, phone and card are still masked, and the report lists PERSON and LOCATION as not covered.

Done when: the tests pass, the Ray image build prints the model check, and a run without the model and without the setting
refuses to start.

### A3. The LLM health check rejects valid model names (P1, S)

**In plain words.** The configuration says `llama3.1`; Ollama lists it as `llama3.1:latest`. V6.2 compares the exact text, so the
run refuses to start even though Ollama would accept the name.

**What V6.2 got right.** It no longer sends a test prompt: a large model can run out of memory on that probe and fail although the
service is fine.

**Change.** In `check_ollama_health()` in `ingest/ingestion_service.py`, compare names after normalising them (a name without a
tag gets `:latest`), and check both the `name` and `model` fields returned by `/api/tags`. Optional: also check
`OLLAMA_VISION_MODEL` in pre-flight when vision is on. Today it is checked only when the first picture arrives
(`_common/llm_client.py:790`).

**Tests** (mocked `/api/tags`): `llama3.1` against `llama3.1:latest` passes; `qwen3:235b` against itself passes; `qwen3` when only
`qwen3:235b` exists fails, and the message lists the available models; HTTP 500 fails; a timeout fails.

### A4. Copying uploads to a Ray machine that cannot see them (P0 security, P1 size; M to L)

**In plain words.**
1. `POST /jobs` ("ingest this folder") accepts any folder path. When Ray is on another machine, V6.2 copies that folder to **the
   same path on the Ray machine**, deleting any subfolder there with the same name first. Example: a request naming `/opt/app`
   replaces subfolders of `/opt/app` on the Ray machine with those from the API machine.
2. Ray refuses uploads over 100 MiB, so a large batch cannot be copied.

**Evidence (read).**
- `_mirror_dir_to_worker()` in `scheduler/api.py`; `POST /jobs` passes `Path(request.input_dir)` to it.
- `to_worker_path()` (`scheduler/worker_paths.py:57`) returns a path outside the project unchanged.
- The copy script runs `shutil.rmtree(target)` for each same-named folder.
- Ray 2.9.3's job-submission web server is created with `client_max_size=100 * 1024**2` (`ray/dashboard/http_server_head.py:201`).
  The docstring of `_get_ray_runtime_env()` already mentions this ~100 MB limit.

**Three smaller problems in the same code.**
3. The raw request path is used, so a relative path is looked up from the API's current folder instead of the project folder.
4. Nothing checks that the copy is complete before ingesting. The run record holds a file list with SHA-256 per file
   (`_build_directory_source_manifest()`), but the worker only hashes the list itself for checkpoints; it never compares the list
   with the files it reads.
5. "Is the worker root a folder on this machine?" (`_worker_root_is_local()`) decides whether the API and Ray share files. A
   same-named folder on a different machine gives the wrong answer.

**Change.**
1. **Allowed input folders.** `POST /jobs` accepts only folders under `KBFABRIC_INPUT_ROOTS` (default: `<project>/drop_zone` and
   `<project>/uploads`); anything else gets 400. This also closes the older gap where any folder the server can read could be
   ingested.
2. **A new folder per job on the Ray side:** `<worker root>/uploads/mirror_<job_id>/`. The job reads from there. File names inside
   stay the same, so the top-level folder names that become domains do not change. The copy script refuses a target that is not
   empty (no `rmtree`), copies into `<target>.tmp` and renames it when finished.
3. **Size.** Add up the file sizes first. Under 90 MiB: one copy job. Over: several copy jobs, each under 90 MiB, into the same
   per-job folder. Above a hard limit (setting, default 2 GiB): 413 with "use shared storage".
4. **Check before ingesting.** Before parsing, the worker compares the SHA-256 of every file in its input folder with the file
   list in the run record. Any difference fails the run with "input copy incomplete". This also catches files changed between
   submission and run on a single machine.
5. **Shared or not.** Replace the folder-exists guess with `KBFABRIC_RAY_SHARED_STORAGE=auto|true|false`. With `auto`, the API
   writes a random id file into the project root and asks Ray once, with a tiny job, whether it sees the same id. The answer is
   cached.
6. **Clean up** `uploads/mirror_<job_id>/` on the worker when the run ends (success, failure or cancel). Keep it while the run can
   still be resumed (setting).
7. Use the resolved `input_path` instead of the raw request path.

**Why copying works at all (read).** The copy job and the ingestion job both run as Ray job drivers on the head node, and parsing
happens in the driver; the only `@ray.remote` class is the scheduler actor (`scheduler/actor.py:30`). If drivers are ever placed
on other nodes, shared storage becomes mandatory.

**Note (tested).** Two of the 41 known failing tests are path-security tests (`test_parser_security.py`). They fail only because
they expect the words "security violation" in the error. The parser does block paths outside its root. That check protects the
parser, not `POST /jobs`, because the root it uses is the folder the client named.

**Tests** (with a fake Ray job client):
- The copy target is a per-job folder.
- A folder outside the allowed roots gets 400.
- A relative path is resolved against the project.
- More than 90 MiB gives several copy jobs; more than the limit gives 413.
- A copy job that ends FAILED gives 503 with the end of its log.
- Shared storage gives no copy job.
- A file-list mismatch on the worker fails the run.
- A non-empty target is refused.

### A5. The worker settings file (P1, S)

**In plain words.** On a remote Ray machine every job looks for `<worker root>/worker.env`, but nothing puts it there; if it is
missing, every job dies at start. On a single machine, the API's own settings-file choice (for example `env.test`) is no longer
passed to workers, so they read `env` instead.

**Evidence (read).** `_get_ray_runtime_env()` in `scheduler/api.py` sets `KBF_ENV_FILE` only when `worker.env` exists or the
worker root is not visible. `load_dotenv_file()` in `_common/env_config.py` raises `FileNotFoundError` when the file is missing
(line 283).

**Change.**
1. Single machine: pass the API's `KBF_ENV_FILE` or `KBF_ENV` to workers again, as V6-fixed did.
2. New setting `KBF_WORKER_ENV_FILE`: the settings-file path as the worker sees it. Remote default: `<worker root>/worker.env`.
3. Remote: before the first job is submitted (result cached), a tiny Ray job checks that the file exists. If not, the request
   gets 503 "worker settings file missing at <path> on the Ray machine".
4. Write `docs/DEPLOY-REMOTE-RAY.md`: create `worker.env` on the Ray machine from `env.example`, with permissions 600. Never send
   it through the upload copy, because Ray keeps uploaded packages on disk in its session folder.
5. Later hardening, not in this release: passwords are passed to workers in the job's `runtime_env.env_vars`, and Ray keeps each
   job's `runtime_env` in its job record (`JobInfo.runtime_env`), which the dashboard and the job API return. Move secrets into
   `worker.env` only.

**Tests.** Single machine with `KBF_ENV_FILE=env.test`: the worker gets it. Remote: the worker gets the worker-side path. Remote
with the file missing: 503 at submit.

### A6. Tests, documents and the Docker image (S)

1. Keep tests in the repository and out of the image: add `tests/`, `docs/`, `scripts/evaluation/` and `.spacy_blank_en/` to
   `.dockerignore`. Today it excludes only caches, virtual environments, git, editor files and logs.
2. `CHANGES.md` replaces `V6_FIXES.md`, with three sections: V6 to V6-fixed (12 fixes and capability search), V6-fixed to V6.2
   (7 files), V6.2 to V6.2-fixed (this part). Use the correct numbers: test-fixed 118 passed plus 4 live Neo4j tests plus the
   live capability-search test; ingestion suite 722 passed with 41 known failures.
3. `scripts/run_checks.sh`: the ingestion suite, test-fixed pointed at this tree, and a comparison of failures with the known 41.

### A7. Passwords and LAN addresses in the retriever (P1 security; S plus an operations task)

**Evidence (read).** `retriever/config/kbfabric.yaml` lines 7-25 (192.168.68.17 and the Neo4j password),
`retriever/scripts/start_retriever.py` lines 36-44 (the same values as defaults), `retriever/start_hybrid_retriever.sh` lines
80-85. They are in every zip shared so far: the KF-V6-fixed zips, v6.1 and V6.2.

**Change.** No default hosts or passwords; read them from the environment and stop with a clear error when one is missing; put
placeholders in `env.example`.

**Operations task, not code:** change the Neo4j password on .17.

### A8. Small items (S)

- `/security/report`: V6.2 keeps the original route. The KF-V6-fixed folder on disk has `/report/v2`, an edit made outside this
  work. Recommended: keep `/report`, because TIA's analyses and any client use it; if `/v2` is wanted, add it as a second route.
- Delete `llm/prompts.py.old1` (it is also in the original V6).

### A9. Verification and hand-over

**Here, without a Ray cluster or an LLM:** the A0 baseline, every new test, test-fixed against V6.2-fixed, and the live Neo4j and
capability-search tests on the local containers.

**Needs the team's Ray machine and an LLM** (a rehearsal for Sriram and Prajwal):
1. Small upload, copy, run, kill mid-run, resume: the pictures' SHA-256 is unchanged.
2. A 300 MB upload: several copy jobs, then the run.
3. A folder outside the allowed roots: 400.
4. `worker.env` missing: 503 at submit.
5. No English model and the setting off: refused at pre-flight. Setting on: the run proceeds and the report says
   `pii_mode=pattern_only`.
6. Configuration `llama3.1` against Ollama's `llama3.1:latest`: the health check passes.

Done when: all six pass and the results are written in `CHANGES.md`.

---

## Part B. TIA reads OpenAPI documents fully

These are the TODO-UPGRADE.md items, in a buildable order, with the 7 refinements from the 10 Dec review. Paths are under
`production/` (code) and `development/` (tests).

### What a tester gets

- Specification files with any name are read, for example `docs/payments-api.yaml`.
- Each endpoint shows its one-line summary, for example "POST /payments: Create a payment".
- Each endpoint lists its documented errors, for example 409 "Payment already exists", with the fields of the error body.
- A pull request that removes a documented error or changes an error body is flagged for the consumers of that endpoint.
- Differences between the specification and the code that a pull request introduces are flagged.
- The tester pack gets one negative test per documented error. TIA writes the expected result; the tester supplies the input that
  triggers it.

### B0. Facts that shape the design (read)

1. **A file card may depend only on its own file.** Cards are keyed by the file's own git blob id and the extractor version
   (`tia/extraction.py:36`). Anything that needs another file's content belongs in `assemble()` (`tia/extract_python.py:1457`).
   That function runs on every analysis, including pull-request heads built from cached cards, and it runs where the git
   repository is (on the server, or inside the Code Scanner, `tia/scan/scanner.py:122`).
2. **Card limits.** `tia/scan/cardcheck.py` allows strings of up to 20,000 characters and nesting of up to 40 levels, and rejects
   unknown fields: `EXTRACT_FIELDS` is built from the `RepoExtract` dataclass (`cardcheck.py:16, 55-57`), and
   `RepoExtract.from_dict` (`tia/models.py:258-288`) names every field. So descriptions are truncated, schemas are referenced by
   name and never inlined, and every new field is added to `models.py`, `from_dict` and the card check in the same change.
3. **Extractor version.** Any extractor change alters `EXTRACTOR_VERSION` (`tia/__init__.py:9-10`). It is part of the card cache
   key and is checked against scanner cards (`cardcheck.py:61`). Customers must update the Code Scanner, and each repository's next
   scan reads every file again. All of Part B therefore ships as one release, together with Part C (E).
4. **Graph schema version.** New node and edge types go into `tia/graphschema.py` (`NODE_TYPES` lines 18-76, `EDGE_TYPES` lines
   79-113, each edge with its impact direction). `GRAPH_SCHEMA_VERSION` moves from `gs-3` to `gs-4` (line 14). It is part of the
   graph id (`tia/graphstore.py:24-27`), so graphs are rebuilt. The Knowledge Fabric export reads the same schema
   (`tia/kfontology.py:95-103`, `tia/kfadapter.py:321-329`) and must be updated too.
5. **Exactly one RETURNS edge per endpoint** is assumed by `tia/scripts.py:83`. Errors therefore use a new edge type,
   `RETURNS_ERROR`, never `RETURNS`.
6. **Endpoint labels are parsed back.** Ask TIA builds the label "METHOD /path" (`tia/graphview.py:32-37`) and its name index
   splits it again (`tia/chat/index.py:61-65`). The summary must be a separate property, never part of the label.
7. **TIA sees only some of the error statuses that code returns** (read).
   - Python, `raised_statuses` (`extract_python.py:195-208`): `raise HTTPException(...)` and `return Response(status_code=...)`
     with 400 and above. Custom exception classes and exception handlers are not followed.
   - Java, `_java_statuses` (`tia/extract_java.py:104-120`): `ResponseStatusException` and `ResponseEntity.notFound()/...`.
     `@ResponseStatus` on an exception class is not followed (docstring, line 106). Statuses produced by `@ExceptionHandler`
     methods in a `@ControllerAdvice` are stored in `Function.invokes`, and `_statuses()` (`tia/graphstructure.py:60-74`) ignores
     `invokes`.
   - Go, C#, Kotlin, TypeScript: none.

   So "the specification documents 409 but the code never returns it" would often be a false alarm (handled in B8).
8. **TIA does not see which statuses a consumer's code checks** (read). No extractor records `status_code == 409`,
   `HttpClientErrorException.Conflict` or similar in product code; statuses are taken only from tests. "Breaking for consumers
   that handle it" cannot be decided yet (handled in B6).
9. **Existing bug found on the way (read).** `field()` in `graphstructure.py` (line 102) reads allowed values from
   `constraints["enum"]`, but every extractor writes `constraints["allowed"]` (`extract_openapi.py:50`,
   `extract_python.py:141`, `tia/lang/golang.py:43`, `tia/lang/typescript.py:187`). Allowed values given that way never reach the
   graph's field nodes. Fix it first, as its own small change with a test (S).

### B1. Read every specification, whatever its name (M)

**Today (read).**
- Only names matching `SPEC_NAME` (`extract_openapi.py:18`) are read as specifications.
- Other YAML and JSON files are not extracted at all (`TEXT_EXT`, `extract_python.py:901`).
- YAML files are fingerprinted as configuration (`configkeys.is_config_file`, `tia/configkeys.py:76-83`). `NOT_CONFIG` excludes
  only `openapi*` and `swagger*` names (lines 47-49). So an edit to `docs/payments-api.yaml` shows up as "configuration changed".

**Change.**
1. Recognise a specification by its content, cheaply: extension `.yaml`, `.yml` or `.json`, not under `node_modules`, and the first
   4 KB contain a top-level `openapi:` or `swagger:` key (YAML: that key at column 0; JSON: `"openapi"` or `"swagger"` as a key).
   The full parse still confirms it (`extract_openapi.py:111`). Refinement 3: no file is fully parsed just to find out.
2. Dispatch (`extract_source()`, `extract_python.py:1143-1200`): replace the name test with the content test and keep the order.
   Connector files come first; event schemas, test cases, language adapters and data files (Liquibase YAML/JSON,
   `tia/extract_data.py:75-77`) come after it.
3. Candidate list (`is_extractable()`, `extract_python.py:1135-1140`): include `.yaml`, `.yml` and `.json`, so they are read at
   all. A file that is not a specification adds nothing and is not counted (keep the counting at line 1512 as it is).
4. Configuration: a file recognised as a specification is not fingerprinted as configuration. `snapshot_from_cards()`
   (`tia/scan/cards.py:35-81`) uses the file's card ("this is a specification") or the same content test.
5. AsyncAPI documents (`asyncapi:`) stay out of scope.
6. Measure the extra reading on the 56,000-file monorepo used for the scale test before release.

**Tests.**
- `docs/payments-api.yaml`, `docs/api/v1.yaml` and an `api.json` with an `openapi` key are read.
- A Kubernetes manifest, `package.json` and a Liquibase changelog are not.
- A specification under `node_modules` is skipped.
- A specification is not reported as configuration: extend `development/tests/test_regression.py:131-135`.
- The 10 MB limit still applies.

### B2. Resolve references inside the same file (M), refinement 1

**Today (read).**
- `$ref` inside parameters is skipped (`extract_openapi.py:136`).
- A schema `$ref` is reduced to its last path segment (`_ref_name()`, line 27).
- A response written as `$ref: '#/components/responses/NotFound'` loses its content and schema. This already hurts success
  responses declared that way, and it is the usual way errors are declared.

**Change.** One resolver for local pointers:
- **Pointers covered:** OpenAPI 3 `#/components/{schemas,responses,parameters,requestBodies,headers,examples}/X`, and Swagger 2
  `#/definitions/X`, `#/parameters/X` and `#/responses/X`.
- **Pointer syntax:** JSON-pointer escapes `~1` and `~0`.
- **Limits:** depth of 32, and cycle detection (a schema that contains itself keeps its name).
- **Where it applies:** parameters, request bodies, success and error responses, and response headers (recorded, not yet compared).
- **Schemas** stay referenced by name: the graph links to the schema node instead of copying it (card nesting limit, B0.2).

**Tests.**
- A parameter defined as `#/components/parameters/PageSize` keeps its rules.
- `#/components/responses/NotFound` gives the status, description and schema.
- A success response defined with `$ref` gets its `response_schema`.
- A schema that contains itself does not hang the extractor.
- Swagger 2 `#/definitions` and `#/responses` resolve.

### B3. Follow references to other files of the same repository (M to L), refinement 2

**Rule.** Relative paths only. The target must stay inside the repository: `../` that leaves it, absolute paths and URLs are
refused. Nothing is fetched from the network. At most 8 files deep, each up to 10 MB (`MAX_SPEC`).

**Design (no stale cards).**
1. **In the file card.** The extractor records each reference to another file as a fact: `spec_refs` is a list of
   `{from_file, at, target_path, target_pointer}`. The element that refers is kept as a placeholder
   `ref:<target_path>#<pointer>`. The card still depends only on its own file.
2. **At assembly.** A new pass `resolve_spec_refs()` in `assemble()`:
   - collects `spec_refs` from all cards;
   - reads the target files' text from git, the way `small_files` are read today (`tia/extraction.py:128-134`, never stored);
   - parses them with `yaml.safe_load` or `json`, resolves the pointers with the B2 resolver (and nested references, up to 8
     files), and replaces the placeholders;
   - turns the components of a referenced file into schemas with `file=<that file>`.
3. **Order inside `assemble()`.** The new pass runs before the specification/code de-duplication (step 8, lines 1529-1533) and
   before the schema-name filter (step 12, lines 1537-1549). That filter drops unknown request schema names and blanks unknown
   response schemas; this is how cross-file references silently disappear today.
4. **Report what fails.** An unresolved reference gives an unknown: "reference to `<path>#<pointer>` could not be resolved
   (`<reason>`)". Today nothing is reported, although the module docstring says it is (`extract_openapi.py:6`).

**Why not inside the card.** If `payments.yaml`'s card stored what it read from `common.yaml`, a pull request that changes only
`common.yaml` would reuse the old `payments.yaml` card and miss the change. That is exactly the "unchanged file sees a changed
schema" case that TODO-UPGRADE.md says must work.

**Tests.**
- `payments.yaml` uses `common.yaml#/components/schemas/Error`.
- A pull request that changes only `common.yaml` (a field removed from `Error`) produces a finding on the payments endpoints. This
  proves there are no stale cards.
- `../../outside.yaml` is refused and reported.
- A reference loop across two files stops.
- A missing file is reported.
- A file holding a bare schema (`schemas/Payment.yaml` with `type: object`) resolves.
- Add a fixture with references to `development/tests/test_cards_equal_code.py`: cards must still equal direct extraction.

### B4. Keep each operation's description (S to M)

**Change.**
- **Endpoint fields:** `doc` (`summary` up to 300 characters, `description` up to 2,000 characters, `tags`, `operation_id`,
  `file`, `line`) and `deprecated` (bool). Add them to `Endpoint` in `tia/models.py` (fields at lines 26-48), `from_dict` and the
  card check.
- **Graph:** a node `doc` (`<endpoint id>#doc`) and the edge `endpoint -DOCUMENTED_BY-> doc`, with evidence `contract_confirmed`
  (file and line). The endpoint node gets a `summary` property for display only (B0.6).
- **Refinement 4:** `deprecated` is a fact, not text. A pull request that makes an endpoint deprecated produces a change for its
  consumers (B6).

**Tests.** Summary, description, tags and operationId are kept; a long description is cut at 2,000 characters with "..."; a
description longer than 20,000 characters still passes the card check; `deprecated: true` is kept.

### B5. Error responses become contract (M)

**Data.** `Endpoint.errors`: a list of `{status, description, schema, source, file, line}`.
- `status` is a number, `4XX`, `5XX` or `default`. `description` is for display only, at most 500 characters. `schema` is a name
  or none. `source` is `openapi` or `code`.
- From the specification: every response code of 400 or above, the ranges `4XX` and `5XX`, and `default`.
- From the code: today's statuses (`_statuses()`) become entries with `source: code` and no schema.

**Graph.**
- A node `error` (`<endpoint id>#error:<status>`, with status, description and source).
- The edge `endpoint -RETURNS_ERROR-> error`.
- The error body's fields as `HAS_FIELD` field nodes, following the pattern the response node uses today
  (`graphstructure.py:98-130`), so a changed error body can be compared field by field.
- Evidence: from the specification `contract_confirmed`; from the code `source_confirmed`; from both `source_confirmed` with
  `documented: true`.
- The response node keeps its `error_statuses` property, filled from code only as today, because
  `development/tests/test_graphschema.py:101-115` and other readers use it.

**Tests.** 409 and 422 from the specification become error nodes with their fields; `4XX` and `default` are kept; a status raised
in code and also documented becomes one node, marked documented.

### B6. Removed or changed errors count as contract changes (M; the consumer part is L and later)

**Today (read).** `diff_contracts()` (`tia/contracts.py:51-180`) has no error kinds. "Error response bodies" is reported as not
evaluated (`NOT_EVALUATED`, line 22, shown by `tia/impact.py:1067-1068`). Removed or retyped request parameters are not compared
at all: only head parameters are checked (lines 101-117). That second gap is not in TODO-UPGRADE.md and is fixed here too.

**New change kinds** (defaults configurable through `RULES`, `contracts.py:23-25`, validated in `tia/tenantconfig.py:396-400`):

| Kind | Default |
|---|---|
| `error_status_removed` | breaking |
| `error_status_added` | not breaking, listed (consumers may not handle it) |
| `error_schema_field_removed`, `error_schema_field_type_changed` | breaking |
| `error_schema_field_added` | not breaking |
| `endpoint_deprecated` | not breaking, listed for consumers |
| `request_param_removed` | not breaking, listed (consumers that send it lose its effect) |
| `request_param_type_changed` | breaking |

Remove "error response bodies" from `NOT_EVALUATED` for endpoints whose errors are documented; keep it for code-only endpoints.

**"Breaking for consumers that handle it"** (B0.8), in two steps:
- **B6a, this release.** Breaking by default. The finding says "consumers that check 409 must be verified" and names the consumers
  TIA knows through `CONSUMES_API`.
- **B6b, later (L).** Extract which statuses consumer code checks, into a new `CallSite.handles_statuses`:
  - Python: `resp.status_code == 409`, `in (...)`, `HTTPError` with `e.response.status_code`.
  - Java: `HttpClientErrorException.Conflict`, `getStatusCode() == HttpStatus.CONFLICT`, WebClient `onStatus`.
  - TypeScript: `res.status === 409`, axios `error.response.status`.

  A removed status is then confirmed breaking only for consumers that check it, and informational for the rest.

**Tests.** Each new kind is detected; a tenant rule overrides the default; an error removed from a referenced common file (B3) is
detected.

### B7. Merge the specification into the code's endpoint instead of discarding it (S to M)

**Today (read).** Step 8 of `assemble()` (`extract_python.py:1529-1533`) drops a specification endpoint when the code declares the
same id.

**Change.** When code and specification declare the same endpoint (same id `<service>:<METHOD> <normalised path>`, as today):
- The code endpoint keeps its structure (parameters, schemas, success status).
- It receives the specification's `doc`, `deprecated` and documented `errors`, plus `spec_file` and `spec_line`.
- The specification copy is then dropped.

Endpoints declared only in the specification keep `source="openapi"`, as today.

**Tests.** The same endpoint in both gives one endpoint with the code's structure and the specification's summary and errors;
specification-only and code-only endpoints are unchanged.

### B8. Specification drift finding (M), refinement 5

**Compare** each merged endpoint: parameters (name, place, required, type), request and response fields and types, success
status, error statuses.

**Report only what the pull request adds or changes:** the drift at the head minus the drift at the base. Drift that already
existed is shown once, as a collapsed list "N existing differences between the specification and the code", and is not repeated
on every pull request.

**Direction matters (B0.7).**
- **The code returns or accepts something the specification does not document:** reliable, because the code is the evidence.
  Finding `DRIFT-UNDOCUMENTED`.
- **The specification documents something TIA does not see in the code:**
  - Where TIA's view of that handler's statuses is incomplete (Java advice or exception classes, Python custom exception handlers,
    Go, C#, Kotlin, TypeScript), it is shown only as `DRIFT-UNVERIFIED` (information), never as a finding.
  - Otherwise it is a finding.

**Make that view more complete first, where it is cheap.** Follow `Function.invokes` in `_statuses()`, and read `@ResponseStatus`
on Java exception classes.

**Severity.** Low or information by default. Drift is never "breaking" on its own.

**Tests.**
- A pull request that adds a 409 in code without documenting it gives a drift finding.
- Old drift is not repeated.
- A 409 documented in the specification and produced through `@ControllerAdvice` gives no false drift after the fix.

### B9. Tester pack: one negative test per documented error (S to M), refinement 6

**Where (read).** `endpoint_inventory()` in `tia/automation.py` (lines 277-325) builds the cases. Today's kinds are
"valid baseline", "invalid", and "boundary or allowed value" (lines 298-315).

**Change.**
1. New kind "documented error":
   `{"kind": "documented error", "status": 409, "expect": "rejected (409) with the body of <schema>", "why": "<the specification's description>", "input": "needs a tester: <how to trigger it>"}`.
   TIA cannot know which input produces a duplicate payment, so it writes the expected result and asks the tester for the trigger.
2. **Shared errors are listed once per service.** When the same status and body appear on most of a service's endpoints (typically
   400, 401, 403 and 500 from a shared `components/responses`), they are listed once as "service-wide errors". Per-endpoint tests
   are made only for errors specific to that endpoint or changed by the pull request.
3. Replace the hard-coded rejection status `400 if .java else 422` (line 279) with the validation-error status the specification
   documents, when it documents one.
4. Coverage: the `error_status` aspect (`tia/coverage.py:65-67`) needs a handler function, so make it work for
   specification-only endpoints too. The test pyramid picks up the new aspects (`tia/testpyramid.py:182-202`).

**Tests.** One case per specific documented error; shared errors listed once; 422 or 400 taken from the specification.

### B10. Ask TIA and the reports show the summary (S)

- **Ask TIA answer rows:** `_row()` in `tia/graphquery.py` (lines 38-41), `facts_of()` in `tia/chat/llm.py` (lines 55-62) and
  `_declared_routes()` in `tia/chat/retrieve.py` (lines 88-94) add the summary.
- **Reports:** the label comes from `labels_of()` in `tia/testscope.py` (lines 172-183), in this order: the tia-services.yaml
  `entry_points:` label, then the specification summary, then nothing. It appears in the Markdown test scope
  (`tia/report.py:362-394`) and in the HTML pages (`tia/reportpage.py`: `_test_scope`, `_components`, `_finding_row`).

**Tests.** The answer to "what does POST /payments do" includes the summary; label parsing is unchanged (existing chat index tests
still pass).

### B11. Descriptions are shown, never used to link anything (S)

**Test:** rewrite every summary, description and tag in a fixture specification. The graph must be identical except for the text
of the `doc` nodes, and the findings must be identical. This guards the rule better than searching the matching code.

### B12. Release (S, but coordinated)

- One extractor-version change for all of Part B, together with Part C, which also changes extraction (C1, C5). See E.
- Graph schema `gs-3` to `gs-4`; Knowledge Fabric export updated for `doc` and `error` nodes.
- The Code Scanner is released with the server. Old scanner cards are rejected with "update the Code Scanner" (`cardcheck.py:62`).
- Customer note: the next scan of each repository reads every file again; give the time measured on the 56,000-file monorepo.

**How the tests run.** `cd development && python -m pytest -q`, after `pip install -e "production[api,dev]"`. The suite (108 files)
starts one embedded PostgreSQL for the whole run (`development/tests/conftest.py`). Existing OpenAPI tests to extend:
`test_contracts_events.py:83-128`, `test_flows_scripts.py:57-63`, `test_graphschema.py` (fixture builders in
`development/fixtures/build_*_fixture.py`; the showcase specification is at `build_showcase_fixture.py:284` and `618`),
`test_testerpack.py:56-63`, `test_cards_equal_code.py`.

| Item | Size |
|---|---|
| B0.9 allowed-values bug | S |
| B1 any file name | M |
| B2 same-file references | M |
| B3 other-file references | M to L |
| B4 descriptions | S to M |
| B5 errors as contract | M |
| B6a error and parameter changes | M |
| B6b consumer status checks (later) | L |
| B7 merge | S to M |
| B8 drift | M |
| B9 tester pack | S to M |
| B10 summary shown | S |
| B11 invariance test | S |
| B12 release | S |
| **Part B without B6b** | **about 12 to 15 days** |

---

## Part C. TIA's pull-request results are right

### What goes wrong today

Sources: TIA's 8 Dec analysis of the KF code (`KFV6/Project 0/tia-kf-analyse-results.md`), and an in-memory TIA re-run on the
local KF-V6-fixed copy (281 files, 591 tests) made during this review. The re-run wrote nothing; C7 repeats it as an acceptance
check.

| Problem | What the report says | Cause (read) |
|---|---|---|
| Tests missed | For KF-V6-fixed, 0 tests are linked by import; all 18 "tests in the changed repository" are name matches | Module names start at the repository root (`ingestion.KFabric-Ingestion-V6.kbfabric_ingest...`), while tests import `kbfabric_ingest...` |
| Unrelated tests listed | `test_get_current_customer_ontology_*` is listed for `GET /security/report`, `POST /jobs` and `POST /jobs/upload` | The test file `knowledge_contextualization/test_api.py` is matched by name to every `api.py` |
| Breaking change hidden | "41 finding(s) - 41 low", with no "need attention", although `GET /security/report` became `/report/v2` | A breaking change to an endpoint that no analysed repository calls produces no finding, and same-repository findings are always low (`SEV-LOCAL`) |
| Fake links | `CONSUMES_API` both ways between KF-V2-3 and KF-V6-fixed | A call in one copy (in a test helper; to a localhost URL) matched the other copy's identical endpoint, because the caller's own service is excluded from the candidates |
| Outbound calls | "2/1524 external calls identified (0%)" | Library calls (python-docx 96, prometheus_client 49) and the repository's own packages (kbfabric_ingest 39, custom_ml 36, scripts 22) count as calls to other services; only 3 call sites have a URL |

The re-run, with module names as today and with names relative to `ingestion/KFabric-Ingestion-V6/`:

| Module names | Tests linked by name only | Linked by HTTP call | Linked by import and call |
|---|---|---|---|
| As today | 2,856 | 20 | **0** |
| From the source root | 395 | 20 | **658** |

### C1. Name Python modules from their source root (M to L)

**In plain words.** `ingestion/KFabric-Ingestion-V6/kbfabric_ingest/ingest/kg_writer.py` is the module
`kbfabric_ingest.ingest.kg_writer`, because that is how tests and other code import it. TIA calls it
`ingestion.KFabric-Ingestion-V6.kbfabric_ingest.ingest.kg_writer`, so no import ever matches it.

**Today (read).**
- `module_name()` (`tia/extract_python.py:52-58`) turns the file path into a dotted name.
- **Per file** (line 350, stored in the card) the name is used for relative imports (`_absolute`, lines 356-362), for the "own
  package" test that decides which imported classes are generated clients (lines 405-415, becoming `CallSite.client_pkg` at
  704-709), for router ids (lines 426, 457-467) and for `Function.reads` (lines 435-437).
- **Across files** it is used in `tia/graph.py:314` (`funcs_by_module`) and in `tia/impact.py:227, 241, 348, 363-364`. Django has
  its own copy (`tia/extract_django.py:44, 216`, with matching at 365 and 372).
- **What test imports record** (lines 365-382 and 836): `from a.b import c` records only `a.b`; `from .x import y` records `x`,
  with the dots dropped; `from . import x` records nothing.
- **The import match** (`graph.py:343-351`) tries only endings of the import, so a module name longer than the import never
  matches. `_same_module` and `impact._imports` match both ways, so the three places disagree.

**Change.**
1. **Source roots, computed across files** in `assemble()` and `build_graph()`, never in a card. A folder is a source root when:
   - it holds a top-level package (it contains `pkg/__init__.py` and has no `__init__.py` of its own); or
   - it has `pyproject.toml`, `setup.py` or `setup.cfg` (honouring a `src/` layout and setuptools `package-dir` / `packages.find
     where`); or
   - it is listed under `pythonpath` in `pytest.ini` or `pyproject.toml`.

   Stored as a new `RepoExtract.python_roots`.
2. **Import names.** Every Python module gets the name it is imported by: the path from its nearest source root, for example
   `kbfabric_ingest.ingest.kg_writer`. The repository-path name stays too, and matching accepts either.
3. **Per-file import facts (an extractor change).**
   - Record relative imports with their level, so the cross-file pass can resolve `from .x import y` in `pkg/a.py` to `pkg.x`.
   - For `from a.b import c`, record both `a.b` and `a.b.c`, because `c` may be a module.
4. **One matcher** for "this import refers to this module". It is used by `graph.py` (test-import-call), by `impact.py`
   (`_outside_functions`, `_at_proposed_revision`, and the linking of new tests at lines 339-350) and by the Django resolver.
   - An exact match on the import name wins.
   - Otherwise an ending match in either direction is accepted only when it gives exactly one module in the test's own project.
5. **Own packages are never clients.** The generated-client decision moves to the cross-file pass: an import that resolves to a
   module of this repository is never an outbound client (this also fixes C5).

**Tests** (new `development/tests/test_python_roots.py` and a fixture).
- Layout: `svc_a/pyproject.toml` with `svc_a/src/pkg_a/`, `svc_b/pkg_b/__init__.py`, and `tools/` with no package.
- Tests in `svc_a/tests/` that import `pkg_a.mod` are linked by import and call.
- Relative imports and `from pkg import mod` resolve.
- A namespace package without `__init__.py` works.
- The KF layout gives `kbfabric_ingest...` names.
- `test_cards_equal_code.py` still passes.

**Done when:** the KF re-run shows several hundred import links (658 measured before C2's changes), and the changed functions
`run_ingestion`, `pre_seed_spine`, `extract_for_category` and `build_ie_user_content` have import-linked tests.

### C2. Name-only test links: scoped, capped and labelled (M)

**Today (read).**
- The naming fallback (`graph.py:366-379`) links a test file `test_x.py` to every module whose last name part is `x`
  (`mods_by_last`, lines 318-320).
- There is no cap: `AMBIGUOUS_MAX=8` applies to calls only.
- `own_service()` (lines 219-225) filters only when the repository has several services.
- The test pyramid says "run" whenever an entry point has any test, however it was linked (`tia/testpyramid.py:50-60`), and its
  unit level matches tests by name substring (line 106).

**Change.**
1. **Scope.** Only modules in the test's own project (its source root from C1, or its service root), then the nearest by folder:
   `tests/scheduler/test_api.py` prefers `scheduler/api.py`.
2. **Cap.** If more than 2 candidates remain equally near, link none, and record an unknown: "test_api.py matches 9 modules by name;
   not linked".
3. **Label.** Name-only links stay `INFERRED` / `INF-TEST-NAMING` and are shown apart.
   - The report's "Tests found" column (`tia/report.py:371-378`, `testscope._lane_tests` at lines 307-322) marks them "(by name)".
   - In the pyramid, an entry point with only name-linked tests goes under "confirm first", not "run".
   - The pyramid's unit-level substring match uses the same scoped rule.
4. **One function** for "tests of a node, with how each was linked", used by `impact.py:706-723`, `testscope`,
   `enrich.test_recommendations` (lines 216-228, where priority 3 keeps meaning "naming only") and the pyramid.

**Tests.**
- `knowledge_contextualization/test_api.py` is no longer linked to `security/api.py` or `scheduler/api.py`.
- A test next to its module with the matching name is still linked.
- Nine equally near candidates give no link and an unknown.
- The pyramid says "run" only for tests linked by import or HTTP call.
- The tenant switch `tests.naming_convention` still turns name links off (`development/tests/test_tenantconfig.py:44-49`).

### C3. A breaking change to a public endpoint is always shown (S to M)

**Today (read).**
- `compute()` (`tia/severity.py:26-46`) checks "not cross-repository" first, so every same-repository finding is low (`SEV-LOCAL`)
  before breaking or critical is even considered.
- In `impact.py` an endpoint becomes a finding only when it belongs to another repository (lines 855-862).
- So a breaking change to an endpoint that no analysed repository calls is listed as a changed component but produces no finding.
  The headline (`report.py:228-232`) shows "need attention" only when material findings exist.

**Change.**
1. **A finding for the changed endpoint itself.** When the change is breaking and no consumer was found, the endpoint gets rule
   `SEV-BREAKING-NO-KNOWN-CONSUMER`, default **high**, material.
   - The reason says: "callers outside the analysed repositories (front-ends, partners, other teams) cannot be seen".
   - Endpoints declared internal in `tia-services.yaml` (new key `internal_paths:`) get medium.
2. **The headline counts breaking changes** even when nothing else is material, for example "1 breaking change to a public
   endpoint needs attention; 41 low".
3. **Configuration version.** `CONFIG_VERSION` moves from `sev-1` to `sev-2` (`tia/__init__.py:12`).

**Tests.**
- The KF case (`/security/report` to `/report/v2`, no consumer) gives one high finding, and the headline says it needs attention.
- An internal path gives medium.
- The existing `SEV-LOCAL` tests (`development/tests/test_units.py:43-51`) change only where the new rule applies.
- Tenant overrides (`apply_override`) still work.

### C4. No links between two copies of the same service (M)

**Today (read).**
- Rule R5 (`tia/resolve.py:118-130`) links a call to an endpoint by method and path when exactly one endpoint in another service
  matches.
- The caller's own service is left out of the candidates, unless the endpoint is in another tier (a different language family or
  top folder, `_other_tier`, lines 40-48).
- Uniqueness is counted over every repository in scope, so the answer changes with the scope.
- In the KF run, calls in one copy were linked to the other copy's identical endpoints: a TestClient call in a test helper
  (`test_api_real_e2e.py:69`) and `http://localhost:8002/query` (`run_wealth_portfolio_eval.py:155`). The result was
  `CONSUMES_API` both ways between KF-V2-3 and KF-V6-fixed.

**Change.**
1. **Own service first.** If the caller's own service, in the same tier, has the endpoint, it is a call to itself, and no
   `CONSUMES_API` edge is made. A front-end calling its own back-end (`_other_tier`) is still linked.
2. **Calls in test files** become test-to-endpoint links (`test-http-call`), never consumer links.
3. **Local URLs.** Base URLs on `localhost`, `127.0.0.1` or `0.0.0.0` are not resolved by path alone; they become an unknown,
   "local URL".
4. **Copies of one service (optional, needed once C6 splits copies into services).** When two services expose nearly the same
   endpoints (the same method and path for at least 80% of either), R5 never links them to each other. The report says "these two
   look like versions of the same service".

**Tests.**
- The two-copy layout gives no `CONSUMES_API` between the copies.
- A front-end calling its own back-end is still linked (`development/tests/test_frontend_backend.py:197-204`).
- `test_resolution_never_by_name_alone` (`test_acceptance.py:167`) and the R1/R2/R3/R5 acceptance test (`test_acceptance.py:32`)
  still pass.
- A localhost call becomes an unknown.

### C5. Count only real outbound service calls (M)

**Today (read).** Every call site except messaging counts as an outbound call (`resolve.py:78-80`), including "generated client"
sites. In the local KF-V6-fixed there are 374 call sites. 297 of them are client sites: python-docx (96), prometheus_client (49)
and the repository's own packages kbfabric_ingest (39), custom_ml (36) and scripts (22). Only 3 call sites have a URL path.

**Change.**
1. Own packages are never clients (C1, step 5).
2. A client package counts as a service client only when it is mapped in `tia-services.yaml` or the service map, or looks like a
   generated OpenAPI client (`ApiClient` / `Configuration` classes and `*Api` classes). Otherwise it is a library call and is not
   counted.
3. The coverage line (`report.py:301-305`, `tia/reportpage.py:418`) reads "outbound HTTP calls: X of Y identified; N library calls
   not counted".

**Tests.** In the KF layout, python-docx, prometheus_client and the own packages are not counted. A generated client mapped in
`tia-services.yaml` still resolves through R1.

### C6. Python projects in one repository become separate services (M)

**Today (read).**
- A repository is one service, unless two or more folders have their own `tia-services.yaml` or Spring configuration
  (`extract_python.py:1062-1084`). `pyproject.toml`, `setup.py` and source roots are not looked at.
- So two copies in one repository share one service. Their endpoints get the same ids (`<service>:<METHOD> <path>`, line 649), and
  `flag_duplicate_routes()` (lines 1436-1454) reports "declared by N handlers". The KF run has 28 of these unknowns.

**Change.**
- When a repository has two or more folders with `pyproject.toml`, `setup.py` or `setup.cfg`, each such folder is a service root.
- The service name comes from `[project] name`, else the folder name. `tia-services.yaml` still wins.
- New tenant setting `services.python_project_roots: auto | off`.

**Tests.** Two projects give two services and no duplicate-route unknowns; a single project is unchanged; `tia-services.yaml`
overrides.

### C7. Regression check on the KF code (M)

1. **Fixture.** Add one with the KF shape to `development/fixtures/`, and tests for C1 to C6 on it. It needs:
   - two copies of one service in subfolders, each with `pyproject.toml`;
   - tests that import the package;
   - a `test_api.py`;
   - a breaking route change;
   - a localhost call.
2. **Re-run the 8 Dec analysis** on the same six repositories and compare with `tia-kf-analyse-results.md`. Acceptance:
   - KF-V6-fixed has several hundred import-linked tests, and the changed functions listed in C1 have import-linked tests.
   - `knowledge_contextualization/test_api.py` is not listed for `/security/report`, `POST /jobs` or `POST /jobs/upload`.
   - The `/security/report` change is one high finding, and the headline says it needs attention.
   - There is no `CONSUMES_API` between KF-V2-3 and KF-V6-fixed.
   - The outbound line counts HTTP calls only.
3. **Real-repository suite.** Run `development/tests/test_real_repo_regressions.py` (Apache Fineract and the other repositories from
   the 4 Dec tests) before and after the change. Explain any change in their results in the change note.

| Item | Size |
|---|---|
| C1 source roots and imports | M to L |
| C2 name-only links | M |
| C3 breaking public endpoint | S to M |
| C4 no links between copies | M |
| C5 outbound calls | M |
| C6 Python projects as services | M |
| C7 regression check | M |
| **Part C** | **about 10 to 12 days** |

### Part C as built (10 Dec 2026)

**Changes:**

| Item | Built | Main files |
|---|---|---|
| C1 | An import matches a module when either name ends the other at a dot. Of several copies, the nearest to the test wins. New tests in a pull request use the same rule. | `tia/pymodules.py` (new), `tia/graph.py`, `tia/impact.py` |
| C2 | The name fallback links only the nearest module of that name, and nothing when more than 2 are equally near; those cases are reported as an unknown, `tests_not_linked_by_name`. A pull request's new test matched only by file name is now labelled `test-naming` (inferred), not `test-import-call`. The pyramid says "confirm first", not "run", for name-only tests. The report marks them "(by name)". | `tia/graph.py`, `tia/impact.py`, `tia/testpyramid.py`, `tia/report.py` |
| C3 | `SEV-BREAKING-NO-KNOWN-CONSUMER` (High) and `SEV-BREAKING-INTERNAL-NO-KNOWN-CONSUMER` (Medium, for `internal_paths:` in tia-services.yaml): a breaking change to the contract of an endpoint of the changed repository (route, parameters, bodies, errors) that no analysed repository calls is a finding. A data or code change that only reaches an endpoint through its handler is not. | `tia/severity.py`, `tia/impact.py`, `tia/__init__.py` (`sev-2`) |
| C4 | These are no longer consumer links: a call to the caller's own service, a call from test code, and a call to a local URL. | `tia/resolve.py`, `tia/graphstore.py` (`b4`) |
| C5 | Calls into the repository's own packages are not outbound calls. Client packages no service map names (libraries such as docx) are counted apart and listed. The coverage line says what was not counted and why. | `tia/resolve.py`, `tia/report.py`, `tia/reportpage.py` |

**Tests:**
- `development/tests/test_pr_result_correctness.py` (13 tests).
- Two assertions in `development/tests/test_java.py` updated for C3. In that landscape the shared DTO change also reaches
  `GET /api/orders` and `POST /api/orders`, which no analysed repository calls; each is now a High finding beside the
  consumers' Critical ones.

**The real KF code, in memory, old against new:**

| | Old | New |
|---|---|---|
| Tests linked by import and call | 0 | 701 |
| Tests linked by file name only | 3,033 | 100 |
| Tests of `pre_seed_spine` / `run_ingestion` / `extract_for_category` / `build_ie_user_content` | none / none / 13 by name / none | 2 / 2 / 2 / 3, all by import |
| `knowledge_contextualization/test_api.py` linked to | 7 `api.py` files, in ingestion and retriever | its own `api.py` |
| Calls counted as calls to other services | 374 | 45 |

Under the new code, these calls are no longer counted: 94 from test code and 70 into the repository's own packages. 165 calls
through unmapped client packages are listed apart: docx 91, prometheus_client 49, pyvis 12, ...

**C7 rebuilt locally.** The analysis of KF-V6-fixed (base `KF-V6-fixed.zip`, head `KF-V6-fixed-changed.zip`), with KF-2.5 beside it:

| | Old TIA (the same as the 8 Dec server run) | New TIA |
|---|---|---|
| Headline | 41 findings, 41 low, nothing needs attention | 42 findings, 1 needs attention (1 high, 41 low) |
| `GET /security/report` becoming `/report/v2` | a changed component only | a High finding (`SEV-BREAKING-NO-KNOWN-CONSUMER`) |
| Tests in the changed repository | 18, all linked by name | 42, all linked by import |
| Calls counted as calls to other services | 742 | 90 |

The new TIA no longer counts 188 calls from test code and 134 into the repository's own packages. 330 library calls are listed apart.

**Deviations from the plan text, completed 10 Dec:**
- **C1:** imports match modules by name endings, and the nearest copy wins. This replaces reading source roots and needs no
  file list. Relative imports and `from a.b import c` are recorded (extractor `py-12`). The Django resolver prefers the nearest
  copy too.
- **C5:** an unmapped client package counts as a service call only when its class is named like an API client (`...Api`,
  `ApiClient`, `...Client`). Libraries (`docx.Document`) are listed apart.
- **C6:** switched off per repository by `python_project_roots: false` in the root `tia-services.yaml`, not by a tenant setting,
  because extraction is cached per repository, not per tenant.
- **C4 step 4:** two services that share at least 80% of the smaller one's endpoints (3 or more) are never linked by path. The
  report names the pair.

---

## D. Order and milestones

Parts A and C can run at the same time with one developer each; Part B follows C on the TIA side.

| Week | KF developer (Part A) | TIA developer (Parts C and B) |
|---|---|---|
| 1 | A0, A1, A2, A3, A5, A7, A8 | B0.9 (allowed-values bug), C1 |
| 2 | A4, A6, local part of A9 | C2, C3, C4 |
| 3 | A9 rehearsal with the team on .17 | C5, C6, C7 (KF re-run) |
| 4 | | B1, B2, B4, B5 |
| 5 | | B3, B6a, B7 |
| 6 | | B8, B9, B10, B11; release of B and C together (E) |

**Dependencies.** C1 comes before C2 and C5. B2 comes before B3 and B5. B5 comes before B6, B8 and B9. B7 comes before B8. The
release (E) waits for all of B and C, unless you choose to ship C first (F, decision 8).

## E. One TIA release for B and C

- **Version keys:**
  - Already moved by Part C (10 Dec), with no re-scan needed: `GRAPH_BUILDER_VERSION` from `b3` to `b4`, and
    `CONFIG_VERSION` from `sev-1` to `sev-2`.
  - Still to move with Part B and C6, forcing one re-scan: `EXTRACTOR_VERSIONS` (`tia/__init__.py:9`), with `python` from
    `py-11` to `py-12` plus a new `openapi` key; and `GRAPH_SCHEMA_VERSION` from `gs-3` to `gs-4`.
- **The Code Scanner is released with the server.** Old scanner cards are rejected with "update the Code Scanner".
- **"Since last push" across the upgrade.** When the previous analysis was made with another extractor version, the report says
  "TIA was upgraded; comparison restarts with this analysis" instead of listing every difference as a change. Check and adjust
  `since_last_push()` (`tia/analysis_service.py:215`).
- **Customer note.**
  - The first scan after the upgrade reads every file again; give the time measured on the 56,000-file monorepo.
  - Service names may change in repositories that hold several Python projects (C6).

## F. Decisions needed from you or the team

| # | Decision | Recommendation |
|---|---|---|
| 1 | A2: is masking without the language model ever acceptable, and who may switch it on? | Never in production; for demos only, with the report showing it |
| 2 | A4: which folders may `POST /jobs` read, and is production remote Ray fed by copying or by shared storage? | `drop_zone` and `uploads` only; shared storage in production, copying for demos |
| 3 | A7: who changes the Neo4j password on .17? | Whoever runs .17, now |
| 4 | A8: keep `/security/report` or move to `/report/v2`? | Keep `/security/report` |
| 5 | C3: severity of a breaking change to an endpoint with no known consumer | High |
| 6 | C6: may service names change in repositories with several Python projects? | Yes, with the restart note (E) |
| 7 | B8 and B9: drift severity, and when an error counts as shared | Low; shared when on at least 60% of a service's endpoints |
| 8 | One TIA release for B and C, or C first? | One release (one forced re-scan). C first only if correct results are needed for a demo sooner |
| 9 | Add a pointer to this plan, and a "pull-request result correctness" section, to TODO-UPGRADE.md? | Yes |

## G. Risks and how they are handled

| Risk | Effect | Handling |
|---|---|---|
| Full re-scan after the TIA upgrade | The first scan of each repository takes as long as a baseline | One release for B and C; measured time in the customer note |
| Service names change (C6) | Ids change, so comparisons across the upgrade break | Restart note (E); tenant switch |
| Fewer name-linked tests (C2) | Repositories that rely on naming may lose some true links | Measure on the regression repositories; tenant switch; unknowns say what was not linked |
| Stricter R5 (C4) | Some inferred consumer links disappear | Same-tier rule only; acceptance tests; measure on the regression repositories |
| PII stops runs without the model (A2) | Ingestion refuses to run where the model is missing | Intended. The image fix installs the model, and the error says how |
| Copy size (A4) | Large uploads need several copy jobs or shared storage | Batching, a 2 GiB limit, shared storage recommended |
| Card limits (B4) | Long descriptions are cut | 2,000 characters; the full text stays in the specification |
| Old V6.2 checkpoints (A1) | Runs started on V6.2 must still resume | Compatibility step for version-1 files |

---

## Appendix A. Evidence and how to re-run it

| What | How |
|---|---|
| Resume corrupts pictures; V6 and V6-fixed crash when saving pictures | `C:\Users\DELL\AppData\Local\Temp\claude\s\044733700600\scratchpad\v62_checkpoint_roundtrip.py`, run with `C:\Users\DELL\kf_runtime\venv_ingest\Scripts\python.exe` and the KF-V6-fixed package folder as its argument (`models.py` is identical in V6.2) |
| An empty language model misses names, addresses and dates | `C:\Users\DELL\AppData\Local\Temp\claude\s\044733700600\scratchpad\v62_pii_blank.py`, same Python, with a scratch folder as its argument |
| Ray's 100 MiB upload limit | `C:\Users\DELL\kf_runtime\venv_ingest\Lib\site-packages\ray\dashboard\http_server_head.py`, line 201 |
| The full V6-fixed to V6.2 difference | `C:\Users\DELL\AppData\Local\Temp\claude\s\044733700600\scratchpad\v62\v62_vs_fixed.diff` |
| TIA link counts on the KF code (0 against 658 import links; 2,856 against 395 name links) | In-memory run of TIA's `extract_repo` and `build_graph` on the local KF-V6-fixed copy, with `python -B -I`; nothing written. Repeated as acceptance in C7 |
| TIA tests | `cd "Project TIA/development"`, then `python -m pytest -q`, after `pip install -e "production[api,dev]"`. The suite starts an embedded PostgreSQL by itself |

The scratchpad can be cleared by a reboot. Copy the two scripts into `KF-V6.2-fixed/tests/` as part of A1 and A2.

## Appendix B. Versions checked

Python 3.11.9, pydantic 2.10.4 (V6.2 pins the same), Ray 2.9.3 (pinned), presidio 2.2.355 (pinned), spaCy 3.8.14 on this laptop
and 3.8.11 in `ray_job_requirements.lock`, en_core_web_lg 3.8.0 (wheel referenced, not shipped).

## Appendix C. The 41 known failing tests (identical in V6, V6-fixed and expected in V6.2)

The list is identical in the original V6 and in V6-fixed, so none is caused by the V6-fixed changes. Their causes have not been
analysed one by one. Some are clear from the names and messages: `test_real_dev_*` need the team's development servers,
`test_upsert_*` need a live Weaviate, and the two path-security tests only expect different wording.

```
ERROR  tests/test_kg_esg_policy.py (4 tests)
ERROR  tests/test_kv_cache_integration.py
FAILED tests/evaluation/test_decision_benchmark.py::test_synthetic_ground_truth_cases_are_auditable_and_type_valid
FAILED tests/fabric_foundry/knowledge_contextualization/test_api_real_e2e.py (3 tests)
FAILED tests/fabric_foundry/knowledge_contextualization/test_contextualization_e2e.py::test_real_dev_postgres_customer_contextualization_e2e
FAILED tests/fabric_foundry/runtime/test_industry_extraction_policies.py::test_supported_industries_load_complete_policies_against_shared_model
FAILED tests/ingest/test_force_rewrite_scope.py (2 tests)
FAILED tests/ingest/test_shared_statistical_ambiguity_policy.py (3 tests)
FAILED tests/ontology_admission/integration/test_relationship_contract.py::test_production_ontology_compiles_expected_relationship_contract
FAILED tests/ontology_admission/unit/test_ontology_semantic_examples.py (2 tests)
FAILED tests/ontology_admission/unit/test_ontology_structure.py (2 tests)
FAILED tests/test_ingestion_observability.py::test_embedding_logging_records_dim_and_count_not_vectors
FAILED tests/test_kv_cache.py (7 tests)
FAILED tests/test_llm_io_run_logs.py::test_llm_run_logs_write_text_and_vision
FAILED tests/test_ontology_and_blockcategory.py (2 tests)
FAILED tests/test_parser_security.py (2 tests: expect the words "security violation"; the path is blocked)
FAILED tests/test_upsert_direct.py, test_upsert_minimal.py, test_upsert_quick.py, test_upsert_simple_verbose.py (1 each)
FAILED tests/test_xlsx_multisheet.py (3 tests)
```
