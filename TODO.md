# To do

Items below were built on 2 Dec 2026 under `development/docs/plans/CONSUMER-VALUE-PLAN.md` (section in brackets).

## Code ingest / auto-scan gaps

- [x] No push-event handler — a push to main without a PR does not sync or rescan by itself. **Done (C.1):** GitHub, GitLab, Bitbucket and
      Azure DevOps push events to a registered repository's tracked branch queue a `repo_sync` job (60 s debounce, newest wins).
- [x] No scheduled auto-scan of every repo — sync/rescan are manual (`POST …/repositories/{name}/sync`, `POST …/graph/rescan`) or happen as part of a PR job.
      **Done (C.2):** a daily sweep per organisation (`scan.schedule_minutes`) syncs only repositories whose branch moved; sync and rescan
      can also be queued (`?async=true`).
- [x] Unregistered repos: webhook is accepted but ignored (`repository not registered`). **Done (C.3):** they are listed under "Seen but
      not registered" (`GET /api/v1/repositories/discovered`) and registered or ignored in one click.

## Chat

- [x] Chat is single-intent only — does not handle multi-intent questions in one turn. **Done (A.5):** "who uses X and what does Y depend
      on?" is answered as two questions.
- [x] Chat needs continuation context — follow-up questions should carry context from the prior question and its response. **Done
      (A.2-A.4):** server-side conversations; "show me the rest", "the second one", "same for X" and, after a change, "which tests should I
      rerun?" work; every list can be paged or exported as CSV.

## Still open

- [ ] Run Ask TIA's language-model planner (A.9) against a real tool-calling gateway (tested only with a fake gateway).
- [ ] Run the business paths (B.2) against a real Knowledge Fabric 2.5 instance (tested on a simulated section).
- [ ] Decide whether `KF-TEST/` and `lane3-extract/` belong in `production/` (decision D5 of the plan).
