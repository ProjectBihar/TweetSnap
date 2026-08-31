import type { PostModel } from "@/models/post";

/**
 * Fixture posts used for the static UI build before any network code exists,
 * and as the default placeholder so the canvas is never empty.
 *
 * These fixtures cover the full validation matrix from the rendering spec:
 *   - short tweet
 *   - long tweet with multiple paragraphs + line breaks
 *   - tweet with mentions/hashtags/URLs
 *   - tweet with media (multiple images)
 *   - tweet with a quoted tweet (nested)
 *   - quoted tweet that itself contains a quoted tweet (deep nesting)
 *   - verified author (blue), verified business (gold), verified govt (gray)
 *   - unverified author
 *   - tweet with missing optional metrics
 *   - tweet with unusually long username / display name
 */

const baseAuthor = {
  id: "fixture-author-projectbihar",
  name: "Prōject Bihar",
  username: "ProjectBihar",
  avatarUrl: "https://pbs.twimg.com/profile_images/2035803742931734528/x31jtRS3_400x400.jpg",
  verified: true,
  verifiedVariant: "blue" as const,
};

/** Short, single-line tweet with a verified blue badge. */
export const FIXTURE_POST: PostModel = {
  id: "fixture-1",
  text:
    "Spent the morning rebuilding a small tool I keep using: paste a tweet URL, get a clean PNG/PDF/MP4 export.\n\nZero-cost, runs forever, no API keys. The trick is treating every fetch as best-effort — manual entry is always a first-class fallback, never a degraded mode.",
  author: baseAuthor,
  metrics: {
    replies: 42,
    reposts: 188,
    likes: 1_204,
    views: 28_510,
    bookmarks: 76,
  },
  createdAt: "2026-08-27T14:32:00.000Z",
  media: [],
  isThread: false,
  threadPosts: [],
  lang: "en",
  source: "Twitter Web App",
};

/** Long tweet with multiple paragraphs, mentions, hashtags, and a URL. */
export const FIXTURE_LONG: PostModel = {
  id: "fixture-long",
  text: `Building a small personal tool this week. A few principles I'm sticking to:

1. Treat every external API as best-effort. If it goes down, the app keeps working — manual entry is the actual product, not a degraded mode.

2. No paid infrastructure. No database, no KV store, no transcoding server. Everything client-side or on the free tier.

3. The "export" pipeline is the same code path as the "preview" — never fork a separate renderer for export. That's how preview/export mismatches happen.

Shoutout to @vercel for the free hosting, #NextJS for the framework, and https://nextjs.org/docs for the best docs in the business.

What are you building?`,
  author: baseAuthor,
  metrics: {
    replies: 156,
    reposts: 412,
    likes: 2_847,
    views: 89_432,
    bookmarks: 311,
  },
  createdAt: "2026-08-26T09:15:00.000Z",
  media: [],
  isThread: false,
  threadPosts: [],
};

/** Tweet with a quoted tweet — exercises the recursive renderer at depth 1. */
export const FIXTURE_QUOTE: PostModel = {
  id: "fixture-quote",
  text: "This is the cleanest writeup I've read on keeping a personal tool genuinely $0 to run forever — worth your five minutes.",
  author: baseAuthor,
  metrics: {
    replies: 9,
    reposts: 41,
    likes: 312,
    views: 5_840,
    bookmarks: 28,
  },
  createdAt: "2026-08-27T15:10:00.000Z",
  media: [],
  quotedPost: {
    id: "fixture-quoted",
    text:
      "Zero-cost, runs forever, no API keys. Treat every fetch as best-effort.\n\nManual entry is the actual product, not a fallback. The trick is designing for the case where the upstream API disappears tomorrow.",
    author: {
      id: "fixture-quoted-author",
      name: "Indie Dev Notes",
      username: "indiedevnotes",
      verified: true,
      verifiedVariant: "blue" as const,
    },
    metrics: {
      replies: 3,
      reposts: 15,
      likes: 96,
      views: 1_440,
    },
    createdAt: "2026-08-26T09:00:00.000Z",
    media: [],
    isThread: false,
    threadPosts: [],
  },
  isThread: false,
  threadPosts: [],
};

/** Deeply nested quote — quoted tweet contains its own quoted tweet (depth 2). */
export const FIXTURE_DEEP_NESTED: PostModel = {
  id: "fixture-deep",
  text: "Following up on the thread below — the deep nesting pattern is what makes the renderer generic.",
  author: baseAuthor,
  metrics: { replies: 4, reposts: 12, likes: 87, views: 1_120 },
  createdAt: "2026-08-27T16:00:00.000Z",
  media: [],
  quotedPost: {
    id: "fixture-deep-q1",
    text: "Quote-of-a-quote test: this nested tweet should render at depth 1, and the tweet it quotes should render at depth 2 with even smaller typography.",
    author: {
      id: "fixture-deep-q1-author",
      name: "Nesting Tester",
      username: "nestingtester",
      verified: false,
    },
    metrics: { replies: 1, reposts: 0, likes: 5, views: 88 },
    createdAt: "2026-08-27T15:00:00.000Z",
    media: [],
    isThread: false,
    threadPosts: [],
    quotedPost: {
      id: "fixture-deep-q2",
      text: "Depth 2 quote: this is the innermost tweet. It should still render with proper author row, body, and engagement.",
      author: {
        id: "fixture-deep-q2-author",
        name: "Inner Author",
        username: "innerauthor",
        verified: true,
        verifiedVariant: "gold" as const, // business verified
      },
      metrics: { replies: 0, reposts: 1, likes: 3, views: 22 },
      createdAt: "2026-08-27T14:00:00.000Z",
      media: [],
      isThread: false,
      threadPosts: [],
    },
  },
  isThread: false,
  threadPosts: [],
};

/** Tweet with media (4-image grid — exercises the 2x2 layout). */
export const FIXTURE_WITH_MEDIA: PostModel = {
  id: "fixture-media",
  text: "Some shots from this morning's hike. The light at altitude is unreal — every photo is straight from the camera, no filter.",
  author: baseAuthor,
  metrics: { replies: 23, reposts: 18, likes: 412, views: 8_120 },
  createdAt: "2026-08-27T07:30:00.000Z",
  media: [
    { type: "image", url: "https://picsum.photos/seed/snap1/800/600", width: 800, height: 600, alt: "Mountain ridge at dawn" },
    { type: "image", url: "https://picsum.photos/seed/snap2/800/600", width: 800, height: 600, alt: "Forest trail through pines" },
    { type: "image", url: "https://picsum.photos/seed/snap3/800/600", width: 800, height: 600, alt: "Alpine lake reflection" },
    { type: "image", url: "https://picsum.photos/seed/snap4/800/600", width: 800, height: 600, alt: "Summit view at sunrise" },
  ],
  isThread: false,
  threadPosts: [],
};

/** Tweet with a quoted tweet that itself has media — nested + media combo. */
export const FIXTURE_QUOTE_WITH_MEDIA: PostModel = {
  id: "fixture-q-media",
  text: "The quoted tweet below has its own media — the nested renderer needs to handle this without breaking the parent layout.",
  author: baseAuthor,
  metrics: { replies: 7, reposts: 22, likes: 145, views: 2_840 },
  createdAt: "2026-08-27T16:30:00.000Z",
  media: [],
  quotedPost: {
    id: "fixture-q-media-inner",
    text: "Look at this shot. Hard to believe it's real.",
    author: {
      id: "fixture-photog",
      name: "Trail Photography",
      username: "trailphotog",
      verified: true,
      verifiedVariant: "blue" as const,
    },
    metrics: { replies: 12, reposts: 88, likes: 1_204, views: 18_440 },
    createdAt: "2026-08-26T18:20:00.000Z",
    media: [
      { type: "image", url: "https://picsum.photos/seed/quote-photo/1000/600", width: 1000, height: 600, alt: "Aerial coastline shot" },
    ],
    isThread: false,
    threadPosts: [],
  },
  isThread: false,
  threadPosts: [],
};

/** Self-thread — the main tweet has 2 follow-up replies from the same author. */
export const FIXTURE_THREAD: PostModel = {
  id: "fixture-thread-1",
  text:
    "1/3 — A short thread on the cheapest infra I've ever run: a Next.js app on Vercel Hobby, no database, no API keys, no paid add-ons.",
  author: baseAuthor,
  metrics: { replies: 12, reposts: 34, likes: 287, views: 4_120 },
  createdAt: "2026-08-27T14:32:00.000Z",
  media: [],
  isThread: true,
  threadPosts: [
    {
      id: "fixture-thread-2",
      text:
        "2/3 — The fetch path is unofficial (Twitter's syndication endpoint, same one react-tweet uses). It can break.\n\nManual entry is what makes the app actually never break — it's a feature, not a fallback.",
      author: baseAuthor,
      metrics: { replies: 4, reposts: 11, likes: 142, views: 2_010 },
      createdAt: "2026-08-27T14:33:00.000Z",
      media: [],
      isThread: true,
      threadPosts: [],
    },
    {
      id: "fixture-thread-3",
      text:
        "3/3 — Export is all client-side: html-to-image for PNG, native print pipeline for vector PDF, WebCodecs (with ffmpeg.wasm fallback) for MP4.\n\nNo server rendering, no transcoding bill.",
      author: baseAuthor,
      metrics: { replies: 7, reposts: 22, likes: 198, views: 3_280 },
      createdAt: "2026-08-27T14:34:00.000Z",
      media: [],
      isThread: true,
      threadPosts: [],
    },
  ],
};

/** Tweet from a business-verified author (gold badge). */
export const FIXTURE_BUSINESS_VERIFIED: PostModel = {
  id: "fixture-biz",
  text: "We just shipped v2.0 — faster, smaller, and finally with proper dark mode. Thanks to everyone who reported bugs along the way. 🎉",
  author: {
    id: "fixture-biz-author",
    name: "Acme Corp",
    username: "acmecorp",
    verified: true,
    verifiedVariant: "gold" as const,
  },
  metrics: { replies: 48, reposts: 122, likes: 894, views: 14_220 },
  createdAt: "2026-08-27T11:00:00.000Z",
  media: [],
  isThread: false,
  threadPosts: [],
};

/** Tweet from a government-verified author (gray badge). */
export const FIXTURE_GOV_VERIFIED: PostModel = {
  id: "fixture-gov",
  text: "Reminder: voter registration deadline is September 30. Check your status at vote.gov — it takes 90 seconds.",
  author: {
    id: "fixture-gov-author",
    name: "Election Commission",
    username: "electioncommission",
    verified: true,
    verifiedVariant: "gray" as const,
  },
  metrics: { replies: 312, reposts: 2_847, likes: 8_412, views: 412_840 },
  createdAt: "2026-08-25T13:00:00.000Z",
  media: [],
  isThread: false,
  threadPosts: [],
};

/** Unverified author with missing metrics — exercises the "hide undefined" path. */
export const FIXTURE_UNVERIFIED_MISSING_METRICS: PostModel = {
  id: "fixture-unverified",
  text: "Just a normal tweet from a normal account. No verified badge, only some of the metrics present.",
  author: {
    id: "fixture-normal-author",
    name: "Jane Doe",
    username: "janedoe",
    verified: false,
  },
  metrics: {
    replies: 2,
    likes: 14,
    // reposts, views, bookmarks all undefined
  },
  createdAt: "2026-08-27T18:00:00.000Z",
  media: [],
  isThread: false,
  threadPosts: [],
};

/** Author with unusually long display name — exercises ellipsis. */
export const FIXTURE_LONG_NAME: PostModel = {
  id: "fixture-longname",
  text: "Yes, my display name is genuinely this long. The renderer should truncate it gracefully without breaking the layout.",
  author: {
    id: "fixture-longname-author",
    name: "Archibald Bartholomew Fitzwilliam Montgomery III",
    username: "archibald_fitzwilliam_montgomery_the_third",
    verified: false,
  },
  metrics: { replies: 0, reposts: 1, likes: 4, views: 88 },
  createdAt: "2026-08-27T20:00:00.000Z",
  media: [],
  isThread: false,
  threadPosts: [],
};

/** All fixtures for easy iteration in tests. */
export const ALL_FIXTURES: Record<string, PostModel> = {
  "Short (verified)": FIXTURE_POST,
  "Long (paragraphs)": FIXTURE_LONG,
  "Quote": FIXTURE_QUOTE,
  "Deep nested (depth 2)": FIXTURE_DEEP_NESTED,
  "With media (4 images)": FIXTURE_WITH_MEDIA,
  "Quote + media": FIXTURE_QUOTE_WITH_MEDIA,
  "Self-thread (3 posts)": FIXTURE_THREAD,
  "Business (gold badge)": FIXTURE_BUSINESS_VERIFIED,
  "Government (gray badge)": FIXTURE_GOV_VERIFIED,
  "Unverified (missing metrics)": FIXTURE_UNVERIFIED_MISSING_METRICS,
  "Long display name": FIXTURE_LONG_NAME,
};
