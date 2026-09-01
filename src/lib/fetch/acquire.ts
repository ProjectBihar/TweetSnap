import type { PostModel } from "@/models/post";
import { isAbortError } from "./http";
import { acquireFromFxTwitter } from "./fxtwitter";
import { hydrateOEmbed, hydrateSyndication } from "./hydrate";

export type AcquireMeta = {
  provider: "fxtwitter" | "syndication" | "oembed";
};

export type AcquireResult =
  | { ok: true; post: PostModel; meta: AcquireMeta }
  | { ok: false; error: string };

/**
 * Gold-standard acquire order:
 *   1. FixTweet JSON (thread + status) — competitor primary, CORS-friendly
 *   2. Syndication widget JSON — structured single tweet, no HTML
 *   3. oEmbed — last-resort text/author
 *
 * HTML scraping of x.com is intentionally not in this path.
 */
export async function acquirePost(
  id: string,
  username?: string,
  signal?: AbortSignal
): Promise<AcquireResult> {
  try {
    const fromFx = await acquireFromFxTwitter(id, { signal });
    if (fromFx) {
      return { ok: true, post: fromFx, meta: { provider: "fxtwitter" } };
    }
  } catch (e) {
    if (isAbortError(e)) throw e;
  }

  try {
    const fromSyn = await hydrateSyndication(id, signal);
    if (fromSyn) {
      return { ok: true, post: fromSyn, meta: { provider: "syndication" } };
    }
  } catch (e) {
    if (isAbortError(e)) throw e;
  }

  try {
    const fromOe = await hydrateOEmbed(id, username, signal);
    if (fromOe && fromOe.text) {
      return { ok: true, post: fromOe, meta: { provider: "oembed" } };
    }
  } catch (e) {
    if (isAbortError(e)) throw e;
  }

  return {
    ok: false,
    error:
      "We couldn't load this post right now — you can fill in the details manually below.",
  };
}

export { isAbortError } from "./http";
