import { NextRequest, NextResponse } from "next/server";
import { parseTweetUrl } from "@/lib/fetch/urls";
import {
  normalizeSyndication,
  normalizeOEmbed,
  SyndicationResponseSchema,
  deriveLabels,
} from "@/lib/fetch/normalize";
import type { PostModel } from "@/models/post";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * /api/fetch-post
 *
 * Thin server proxy. No secrets, no paid calls. Calls the free syndication
 * endpoint (primary) → oEmbed (fallback). Returns a normalized PostModel or
 * a clear failure reason.
 *
 * Caching: small in-memory LRU with TTL ~10 minutes, keyed by post ID. Single
 * user → no rate-limit risk, no paid KV needed.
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
const RATE_LIMIT_MAX = 30;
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

async function trySyndication(postId: string): Promise<PostModel | null> {
  try {
    const url = `https://cdn.syndication.twimg.com/tweet-result?id=${postId}&token=0`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; TweetSnap/1.0)",
        Accept: "application/json",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    const parsed = SyndicationResponseSchema.safeParse(json);
    if (!parsed.success) return null;
    const post = normalizeSyndication(json);
    void deriveLabels(post);
    return post;
  } catch {
    return null;
  }
}

async function tryOEmbed(postId: string, username?: string): Promise<PostModel | null> {
  try {
    const screenName = username || "i";
    const url = `https://publish.twitter.com/oembed?url=https://twitter.com/${screenName}/status/${postId}`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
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
