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

  // Thread detection — syndication returns `conversation_count` for self-threads
  // (tweets where the author replies to themselves). If conversation_count > 1
  // AND reply_count is 0, it's likely a thread starter.
  const isThread = false; // set by caller after thread walking
  const threadPosts: PostModel[] = []; // set by caller after thread walking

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
      verified: user.is_blue_verified || user.verified || false,
    },
    metrics: {
      replies: typeof d.reply_count === "number" ? d.reply_count : undefined,
      reposts: typeof d.retweet_count === "number" ? d.retweet_count : undefined,
      likes: typeof d.favorite_count === "number" ? d.favorite_count : undefined,
      views: d.view_count ? Number(d.view_count) : undefined,
    },
    createdAt,
    media,
    inReplyToId: d.in_reply_to_status_id_str || undefined,
    quotedPost,
    isThread,
    threadPosts,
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
      verified: user.is_blue_verified || user.verified || false,
    },
    metrics: {
      replies: typeof t.reply_count === "number" ? t.reply_count : undefined,
      reposts: typeof t.retweet_count === "number" ? t.retweet_count : undefined,
      likes: typeof t.favorite_count === "number" ? t.favorite_count : undefined,
      views: t.conversation_count || undefined,
    },
    createdAt: t.created_at ? new Date(t.created_at).toISOString() : new Date().toISOString(),
    media,
    isThread: false,
    threadPosts: [],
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
