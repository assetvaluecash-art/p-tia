# TIA on real repositories: test report (2026-12-04)

TIA was run on 5 public GitHub repositories it had never seen, and each result was checked against git and the code itself.
The answers were computed independently: changed functions with tree-sitter, endpoints by reading the annotations, tests and
locations by opening the files. Scripts and raw results: `development/tools/realrepos/`.

| Repository | Language / framework | Why chosen |
|---|---|---|
| spring-projects/spring-petclinic | Java, Spring MVC, JPA | P0 language (AC-023) |
| spring-petclinic/spring-petclinic-microservices | Java, 8 Spring services in one repository, Feign / RestClient | services calling each other |
| fastapi/full-stack-fastapi-template | Python, FastAPI, SQLModel, Alembic + a TypeScript front end | P0 language |
| expressjs/express | JavaScript | outside P0: structure-only languages |
| psf/requests | Python library (no endpoints) | many callers, no API |

What was run:
- Registration by GitHub URL.
- 25 real commits: 20 code changes and 5 documentation-only changes.
- One open GitHub pull request (spring-petclinic #2759).
- The same 25 commits on a second TIA that read the code directly, for comparison.
- The web UI.

## 0. After the fixes (same day, same 25 commits and PR)

Every problem in section 3 is fixed, the limitations included. Each fix has a regression test
(`development/tests/test_real_repo_regressions.py`, 19 tests). The whole check was then run again on fresh installations.

| | Before | After |
|---|---|---|
| Findings in an unrelated repository (3.7) | on every `/owners` change | **none** |
| requests 2144213c30, an annotation change (3.3) | 99 findings | **0** |
| FastAPI 08dd87d0f2, a comment removed (3.1, 3.3) | 4 invented breaking API changes, 5 findings | **0** |
| express 8c2fcfcb7d, JSDoc typos (3.3) | 2 findings | **0** |
| express 89f198c6a5, `req.socket` over `req.connection` (3.9) | file-level, 0 findings | **`protocol` and `host` modified** |
| spring-petclinic PR #2759, `@ModelAttribute` (3.2) | 0 entry points, "no existing tests" | **4 entry points, 8 API checks to run with their tests; the PR's 3 new tests marked "added by this change"** |
| spring-petclinic 1a87d2987d, `@InitBinder` methods changed | 0 findings | **13 handlers affected**, which is correct: Spring runs those methods before every request |
| microservices a3f9d06d36, `@Valid` added to customers-service `POST /owners/{id}/pets` | 0 findings (all 8 services were "api-gateway") | **genai-service's call found** (fully resolved, source-confirmed) |
| Tests or locations named that do not exist at the new revision (3.5) | 1 test, 3 locations | **0** |
| Unparsed files (3.6) | 1 (Python 3.14 syntax) | **0** |
| Status | 22 `partial`, 3 `complete_with_gaps` | **24 `complete_with_gaps`, 1 `partial`** (a genuine traversal depth limit, AC-012) |
| Cards equal code | 24 / 25 (Windows long path, 3.8) | **25 / 25** |
| Reproducible (AC-015), exact revisions (AC-001) | 25 / 25 | **25 / 25** |
| No stored code | 0 of 300 sampled lines | **0 of 300** |
| Analysis time (median / P95 / max) | 15.6 s / 17.7 s / 18.6 s | 19.4 s / 22.2 s / 40.6 s (the 40.6 s run included downloading two commits) |

Also changed during the fixes:
- **Tests are no longer counted towards the 200-result limit.** In requests b294b08fe3, 234 tests linked by naming filled the limit and marked the analysis partial. Tests are leaves, so they now have their own limit.
- **Each entry point lists its own tests,** not every test reached through shared code.
- **A changed constant, field or class gets a unit check** in the test pyramid.
- **The report page shows these changes with their effect.**

How each problem was fixed:
- **3.1** Endpoints and schemas are paired per handler. A path declared twice is never compared as one endpoint; it is listed under "routes not resolved" instead. FastAPI `include_router(prefix=)` and Flask `register_blueprint(url_prefix=)` prefixes are applied across files.
- **3.2** These are now linked to every handler they run for:
  - Spring `@ModelAttribute`, `@InitBinder` and `@ExceptionHandler` methods, and `@ControllerAdvice` methods within their `basePackages`;
  - FastAPI `Depends`, `Annotated` dependency aliases and `APIRouter(dependencies=)`.
- **3.3** An edit outside functions is classified from the file's shape (names and hashes, no code):
  - comments, formatting, docstrings, imports and plain annotations change nothing;
  - a module constant reaches only the functions that read it;
  - a class field reaches only the methods that read it;
  - a class declaration reaches its methods and subclasses.
  JavaScript functions are read in the Express style too: assigned, passed by name, or registered under a name.
- **3.4** A call counts as HTTP only if it has a URL-like argument, or uses a receiver that is not an ORM session. Relative imports, the standard library and the repository's own package are not "generated clients".
- **3.5** What the change deletes is dropped from the impact, and tests the change adds are listed.
- **3.6** Python 3.12–3.14 syntax is read. A parse failure elsewhere makes an analysis `partial` only when the change reaches something another repository could use; otherwise it is listed under "parse failures elsewhere".
- **3.7** Each sub-folder with its own `spring.application.name` or `tia-services.yaml` is its own service.
- **3.8** Every git call passes `core.longpaths`.
- **3.9** Routes in `test/` folders are tests. Coverage says `files_analysed`. The Scan column shows the scan of the current commit and names its trigger in words. A file-level-only change says its impact is *unknown*, not none.

Still a limitation:
- Services of one monorepo share the repository's database identity (ADMIN-GUIDE section 18i).
- Python syntax that cannot be rewritten line by line (some 3.12 f-string forms) still fails a file, and the report says so.

## 1. Requirements met (first run)

| Requirement | Result |
|---|---|
| Fetching from a real host (plan S1) | All 5 registered by `https://github.com/...` URL. **50 scans; 47 complete, 3 complete with gaps (they finished, with gaps listed)**; median 3.2 s, longest 6.1 s. |
| No stored code ("zero means zero") | 300 real code lines sampled from the 5 repositories: **none** found in any of the 2,876 database rows (44 tables) or any data file. No code was left behind (`stored-code` and `workspace_leftovers` empty, the scan folder is empty). |
| Cards equal code | **24 of 25 reports identical** to the code-based ones. The one difference is a Windows long-path failure on the code side, and there the cards were the correct ones (see 3.8). |
| AC-001 exact revisions | 25/25 |
| AC-015 reproducible | 25/25 reproduce identically |
| FR-012 changed functions (production code) | Every function TIA reported as changed was really changed, and TIA reported every production function that changed in Java and Python. The only functions it left out are test methods: changed test code is not reported as a changed component. |
| AC-023 Spring endpoints with locations | spring-petclinic 17/17, microservices 16/16 (class-level `@RequestMapping` prefixes applied, lines correct) |
| Python endpoints | FastAPI template 23/23 |
| AC-017 no invented entities | requests (a library): 0 endpoints, correctly |
| AC-006 tests | Every test TIA named exists and contains that name. The one exception: a test file deleted by the same change (3.5) |
| AC-018 resolution transparency | Every call site TIA could not resolve is listed with file, line and a reason, and the rate is reported. Some of the listed calls are not real HTTP calls (3.4) |
| AC-019 inference labelling | The inferred finding is labelled `inferred`, names its rule and is capped at Medium |
| AC-009 failed parser | The one file TIA could not read is reported, never hidden (but see 3.6 on its effect) |
| Performance (P95 ≤ 2 min per PR) | Analysis median 15.6 s, P95 17.7 s, max 18.6 s; registration 7 to 9 s per repository |
| Real GitHub PR | PR #2759 fetched, analysed and recorded. Its eight scan stages, the pyramid, the three exports and the UI all work |
| Web UI on real data | Repositories, Scan column, Pull requests list and detail, level tabs, keyboard, exports, Administration › Scans ("No repository code is kept", 82 rows): no console errors |

## 2. Database size (plan S2, small landscape)

After 52 commits were analysed, the database was **36 MB**:

| Table | Size | Rows | Size per row |
|---|---|---|---|
| graph_versions | 17 MB | 52 | about 330 KB per analysed commit |
| file_extracts (file cards) | 3.6 MB | 2,324 | about 1.6 KB |
| extractions | 2.9 MB | 52 | |
| commit_cards | 1.2 MB | 52 | about 22 KB |

Graph versions are the part to watch at 500 repositories, not the cards.

## 3. Problems found (by importance)

### 3.1 Invented breaking API changes when two endpoints share a path (bug)
- **Seen in:** FastAPI template, commit 08dd87d0f2 "Remove unnecessary comment". It removes one comment line in `db.py`.
- **What TIA reported:** 4 *breaking* API changes ("authorisation none -> superuser" on `GET /`, `POST /`, `DELETE /{id}`, and "required parameter `user_in` added") plus 5 findings.
- **Cause 1:** [contracts.py](../../../tia/contracts.py) `diff_contracts` builds `head_by_key = {(method, path): endpoint}`, which keeps only the last endpoint per key. Each base endpoint is then compared with a different router's endpoint.
- **Cause 2:** In that version of the template, router prefixes come from `include_router(users.router, prefix="/users")`. TIA does not apply them, so `items` `GET /` and `users` `GET /` get the same key.
- **Fix:**
  - Compare endpoints by (handler, method, path), or detect duplicate keys and report them as an unknown.
  - Apply `include_router(prefix=...)` (and Flask blueprint prefixes).

### 3.2 Methods Spring calls implicitly are not linked to endpoints (false negative)
- **Seen in:** spring-petclinic PR #2759. It changes `PetController.findOwner` / `findPet`, which are `@ModelAttribute` methods. Spring runs them before **every** handler in the controller, so all four `/owners/{ownerId}/pets/...` endpoints change behaviour (an error page becomes 404).
- **What TIA reported:**
  - 0 entry points, 0 findings, 0 API tests.
  - "Existing tests: none, write" for both methods, although `PetControllerTests` tests those endpoints and the PR adds 30 lines of tests there.
- **Fix:** link `@ModelAttribute`, `@InitBinder` and `@ExceptionHandler` methods to every handler of their controller, and `@ControllerAdvice` methods to every handler.

### 3.3 Any edit that is not inside a function becomes a "file-level change" and floods the report (noise)
- **What happens:** [impact.py](../../../tia/impact.py) counts a file as covered only when one of its functions changed. Any other edit marks **every function in the file**, and all their callers, as impacted:
  - a comment
  - a whitespace change
  - a type annotation on a class attribute
- **Seen in:**
  - requests 2144213c30: `reason: str | None` → `reason: str` gave **99 findings** of unknown severity.
  - FastAPI 08dd87d0f2: a comment inside `init_db` gave 5 findings.
  - express 8c2fcfcb7d: JSDoc typo fixes gave 2 findings.
- **Fix:**
  - Treat a file that parsed and whose functions are all unchanged as "no functional change". Comments and whitespace change nothing.
  - Report a changed class attribute or annotation as a change to that class, not to the whole file.

### 3.4 Database calls counted as outbound HTTP calls (noise, lowers the reported resolution rate)
- **FastAPI:** `session.get(Item, id)` (SQLModel) is listed as an unresolved HTTP call (9 call sites, "URL expression not statically resolvable: Item").
- **requests:** calls between the library's own modules are listed too (37 call sites).
- **Effect:** the reported resolution rate is 5.7% (3 of 53), while the real HTTP calls resolve much better.
- **Fix:** treat a call as HTTP only when the receiver is a known HTTP client (`requests`, `httpx`, `aiohttp`, `RestTemplate`, `WebClient`, `RestClient`, Feign), not any `.get(`.

### 3.5 Callers and tests deleted by the change are still reported (bug)
- **Seen in:** FastAPI f8dd304eeb. It deletes `tests_pre_start.py` and `test_backend_pre_start.py`.
- **What TIA reported:** `main` in `tests_pre_start.py` as an impacted caller, and recommended running `test_init_successful_connection`. Both no longer exist at the proposed revision.
- **Fix:** take impacted callers and recommended tests from the proposed revision. A caller deleted by the change is not impacted.

### 3.6 One unreadable file anywhere marks every analysis `partial` (noise)
- **What happened:** one FastAPI file uses Python 3.14 syntax (`except A, B:` without brackets). TIA's Python reader runs on Python 3.11 and cannot parse it.
- **Effect:** after that, **every** analysis in the landscape was `partial`, including all Java ones that have nothing to do with it ([impact.py](../../../tia/impact.py), `parse_failures` in the status rule).
- **Why it matters:** in a landscape of 500 repositories, `partial` would almost never mean anything.
- **Fix:**
  - Count only parse failures in repositories the analysis reached.
  - Run TIA on Python 3.14, or read Python with tree-sitter when `ast` fails.

### 3.7 One service per repository: monorepos are mislabelled (limitation, not documented)
- **What happens:** TIA names a repository's service from one `tia-services.yaml` or one `spring.application.name`. In spring-petclinic-microservices, all 8 services are labelled `api-gateway`.
- **Effect:**
  - genai-service's call to customers-service's `/owners` looks like a call to itself.
  - TIA then matches the only other `/owners` it knows, in the **unrelated** spring-petclinic repository, as an inferred "unique path match". That false finding appears on every change touching `/owners`.
- **Fix:** one service per folder that has its own `spring.application.name` (or `tia-services.yaml`); document the limitation until then.

### 3.8 Code reader fails on long paths on Windows (minor, affects local paths only)
- **Cause:** [gitutil.py](../../../tia/gitutil.py) `read_file` runs `git show rev:path` without `core.longpaths`. It fails ("Filename too long") for this path in the microservices repository, which is 200+ characters.
- **Effect:** this was the only difference between cards and code; the card side was right.
- **Fix:** pass `-c core.longpaths=true` to git.

### 3.9 Smaller points
- **Express (JavaScript):**
  - Only file-level analysis, and TIA says so ("Symbol-level comparison unavailable").
  - A real change (`req.protocol` now reads `socket` instead of `connection`) gave 0 findings and the standard "No downstream impact identified … not proof" message. That wording is easy to misread when nothing could be compared.
- **Express test routes:** 148 of its 200 inventory "endpoints" are routes declared in `test/` files. Java leaves `src/test` out; JavaScript `test/` folders should be left out too. `test/req.protocol.js` was also counted as a changed product file.
- **Coverage label:** coverage says `python_files_analysed` for Java and JavaScript repositories too.
- **Scan column:** in section 1 it shows the latest scan (often a `merge_base` scan of an older commit), not the repository's current commit. It looks as if the repository is at that older commit.

## 4. Not covered by this run
- **Other hosts:** GitLab, Bitbucket and Azure DevOps fetching (only GitHub was used).
- **Large repositories and 500-repository scale:** not measured.
- **PR follow-ups:** a second push to a PR (`since_last_push`) and the PR comment being posted. The PRs are not ours to push to or comment on.
- **The Code Scanner CLI:** not used against these repositories.
