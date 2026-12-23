# Submission contents

| Item | Location | Status |
|---|---|---|
| Source code | `server/`, `web/`, `shared/` | Included |
| Automated tests | `tests/`, `scripts/e2e.py` | Included |
| Setup and run instructions | `README.md` | Included |
| Architecture note | `ARCHITECTURE.md` | Included |
| AI workflow note | `AI_WORKFLOW.md` | Submitter's section pending |
| Sample import files | `samples/` | Included |
| Screenshots | `docs/screenshots/` | Included |
| Deployment config | `Dockerfile`, `render.yaml` | Included; render.yaml is deployed, Dockerfile untested |
| Live product URL | https://ajaia-docs-t08r.onrender.com | Live |
| Walkthrough video URL | `walkthrough-video-url.txt` | **Pending** |

Test accounts: Alice, Bob and Carol (`@example.com`), no password.

## Status

**Working (checked locally):** create, rename, edit, format, autosave, reopen,
delete; `.txt`/`.md`/`.docx` import; view/edit sharing and revocation; conflict
detection; persistence across restarts with a local database.

**Incomplete:** walkthrough video. No real-time co-editing
and demo-only sign-in, both by choice.

**Next 2-4 hours:** real sign-in, version history, refresh on remote changes,
Markdown export (see `ARCHITECTURE.md`).
