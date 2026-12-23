# Architecture note

## Shape

```
React + TipTap  --JSON/REST-->  Express 5  -->  libSQL (SQLite file or Turso)
        \___ shared/extensions.ts: one editor schema ___/
```

One TypeScript codebase and one process: the server serves both the API and the
built web app, so there is a single thing to deploy and no CORS.

## What I prioritized

**1. Never losing work.** A shared editor that silently overwrites a colleague is
worse than one without sharing. Each document has a version; a save states the
version it started from and the update is applied only if that still matches.
A stale save gets `409`, the text stays on screen, and the user can keep it as a
copy or load the latest. Autosave is debounced, sends one request at a time,
flushes on navigation and retries server or network errors.

**2. Access rules enforced on the server.** All document reads go through one
query that includes only owned or shared documents. Outsiders get `404`, not
`403`. Viewers cannot write; only owners share or delete. The read-only UI is a
convenience, not the control.

**3. Content as validated structure.** Documents are stored as editor JSON, not
HTML. The server checks every save against the same schema the browser uses and
rejects unknown nodes and unsafe link protocols. No stored HTML is ever injected
into the page. Imports are converted to HTML and then parsed into that schema,
which drops anything it does not allow.

## Choices and tradeoffs

| Choice | Why | Cost |
|---|---|---|
| TipTap/ProseMirror | Mature editing, structured output, path to Yjs collaboration | About 200 KB gzipped bundle |
| libSQL | Zero setup locally, hosted persistence by changing one variable | Not the choice for heavy concurrent writes |
| Versioned saves, not CRDT | Small, testable, safe | Users resolve conflicts by hand |
| Seeded accounts | Time goes into authorization, not sign-up | Not real security |
| Import creates a new document | Predictable, cannot damage a draft | No insert-into-existing |

## Deliberately left out

Real-time presence, comments, version history, export, attachments, images,
tables, sign-up and password reset.

## With another 2-4 hours

1. Real sign-in (OAuth or magic link), replacing only `server/auth.ts`.
2. Version history with restore; it also softens conflict handling.
3. Refresh open documents when a newer version exists.
4. Markdown export.
5. Run the browser test in CI.

Real-time co-editing with Yjs would follow, as its own piece of work.
