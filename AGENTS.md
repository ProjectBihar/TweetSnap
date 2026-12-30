# AGENTS.md

Rules for any agent working on this repository. Read this before making changes, every session. The current project overview and setup instructions live in `README.md`.

## Project in one line
A personal, single-user web app that turns any public X/Twitter post URL (including threads and quotes) into an editable, downloadable PNG/PDF/MP4 — with $0 cost to build or run, permanently.

## Non-negotiable constraints
These override convenience, "simpler" alternatives, and anything that seems easier to implement. If a change would violate one of these, stop and flag it instead of proceeding.

- **No official X/Twitter API.** It has no free read tier. Never add an `X_BEARER_TOKEN` or call `api.x.com`/`api.twitter.com`.
- **No server-side headless-browser rendering in production paths.** No Playwright, Puppeteer, or Remotion as an export renderer. PDF and video encode client-side.
- **No hosted database, Redis/KV, or paid add-on of any kind.** State is client-side (Zustand + optional `localStorage`).
- **No accounts, teams, or billing.** Single user, no auth.
- **Manual field entry must always work**, independent of whether any fetch succeeded. Never make the editor or export pipeline depend on a successful network call.

## Stack
Next.js 16 (App Router) + TypeScript, React 19, Tailwind CSS 4, Zustand, Zod, `html-to-image` (PNG), `pdf-lib` (PDF), and browser `MediaRecorder` (video). Vercel Hobby for hosting. No other infra.

## Setup & commands
```bash
bun install
bun run dev          # local development server
bun run lint         # ESLint
bun run typecheck    # tsc --noEmit
bun test             # unit and regression tests
bun run build        # production build
```

Run lint + typecheck before marking any task complete.

## Directory conventions
```
src/app/                 routes + app/api/fetch-post (the only server route in the app)
src/components/preview/  canonical PostCard tree — shared by live preview AND every export
src/components/editor/   all user-facing controls
src/components/export/   format tabs, download button, progress/error UI
src/lib/fetch/           URL parsing, syndication/oEmbed calls, normalization, thread walking
src/lib/rendering/       to-png.ts, to-pdf.ts, to-mp4.ts, best-fit.ts
src/models/              PostModel, EditorState types
src/config/              ratios.ts, themes.ts — tunable constants live here, not inline
src/store/               editor-store.ts (Zustand)
```

## Architecture rules
1. Raw fetch responses never reach UI components. They go: fetch → Zod validation → `normalize.ts` → `PostModel`. Treat the unofficial endpoint's shape as untrusted and possibly incomplete.
2. UI components consume only `PostModel` / `EditorState` — never provider-specific field names.
3. `PostCard` and its children are pure/presentational. No fetching, no side effects inside them.
4. The live preview and all three exporters (PNG/PDF/MP4) must render from the *same* `PostCard` component tree. Never fork a separate markup path for export.
5. Every network call is wrapped in `try/catch`. On failure: show an inline "couldn't auto-fetch — fill in manually" notice, never a blank or crashed canvas.
6. Sanitize post text before it hits the DOM.
7. Adding a new dependency requires a one-line reason in the commit message. Check whether an existing dependency or native browser API already solves the problem first.

## Prohibited patterns
- Calling any endpoint that requires an X/Twitter developer Bearer Token.
- Adding Playwright/Puppeteer/Remotion as a runtime rendering dependency.
- Introducing any hosted database, cache service, or paid API of any kind.
- Adding a server-side media transcoding or export-rendering service.
- Skipping or weakening the manual-entry fallback when touching the fetch adapter.
- Committing a real `.env` file. Only `.env.example` with empty placeholders.

## How to approach changes
- Before touching architecture or multiple directories, briefly state the intended change and inspect the relevant files first.
- Work in complete vertical slices (UI + state + logic for one feature) rather than half-wiring several features at once.
- Keep PNG/PDF stable when changing video export, and keep fixture/manual entry working when changing live fetching.
- Don't rewrite working code purely to simplify it unless there's a clear, stated benefit.
- Write or extend tests for fragile logic: URL parsing, thread/parent/quote reconstruction, best-fit calculations, export dimension math, response normalization.

## Task tracking
Maintain this `TASKS.md` in the repo root with `# Completed / # In Progress / # Next / # Blocked` sections. Update it at the end of every work session so the next session (possibly a different model) can pick up without re-deriving state.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
