# Running the ingestion API and Ray on different machines

KF-V6.2-fixed, 10 Dec 2026. Use this when the ingestion API runs on one machine (for example a
Mac) and the Ray cluster on another (for example .17), and the two do **not** share the
project folder.

If both mount the same project folder at the same path (the usual Docker set-up), none of this
is needed: leave `KBFABRIC_RAY_SHARED_STORAGE` unset.

## How it works

1. **The API decides whether the Ray worker can see its files.**
   `KBFABRIC_RAY_SHARED_STORAGE=auto` (the default) treats storage as shared when the worker
   root exists as a folder on the API machine; `true` and `false` force the answer.
2. **When storage is shared,** the API writes a random id into `<project>/.kf_root_id` and
   passes it to every job. A worker that does not see the same id stops before parsing,
   with a message telling you to set `KBFABRIC_RAY_SHARED_STORAGE=false`. Never copy
   `.kf_root_id` between machines or into an image: that would defeat the check. It is in
   `.gitignore` and `.dockerignore`.
3. **When storage is not shared,** the API copies the inputs to the Ray machine before submitting
   the job:
   - `POST /jobs` copies into a new folder `<worker root>/uploads/mirror_<job id>`, never to
     the path the client named;
   - `POST /jobs/upload` copies into `<worker root>/uploads/temp/job_<job id>`;
   - nothing on the Ray machine is overwritten or deleted, and a target that already has
     files is refused;
   - files go in batches of at most 90 MiB, because Ray's job-submission server refuses
     uploads over 100 MiB. A single file over 99 MiB, or more than 2 GiB in total, is
     refused with HTTP 413: use shared storage for those.
4. **Before parsing, the worker checks the files** against the size and SHA-256 recorded at
   submission. Any difference fails the run ("incomplete copy to this worker, or files
   changed since").
5. **After a successful run,** the worker deletes `uploads/mirror_<job id>`. A failed run
   keeps it, so that the run can be resumed, for `KBFABRIC_MIRROR_RETENTION_HOURS` (default
   72). The next copy after that removes it, and any unfinished `.partial-*` copy of that age.

## Settings

| Setting | Where | Meaning |
|---|---|---|
| `V3_RAY_WORKER_DIR` | API | The project folder as the Ray worker sees it, for example `/srv/kf` |
| `KBFABRIC_RAY_SHARED_STORAGE` | API | `auto` (default), `true` or `false` |
| `KBF_WORKER_ENV_FILE` | API | The workers' settings file, as the worker sees it. Default: `<worker root>/worker.env` when storage is not shared |
| `KBFABRIC_INPUT_ROOTS` | API | Extra folders `POST /jobs` may read, separated by `:` (`;` on Windows). `drop_zone` and `uploads` are always allowed |
| `KBFABRIC_MIRROR_MAX_BYTES` | API | Largest total copy in bytes (default 2 GiB) |
| `KBFABRIC_MIRROR_TIMEOUT_SEC` | API | Time allowed per copy job (default 180 s) |
| `KBFABRIC_MIRROR_RETENTION_HOURS` | API | How long a failed run's copy is kept on the Ray machine (default 72) |
| `PII_ALLOW_PATTERN_ONLY` | API, forwarded to workers | Leave `false`. `true` lets a run start without the spaCy English model, and then names, addresses and written dates are **not** masked |

## Set up the Ray machine

1. **Put the project code at the worker root** (for example `/srv/kf`), with the job Python:
   either `.venv_ray` there, or the `Dockerfile.ray-ingest` image.
2. **Install the spaCy English model** in that Python. The image does it at build time; it
   uses `pip_deps/en_core_web_lg-3.8.0-py3-none-any.whl` when present, otherwise the
   `SPACY_MODEL_WHEEL` build argument. Without the model, PII masking refuses to start.
3. **Create the workers' settings file** `<worker root>/worker.env` from `ingestion/env.example`,
   with the Ray machine's own store addresses, and `chmod 600` it. Do not send it through the
   upload copy: Ray keeps uploaded packages on disk in its session folder.
4. **The API checks that file exists** in the first copy job, so a missing file fails the
   submission with HTTP 503 instead of failing every job at start.

## Known limits

- **One node.** The copy goes to the node that runs the job driver: Ray job drivers run on the
  head node, and parsing happens in the driver. If drivers are ever placed on other nodes, use
  shared storage.
- **Passwords are visible in Ray's job records.** The API still passes some passwords to workers
  in the job's `runtime_env.env_vars` (`NEO4J_PASSWORD`, `POSTGRES_PASSWORD`,
  `MODEL_ROUTER_AUTH_TOKEN`). Ray keeps each job's `runtime_env` in its job record, which the
  dashboard and the job API return. Kept as it is by decision (10 Dec 2026).

## Rehearsal before first use

Run these on the real API and Ray machines, with an LLM available:

1. **Resume keeps pictures.** Upload a small document with pictures, let the copy and run start,
   stop the job mid-run, resume it. The pictures' SHA-256 in the resumed run must be unchanged.
2. **Large upload.** Upload about 300 MB: expect several copy jobs, then the run.
3. **Folder rules.** Submit `POST /jobs` with a folder outside the allowed roots: expect 400.
4. **Missing settings file.** Rename `worker.env` on the Ray machine and submit: expect 503
   "worker settings file missing".
5. **No language model.** Remove the spaCy model with `PII_ALLOW_PATTERN_ONLY=false`: the run is
   refused. With `true`: the run proceeds and the IE audit report shows "Pattern-only PII masking".
6. **Model name check.** Configure `OLLAMA_TEXT_MODEL=llama3.1` while Ollama lists
   `llama3.1:latest`: the pre-flight check passes.
