import { fetchJson } from "./http";
import { parseRawTweet } from "./schema";
import { normalizeSyndication, normalizeOEmbed } from "./normalize";
import type { PostModel } from "@/models/post";

function computeToken(id: string): string {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
}

const FEATURES = [
  "tfw_timeline_list:",
  "tfw_follower_count_sunset:true",
  "tfw_tweet_edit_backend:on",
  "tfw_refsrc_session:on",
  "tfw_fosnr_soft_interventions_enabled:on",
  "tfw_show_birdwatch_pivots_enabled:on",
  "tfw_show_business_verified_badge:on",
  "tfw_duplicate_scribes_to_settings:on",
  "tfw_use_profile_image_shape_enabled:on",
  "tfw_show_blue_verified_badge:on",
  "tfw_legacy_timeline_sunset:true",
  "tfw_show_gov_verified_badge:on",
  "tfw_show_business_affiliate_badge:on",
  "tfw_tweet_edit_frontend:on",
].join(";");

/** Single-tweet hydrate. No HTML scrape. No thread crawl. */
export async function hydrateSyndication(
  id: string,
  signal?: AbortSignal
): Promise<PostModel | null> {
  const token = computeToken(id);
  const url = `https://cdn.syndication.twimg.com/tweet-result?id=${encodeURIComponent(
    id
  )}&lang=en&features=${FEATURES}&token=${token}`;

  const res = await fetchJson(url, {
    timeoutMs: 4000,
    signal,
    retries: 2,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Accept: "application/json, text/javascript, */*; q=0.01",
    },
  });
  if (!res.ok) return null;
  try {
    const parsed = parseRawTweet(res.json);
    if (!parsed) return null;
    return normalizeSyndication(parsed);
  } catch {
    return null;
  }
}

export async function hydrateOEmbed(
  postId: string,
  username: string | undefined,
  signal?: AbortSignal
): Promise<PostModel | null> {
  const screenName = username || "i";
  const url = new URL("https://publish.x.com/oembed");
  url.searchParams.set("url", `https://x.com/${screenName}/status/${postId}`);
  url.searchParams.set("omit_script", "true");
  url.searchParams.set("dnt", "true");

  const res = await fetchJson(url.toString(), {
    timeoutMs: 4000,
    signal,
    retries: 1,
    maxBytes: 512 * 1024,
  });
  if (!res.ok) return null;
  try {
    return normalizeOEmbed(res.json, postId);
  } catch {
    return null;
  }
}
