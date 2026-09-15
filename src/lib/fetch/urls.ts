import { z } from "zod";

/**
 * URL parsing — extract the post ID from a tweet/X URL.
 *
 * Accepts:
 *   https://x.com/{user}/status/{id}
 *   https://twitter.com/{user}/status/{id}
 *   https://x.com/{user}/status/{id}/photo/1
 *   https://x.com/{user}/status/{id}?s=20&t=abc
 *   https://t.co/abc123  → not supported (would require a HEAD request to resolve)
 *
 * Returns the numeric ID as a string, or null if invalid.
 */
const POST_ID_RE = /\/status\/(\d+)/i;

export const UrlParseResultSchema = z.object({
  ok: z.boolean(),
  postId: z.string().optional(),
  username: z.string().optional(),
  error: z.string().optional(),
});
export type UrlParseResult = z.infer<typeof UrlParseResultSchema>;

export function parseTweetUrl(input: string): UrlParseResult {
  const url = (input || "").trim();
  if (!url) return { ok: false, error: "Empty URL" };

  let parsed: URL | null = null;
  try {
    parsed = new URL(url.startsWith("http") ? url : `https://${url}`);
  } catch {
    return { ok: false, error: "Not a valid URL" };
  }

  const host = parsed.hostname.toLowerCase();
  const isTwitter = host === "twitter.com" || host === "www.twitter.com" || host === "mobile.twitter.com";
  const isX = host === "x.com" || host === "www.x.com";
  if (!isTwitter && !isX) {
    return { ok: false, error: "URL must be from x.com or twitter.com" };
  }

  const m = POST_ID_RE.exec(parsed.pathname);
  if (!m) return { ok: false, error: "URL must contain a /status/{id} path" };
  const postId = m[1];
  // Twitter IDs have been snowflake-based since 2010 (typically 18-19 digits),
  // but very old tweets have short numeric IDs (e.g. tweet 20 is Jack Dorsey's
  // first tweet). Accept any positive integer.
  if (!/^\d+$/.test(postId)) return { ok: false, error: "Post ID must be numeric" };

  const usernameMatch = /^\/([^/]+)\/status\//i.exec(parsed.pathname);
  const username = usernameMatch?.[1] && usernameMatch[1] !== "i" ? usernameMatch[1] : undefined;

  return { ok: true, postId, username };
}

/** Find the first usable X/Twitter post URL inside text shared by another app. */
export function extractTweetUrl(input: string): string | null {
  const candidates = (input || "").match(/(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/[^\s<>"']+/gi) ?? [];

  for (const raw of candidates) {
    const candidate = raw
      .replace(/[\])}>.,!;:'"]+$/g, "")
      .replace(/^http:\/\//i, "https://");
    const normalized = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
    if (parseTweetUrl(normalized).ok) return normalized;
  }

  return null;
}
