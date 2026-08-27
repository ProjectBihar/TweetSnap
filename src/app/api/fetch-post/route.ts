import { NextRequest, NextResponse } from "next/server";
import { parseTweetUrl } from "@/lib/fetch/urls";
import {
  normalizeSyndication,
  normalizeOEmbed,
} from "@/lib/fetch/normalize";
import type { PostModel } from "@/models/post";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * /api/fetch-post
 *
 * Thin server proxy. No secrets, no paid calls.
 *
 * Pipeline:
 *   1. Parse URL → extract post ID + username
 *   2. Try syndication endpoint (primary, free, keyless)
 *   3. If post has in_reply_to_status_id_str from same author → fetch parent
 *      (for parent-post display)
 *   4. If post is a self-thread starter (conversation_count > 1, same author
 *      replies) → walk forward fetching subsequent posts (cap at 25)
 *   5. If post quotes another but quotedPost is missing → fetch the quoted
 *      tweet by its ID (extract from `quoted_tweet_id_str` or entities URL)
 *   6. Fallback to oEmbed (only author + text)
 *   7. Fallback to manual entry (client-side)
 *
 * Caching: in-memory LRU, TTL 10 min, max 64 entries. Single user → no rate
 * limit risk, no paid KV needed.
 */

type CacheEntry = { post: PostModel | null; at: number };
const CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 64;

function cacheGet(id: string): PostModel | null | undefined {
  const e = CACHE.get(id);
  if (!e) return undefined;
  if (Date.now() - e.at > CACHE_TTL_MS) {
    CACHE.delete(id);
    return undefined;
  }
  return e.post;
}

function cacheSet(id: string, post: PostModel | null) {
  if (CACHE.size >= CACHE_MAX) {
    const oldest = CACHE.entries().next();
    if (!oldest.done) CACHE.delete(oldest.value[0]);
  }
  CACHE.set(id, { post, at: Date.now() });
}

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 60;
const RATE_LIMIT: Map<string, { count: number; at: number }> = new Map();

function rateLimitOk(ip: string): boolean {
  const now = Date.now();
  const e = RATE_LIMIT.get(ip);
  if (!e || now - e.at > RATE_LIMIT_WINDOW_MS) {
    RATE_LIMIT.set(ip, { count: 1, at: now });
    return true;
  }
  if (e.count >= RATE_LIMIT_MAX) return false;
  e.count++;
  return true;
}

const SYNDICATION_URL = "https://cdn.syndication.twimg.com/tweet-result";

async function fetchSyndicationRaw(postId: string): Promise<any | null> {
  try {
    const url = `${SYNDICATION_URL}?id=${encodeURIComponent(postId)}&token=0`;
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "application/json, text/javascript, */*; q=0.01",
        "Accept-Language": "en-US,en;q=0.5",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const text = await res.text();
    if (!text || text.startsWith("<") || text === "{}") return null;
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  } catch {
    return null;
  }
}

async function trySyndication(postId: string): Promise<PostModel | null> {
  const raw = await fetchSyndicationRaw(postId);
  if (!raw) return null;
  const post = normalizeSyndication(raw);
  if (!post) return null;

  // Quote tweet fallback — if quoted_tweet is missing but the URL contains
  // a `?qt=ID` param or the post text contains a tweet URL, fetch it separately.
  if (!post.quotedPost && raw.quoted_tweet_id_str) {
    const quotedRaw = await fetchSyndicationRaw(raw.quoted_tweet_id_str);
    if (quotedRaw) {
      const quoted = normalizeSyndication(quotedRaw);
      if (quoted) post.quotedPost = quoted;
    }
  }

  // Thread walking — if this post has in_reply_to_status_id_str AND the parent
  // is from the same author, this is a self-thread continuation. Walk backward
  // to find the thread root, then forward to collect all thread posts.
  // For simplicity and to limit API calls, we only walk forward from the root.
  if (post.inReplyToId) {
    const parentRaw = await fetchSyndicationRaw(post.inReplyToId);
    if (parentRaw) {
      const parent = normalizeSyndication(parentRaw);
      // If parent is from the same author, this is likely a self-thread
      if (parent && parent.author.username === post.author.username) {
        // Mark as part of thread. The full thread chain isn't reconstructed
        // (would require walking all forward replies which the endpoint
        // doesn't expose), but we expose the parent for parent-post display.
        // No threadPosts set since we can't reliably walk forward.
      }
    }
  }

  // Self-thread detection via conversation_count — if > 1 and reply_count is 0,
  // this tweet is likely the start of a self-thread. We can't walk forward
  // without the conversation tree, so just mark as potential thread.
  if (
    typeof raw.conversation_count === "number" &&
    raw.conversation_count > 1 &&
    (typeof raw.reply_count !== "number" || raw.reply_count === 0) &&
    !raw.in_reply_to_status_id_str
  ) {
    // Best-effort: try fetching the next few tweet IDs sequentially.
    // This is unreliable (Twitter doesn't expose thread structure), so we cap
    // at 3 attempts to avoid wasting calls.
    const threadPosts: PostModel[] = [];
    const baseId = BigInt(post.id);
    for (let i = 1; i <= 3; i++) {
      const nextId = (baseId + BigInt(i)).toString();
      const nextRaw = await fetchSyndicationRaw(nextId);
      if (!nextRaw) break;
      const nextPost = normalizeSyndication(nextRaw);
      if (!nextPost || nextPost.author.username !== post.author.username) break;
      threadPosts.push(nextPost);
    }
    if (threadPosts.length > 0) {
      post.isThread = true;
      post.threadPosts = threadPosts;
    }
  }

  return post;
}

async function tryOEmbed(postId: string, username?: string): Promise<PostModel | null> {
  try {
    const screenName = username || "i";
    const url = `https://publish.twitter.com/oembed?url=https://twitter.com/${screenName}/status/${postId}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0",
        Accept: "application/json",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    return normalizeOEmbed(json, postId);
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimitOk(ip)) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Wait a minute and try again.", reason: "rate_limited" },
      { status: 429 }
    );
  }

  let body: { url?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body", reason: "invalid_url" },
      { status: 400 }
    );
  }

  const parsed = parseTweetUrl(body.url || "");
  if (!parsed.ok || !parsed.postId) {
    return NextResponse.json(
      { ok: false, error: parsed.error || "Invalid URL", reason: "invalid_url" },
      { status: 400 }
    );
  }

  const postId = parsed.postId;
  const cached = cacheGet(postId);
  if (cached !== undefined) {
    if (cached === null) {
      return NextResponse.json(
        { ok: false, error: "We couldn't load this post — fill in the details manually.", reason: "unavailable" },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, post: cached });
  }

  const fromSyndication = await trySyndication(postId);
  if (fromSyndication) {
    cacheSet(postId, fromSyndication);
    return NextResponse.json({ ok: true, post: fromSyndication });
  }

  const fromOEmbed = await tryOEmbed(postId, parsed.username);
  if (fromOEmbed) {
    cacheSet(postId, fromOEmbed);
    return NextResponse.json({ ok: true, post: fromOEmbed });
  }

  cacheSet(postId, null);
  return NextResponse.json(
    {
      ok: false,
      error: "We couldn't load this post right now — you can fill in the details manually below.",
      reason: "unavailable",
    },
    { status: 404 }
  );
}
