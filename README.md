# TweetSnap

TweetSnap turns a public X/Twitter post into an editable card that can be saved as PNG, PDF, or a full-length animated video. It is a personal, client-first app: there are no accounts, database, billing system, or official X API.

## How it works

1. Paste a public `x.com` or `twitter.com` post URL.
2. TweetSnap tries the unofficial FxTwitter JSON service, then server-side syndication/oEmbed fallbacks.
3. The response is validated and converted to the app's `PostModel`.
4. You can edit the focal post's text, author, metrics, timestamp, layout, and theme. Manual entry still works if every fetch fails.
5. The same preview DOM is exported with `html-to-image` (PNG), `pdf-lib` (PDF), or `MediaRecorder` (video).

Long-form posts are normally complete through FxTwitter. If the syndication fallback only exposes shortened text, the editor shows a warning so it can be corrected manually.

## Stack

- Next.js 16 App Router, React 19, and TypeScript
- Tailwind CSS 4 and a small set of Radix controls
- Zustand for local editor state and Zod for provider validation
- `html-to-image`, `pdf-lib`, and browser `MediaRecorder` for exports
- Vercel for deployment

## Main folders

- `src/app` — page, layout, PWA metadata, and the fetch fallback API route
- `src/components/editor` — URL, content, layout, and thread controls
- `src/components/preview` — Standard and Minimalist card renderers
- `src/lib/fetch` — URL parsing, provider calls, validation, normalization, and thread assembly
- `src/lib/rendering` — Best Fit and PNG/PDF/video export code
- `src/store` — Zustand editor state
- `tests` — fetch, editor, thread, long-text, and export-calculation tests

## Local development

Install [Bun](https://bun.sh/), then run:

```bash
bun install
bun run dev
```

No environment variables or database setup are required.

Before opening a pull request:

```bash
bun run lint
bun run typecheck
bun run test
bun run build
```

`bun run check` runs the equivalent full verification sequence. GitHub Actions runs the same checks on pushes and pull requests.

## PWA

TweetSnap can be installed from supported desktop and mobile browsers. After
the first successful visit, the app shell, icons, fonts, and built assets are
available offline; fetching a new post or remote media still requires a
connection. Installed versions can also receive X/Twitter links through the
system Share menu on platforms that support Web Share Target.

Updates download in the background. When a new version is ready, TweetSnap
offers a refresh instead of interrupting an edit or export in progress.

## Deployment

Import the repository into Vercel and use the detected Next.js defaults. No
add-ons or secrets are required. PWA installation and service workers require
HTTPS, which Vercel provides automatically.

## Privacy and limitations

- Pasted post IDs and network metadata are sent to FxTwitter and, when needed, X's public syndication/oEmbed services.
- Provider APIs are unofficial and can change or become unavailable. Manual editing is the permanent fallback.
- Video downloads come directly from Twitter's CDN with a no-referrer policy; there is no public bandwidth proxy.
- PDF export is image-based so the complete preview is preserved exactly; selectable/searchable text is not retained inside the PDF.
- Styled video export records in real time so the full source video can be included. Direct original-video download remains the fastest option.
- Card-video export records in real time and may produce WebM when the browser cannot record MP4.
