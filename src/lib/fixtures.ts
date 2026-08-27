import type { PostModel } from "@/models/post";

/**
 * Fixture posts used for the static UI build (Phase 2) before any network
 * code exists, and as the default placeholder so the canvas is never empty.
 */
export const FIXTURE_POST: PostModel = {
  id: "fixture-1",
  text:
    "Spent the morning rebuilding a small tool I keep using: paste a tweet URL, get a clean PNG/PDF/MP4 export. Zero-cost, runs forever, no API keys.\n\nThe trick is treating every fetch as best-effort — manual entry is always a first-class fallback, never a degraded mode.",
  author: {
    id: "fixture-author",
    name: "Sam Holloway",
    username: "samholloway",
    avatarUrl: undefined, // leave undefined to exercise the avatar fallback path
    verified: true,
  },
  metrics: {
    replies: 42,
    reposts: 188,
    likes: 1_204,
    views: 28_510,
  },
  createdAt: "2026-08-27T14:32:00.000Z",
  media: [],
  inReplyToId: undefined,
  quotedPost: undefined,
  isThread: false,
  threadPosts: [],
};

export const FIXTURE_THREAD: PostModel = {
  id: "fixture-thread-1",
  text:
    "1/3 — A short thread on the cheapest infra I've ever run: a Next.js app on Vercel Hobby, no database, no API keys, no paid add-ons.",
  author: {
    id: "fixture-author",
    name: "Sam Holloway",
    username: "samholloway",
    verified: true,
  },
  metrics: { replies: 12, reposts: 34, likes: 287, views: 4_120 },
  createdAt: "2026-08-27T14:32:00.000Z",
  media: [],
  isThread: true,
  threadPosts: [
    {
      id: "fixture-thread-2",
      text:
        "2/3 — The fetch path is unofficial (Twitter's syndication endpoint, same one react-tweet uses). It can break. Manual entry is what makes the app actually never break — it's a feature, not a fallback.",
      author: {
        id: "fixture-author",
        name: "Sam Holloway",
        username: "samholloway",
        verified: true,
      },
      metrics: { replies: 4, reposts: 11, likes: 142, views: 2_010 },
      createdAt: "2026-08-27T14:33:00.000Z",
      media: [],
      isThread: true,
      threadPosts: [],
    },
    {
      id: "fixture-thread-3",
      text:
        "3/3 — Export is all client-side: html-to-image for PNG, native print pipeline for vector PDF, WebCodecs (with ffmpeg.wasm fallback) for MP4. No server rendering, no transcoding bill.",
      author: {
        id: "fixture-author",
        name: "Sam Holloway",
        username: "samholloway",
        verified: true,
      },
      metrics: { replies: 7, reposts: 22, likes: 198, views: 3_280 },
      createdAt: "2026-08-27T14:34:00.000Z",
      media: [],
      isThread: true,
      threadPosts: [],
    },
  ],
};

export const FIXTURE_QUOTE: PostModel = {
  id: "fixture-quote",
  text: "This is the cleanest writeup I've read on keeping a personal tool genuinely $0 to run forever — worth your five minutes.",
  author: {
    id: "fixture-author",
    name: "Sam Holloway",
    username: "samholloway",
    verified: true,
  },
  metrics: { replies: 9, reposts: 41, likes: 312, views: 5_840 },
  createdAt: "2026-08-27T15:10:00.000Z",
  media: [],
  quotedPost: {
    id: "fixture-quoted",
    text:
      "Zero-cost, runs forever, no API keys. Treat every fetch as best-effort. Manual entry is the actual product, not a fallback.",
    author: {
      id: "fixture-quoted-author",
      name: "Indie Dev Notes",
      username: "indiedevnotes",
      verified: false,
    },
    metrics: { replies: 3, reposts: 15, likes: 96, views: 1_440 },
    createdAt: "2026-08-26T09:00:00.000Z",
    media: [],
    isThread: false,
    threadPosts: [],
  },
  isThread: false,
  threadPosts: [],
};
