# Completed
- [x] Full robustness pass: Snowflake-ID thread ordering/recovery (fixes same-second missing `3/n`), deeper ancestor filling (`MAX_PARENT_FILLS = 20`), alternate URLs (`mobile.x.com`, `fxtwitter`, `vxtwitter`, pasted share text), cache refresh button, summary vs large cover link cards, X Articles, Polls, SSRF-safe server-side OG `<head>` fallback, manual link-card editor, Unicode hashtags & balanced-paren URLs, sticky image error fixes, tall-thread fractional DPR clamping, dynamic export media decode wait, and dark-mode MP4 background support.
- [x] Recover disconnected same-author thread segments when a tweet in the middle of a thread has a missing `replying_to` link.
- [x] Match X.com body typography by setting `TweetText` `letterSpacing` to `normal`.
- [x] Expand Edit details to support tweet-by-tweet thread editing (parents, main, descendants) and quoted-post editing in both Full and Compact modes.
- [x] Add Full vs Compact display mode for quoted posts (short 280-char preview with media, alongside full quoted post).
- [x] Extract FxTwitter link preview cards (`card` cover image, title, domain), render X-style cover link cards across Standard/Minimalist/Thread views, strip trailing card URLs, and fix URL duplication in `TweetText`.
- [x] Upgrade the PWA with safe background updates, offline shell caching, share-target support, bounded runtime caching, and installed-app safe areas.
- [x] Make fixed-ratio exports one seamless card surface instead of a floating rounded card on a matching canvas.

- Unified manual focal-post edits across Standard, Minimalist, and thread rendering.
- Added Minimalist full-thread/context rendering.
- Reworked Best Fit around actual percentage-based design tokens and preview dimensions.
- Centralized and tested PNG, PDF, and video export calculations.
- Removed the public media proxy; Twitter media now loads directly with no referrer.
- Added validation for cached/server-normalized posts and warnings for possibly shortened long-form fallbacks.
- Removed obsolete database, auth, FFmpeg, editor, chart, custom-server, duplicate, and unused UI scaffolding.
- Removed remote build-time font fetching and the TypeScript build bypass.
- Added a focused test suite, GitHub Actions CI, and a current README.
- Replaced fragile print-frame PDF export with a direct, full-card PDF download.
- Added recursive quoted-tweet media detection, including quoted videos and posters.
- Reworked animated export to avoid duplicate media loads and record the complete media duration.
- Added intentional 9:16, 1:1, and 4:5 canvas compositions around naturally sized cards.
- Matched fixed-ratio export canvas colors to the selected card theme.

# In Progress

- None.

# Next

- Add browser-level smoke tests if a lightweight, reliable browser runner is approved later.
- Consider cancellation/stream-to-disk support for very large original-video downloads where browser APIs allow it.

# Blocked

- None.
