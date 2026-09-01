"use client";

import type { PostModel } from "@/models/post";
import type { EditorState } from "@/models/editor";
import { parseTweetUrl } from "./urls";
import { acquireFromFxTwitter } from "./fxtwitter";
import { isAbortError } from "./http";

export type FetchResult =
  | { ok: true; post: PostModel }
  | { ok: false; error: string; reason: "invalid_url" | "fetch_failed" | "unavailable" | "aborted" };

const CLIENT_CACHE_TTL_MS = 10 * 60 * 1000;
const CLIENT_CACHE_KEY = "tweetsnap-post-cache-v2";

type ClientCacheEntry = { post: PostModel; at: number };

function getClientCache(): Map<string, ClientCacheEntry> {
  if (typeof window === "undefined") return new Map();
  try {
    const raw = sessionStorage.getItem(CLIENT_CACHE_KEY);
    if (!raw) return new Map();
    const arr = JSON.parse(raw) as [string, ClientCacheEntry][];
    const now = Date.now();
    return new Map(arr.filter(([, e]) => now - e.at < CLIENT_CACHE_TTL_MS));
  } catch {
    return new Map();
  }
}

function setClientCache(cache: Map<string, ClientCacheEntry>) {
  if (typeof window === "undefined") return;
  try {
    const arr = Array.from(cache.entries()).slice(-32);
    sessionStorage.setItem(CLIENT_CACHE_KEY, JSON.stringify(arr));
  } catch {
    /* quota */
  }
}

function cacheGet(id: string): PostModel | undefined {
  const entry = getClientCache().get(id);
  if (!entry) return undefined;
  if (Date.now() - entry.at > CLIENT_CACHE_TTL_MS) return undefined;
  return entry.post;
}

function cacheSet(id: string, post: PostModel) {
  const cache = getClientCache();
  cache.set(id, { post, at: Date.now() });
  setClientCache(cache);
}

const MAX_RETRIES = 2;
const RETRY_BACKOFF_MS = 2000;

/**
 * Browser-first FixTweet (residential IP, CORS), then our server
 * (syndication + oEmbed) if the public JSON API fails.
 */
export async function fetchPostFromUrl(
  url: string,
  signal?: AbortSignal
): Promise<FetchResult> {
  if (!url) return { ok: false, error: "URL is required", reason: "invalid_url" };

  const parsed = parseTweetUrl(url);
  if (!parsed.ok || !parsed.postId) {
    return { ok: false, error: parsed.error || "Invalid URL", reason: "invalid_url" };
  }
  const id = parsed.postId;

  const cached = cacheGet(id);
  if (cached) return { ok: true, post: cached };

  return runFetch(url, id, signal);
}

async function runFetch(
  url: string,
  id: string,
  signal?: AbortSignal
): Promise<FetchResult> {
  try {
    const fromFx = await acquireFromFxTwitter(id, { signal });
    if (fromFx) {
      cacheSet(id, fromFx);
      return { ok: true, post: fromFx };
    }
  } catch (e) {
    if (isAbortError(e) || signal?.aborted) {
      return { ok: false, error: "Aborted", reason: "aborted" };
    }
  }

  let lastError = "";
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (signal?.aborted) return { ok: false, error: "Aborted", reason: "aborted" };
    try {
      const res = await fetch("/api/fetch-post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
        signal,
      });

      if (!res.ok) {
        const text = await res.text().catch(() => "");
        if (
          text.includes("sandbox is inactive") ||
          text.includes("FUNCTION_INVOCATION_TIMEOUT")
        ) {
          lastError = "Server is warming up — retrying...";
          if (attempt < MAX_RETRIES) {
            await new Promise((r) => setTimeout(r, RETRY_BACKOFF_MS));
            continue;
          }
        }
        if (res.status === 429 || res.status === 404) {
          try {
            const json = JSON.parse(text);
            return {
              ok: false,
              error: json.error || text || `HTTP ${res.status}`,
              reason: json.reason || "fetch_failed",
            };
          } catch {
            return { ok: false, error: text || `HTTP ${res.status}`, reason: "fetch_failed" };
          }
        }
        lastError = text || `HTTP ${res.status}`;
        if (attempt < MAX_RETRIES) {
          await new Promise((r) => setTimeout(r, RETRY_BACKOFF_MS));
          continue;
        }
        return { ok: false, error: lastError, reason: "fetch_failed" };
      }

      const json = await res.json();
      if (!json.ok) {
        return {
          ok: false,
          error: json.error || "Unknown error",
          reason: json.reason || "fetch_failed",
        };
      }
      const post = json.post as PostModel;
      cacheSet(id, post);
      return { ok: true, post };
    } catch (e) {
      if (isAbortError(e) || signal?.aborted) {
        return { ok: false, error: "Aborted", reason: "aborted" };
      }
      lastError = e instanceof Error ? e.message : "Network error";
      if (attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, RETRY_BACKOFF_MS));
        continue;
      }
    }
  }

  return {
    ok: false,
    error: lastError || "Network error",
    reason: "fetch_failed",
  };
}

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
