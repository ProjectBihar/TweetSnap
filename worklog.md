---
Task ID: 1
Agent: main (super-z)
Task: Build TweetSnap — a personal, single-user web app that turns any public X/Twitter post URL into an editable, downloadable PNG/PDF/MP4. Zero cost to build or run, permanently. Implement all 13 phases from the master plan.

Work Log:
- Read upload/AGENTS.md and upload/tweetsnap-zero-cost-master-plan.md to load full spec
- Initialized fullstack-dev skill, scaffolded Next.js 16 + TypeScript + Tailwind 4 project
- Installed missing deps: html-to-image, @ffmpeg/ffmpeg, @ffmpeg/core, @ffmpeg/util
- Wrote repo-root AGENTS.md + TASKS.md synced with master-plan constraints
- Phase 1 (Foundation): warm off-white background tokens in globals.css; layout.tsx metadata swap; two-column responsive app shell in page.tsx
- Phase 2 (Static UI): all editor controls built against fixture data (Source, EditDetails, OutputRatio, AppearanceControls, StyleControls, TextSizeControl, PaddingControl, ThreadControls, FormatTabs)
- Phase 3 (Model): PostModel + EditorState types locked in src/models/post.ts and src/models/editor.ts; three fixtures (single/thread/quote) in src/lib/fixtures.ts
- Phase 4 (Live state): Zustand store with localStorage persistence (appearance prefs only) in src/store/editor-store.ts
- Phase 5 (URL parsing): src/lib/fetch/urls.ts — accepts x.com/twitter.com status URLs, validates post ID is numeric
- Phase 6 (Fetch adapter): src/app/api/fetch-post/route.ts — syndication → oEmbed → manual fallback; in-memory LRU (64 entries, 10-min TTL); rate-limit 30 req/min
- Phase 7 (Media rendering): src/components/preview/media-block.tsx with grid layouts, onError fallbacks, video overlay
- Phase 8 (Thread & quote): ThreadCard stacks sub-posts; QuotedPost nests visually; thread/parent/quote toggles disable when not applicable
- Phase 9 (PNG export): src/lib/rendering/to-png.ts using html-to-image at 3x DPR
- Phase 10 (Best Fit): src/lib/rendering/best-fit.ts — computeBestFit picks ratio by log-scale aspect deviation; shrinkToFit reduces textSize/padding to fit
- Phase 11 (PDF export): src/lib/rendering/to-pdf.ts using hidden iframe + native window.print() + @page stylesheet
- Phase 12 (MP4 export): src/lib/rendering/to-mp4.ts — 45 frames at 30fps reveal animation; MediaRecorder (WebM) preferred; ffmpeg.wasm lazy-loaded fallback
- Phase 13 (Hardening): sanitization helpers, error states, ARIA labels, manual-entry always available
- Canonical PostCard component (src/components/preview/post-card.tsx) shared by live preview + all three exporters — single source of truth, no markup forking
- Fixed lint errors: setState-in-effect (refactored to useMemo for best-fit; eslint-disable with justification for URL debounce); cleaned unused eslint-disable directives; fixed duplicate h3 headings (made sr-only since AccordionTrigger serves as visible heading)
- Installed @ffmpeg/util after first compile (missing dep caught by dev server log)
- Verified via Agent Browser: app loads with fixture post populated; dark mode toggles correctly; thread fixture loads; PNG export downloads a 393KB / 3600×3600 PNG with correct author/text/metrics/timestamp

Stage Summary:
- All 13 phases from Section 12 of the master plan implemented end-to-end
- Non-negotiable constraints honored: no X API calls, no Playwright/Puppeteer/Remotion as renderer, no hosted DB (Zustand + localStorage only), no accounts/billing, manual entry always works
- Lint clean (bun run lint: 0 errors, 0 warnings)
- Dev server compiles without errors; only benign dev-mode Next.js warning (cross-origin preview)
- PNG export verified end-to-end with downloaded file
- UI verified visually via VLM analysis
- Deliverable: runnable Next.js web app at http://localhost:3000 (preview: https://preview-<bot-id>.space-z.ai/)
