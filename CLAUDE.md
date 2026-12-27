## Agent skills

### Issue tracker

Issues live in GitHub Issues (AlexandrSybirko/inventory-api), via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Ticket workflow

- After a ticket is implemented, it waits for the user's review. Do not mark it done on your own.
- Mark a ticket done only when the user says the review has passed.
- Then, in this order:
  1. Commit all uncommitted changes of the ticket.
  2. **Markdown ticket** (local file): set its status to `done`, commit that change, and push the commits.
  3. **GitHub Issues ticket**: push the commits first, then close the issue.
- Write commit messages in English, in Conventional Commits format (e.g. `feat(01-register): add registration endpoint`).
- In commits for a Markdown ticket, reference its number and name (e.g. `01-register`). For a GitHub Issues ticket, reference the issue number (e.g. `#12`).
