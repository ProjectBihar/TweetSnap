import type { PostModel, MediaItem, Author, Metrics, Entity, VerifiedVariant } from "@/models/post";
import { formatTimeLabel, formatDateLabel } from "@/lib/sanitize";
import type { RawTweet } from "./schema";

/**
 * Normalize a raw syndication response into our internal PostModel.
 *
 * CRITICAL RULES:
 *   1. NEVER throw — degrade gracefully on missing fields.
 *   2. NEVER treat the `text` field as authoritative — use chooseFullText().
 *   3. ALWAYS read `quoted_tweet` (the bug was that this was being skipped).
 *   4. ALWAYS read `mediaDetails` (NOT `extended_entities.media` — that's legacy).
 *   5. Log which text candidate was used (for debugging).
 *
 * Thread posts and parent posts are attached by the caller (the route handler)
 * — the normalizer itself only normalizes a single tweet + its embedded
 * quoted_tweet.
 */

type AnyRecord = Record<string, any>;

/**
 * Convert a Twitter image URL to its full-resolution variant.
 *
 * Twitter's image CDN (pbs.twimg.com) supports URL params to request
 * different sizes. The default (no param) may serve a downscaled variant.
 * Appending `?name=orig` forces the CDN to serve the original uploaded
 * image at its full resolution.
 *
 * Also detects the format from the URL extension (jpg/png/webp) and
 * explicitly requests it via `?format=...&name=orig` for reliability.
 *
 * Examples:
 *   https://pbs.twimg.com/media/ABC.jpg → ?format=jpg&name=orig
 *   https://pbs.twimg.com/media/ABC.png → ?format=png&name=orig
 */
function toFullResImageUrl(url: string): string {
  if (!url) return url;
  // Only transform pbs.twimg.com URLs.
  if (!url.includes("pbs.twimg.com")) return url;
  // Don't double-append if there's already a query string.
  if (url.includes("?")) return url;
  // Detect format from extension.
  const extMatch = /\.([a-zA-Z]{3,4})$/.exec(url);
  const format = extMatch?.[1].toLowerCase() || "jpg";
  return `${url}?format=${format}&name=orig`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Fix 1: Full text extraction — keep the longest candidate
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Choose the full text of a tweet from all possible fields.
 *
 * Candidate fields (checked in order of preference):
 *   1. `note_tweet.text` — long-form posts (the extended text field).
 *   2. `full_text` — legacy extended-tweet compatibility field.
 *   3. `text` — default/short field (may be truncated for note tweets).
 *
 * We keep the LONGEST candidate because the syndication endpoint sometimes
 * truncates `text` but leaves `note_tweet.text` or `full_text` intact.
 *
 * If `note_tweet` is present but `note_tweet.text` is missing, the caller
 * should scrape x.com to fetch the full text — that's a separate code path.
 *
 * @returns { text, source } — the text and which field it came from.
 */
export function chooseFullText(raw: RawTweet): { text: string; source: string } {
  const candidates: { text: string; source: string }[] = [];

  if (raw.note_tweet?.text) {
    candidates.push({ text: raw.note_tweet.text, source: "note_tweet.text" });
  }
  if (raw.full_text) {
    candidates.push({ text: raw.full_text, source: "full_text" });
  }
  if (raw.text) {
    candidates.push({ text: raw.text, source: "text" });
  }

  if (candidates.length === 0) return { text: "", source: "none" };

  // Sort longest first.
  candidates.sort((a, b) => b.text.length - a.text.length);
  return candidates[0];
}

// ─────────────────────────────────────────────────────────────────────────────
// Fix 3: Media extraction — use mediaDetails, sort video variants by bitrate
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Extract media from the raw tweet. Uses `mediaDetails` (canonical) with
 * fallback to `photos` for image-only tweets.
 *
 * For videos: filter to `video/mp4` variants and pick the highest bitrate.
 */
export function normalizeMedia(raw: RawTweet): MediaItem[] {
  const out: MediaItem[] = [];
  const sources: AnyRecord[] = [];

  // Primary: mediaDetails (canonical array).
  if (raw.mediaDetails && raw.mediaDetails.length > 0) {
    sources.push(...raw.mediaDetails);
  }

  // Fallback: photos (for tweets with only images).
  if (sources.length === 0 && raw.photos && raw.photos.length > 0) {
    for (const p of raw.photos) {
      sources.push({
        type: "photo",
        media_url_https: p.url,
        original_info: { width: p.width, height: p.height },
        ext_alt_text: p.alt_text,
      });
    }
  }

  // Last resort: extended_entities.media (legacy path).
  if (sources.length === 0 && raw.extended_entities?.media) {
    sources.push(...raw.extended_entities.media);
  }

  for (const m of sources) {
    if (!m || typeof m !== "object") continue;
    const url = m.media_url_https || m.media_url;
    if (!url) continue;

    let type: "image" | "video" | "gif" = "image";
    if (m.type === "video") type = "video";
    else if (m.type === "animated_gif") type = "gif";

    // For videos/gifs: pick the highest-bitrate mp4 variant.
    let videoUrl: string | undefined;
    if (type === "video" || type === "gif") {
      const variants = (m.video_info?.variants ?? [])
        .filter((v: AnyRecord) => v.content_type === "video/mp4")
        .sort((a: AnyRecord, b: AnyRecord) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
      videoUrl = variants[0]?.url;
    }

    out.push({
      type,
      // For images: append ?name=orig to force full resolution from Twitter's CDN.
      // Without this, the CDN may serve a smaller variant by default.
      url: type === "image" ? toFullResImageUrl(url) : (videoUrl ?? url),
      width: m.original_info?.width,
      height: m.original_info?.height,
      alt: m.ext_alt_text,
      posterUrl: type !== "image" ? toFullResImageUrl(url) : undefined,
    });
  }

  // Dedupe by URL.
  const seen = new Set<string>();
  return out.filter((m) => {
    if (seen.has(m.url)) return false;
    seen.add(m.url);
    return true;
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Author + verified variant extraction
// ─────────────────────────────────────────────────────────────────────────────

function resolveVerifiedVariant(user: AnyRecord): VerifiedVariant | undefined {
  if (user.verified_type === "Business") return "gold";
  if (user.verified_type === "Government") return "gray";
  if (user.is_blue_verified || user.verified) return "blue";
  return undefined;
}

function normalizeAuthor(user: AnyRecord | undefined): Author {
  const u = user || {};
  // Avatar: replace _normal (tiny) with _400x400 for display, but for export
  // we want even larger. Use _original if available, else _400x400.
  // Twitter avatar URL format: https://pbs.twimg.com/profile_images/<id>/<hash>_normal.jpg
  // Size suffixes: _mini (24px), _normal (48px), _bigger (73px), _400x400, _200x200, _original
  let avatarUrl = u.profile_image_url_https;
  if (avatarUrl) {
    // Strip any existing size suffix, then add _400x400 (good balance of size/quality).
    // For PNG export at 3x DPR, 400x400 is sufficient for a 48px avatar (48*3=144 < 400).
    avatarUrl = avatarUrl
      .replace(/_(normal|mini|bigger|200x200|400x400|reasonably_small|x96)\./, "_400x400.")
      .replace(/_original\./, "_400x400.");
    // Append format=jpg&name=400x400 for explicit sizing.
    if (!avatarUrl.includes("?") && avatarUrl.includes("pbs.twimg.com")) {
      const ext = avatarUrl.endsWith(".png") ? "png" : "jpg";
      avatarUrl = `${avatarUrl}?format=${ext}&name=400x400`;
    }
  }
  return {
    id: u.id_str || "",
    name: u.name || "Unknown",
    username: u.screen_name || "unknown",
    avatarUrl,
    verified: !!(u.is_blue_verified || u.verified || u.verified_type),
    verifiedVariant: resolveVerifiedVariant(u),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Entity extraction (mentions, hashtags, URLs, cashtags)
// ─────────────────────────────────────────────────────────────────────────────

function normalizeEntities(raw: RawTweet): Entity[] | undefined {
  const e = raw.entities;
  if (!e) return undefined;
  const out: Entity[] = [];

  for (const u of e.urls ?? []) {
    if (u.expanded_url || u.url) {
      out.push({
        type: "url",
        text: u.display_url || u.url || "",
        url: u.expanded_url || u.url,
      });
    }
  }
  for (const m of e.user_mentions ?? []) {
    if (m.screen_name) {
      out.push({
        type: "mention",
        text: `@${m.screen_name}`,
        url: `https://x.com/${m.screen_name}`,
      });
    }
  }
  for (const h of e.hashtags ?? []) {
    if (h.text) {
      out.push({
        type: "hashtag",
        text: `#${h.text}`,
        url: `https://x.com/hashtag/${h.text}`,
      });
    }
  }
  for (const s of e.symbols ?? []) {
    if (s.text) {
      out.push({
        type: "cashtag",
        text: `$${s.text}`,
        url: `https://x.com/search?q=%24${s.text}`,
      });
    }
  }

  return out.length > 0 ? out : undefined;
}

// ─────────────────────────────────────────────────────────────────────────────
// Metrics extraction
// ─────────────────────────────────────────────────────────────────────────────

function normalizeMetrics(raw: RawTweet): Metrics {
  return {
    replies: typeof raw.reply_count === "number" ? raw.reply_count : undefined,
    reposts: typeof raw.retweet_count === "number" ? raw.retweet_count : undefined,
    likes: typeof raw.favorite_count === "number" ? raw.favorite_count : undefined,
    views: raw.view_count ? Number(raw.view_count) : undefined,
    bookmarks: typeof raw.bookmark_count === "number" ? raw.bookmark_count : undefined,
    quotes: typeof raw.quote_count === "number" ? raw.quote_count : undefined,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Link card extraction (unfurls)
// ─────────────────────────────────────────────────────────────────────────────

function normalizeCard(raw: RawTweet): PostModel["card"] | undefined {
  const card = raw.card;
  if (!card || typeof card !== "object") return undefined;
  const bv = card.binding_values || {};
  const title = bv.title?.string_value || bv.title;
  const description = bv.description?.string_value || bv.description;
  const imageUrl =
    bv.thumbnail_image_large?.image_value?.url ||
    bv.thumbnail_image?.image_value?.url;
  const siteName = bv.vanity_url?.string_value || bv.vanity_url;
  const url = card.url || bv.card_url?.string_value;
  if (!title && !description && !imageUrl) return undefined;
  return {
    url: url || "",
    title: title || "",
    description,
    imageUrl,
    siteName,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Quoted post extraction — Fix 2: first-class object, recursive
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Normalize the quoted tweet. Returns undefined if no quote is present.
 *
 * The caller is responsible for:
 *   - Detecting quote tweets via URL entities when `quoted_tweet` is absent
 *     (the route handler does this).
 *   - Capping recursion at 2 levels (a quote of a quote).
 *   - Rendering an "unavailable" placeholder when the quote fetch fails.
 */
function normalizeQuotedPost(raw: RawTweet): PostModel | undefined {
  if (!raw.quoted_tweet) return undefined;
  // Recursively normalize the quoted tweet.
  return normalizeSyndication(raw.quoted_tweet);
}

// ─────────────────────────────────────────────────────────────────────────────
// Main normalizer
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Normalize a raw syndication response into a PostModel.
 *
 * Returns null if the response doesn't contain a valid tweet.
 *
 * NOTE: This function does NOT fetch the full text of note tweets from x.com.
 * The caller (route handler) must check if `note_tweet` is present but
 * `note_tweet.text` is missing, and if so, call the x.com scraper to fetch
 * the full text and overwrite `post.text` before returning to the client.
 */
export function normalizeSyndication(raw: unknown): PostModel | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as RawTweet;
  if (!d.id_str && !d.id) return null;

  // Choose full text — log which candidate was used.
  const { text, source } = chooseFullText(d);
  console.log(
    `[normalize] tweet ${d.id_str}: text length=${text.length}, source=${source}` +
    (d.note_tweet && !d.note_tweet.text
      ? " (note_tweet present but .text missing — caller should scrape x.com)"
      : "")
  );

  const createdAt = d.created_at
    ? new Date(d.created_at).toISOString()
    : new Date().toISOString();

  const media = normalizeMedia(d);
  const user = d.user || {};
  const quotedPost = normalizeQuotedPost(d);

  // Extract in-reply-to username from entities.mentions if available.
  let inReplyToUsername: string | undefined;
  if (d.in_reply_to_status_id_str) {
    const mentions = d.entities?.user_mentions || [];
    const firstMention = mentions.find(
      (m) => m.id_str === d.in_reply_to_user_id_str
    );
    inReplyToUsername = firstMention?.screen_name || d.in_reply_to_screen_name;
  }

  return {
    id: d.id_str || String(d.id || ""),
    text,
    author: normalizeAuthor(user),
    metrics: normalizeMetrics(d),
    createdAt,
    media,
    entities: normalizeEntities(d),
    inReplyToId: d.in_reply_to_status_id_str || undefined,
    inReplyToUsername,
    quotedPost,
    card: normalizeCard(d),
    isThread: false, // set by caller after thread walking
    threadPosts: [], // set by caller after thread walking
    lang: d.lang,
    source: undefined, // syndication doesn't expose the source client string reliably
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// oEmbed fallback normalizer
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Build a minimal PostModel from an oEmbed response (fallback path).
 * Only author + text are reliably available; everything else is undefined.
 */
export function normalizeOEmbed(raw: unknown, postId: string): PostModel {
  if (!raw || typeof raw !== "object") {
    return {
      id: postId,
      text: "",
      author: { id: "", name: "Unknown", username: "unknown" },
      metrics: {},
      createdAt: new Date().toISOString(),
      media: [],
      isThread: false,
      threadPosts: [],
    };
  }
  const d = raw as AnyRecord;
  const textMatch = /<blockquote[^>]*>([\s\S]*?)<\/blockquote>/i.exec(
    d.html || ""
  );
  let text = "";
  if (textMatch) {
    text = textMatch[1]
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/— .*$/, "") // strip the "— Author (@user) date" footer
      .trim();
  }
  const authorName = d.author_name || "Unknown";
  const usernameMatch =
    /twitter\.com\/([^/]+)$/i.exec(d.author_url || "") ||
    /x\.com\/([^/]+)$/i.exec(d.author_url || "");
  const username = usernameMatch?.[1] || authorName;
  return {
    id: postId,
    text,
    author: { id: "", name: authorName, username, verified: false },
    metrics: {},
    createdAt: new Date().toISOString(),
    media: [],
    isThread: false,
    threadPosts: [],
  };
}

export function deriveLabels(post: PostModel): {
  timeLabel: string;
  dateLabel: string;
} {
  return {
    timeLabel: formatTimeLabel(post.createdAt),
    dateLabel: formatDateLabel(post.createdAt),
  };
}
