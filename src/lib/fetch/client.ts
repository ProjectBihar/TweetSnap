"use client";

import type { PostModel } from "@/models/post";
import type { EditorState } from "@/models/editor";

export type FetchResult =
  | { ok: true; post: PostModel }
  | { ok: false; error: string; reason: "invalid_url" | "fetch_failed" | "unavailable" };

// ─────────────────────────────────────────────────────────────────────────────
// CLIENT-SIDE CACHE
// ─────────────────────────────────────────────────────────────────────────────
// SessionStorage cache for fetched posts. This makes re-visiting a previously
// fetched tweet INSTANT (no network round-trip at all).
//
// TTL: 10 minutes (matches server cache TTL)
// Storage: sessionStorage (cleared when tab closes — avoids stale data across sessions)
//
const CLIENT_CACHE_TTL_MS = 10 * 60 * 1000;
const CLIENT_CACHE_KEY = "tweetsnap-post-cache";

type ClientCacheEntry = { post: PostModel; at: number };

function getClientCache(): Map<string, ClientCacheEntry> {
  if (typeof window === "undefined") return new Map();
  try {
    const raw = sessionStorage.getItem(CLIENT_CACHE_KEY);
    if (!raw) return new Map();
    const arr = JSON.parse(raw) as [string, ClientCacheEntry][];
    // Prune expired entries
    const now = Date.now();
    const valid = arr.filter(([, e]) => now - e.at < CLIENT_CACHE_TTL_MS);
    return new Map(valid);
  } catch {
    return new Map();
  }
}

function setClientCache(cache: Map<string, ClientCacheEntry>) {
  if (typeof window === "undefined") return;
  try {
    // Cap at 32 entries (LRU-ish — we just take the most recent 32)
    const arr = Array.from(cache.entries()).slice(-32);
    sessionStorage.setItem(CLIENT_CACHE_KEY, JSON.stringify(arr));
  } catch {
    // Storage full or unavailable — silently skip
  }
}

function clientCacheGet(url: string): PostModel | undefined {
  const cache = getClientCache();
  const entry = cache.get(url);
  if (!entry) return undefined;
  if (Date.now() - entry.at > CLIENT_CACHE_TTL_MS) return undefined;
  return entry.post;
}

function clientCacheSet(url: string, post: PostModel) {
  const cache = getClientCache();
  cache.set(url, { post, at: Date.now() });
  setClientCache(cache);
}

/**
 * Client-side fetch helper. Hits our own /api/fetch-post server proxy.
 * The server proxy avoids CORS issues and keeps the raw syndication endpoint
 * out of the client bundle.
 *
 * CACHING: checks the client-side sessionStorage cache first. If hit, returns
 * immediately (no network round-trip). If miss, hits the server (which has its
 * own cache) and stores the result in the client cache for next time.
 */
export async function fetchPostFromUrl(url: string): Promise<FetchResult> {
  if (!url) return { ok: false, error: "URL is required", reason: "invalid_url" };

  // Check client cache first — instant return on hit
  const cached = clientCacheGet(url);
  if (cached) {
    return { ok: true, post: cached };
  }

  try {
    const res = await fetch("/api/fetch-post", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { ok: false, error: text || `HTTP ${res.status}`, reason: "fetch_failed" };
    }
    const json = await res.json();
    if (!json.ok) {
      return { ok: false, error: json.error || "Unknown error", reason: json.reason || "fetch_failed" };
    }
    const post = json.post as PostModel;
    // Store in client cache for next time
    clientCacheSet(url, post);
    return { ok: true, post };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Network error",
      reason: "fetch_failed",
    };
  }
}

/**
 * Convenience: load a fetched post into the editor store (preserves appearance
 * and output prefs, only replaces content fields).
 */
export function applyPostToState(
  state: EditorState,
  post: PostModel
): EditorState {
  return {
    ...state,
    post,
    content: {
      ...state.content,
      text: post.text,
      displayName: post.author.name,
      username: post.author.username,
      avatarUrl: post.author.avatarUrl,
      verified: post.author.verified ?? false,
      replies: post.metrics.replies,
      reposts: post.metrics.reposts,
      likes: post.metrics.likes,
      views: post.metrics.views,
      timeLabel: new Date(post.createdAt).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }),
      dateLabel: new Date(post.createdAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      }),
    },
  };
}
