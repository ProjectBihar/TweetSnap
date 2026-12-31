import { z } from "zod";

/**
 * URL parsing — extract the post ID from a tweet/X URL.
 *
 * Accepts:
 *   https://x.com/{user}/status/{id}
 *   https://mobile.x.com/{user}/status/{id}
 *   https://twitter.com/{user}/status/{id}
 *   https://mobile.twitter.com/{user}/status/{id}
 *   https://x.com/i/web/status/{id}
 *   https://fxtwitter.com/{user}/status/{id} (and vxtwitter/fixupx/fixvx)
 *   https://x.com/{user}/status/{id}/photo/1
 *   https://x.com/{user}/status/{id}?s=20&t=abc
 *
 * Also supports extracting a valid tweet URL from pasted share text.
 */
const POST_ID_RE = /\/status\/(\d+)/i;

const ALLOWED_HOSTS = new Set([
  "x.com",
  "www.x.com",
  "mobile.x.com",
  "twitter.com",
  "www.twitter.com",
  "mobile.twitter.com",
  "fxtwitter.com",
  "www.fxtwitter.com",
  "vxtwitter.com",
  "www.vxtwitter.com",
  "fixupx.com",
  "www.fixupx.com",
  "fixvx.com",
  "www.fixvx.com",
]);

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
  if (!ALLOWED_HOSTS.has(host)) {
    return { ok: false, error: "URL must be from x.com or twitter.com" };
  }

  const m = POST_ID_RE.exec(parsed.pathname);
  if (!m) return { ok: false, error: "URL must contain a /status/{id} path" };
  const postId = m[1];
  if (!/^\d+$/.test(postId)) return { ok: false, error: "Post ID must be numeric" };

  const usernameMatch = /^\/([^/]+)\/status\//i.exec(parsed.pathname);
  const candidateUser = usernameMatch?.[1];
  const username =
    candidateUser && candidateUser.toLowerCase() !== "i" && candidateUser.toLowerCase() !== "web"
      ? candidateUser
      : undefined;

  return { ok: true, postId, username };
}

/** Find the first usable X/Twitter post URL inside text shared by another app. */
export function extractTweetUrl(input: string): string | null {
  const candidates =
    (input || "").match(
      /(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x\.com|twitter\.com|fxtwitter\.com|vxtwitter\.com|fixupx\.com|fixvx\.com)\/[^\s<>"']+/gi
    ) ?? [];

  for (const raw of candidates) {
    const candidate = raw
      .replace(/[\])}>.,!;:'"]+$/g, "")
      .replace(/^http:\/\//i, "https://");
    const normalized = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
    if (parseTweetUrl(normalized).ok) return normalized;
  }

  return null;
}
