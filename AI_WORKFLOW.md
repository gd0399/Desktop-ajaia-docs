# AI workflow note

## Tools used

Claude Code (Claude Sonnet 5.6), given the assignment brief as its only prompt.
Claude chose the scope and stack, wrote the code, tests and these documents, and
ran the checks below.

## Where AI sped things up

Scaffolding the API and UI, the access-control tests, the two-user browser test,
sample import files and first drafts of the documentation.

## What was changed or rejected during the build

Design options Claude considered and rejected:
- Last-write-wins saving, which would let one collaborator erase another's edits.
- Storing HTML and sanitizing it, in favor of schema-validated JSON.
- A SQLite file on free hosting, after checking that such disks are wiped.

Fixed after inspection: list items were spaced too loosely (found in screenshots).
One browser rerun failed because an earlier test server was still running; that
was a test-setup fault, not an application bug.

## How correctness and quality were verified

- 7 automated API tests (permissions, forged session, reopen persistence, stale
  writes, invalid content, import edge cases) and a type check.
- A Playwright run against the production build with three users: formatting
  survives reload, opening a document does not re-save it, view-only access,
  conflict and save-as-copy, leaving right after typing, revocation during
  editing, all three import types, delete, and a narrow mobile width.
- Screenshots reviewed by the AI.
- A clean install, build and start in a separate directory.

Live site: Claude checked create, save and sharing; I confirmed data survives a restart. Not verified: the Docker build and
browsers other than Chromium.

## Candidate's own review

_To be completed by the submitter: what you reviewed, tested, changed or would
reject, in your own words._
