# TweetSnap — Zero-Cost Master Build Plan
*Full feature parity with the reference product, premium UI/UX, personal single-user tool. $0 to build, $0 to run — forever, by design, not by accident.*

## How to use this document
This supersedes both earlier drafts. It keeps everything the more thorough spec got right — quote tweets, parent-tweet controls, best-fit logic, full error/loading states, testing, accessibility — and replaces every part of the architecture that would have quietly introduced a real bill (the official X API, server-side Playwright/Remotion rendering) with a zero-cost equivalent. Nothing in this plan requires a paid API key, a paid hosting tier, or a credit card, at any point, at any usage level.

**For the build agent:** work top to bottom. Section 12 is the implementation order — don't skip ahead to export formats before the static UI and data model are solid. If you're running this in an agentic harness (OpenCode, Cline, Claude Code, or similar), create an `AGENTS.md` in the repo root summarizing Sections 5, 7, and 13 so those rules persist across sessions without needing to re-read this whole file every time.

> One live note as of today: if you're routing to Ox Alpha through OpenRouter for free, double-check it's still on a free promotional window before depending on it for a long build — that kind of access has been reported as time-limited. MiMo-V2.5 is MIT-licensed and can be run self-hosted at genuinely $0, or very cheaply through a provider if you'd rather not host it. Either is fine for this project; nothing here depends on which one you use.

---

## 1. Product Definition

**Core promise:** paste a public X/Twitter post URL → the app fetches the post (and its thread/quote context) at no cost → you get a fully editable live preview → you export it as a high-quality PNG, PDF, or short MP4.

**Primary user:** you, personally. No accounts, no teams, no billing, ever — that's a hard constraint, not a phase-1 simplification to relax later.

**Primary flow**
1. Open the app.
2. Paste an X/Twitter post URL.
3. App parses the URL, extracts the post ID, and fetches it through the free data path (Section 4).
4. Data is normalized into an internal `PostModel` (Section 5) — the UI never touches raw provider JSON directly.
5. Editor shows a live preview, pre-filled from fetched data.
6. Every field remains manually editable regardless of source.
7. You adjust ratio, appearance, style, thread/quote inclusion, text size, padding.
8. You pick PNG, PDF, or MP4 and download.
9. If any fetch step fails, you're never blocked — you just fill fields in by hand and everything downstream still works.

---

## 2. Full Feature Set (nothing dropped from the reference)

**Header** — product name/mark, small "beta" label, off-white background, responsive.

**Preview area** — large central canvas, rendered post card, fit/crop framing guides, fit-percentage indicator, fullscreen/expand control, instant live updates.

**Source section** — URL input, source label, clear/reset action.

**Edit details panel** — tweet text, display name, username, avatar, replies, reposts, likes, views, time, date, verification badge, "Best fit" action.

**Output ratio** — Compact, Standard, Wide, 9:16, 1:1, 4:5, plus an auto "best fit."

| Name | Width | Height | Use |
|---|---:|---:|---|
| Compact | 1200 | 900 | Short cards |
| Standard | 1200 | 1200 | General use |
| Wide | 1600 | 900 | Landscape |
| 9:16 | 1080 | 1920 | Stories/Reels |
| 1:1 | 1080 | 1080 | Social posts |
| 4:5 | 1080 | 1350 | Portrait posts |

Keep these in one config file — they're the kind of thing you'll want to tweak later.

**Appearance** — light/dark mode, corner-radius/curve control, classic-vs-current logo mark treatment.

**Style presets** — Standard (full card, avatar + stats) vs Minimalist (text-forward, stripped chrome).

**Typography & spacing** — text-size slider with numeric readout, padding slider with numeric readout.

**Thread & quote handling** — this tweet vs. full thread toggle; parent-tweet show/hide when the source is a reply; parent-media show/hide; quoted-post rendering (author, text, media) with visual nesting when the source quotes another post.

**Export formats** — PNG (default), PDF, MP4 — all downloadable, all free to generate (Section 8).

---

## 3. Architecture Overview

```
Browser
  |
  v
Next.js UI (App Router, TypeScript)
  |
  +--> Editor state (Zustand)
  |
  +--> /api/fetch-post  (thin server proxy — no secrets, no paid calls)
  |         |
  |         +--> syndication endpoint (primary)
  |         +--> oEmbed endpoint (fallback)
  |         +--> in-memory TTL cache
  |
  +--> Post normalizer  -->  PostModel  -->  canonical PostCard renderer
                                                |
                                                +--> Browser preview
                                                +--> PNG (html-to-image)
                                                +--> PDF (native print-to-PDF)
                                                +--> MP4 (client-side ffmpeg.wasm)
```

**Non-negotiable architectural rule:** the UI never touches raw provider JSON. Everything flows through one `PostModel` type (Section 5), and preview/PNG/PDF/MP4 all render from the *same* component tree — this is what prevents the classic bug where the preview looks right but the download doesn't match it.

---

## 4. Data Fetching — the zero-cost path

**Why not the official X API:** as of 2026, X's official API has no free read tier at any level — reading is billed per post from the very first request, with no free allowance. For a tool you're committing to run forever at $0, the official API is disqualified by design, not by preference.

**What to use instead**

1. **Primary: Twitter's syndication endpoint** (`cdn.syndication.twimg.com`) — public, keyless, no auth. This is the same endpoint Vercel's own open-source `react-tweet` embed library relies on. It returns structured JSON: author, text, media, engagement counts, and — usefully for this project — the ID of the tweet it's replying to (for parent-tweet lookups) and an embedded quoted-tweet object when the post quotes another (for quote-post rendering). Because it's unofficial, treat its exact shape defensively — validate with `zod` and never assume a field will be present.
2. **Fallback: oEmbed** (`publish.twitter.com/oembed`) — official, free, keyless, but only gives an HTML embed blockquote and basic author info. Use only when the syndication call fails.
3. **Always available: manual entry.** Every field is editable regardless of source. If both fetch paths fail, show a small inline notice and let the person (you) fill in text/name/handle/counts by hand. Preview and export never depend on network success — only on current editor state.

**Server-side proxy** — `app/api/fetch-post/route.ts`: client calls it with a URL, server extracts the post ID, tries syndication → oEmbed → returns normalized JSON or a clear failure reason. Doing this server-side avoids CORS issues and keeps the raw endpoint out of the client bundle.

**Caching** — small in-memory LRU inside the route handler, TTL ~10 minutes, keyed by post ID. Since it's a single-user tool, this alone is enough to avoid ever getting close to a rate limit; no paid cache/KV service needed.

**Thread walking** — thread tweets are just individual post IDs chained by reply-to relationships from the same author. Fetch the initial post, check whether it's part of a self-thread, then walk forward fetching each subsequent ID (cap at ~25 to avoid runaway chains).

**Parent & quote resolution** — the initial post's normalized data carries `inReplyToId` and an optional embedded `quotedPost`. Resolve the parent with one more call to the same free endpoint; the quoted post typically arrives already embedded, so it usually needs no extra call.

**Explicit tradeoff to accept going in:** this endpoint is unofficial and undocumented. It could change without notice. That's exactly why manual entry (point 3 above) is a required feature, not a nice-to-have — it's what makes "never breaks" actually true regardless of what X does upstream.

---

## 5. Normalized Domain Model

```ts
export type PostModel = {
  id: string;
  text: string;
  author: {
    id: string;
    name: string;
    username: string;
    avatarUrl?: string;
    verified?: boolean;
  };
  metrics: {
    replies?: number;
    reposts?: number;
    likes?: number;
    views?: number;
  };
  createdAt: string;
  media: { type: "image" | "video" | "gif"; url: string; width?: number; height?: number; alt?: string }[];
  inReplyToId?: string;
  quotedPost?: PostModel;
  isThread: boolean;
  threadPosts: PostModel[];
};
```

Sample fixture data for this shape should exist from day one (Section 12, Step 2) so the UI can be built and demoed before any network code exists.

---

## 6. Editor State Model

```ts
export type EditorState = {
  sourceUrl: string;
  post: PostModel | null;

  content: {
    text: string;
    displayName: string;
    username: string;
    avatarUrl?: string;
    replies?: number;
    reposts?: number;
    likes?: number;
    views?: number;
    timeLabel: string;
    dateLabel: string;
  };

  output: {
    ratio: OutputRatio;
    format: "png" | "pdf" | "mp4";
  };

  appearance: {
    theme: "light" | "dark";
    curve: number;       // corner radius
    logoStyle: "classic" | "current";
    style: "standard" | "minimalist";
    textSize: number;
    padding: number;
  };

  thread: {
    mode: "this-post" | "full-thread";
    showParentPost: boolean;
    showParentMedia: boolean;
    showQuotedPost: boolean;
  };
};
```

Keep this serializable — it costs nothing extra and makes future niceties (saved presets, shareable config via URL query string, all still client-only) easy to bolt on.

---

## 7. Making It Actually Never Break

- Render the `PostCard` from local editor state only — never directly from a network promise mid-flight.
- Debounce fetch on URL paste; wrap in `try/catch`; on failure, show an inline "couldn't auto-fetch — fill in manually" notice instead of a blank or crashed canvas.
- Always show a default placeholder post before any URL is entered, so the canvas is never empty.
- Avatar/media images use `onError` → generic fallback icon, so a dead URL never collapses layout.
- Load fonts via `next/font` with `display: swap` and a system-font fallback stack.
- Wrap `PostCard` and every exporter in a React Error Boundary; on an unexpected crash, log and keep the rest of the app usable.
- Clamp/validate all numeric overrides so bad manual input can't break layout math.
- Sanitize post text before rendering into the DOM (it's user-adjacent content coming from an unofficial source — treat it like untrusted input).

Deliberate states to design for explicitly: empty, URL entered but not loaded, loading, loaded, media loading, thread loading, exporting, export complete, invalid URL, post unavailable/deleted/protected, source fetch failed (→ manual mode), export renderer failure, unsupported media. Errors should read like "We couldn't load this post right now — you can fill in the details manually below," never a raw error code.

---

## 8. Export Pipeline — premium output, still $0

**PNG**
- Render the canonical `PostCard` off-screen at 2–3x device pixel ratio via `html-to-image`.
- Wrap in a fixed-ratio container (background/padding applied *outside* the card) so ratio changes never distort the card itself.

**PDF — the free way to get the quality the "server-side Playwright" idea was chasing**
- Instead of a server-rendered PDF (which needs a hosted headless browser and real infrastructure), use the browser's own native print pipeline: a dedicated print stylesheet with `@page { size: <ratio-width> <ratio-height>; margin: 0; }`, then trigger `window.print()` (or a "Save as PDF" prompt) against that view.
- This produces a vector, selectable-text PDF using the browser's own rendering engine — matching what a server-side renderer would give you, with zero server involvement and zero cost.

**MP4**
- A tweet card is static, so "video" = a short reveal animation (~1.5s fade + slide-up) driven by Framer Motion.
- Capture frames via `html-to-image` on a `requestAnimationFrame` loop (~30fps) for the animation's duration.
- Encode client-side. Prefer the browser's native `WebCodecs` API where available (faster, smaller bundle); fall back to `@ffmpeg/ffmpeg` (ffmpeg.wasm) where it isn't.
- Lazy-load the ffmpeg.wasm fallback only when the MP4 tab is selected — it's a large (~25MB) dependency and shouldn't touch the initial page load.

All three formats run **entirely client-side** beyond the lightweight fetch proxy — no rendering-server cost exists to eventually outgrow.

---

## 9. Visual System

- Warm, off-white background; centered card; soft shadow; generous rounded corners; strong black typography; near-black primary actions.
- Two-column desktop layout (preview | settings) that collapses to a single column on mobile with the preview first and the export action easily reachable.
- Segmented pill controls for small option groups (ratio, style, theme); sliders with numeric readouts for continuous values (text size, padding); accordions for secondary settings.
- Every control produces an immediate visual change — no hidden state, no "apply" button.
- Design all visual assets and iconography fresh. Don't copy any reference site's proprietary assets, icon set, or brand mark — recreate the *behavior and hierarchy*, not the asset files.

---

## 10. Project Structure

```
src/
  app/
    page.tsx
    layout.tsx
    api/
      fetch-post/route.ts
  components/
    preview/
      preview-stage.tsx
      post-card.tsx
      author-row.tsx
      metrics-row.tsx
      media-block.tsx
      quoted-post.tsx
      thread-card.tsx
    editor/
      source-input.tsx
      edit-details.tsx
      output-ratio.tsx
      appearance-controls.tsx
      style-controls.tsx
      text-size-control.tsx
      padding-control.tsx
      thread-controls.tsx
    export/
      format-tabs.tsx
      export-button.tsx
      export-progress.tsx
  lib/
    fetch/
      client.ts
      urls.ts
      normalize.ts
      thread.ts
    rendering/
      to-png.ts
      to-pdf.ts
      to-mp4.ts
  models/
    post.ts
    editor.ts
  config/
    ratios.ts
    themes.ts
  store/
    editor-store.ts
```

---

## 11. Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js (App Router), TypeScript | Free serverless routes on Vercel Hobby |
| Styling | Tailwind CSS + CSS variables | Fast theming, no build overhead |
| Components | shadcn/ui (optional) or small internal set | Consistent primitives without a UI-license cost |
| Validation | Zod | Defensive parsing of the unofficial endpoint's response |
| State | Zustand | Small, no prop-drilling |
| Animation | Framer Motion | UI micro-interactions + MP4 reveal animation |
| PNG | `html-to-image` | Client-side DOM-to-PNG |
| PDF | Native `window.print()` + print stylesheet | Vector, selectable text, zero server cost |
| MP4 | WebCodecs (preferred) / `@ffmpeg/ffmpeg` (fallback), lazy-loaded | Client-side encode, no server transcoding bill |
| Fonts | Self-hosted variable font via `next/font` | No third-party font CDN dependency |
| Hosting | Vercel Hobby, personal account | Free indefinitely for personal-scale traffic |
| Persistence | `localStorage` only | No database to host |

---

## 12. Implementation Order (for the build agent)

1. **Foundation** — Next.js + TypeScript + Tailwind, design tokens, responsive app shell.
2. **Static editor UI** — build every control from Section 2 against hardcoded fixture data. No network yet.
3. **PostModel + fixtures** — lock in the domain types and sample data.
4. **Live editor state** — every control updates the preview instantly, still no network.
5. **URL parsing** — accept `x.com` / `twitter.com` status URLs and variants; validate and extract the post ID server-side; reject anything else with a clear message.
6. **Fetch adapter** — syndication → oEmbed → manual-entry fallback (Section 4), with the LRU cache.
7. **Media rendering** — images first, then video/gif.
8. **Thread & quote support** — thread walking, parent controls, quoted-post nesting.
9. **PNG export.**
10. **Best fit** — an algorithm that adjusts card scale, font size, padding, and media sizing to fit content into the chosen ratio without clipping; user can still override afterward.
11. **PDF export** (print-stylesheet approach).
12. **MP4 export** (WebCodecs/ffmpeg.wasm).
13. **Hardening** — every item in Section 7, plus tests (Section 14), accessibility pass, and a final polish pass.

Do not implement MP4 before PNG and PDF are stable. Do not integrate fetching before the static UI and state model are solid — this order matters more than it looks like it does.

---

## 13. Security & Data Handling

- No secrets to protect (no API keys at all in this architecture) — but still validate all input server-side and never let the client pass an arbitrary URL straight into the rendering pipeline.
- Rate-limit `/api/fetch-post` lightly even though it's personal-use, in case the URL is ever shared or bookmarked publicly by accident.
- Sanitize post text/URLs before rendering.
- Validate media hosts before requesting remote media.

---

## 14. Testing Strategy

- **Unit:** URL parsing/post-ID extraction, ratio calculations, best-fit logic, thread-graph construction, editor-state transitions.
- **Integration:** fetch → normalize → PostModel; PostModel → preview; preview → each export path.
- **End-to-end (Playwright, used here only as a *test runner*, not a render server):** open app → paste URL → load post → change ratio/text size/padding → toggle thread mode → export PNG → verify file exists → invalid URL shows a clear error.
- Use recorded/mocked responses for the syndication and oEmbed endpoints in automated tests so the suite doesn't depend on their live availability.

---

## 15. Accessibility

Keyboard navigation, visible focus states, labeled sliders/inputs, screen-reader labels on icon-only buttons, sufficient color contrast, reduced-motion support (relevant for the MP4 reveal animation), semantic headings.

---

## 16. Zero-Cost Checklist

- [ ] Deployed under a personal Vercel account on the Hobby plan.
- [ ] No official X/Twitter API calls anywhere in the codebase.
- [ ] No server-side headless-browser rendering (no Playwright-as-a-renderer, no Remotion cloud rendering) — PDF uses the native print pipeline, MP4 encodes in-browser.
- [ ] No hosted database — state is client-side, optionally mirrored to `localStorage`.
- [ ] Fonts self-hosted in the repo.
- [ ] The fetch-route cache is in-memory and TTL-bounded — no paid KV/Redis add-on needed.
- [ ] ffmpeg.wasm lazy-loaded behind the MP4 tab only.

---

## 17. Known Risks (accepted going in)

- **Unofficial endpoint dependency** — could change or throttle without notice. Mitigated entirely by the manual-entry fallback; the app keeps working either way.
- **Not officially licensed use** — using this endpoint outside its intended "embed on a webpage" purpose isn't formally sanctioned by X. For a personal, non-commercial, non-redistributed tool, this is a low-risk gray area, not a clear violation, but it's a real tradeoff you're accepting in exchange for $0 forever.
- **Rasterized-by-default PNG** vs. vector PDF — the print-stylesheet PDF path gives you selectable text; the PNG remains a raster export by nature of the format, which is expected.
- **ffmpeg.wasm bundle size** — always lazy-load it; never let it touch initial page weight.

---

## 18. Definition of Done — v1

You can: paste a valid public post URL and load it; see author, text, metrics, timestamp, and media; edit every visible field manually; change ratio, appearance, style, text size, and padding; use Best Fit; see a detected thread and toggle full-thread/parent/quote inclusion; export PNG, PDF, and MP4; get a clear, human-readable message any time something can't be loaded or rendered; use the whole thing comfortably on both mobile and desktop — and none of it has ever asked you for a credit card.
