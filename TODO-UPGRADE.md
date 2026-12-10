# To do: upgrades

Agreed on 10 Dec 2026 after reviewing how pull requests are analysed and what TIA reads from OpenAPI documents.

**Status, 10 Dec 2026:** every item below is built. See `PLAN-KF-V6.2-AND-TIA-UPGRADES.md` (Parts B and C) and `docs/RELEASE-NOTE-2026-12-10.md`; tests are in `development/tests/test_openapi_upgrades.py` and `development/tests/test_pr_result_correctness.py`.

## OpenAPI documents (`tia/extract_openapi.py`, `tia/graphstructure.py`)

Today a specification yields endpoints, parameters and their rules, request and response schemas, the success status, security and example
bodies. The gaps below lose what Azure DevOps repositories usually keep under `docs/`.

- [x] Read every specification, whatever its name. Only `openapi*` / `swagger*` files are read, so `docs/payments-api.yaml` or
      `docs/api/v1.yaml` is skipped. Accept any `.yaml` / `.yml` / `.json` whose top level has an `openapi:` or `swagger:` key (the parser
      already checks this) and keep skipping `node_modules`.
- [x] Keep the operation's description: `summary`, `description`, `tags`, `deprecated`, `operationId`. New `doc` node per operation,
      `endpoint -DOCUMENTED_BY-> doc`, evidence `contract_confirmed` with file and line.
- [x] Keep error responses as contract, not only their examples. Every 4xx / 5xx response becomes `endpoint -RETURNS_ERROR-> error`
      (status, description, schema) with the error schema's fields as `field` nodes. Today only the first 2xx response is the contract.
- [x] Treat a removed error status or a changed error schema as a contract change (breaking for consumers that handle it).
- [x] Follow `$ref` to another file of the same repository (relative paths only, never the network; bounded depth and size). Today it is
      reported and not followed.
- [x] Merge instead of discard when the code declares the same endpoint. The code still wins on structure; the specification adds its
      description and error responses to the code's endpoint.
- [x] Specification drift finding: a field, parameter, status or error that the specification and the code disagree on.
- [x] Tester pack: one negative test case per documented error ("duplicate payment -> 409").
- [x] Ask TIA and the report show the operation's summary next to `METHOD /path`.
- [x] Rule: description text is shown, never used to match or link anything.

## Pull-request analysis (confirmed, no change needed)

Recorded so the design is not reopened without a reason.

- Reading is diff-only: file cards are keyed by git blob id, so a pull request parses only the files whose blob is new. Only the first
  (baseline) scan of a repository reads every file.
- The head's repository extract is main's file cards with the changed files' cards replacing theirs by path (deleted dropped, added
  added), then the cross-file passes re-run (router prefixes, schema references, `@ControllerAdvice`, constants, configuration). That is
  how an unchanged `routes.py` sees a schema changed in `schemas.py`.
- Base and head are compared as whole extracts (facts, not code): cheap, and it catches impact in files the pull request did not touch.
- Commit cards are keyed by commit id, never by branch name. Each pull request has a record (branch, target branch, state, head commit,
  latest and previous analysis); every push is a new analysis and "since last push" compares it with the previous one. Nothing is
  appended onto an old report, and main is never edited by a pull request.

## Pull-request result correctness (built 10 Dec 2026)

Found when TIA analysed the KF code on 8 Dec; built with the items above.

- [x] Python modules are matched to imports from their source root; of several copies of a package, the nearest one wins.
- [x] A test linked only by its file name is marked, capped, and never counts as "run" in the pyramid.
- [x] A breaking change to an endpoint no analysed repository calls is a High finding (`SEV-BREAKING-NO-KNOWN-CONSUMER`).
- [x] Calls to the caller's own service, from test code or to a local URL are not consumer links; two versions of one service
      are never linked by path.
- [x] Calls into the repository's own packages and library calls are not counted as calls to other services.
- [x] Several Python projects in one repository are separate services (`python_project_roots: false` keeps one).

## Maybe later

- [ ] Limit the base / head comparison to facts from the changed files plus whatever refers to them. Only if a large repository shows a
      measurable cost; the full comparison is what catches impact in untouched files.
