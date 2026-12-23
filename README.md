# Ajaia Docs

A lightweight collaborative document editor: rich-text editing with autosave,
file import, and per-document sharing.

**Live URL:** https://ajaia-docs-t08r.onrender.com (first load can take about a minute)

## Run locally

Requires Node.js 20.19+ (built and tested on 22). No database or accounts to set up.

```bash
npm install
npm run dev          # http://localhost:5173
```

Production mode:

```bash
npm run build
SESSION_SECRET=any-long-random-string npm start   # http://localhost:3000
```

Or with Docker: `docker build -t ajaia-docs . && docker run -p 3000:3000 -e SESSION_SECRET=change-me ajaia-docs`
(the Dockerfile has not been built or run yet).

Checks:

```bash
npm test             # API, access-control, persistence and import tests
npm run typecheck
```

`scripts/e2e.py` is an optional Playwright browser test (instructions at the top of the file).

## Test accounts

No passwords: pick an account on the sign-in screen.

| Name | Email |
|---|---|
| Alice Chen | alice@example.com |
| Bob Martinez | bob@example.com |
| Carol Okafor | carol@example.com |

This is mocked identity, so anyone with the URL can act as any of these users.
Do not put real data in it.

## Try the sharing flow (about 2 minutes)

1. Sign in as Alice, create a document, add a heading and a list.
2. **Share** it with `bob@example.com` (can edit) and `carol@example.com` (can view).
3. In a **private window**, sign in as Bob. It appears under **Shared with me**.
   (Windows of the same browser profile share one session.)
4. Keep both windows on the document. Edit as Bob, then edit as Alice without
   reloading: Alice is told Bob saved a newer version and nothing is overwritten.
5. Sign in as Carol to see the read-only view.

## Features

- Create, rename, delete, reopen documents
- Bold, italic, underline, headings 1-3, bulleted and numbered lists, undo/redo
- Autosave with visible status
- **Import `.txt`, `.md` or `.docx` (max 1 MB)** as a new document. Other types are
  rejected. Images are not imported and tables are flattened, with a notice.
  Samples are in `samples/`.
- Sharing with **view** or **edit** access; owners can change or revoke it
- Separate "My documents" and "Shared with me" lists

## Configuration

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `3000` | |
| `SESSION_SECRET` | random in development | Required in production |
| `DATABASE_URL` | `file:./data/app.db` | Any libSQL URL, e.g. Turso |
| `DATABASE_AUTH_TOKEN` | none | For hosted libSQL |

Variables are read from the environment; `.env` files are not loaded automatically.

## Deploy (Render + Turso)

Render's free web services lose local files whenever they restart, redeploy or
spin down (after 15 idle minutes), so a local SQLite file is not enough there.
Use a hosted libSQL database; Turso has a free plan.

1. Create a Turso database; copy its URL (`libsql://...`) and an auth token.
2. Push this folder to a GitHub repository.
3. In Render: **New > Blueprint**, choose the repository (`render.yaml` is included).
4. Enter `DATABASE_URL` and `DATABASE_AUTH_TOKEN` when asked.
5. Open the URL, run the sharing flow above, and paste the URL at the top of this file.

A free instance takes about a minute to wake after being idle. Tables and seed
users are created on first start. The live deployment uses Render and Turso.

## Known limitations

- No real-time co-editing. Conflicting saves are detected, not merged.
- An open document does not refresh when someone else edits it; reload to see changes.
- Closing the tab within a second of typing shows the browser's "unsaved changes" prompt.
- Demo authentication; no rate limiting or per-user storage quota.
- No schema migrations beyond creating missing tables.

See `ARCHITECTURE.md` for reasoning and next steps.
