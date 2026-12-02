# To do

## Code ingest / auto-scan gaps

- [ ] No push-event handler — a push to main without a PR does not sync or rescan by itself.
- [ ] No scheduled auto-scan of every repo — sync/rescan are manual (`POST …/repositories/{name}/sync`, `POST …/graph/rescan`) or happen as part of a PR job.
- [ ] Unregistered repos: webhook is accepted but ignored (`repository not registered`).

## Chat

- [ ] Chat is single-intent only — does not handle multi-intent questions in one turn.
- [ ] Chat needs continuation context — follow-up questions should carry context from the prior question and its response.
