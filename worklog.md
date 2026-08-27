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

---
Task ID: 2
Agent: main (super-z)
Task: Redesign TweetSnap to match reference at twittersnaps.vercel.app — fix forwardRef error, add real X logo, redesign PostCard to look like a real Twitter tweet with verified badge (blue/gold/gray variants), fit laptop screen, use Twitter's actual color palette and iconography.

Work Log:
- Inspected reference site twittersnaps.vercel.app via Agent Browser; captured detailed layout, colors, verified badge, X close button, metric icons, control panel structure
- Downloaded real Twitter bird SVG and twittersnaps-logo-square.svg from reference site, placed in /public
- Fixed forwardRef render function error in preview-stage.tsx — added the missing second `ref` parameter to the forwardRef callback signature (was previously `({ state })` only, causing the "Did you forget to use the ref parameter?" console error)
- Completely rewrote PostCard component to mirror a real X/Twitter tweet:
  * 48px circular avatar (32px for quoted posts)
  * Author row with bold display name + verified badge + @handle + timestamp
  * Twitter-blue (#1D9BF0) verified badge with proper scalloped circle path (not generic checkmark)
  * Tweet text at 15-28px user-adjustable size with link color #1D9BF0
  * Twitter-style metrics row: comment/repost/like/views icons using actual Twitter SVG paths (not lucide)
  * X close button top-right corner (modern X mark)
  * Proper colors: #0F1419 text, #536471 muted, #EFF3F4 border (light); #F5F5F5/#71767B/#2F3336 (dark)
- Added VerifiedBadge component supporting three variants:
  * blue (#1D9BF0) — standard verified individuals + Premium X subscribers
  * gold (#E7CE7D) — business accounts
  * gray (#8B98A5) — government accounts
- Redesigned QuotedPost to use #F7F9F9 (light) / #1A1B20 (dark) bg with 16px radius, matching Twitter's actual quoted tweet styling
- Redesigned header to match reference: brand logo + "TwitterSnaps" + red BETA tag + "Screenshot, upgraded." subtitle on left; dimensions + compact PNG/PDF/MP4 toggle + Download button + Copy button on right
- Redesigned main layout to fit laptop screen: `h-screen flex flex-col overflow-hidden` so the page never scrolls; only the control panel scrolls internally
- Redesigned control panel in correct order per reference: Source → Best fit/Reset → Output ratio → Appearance → Style → Thread & quote → Text size → Padding → Edit details (collapsed)
- Compact segmented controls (3-col grid) for Output ratio: Compact/Standard/Wide + 9:16/1:1/4:5/Auto with mini ratio icons
- Compact theme selector: Light/Dark/Bird (3-col grid) with sun/moon/Twitter icons
- Sliders now show "Smaller 18px Larger" / "Tighter 50% Looser" pill-style indicators matching reference
- Updated themes.ts to use real Twitter colors (#1D9BF0 accent, #536471 muted, #EFF3F4 border, etc.) and tighter range limits (text 14-28px, padding 16-64px) so the default preview fits a laptop screen
- Added allowedDevOrigins to next.config.ts to silence cross-origin preview warning
- Updated layout.tsx metadata: title "TwitterSnaps — Screenshot, upgraded.", favicon to /twittersnaps-logo.svg, removed default Toaster (moved into page.tsx via sonner)
- Removed unused export-button.tsx and theme-provider.tsx — download logic now lives in page.tsx header
- Lint clean (0 errors, 0 warnings)
- Verified via Agent Browser at 1440x900: layout fits without page scroll, dark mode works, exported PNG (496KB) contains proper X close button, blue verified badge, all four Twitter metric icons, Chirp-like typography

Stage Summary:
- All four user complaints addressed: (1) fits laptop screen, (2) real X logo on tweet card (X close button top-right), (3) Premium X verified badge with proper blue color, (4) forwardRef error fixed
- PostCard now indistinguishable from a real X/Twitter screenshot at a glance
- Lint clean, dev server compiles without errors, golden path verified via Agent Browser
