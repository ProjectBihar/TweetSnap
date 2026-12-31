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
  // Only transform pbs.twimg.com/media/ URLs (tweet images).
  // profile_images URLs (avatars) do NOT support ?format=&name= query params.
  if (!url.includes("pbs.twimg.com/media/")) return url;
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
 * If `note_tweet` is present but its text is missing, the result is marked as
 * possibly truncated so the editor can warn the user without pretending the
 * fallback is complete.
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
  const winner = candidates[0];

  // Strip t.co URLs that point to media (images/videos) or quoted tweets.
  // These are already rendered visually (images, quoted card), so leaving
  // them in the text produces broken-looking output like
  // "https://t.co/ABC https://t.co/DEF" at the end.
  const cleanedText = stripMediaUrls(winner.text, raw);

  return { text: cleanedText, source: winner.source };
}

/**
 * Strip t.co URLs from tweet text that correspond to media items or quoted
 * tweets. These are already rendered visually (images, quoted card), so
 * leaving them in the text produces broken-looking output.
 */
function stripMediaUrls(text: string, raw: RawTweet): string {
  if (!text) return text;

  const urlsToRemove: string[] = [];

  // Media URLs (from entities.media)
  for (const m of raw.entities?.media || []) {
    if (m.url) urlsToRemove.push(m.url);
  }

  // Quote tweet URLs — URLs that point to a twitter/x.com status
  for (const u of raw.entities?.urls || []) {
    if (/\/status\/\d+/.test(u.expanded_url || "")) {
      if (u.url) urlsToRemove.push(u.url);
    }
  }

  // Trailing link-card URL — X hides it from the body because the card shows it.
  const card = normalizeCard(raw);
  if (card && raw.entities?.urls?.length) {
    const trimmedText = text.trimEnd();
    const cardUrlNorm = (card.url || "").replace(/\/+$/, "").toLowerCase();
    for (const u of raw.entities.urls) {
      const candidates = [u.url, u.expanded_url].filter((s): s is string => !!s);
      const matchesCard =
        (cardUrlNorm && candidates.some((c) => c.replace(/\/+$/, "").toLowerCase() === cardUrlNorm)) ||
        (raw.entities.urls.length === 1 && !!u.url && trimmedText.endsWith(u.url));
      if (matchesCard && u.url && trimmedText.endsWith(u.url)) {
        urlsToRemove.push(u.url);
      }
    }
  }

  if (urlsToRemove.length === 0) return text;

  // Remove each t.co URL from the text.
  let result = text;
  for (const url of urlsToRemove) {
    // Use a global regex to remove all occurrences of this URL
    const escapedUrl = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result.replace(new RegExp(escapedUrl, "g"), "");
  }

  // Clean up: remove trailing whitespace, trailing newlines, double spaces
  result = result.replace(/[ \t]+/g, " ").replace(/\n[ \t]+/g, "\n").trim();

  return result;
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

    // For videos/gifs: collect ALL mp4 variants (highest bitrate first) so
    // the UI can offer a quality picker, and expose the exact duration.
    let videoUrl: string | undefined;
    let videoVariants: MediaItem["videoVariants"];
    let durationSec: number | undefined;
    if (type === "video" || type === "gif") {
      const variants = (m.video_info?.variants ?? [])
        .filter((v: AnyRecord) => v.content_type === "video/mp4")
        .sort((a: AnyRecord, b: AnyRecord) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
      videoUrl = variants[0]?.url;
      videoVariants = variants.map((v: AnyRecord) => {
        // Resolution is embedded in the CDN path: /vid/avc1/1280x720/<id>.mp4
        const dims = /\/(\d+)x(\d+)\//.exec(v.url || "");
        return {
          url: v.url as string,
          bitrate: typeof v.bitrate === "number" ? v.bitrate : 0,
          width: dims ? Number(dims[1]) : undefined,
          height: dims ? Number(dims[2]) : undefined,
        };
      });
      const ms = m.video_info?.duration_millis;
      if (typeof ms === "number" && ms > 0) {
        durationSec = Math.round(ms / 100) / 10; // one decimal
      }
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
      duration: durationSec,
      videoVariants: videoVariants?.length ? videoVariants : undefined,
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
  // Avatar URL: replace _normal (tiny 48px) with _400x400 for good display quality.
  // Twitter avatar URL format: https://pbs.twimg.com/profile_images/<id>/<hash>_normal.jpg
  // Size suffixes: _mini (24px), _normal (48px), _bigger (73px), _400x400, _200x200
  //
  // IMPORTANT: profile_images URLs do NOT support ?format=&name= query params
  // (those only work for /media/ URLs). Adding ?format=jpg&name=400x400 to a
  // profile_images URL returns 404. We must use the _400x400 suffix only.
  let avatarUrl = u.profile_image_url_https;
  if (avatarUrl) {
    // Replace any existing size suffix with _400x400 (good balance of size/quality).
    // For PNG export at 3x DPR, 400x400 is sufficient for a 48px avatar (48*3=144 < 400).
    avatarUrl = avatarUrl.replace(
      /_(normal|mini|bigger|200x200|400x400|reasonably_small|x96)\./,
      "_400x400."
    );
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
  const imageObj =
    bv.thumbnail_image_large?.image_value ||
    bv.thumbnail_image?.image_value;
  const imageUrl = imageObj?.url;
  const imageWidth = typeof imageObj?.width === "number" ? imageObj.width : undefined;
  const imageHeight = typeof imageObj?.height === "number" ? imageObj.height : undefined;
  const rawSiteName = bv.vanity_url?.string_value || bv.vanity_url;
  const siteName = typeof rawSiteName === "string" ? rawSiteName.replace(/^www\./i, "") : undefined;
  const url = card.url || bv.card_url?.string_value;
  if (!title && !description && !imageUrl) return undefined;
  const cardName = typeof card.name === "string" ? card.name.toLowerCase() : "";
  const isSummaryName = cardName.includes("summary") && !cardName.includes("large_image");
  const isSmallOrSquare =
    !!imageWidth && !!imageHeight && (imageWidth < 320 || imageWidth / imageHeight < 1.25);
  return {
    url: url || "",
    title: title || "",
    description,
    imageUrl,
    imageWidth,
    imageHeight,
    siteName,
    layout: !imageUrl || isSummaryName || isSmallOrSquare ? "summary" : "large",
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
  // (normalizeSyndication returns PostModel | null — map null to undefined
  // to match this function's contract.)
  return normalizeSyndication(raw.quoted_tweet) ?? undefined;
}

// ─────────────────────────────────────────────────────────────────────────────
// Main normalizer
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Normalize a raw syndication response into a PostModel.
 *
 * Returns null if the response doesn't contain a valid tweet.
 *
 * The primary FxTwitter adapter normally supplies complete long-form text.
 * This syndication fallback flags incomplete note tweets for manual review.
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
      ? " (note_tweet text missing — result may be truncated)"
      : "")
  );

  const createdAt = d.created_at
    ? new Date(d.created_at).toISOString()
    : new Date().toISOString();

  const media = normalizeMedia(d);
  const user = d.user || {};
  const quotedPost = normalizeQuotedPost(d);
  const parentPost = d.parent ? (normalizeSyndication(d.parent) ?? undefined) : undefined;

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
    parentPost,
    parentChain: parentPost ? [parentPost] : undefined,
    card: normalizeCard(d),
    isThread: !!parentPost, // set by caller after thread walking
    threadPosts: [], // set by caller after thread walking
    lang: d.lang,
    source: undefined, // syndication doesn't expose the source client string reliably
    textMayBeTruncated: !!d.note_tweet && !d.note_tweet.text && !d.full_text,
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
