# TASKS.md

Tracking implementation of `tweetsnap-zero-cost-master-plan.md` Section 12.

# Completed
- Project initialized (Next.js 16 + Tailwind 4 + shadcn/ui + Zustand + Zod + Framer Motion)
- Additional deps installed: `html-to-image`, `@ffmpeg/ffmpeg`, `@ffmpeg/core`, `@ffmpeg/util`
- Repo-level `AGENTS.md` synced with master-plan constraints
- Phase 1: Foundation — design tokens (warm off-white background), responsive two-column app shell, `next/font` (Geist) with `display: swap`
- Phase 2: Static editor UI against fixture data — all controls (Source, Edit details, Output ratio, Appearance, Style, Text size, Padding, Thread & quote, Export format) built against fixture post
- Phase 3: PostModel + EditorState types locked; sample fixtures (single / thread / quote) committed
- Phase 4: Live editor state via Zustand with localStorage persistence (appearance prefs only — never persists source URL or fetched post); every control updates preview instantly
- Phase 5: URL parsing server-side via `parseTweetUrl` — accepts x.com/twitter.com status URLs, validates post ID is numeric, returns clear error messages
- Fetch adapter rebuilt: FixTweet thread JSON (browser-first) → syndication → oEmbed; no x.com HTML scrape on the hot path; cache by tweet id; abort in-flight URL changes

- Phase 7: Media rendering — images, video/gif with play overlay, `onError` fallback to placeholder so layout never collapses
- Phase 8: Thread & quote support — `ThreadCard` stacks thread posts; `QuotedPost` nests visually; parent/quote toggles disable when not applicable
- Phase 9: PNG export via `html-to-image` at 3x DPR, off-screen render at full ratio dimensions
- Phase 10: Best Fit algorithm — `computeBestFit` picks closest ratio by log-scale aspect deviation; `shrinkToFit` reduces textSize/padding to fit content into chosen ratio
- Phase 11: PDF export — unscaled card clone in a sized print iframe, `@page` from measured content, font-face copy, afterprint cleanup, thread pagination past 2000mm; button labeled Save as PDF…
- Phase 12: MP4 export — 45 frames at 30fps (1.5s reveal: fade + slide-up), MediaRecorder (WebM) preferred, ffmpeg.wasm lazy-loaded fallback for true MP4
- Phase 13: Hardening — sanitization helpers (`escapeHtml`, `parseTweetSegments`, `clamp`), warm off-white tokens, semantic headings, ARIA labels on icon-only buttons, manual-entry fallback always available, every fetch wrapped in try/catch
- UI verified via Agent Browser: golden path (load fixture → edit → switch dark mode → switch ratio → export PNG) end-to-end confirmed; exported PNG is 3600×3600 with correct author/text/metrics/timestamp

- PNG export clones the card off-canvas without fit-to-screen `transform: scale()`, so downloads are full-bleed rather than cropped viewport captures
- Disabled Copy control removed from the header; fetch shows a skeleton card instead of “Fetching…” under the URL field

- Two-image tweets render side-by-side with contain (no overlap/crop); 3/4-image grids keep cover and `minWidth: 0`

# In Progress
- (none)

# Next
- Optional local disk cache of provider JSON for repeat unrolls
- Guest GraphQL adapter only if FixTweet disappears

# Blocked
- (none)
