"use client";

import type { PostModel } from "@/models/post";
import type { EditorState } from "@/models/editor";

export type FetchResult =
  | { ok: true; post: PostModel }
  | { ok: false; error: string; reason: "invalid_url" | "fetch_failed" | "unavailable" };

/**
 * Client-side fetch helper. Hits our own /api/fetch-post server proxy.
 * The server proxy avoids CORS issues and keeps the raw syndication endpoint
 * out of the client bundle.
 */
export async function fetchPostFromUrl(url: string): Promise<FetchResult> {
  if (!url) return { ok: false, error: "URL is required", reason: "invalid_url" };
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
    return { ok: true, post: json.post as PostModel };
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
