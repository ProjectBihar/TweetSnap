# AGENTS.md

Rules for any agent (Ox Alpha, MiMo-V2.5, or otherwise) working on this repository. Read this before making changes, every session — it's the cheat sheet. Full rationale and feature spec lives in `tweetsnap-zero-cost-master-plan.md`; read that before Phase 1 and whenever this file doesn't answer a question.

## Project in one line
A personal, single-user web app that turns any public X/Twitter post URL (including threads and quotes) into an editable, downloadable PNG/PDF/MP4 — with $0 cost to build or run, permanently.

## Non-negotiable constraints
These override convenience, "simpler" alternatives, and anything that seems easier to implement. If a change would violate one of these, stop and flag it instead of proceeding.

- **No official X/Twitter API.** It has no free read tier. Never add an `X_BEARER_TOKEN` or call `api.x.com`/`api.twitter.com`.
- **No server-side headless-browser rendering in production paths.** No Playwright, Puppeteer, or Remotion as an export renderer. PDF uses the native browser print pipeline; MP4 encodes client-side.
- **No hosted database, Redis/KV, or paid add-on of any kind.** State is client-side (Zustand + optional `localStorage`).
- **No accounts, teams, or billing.** Single user, no auth.
- **Manual field entry must always work**, independent of whether any fetch succeeded. Never make the editor or export pipeline depend on a successful network call.

## Stack
Next.js (App Router) + TypeScript, Tailwind CSS, Zustand, Zod, Framer Motion, `html-to-image` (PNG), native `window.print()` (PDF), WebCodecs with `@ffmpeg/ffmpeg` fallback (MP4, lazy-loaded). Vercel Hobby for hosting. No other infra.

## Setup & commands
Keep this section in sync with `package.json` as the project evolves — update it in the same commit if a script name changes.

```bash
npm install
npm run dev          # local dev server
npm run build         # production build
npm run lint
npm run typecheck     # tsc --noEmit
npm run test          # unit + integration
npm run test:e2e      # Playwright — test runner only, see note below
```

Run lint + typecheck + unit tests before marking any task complete.

## Directory conventions
```
src/app/                 routes + app/api/fetch-post (the only server route in the app)
src/components/preview/  canonical PostCard tree — shared by live preview AND every export
src/components/editor/   all user-facing controls
src/components/export/   format tabs, download button, progress/error UI
src/lib/fetch/           URL parsing, syndication/oEmbed calls, normalization, thread walking
src/lib/rendering/       to-png.ts, to-pdf.ts, to-mp4.ts
src/models/              PostModel, EditorState types
src/config/              ratios.ts, themes.ts — tunable constants live here, not inline
src/store/               editor-store.ts (Zustand)
```

## Architecture rules
1. Raw fetch responses never reach UI components. They go: fetch → Zod validation → `normalize.ts` → `PostModel`. Treat the unofficial endpoint's shape as untrusted and possibly incomplete.
2. UI components consume only `PostModel` / `EditorState` — never provider-specific field names.
3. `PostCard` and its children are pure/presentational. No fetching, no side effects inside them.
4. The live preview and all three exporters (PNG/PDF/MP4) must render from the *same* `PostCard` component tree. Never fork a separate markup path for export — that's how preview/export mismatches happen.
5. Every network call is wrapped in `try/catch`. On failure: show an inline "couldn't auto-fetch — fill in manually" notice, never a blank or crashed canvas.
6. Sanitize post text before it hits the DOM.
7. Adding a new dependency requires a one-line reason in the commit message. Check whether an existing dependency or native browser API already solves the problem first (this is how `window.print()` replaced a PDF library, and WebCodecs is preferred over immediately reaching for ffmpeg.wasm).

## Prohibited patterns
Do not do these even if they look like the shortest path to a working feature:
- Calling any endpoint that requires an X/Twitter developer Bearer Token.
- Adding Playwright/Puppeteer/Remotion as a runtime rendering dependency (Playwright is fine, and only fine, as an E2E *test* runner per the testing section below).
- Introducing any hosted database, cache service, or paid API of any kind.
- Loading the ffmpeg.wasm bundle anywhere outside the MP4 export code path.
- Skipping or weakening the manual-entry fallback when touching the fetch adapter.
- Committing a real `.env` file. Only `.env.example` with empty placeholders, if any env vars exist at all.

## How to approach changes
- Before touching architecture or multiple directories, briefly state the intended change and inspect the relevant files first — don't guess at existing structure.
- Work in complete vertical slices (UI + state + logic + tests for one feature) rather than half-wiring several features at once.
- Follow the phase order in `tweetsnap-zero-cost-master-plan.md` Section 12. Don't build MP4 export before PNG/PDF are stable; don't wire real fetching before the static UI and state model work against fixture data.
- Don't rewrite working code purely to simplify it unless there's a clear, stated benefit.
- Write or extend tests for fragile logic specifically: URL parsing, thread/parent/quote reconstruction, best-fit calculations, export dimension math, response normalization.

## Testing notes
- Unit/integration tests mock the syndication and oEmbed responses. Never depend on live network calls in CI — the whole point of the fallback design is that the app can't be flaky, and neither should its test suite.
- Playwright is used here strictly as an E2E test tool (open app → paste URL → edit → export → verify), not as part of the shipped rendering pipeline. Don't let this dependency drift into production code.

## Task tracking
Maintain a `TASKS.md` in the repo root with `# Completed / # In Progress / # Next / # Blocked` sections. Update it at the end of every work session so the next session (possibly a different model) can pick up without re-deriving state from the diff history.
