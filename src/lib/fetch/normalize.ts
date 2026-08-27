import type { PostModel } from "@/models/post";
import { formatTimeLabel, formatDateLabel } from "@/lib/sanitize";

/**
 * Defensive normalization of the unofficial syndication endpoint response.
 *
 * IMPORTANT: The endpoint's shape is unofficial and varies between tweets.
 * We do NOT use a strict Zod schema here — instead we defensively pick fields
 * and fall back to "" / undefined / [] for anything missing. This is more
 * robust than strict validation, which was rejecting valid responses that
 * contained quotes or threads.
 */

type AnyRecord = Record<string, any>;

/**
 * Resolve the verified variant from the raw author object.
 * Returns "blue" (default), "gold" (business), or "gray" (government).
 *
 * The syndication endpoint exposes this via:
 *   - user.verified_type === "Business"  → gold
 *   - user.verified_type === "Government" → gray
 *   - user.is_blue_verified === true     → blue
 *   - user.verified === true (legacy)    → blue
 */
function resolveVerifiedVariant(user: AnyRecord): "blue" | "gold" | "gray" | undefined {
  if (user.verified_type === "Business") return "gold";
  if (user.verified_type === "Government") return "gray";
  if (user.is_blue_verified || user.verified) return "blue";
  return undefined;
}

export function normalizeSyndication(raw: unknown): PostModel | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as AnyRecord;
  if (!d.id_str && !d.id) return null;

  const text = (d.full_text || d.text || "").toString();
  const createdAt = d.created_at
    ? new Date(d.created_at).toISOString()
    : new Date().toISOString();
  const media = extractMedia(d);
  const user = d.user || {};

  // Quoted tweet — syndication embeds this as `quoted_tweet` for quote tweets.
  let quotedPost: PostModel | undefined;
  if (d.quoted_tweet) {
    quotedPost = normalizeQuoted(d.quoted_tweet);
  }

  // Extract in-reply-to username from entities (mentions) if available,
  // matching the in_reply_to_status_id_str.
  let inReplyToUsername: string | undefined;
  if (d.in_reply_to_status_id_str) {
    const mentions = d.entities?.mentions || [];
    const firstMention = mentions.find((m: AnyRecord) => m.id_str === d.in_reply_to_user_id_str);
    inReplyToUsername = firstMention?.screen_name;
  }

  return {
    id: d.id_str || String(d.id || ""),
    text,
    author: {
      id: user.id_str || "",
      name: user.name || "Unknown",
      username: user.screen_name || "unknown",
      avatarUrl: user.profile_image_url_https
        ? user.profile_image_url_https.replace(/_normal\./, "_400x400.")
        : undefined,
      verified: !!(user.is_blue_verified || user.verified || user.verified_type),
      verifiedVariant: resolveVerifiedVariant(user),
    },
    metrics: {
      replies: typeof d.reply_count === "number" ? d.reply_count : undefined,
      reposts: typeof d.retweet_count === "number" ? d.retweet_count : undefined,
      likes: typeof d.favorite_count === "number" ? d.favorite_count : undefined,
      views: d.view_count ? Number(d.view_count) : undefined,
      bookmarks: typeof d.bookmark_count === "number" ? d.bookmark_count : undefined,
      quotes: typeof d.quote_count === "number" ? d.quote_count : undefined,
    },
    createdAt,
    media,
    entities: extractEntities(d),
    inReplyToId: d.in_reply_to_status_id_str || undefined,
    inReplyToUsername,
    quotedPost,
    card: extractCard(d),
    isThread: false,
    threadPosts: [],
    lang: d.lang,
    source: d.source,
  };
}

/**
 * Extract rich-text entities from the syndication response. Used by the
 * renderer to color mentions/hashtags/URLs appropriately.
 *
 * Note: the TweetText component already does its own regex-based parsing
 * as a fallback, so this is supplementary. If `entities` is missing or
 * sparse, the renderer still works correctly.
 */
function extractEntities(d: AnyRecord): any[] | undefined {
  const e = d.entities;
  if (!e) return undefined;
  const out: any[] = [];
  for (const url of e.urls || []) {
    out.push({
      type: "url",
      text: url.url,
      url: url.expanded_url || url.url,
    });
  }
  for (const m of e.mentions || []) {
    out.push({
      type: "mention",
      text: `@${m.screen_name}`,
      url: `https://x.com/${m.screen_name}`,
    });
  }
  for (const h of e.hashtags || []) {
    out.push({
      type: "hashtag",
      text: `#${h.text}`,
      url: `https://x.com/hashtag/${h.text}`,
    });
  }
  for (const c of e.symbols || []) {
    out.push({
      type: "cashtag",
      text: `$${c.text}`,
      url: `https://x.com/search?q=%24${c.text}`,
    });
  }
  return out.length > 0 ? out : undefined;
}

/**
 * Extract link card preview (unfurl) from the syndication response.
 * Twitter exposes this under `card` for tweets that share article links.
 */
function extractCard(d: AnyRecord): PostModel["card"] | undefined {
  const card = d.card;
  if (!card || typeof card !== "object") return undefined;
  // The card structure varies; we attempt to extract the common fields.
  const bindingValues = card.binding_values || {};
  const title = bindingValues.title?.string_value || bindingValues.title;
  const description = bindingValues.description?.string_value || bindingValues.description;
  const imageUrl = bindingValues.thumbnail_image_large?.image_value?.url
    || bindingValues.thumbnail_image?.image_value?.url;
  const siteName = bindingValues.vanity_url?.string_value || bindingValues.vanity_url;
  const url = card.url || bindingValues.card_url?.string_value;
  if (!title && !description && !imageUrl) return undefined;
  return {
    url: url || "",
    title: title || "",
    description,
    imageUrl,
    siteName,
  };
}

function extractMedia(d: AnyRecord): PostModel["media"] {
  const out: PostModel["media"] = [];
  // Try multiple possible locations — the endpoint's shape varies.
  const sources: AnyRecord[] = [].concat(
    d.extended_entities?.media || [],
    d.entities?.media || [],
    d.photos || []
  );
  for (const m of sources) {
    if (!m || typeof m !== "object") continue;
    const url = m.media_url_https || m.media_url;
    if (!url) continue;
    let type: "image" | "video" | "gif" = "image";
    if (m.type === "video") type = "video";
    else if (m.type === "animated_gif") type = "gif";
    out.push({
      type,
      url,
      width: m.original_info?.width,
      height: m.original_info?.height,
      alt: m.alt_text,
    });
  }
  // Dedupe by URL
  const seen = new Set<string>();
  return out.filter((m) => {
    if (seen.has(m.url)) return false;
    seen.add(m.url);
    return true;
  });
}

function normalizeQuoted(t: AnyRecord): PostModel {
  const text = (t.full_text || t.text || "").toString();
  const user = t.user || {};
  const media = extractMedia(t);
  return {
    id: t.id_str || "",
    text,
    author: {
      id: user.id_str || "",
      name: user.name || "Unknown",
      username: user.screen_name || "unknown",
      avatarUrl: user.profile_image_url_https
        ? user.profile_image_url_https.replace(/_normal\./, "_400x400.")
        : undefined,
      verified: !!(user.is_blue_verified || user.verified || user.verified_type),
      verifiedVariant: resolveVerifiedVariant(user),
    },
    metrics: {
      replies: typeof t.reply_count === "number" ? t.reply_count : undefined,
      reposts: typeof t.retweet_count === "number" ? t.retweet_count : undefined,
      likes: typeof t.favorite_count === "number" ? t.favorite_count : undefined,
      views: t.view_count ? Number(t.view_count) : (t.conversation_count || undefined),
      bookmarks: typeof t.bookmark_count === "number" ? t.bookmark_count : undefined,
    },
    createdAt: t.created_at ? new Date(t.created_at).toISOString() : new Date().toISOString(),
    media,
    entities: extractEntities(t),
    quotedPost: t.quoted_tweet ? normalizeQuoted(t.quoted_tweet) : undefined,
    card: extractCard(t),
    isThread: false,
    threadPosts: [],
    lang: t.lang,
    source: t.source,
  };
}

/**
 * Build a minimal PostModel from an oEmbed response (fallback path).
 * Only author + text are reliably available.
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
  // Extract text from the HTML embed blockquote (best-effort, no HTML parser).
  const textMatch = /<blockquote[^>]*>([\s\S]*?)<\/blockquote>/i.exec(d.html || "");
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
      // Strip the "— Author (@user) date" footer that oEmbed adds
      .replace(/— .*$/, "")
      .trim();
  }
  const authorName = d.author_name || "Unknown";
  const usernameMatch = /twitter\.com\/([^/]+)$/i.exec(d.author_url || "") ||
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

export function deriveLabels(post: PostModel): { timeLabel: string; dateLabel: string } {
  return {
    timeLabel: formatTimeLabel(post.createdAt),
    dateLabel: formatDateLabel(post.createdAt),
  };
}
