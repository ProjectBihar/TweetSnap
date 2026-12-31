import { NextRequest, NextResponse } from "next/server";
import { parseTweetUrl } from "@/lib/fetch/urls";
import { acquirePost, isAbortError } from "@/lib/fetch/acquire";
import type { PostModel } from "@/models/post";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type CacheEntry = { value: PostModel; at: number };
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 128;
const CACHE_BY_ID = new Map<string, CacheEntry>();

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 60;
const RATE_LIMIT_MAX_KEYS = 1_024;
const RATE_LIMIT: Map<string, { count: number; at: number }> = new Map();

function cacheGet(id: string): PostModel | undefined {
  const e = CACHE_BY_ID.get(id);
  if (!e) return undefined;
  if (Date.now() - e.at > CACHE_TTL_MS) {
    CACHE_BY_ID.delete(id);
    return undefined;
  }
  return e.value;
}

function cacheSet(id: string, value: PostModel) {
  if (CACHE_BY_ID.size >= CACHE_MAX) {
    const oldest = CACHE_BY_ID.keys().next().value;
    if (oldest) CACHE_BY_ID.delete(oldest);
  }
  CACHE_BY_ID.set(id, { value, at: Date.now() });
}

function rateLimitOk(ip: string): boolean {
  const now = Date.now();
  if (RATE_LIMIT.size >= RATE_LIMIT_MAX_KEYS) {
    for (const [key, value] of RATE_LIMIT) {
      if (now - value.at > RATE_LIMIT_WINDOW_MS) RATE_LIMIT.delete(key);
    }
    while (RATE_LIMIT.size >= RATE_LIMIT_MAX_KEYS) {
      const oldest = RATE_LIMIT.keys().next().value as string | undefined;
      if (!oldest) break;
      RATE_LIMIT.delete(oldest);
    }
  }
  const e = RATE_LIMIT.get(ip);
  if (!e || now - e.at > RATE_LIMIT_WINDOW_MS) {
    RATE_LIMIT.set(ip, { count: 1, at: now });
    return true;
  }
  if (e.count >= RATE_LIMIT_MAX) return false;
  e.count++;
  return true;
}

function isAllowedBrowserRequest(req: NextRequest): boolean {
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === req.nextUrl.host;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  if (!isAllowedBrowserRequest(req)) {
    return NextResponse.json(
      { ok: false, error: "Cross-site requests are not allowed.", reason: "forbidden" },
      { status: 403 },
    );
  }
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimitOk(ip)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Too many requests. Wait a minute and try again.",
        reason: "rate_limited",
      },
      { status: 429 }
    );
  }

  let body: { url?: string; refresh?: boolean };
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

  const cached = body.refresh ? undefined : cacheGet(parsed.postId);
  if (cached) {
    return NextResponse.json({
      ok: true,
      post: cached,
      meta: { provider: "cache" },
    });
  }

  try {
    const result = await acquirePost(parsed.postId, parsed.username);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error, reason: "unavailable" },
        { status: 404 }
      );
    }
    cacheSet(parsed.postId, result.post);
    return NextResponse.json({
      ok: true,
      post: result.post,
      meta: result.meta,
    });
  } catch (e) {
    if (isAbortError(e)) {
      return NextResponse.json(
        { ok: false, error: "Request cancelled", reason: "fetch_failed" },
        { status: 408 }
      );
    }
    console.warn("[fetch-post]", e instanceof Error ? e.message : e);
    return NextResponse.json(
      {
        ok: false,
        error:
          "We couldn't load this post right now — you can fill in the details manually below.",
        reason: "unavailable",
      },
      { status: 404 }
    );
  }
}
