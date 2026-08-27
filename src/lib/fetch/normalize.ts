import { z } from "zod";
import type { PostModel } from "@/models/post";
import { formatTimeLabel, formatDateLabel } from "@/lib/sanitize";

/**
 * Defensive Zod schemas for the unofficial syndication endpoint.
 * Treat the endpoint's shape as untrusted — every field is optional except
 * what we absolutely need (id_str / text / user.screen_name).
 */

const SyndicationUserSchema = z.object({
  id_str: z.string().optional(),
  screen_name: z.string().min(1),
  name: z.string().min(1),
  profile_image_url_https: z.string().url().optional(),
  verified: z.boolean().optional(),
  profile_image_extensions_media_color: z.any().optional(),
});

const SyndicationMediaSchema = z.object({
  type: z.string(), // "photo", "video", "animated_gif"
  media_url_https: z.string().url().optional(),
  media_url: z.string().url().optional(),
  original_info: z
    .object({
      width: z.number().optional(),
      height: z.number().optional(),
    })
    .optional(),
  alt_text: z.string().optional(),
  video_info: z.any().optional(),
});

const SyndicationTweetSchema: z.ZodType<any> = z.lazy(() =>
  z.object({
    id_str: z.string(),
    text: z.string().default(""),
    full_text: z.string().optional(),
    created_at: z.string().optional(),
    user: SyndicationUserSchema,
    reply_count: z.number().optional(),
    retweet_count: z.number().optional(),
    favorite_count: z.number().optional(),
    bookmark_count: z.number().optional(),
    quote_count: z.number().optional(),
    reply_count_str: z.string().optional(),
    conversation_count: z.number().optional(),
    view_count: z.coerce.string().optional(),
    in_reply_to_status_id_str: z.string().optional(),
    quoted_tweet: SyndicationTweetSchema.optional(),
    extended_entities: z
      .object({
        media: z.array(SyndicationMediaSchema).optional(),
      })
      .optional(),
    entities: z
      .object({
        media: z.array(SyndicationMediaSchema).optional(),
      })
      .optional(),
    photos: z.array(SyndicationMediaSchema).optional(),
  })
);

export const SyndicationResponseSchema = z.object({
  __typename: z.string().optional(),
  id_str: z.string().optional(),
  text: z.string().optional(),
  full_text: z.string().optional(),
  user: SyndicationUserSchema,
  created_at: z.string().optional(),
  reply_count: z.number().optional(),
  retweet_count: z.number().optional(),
  favorite_count: z.number().optional(),
  view_count: z.coerce.string().optional(),
  in_reply_to_status_id_str: z.string().optional(),
  quoted_tweet: SyndicationTweetSchema.optional(),
  extended_entities: z
    .object({
      media: z.array(SyndicationMediaSchema).optional(),
    })
    .optional(),
  photos: z.array(SyndicationMediaSchema).optional(),
});

export type SyndicationResponse = z.infer<typeof SyndicationResponseSchema>;
export type SyndicationTweet = z.infer<typeof SyndicationTweetSchema>;

const OEmbedResponseSchema = z.object({
  html: z.string(),
  author_name: z.string().optional(),
  author_url: z.string().optional(),
  url: z.string().optional(),
  provider_name: z.string().optional(),
  provider_url: z.string().optional(),
  cache_age: z.coerce.number().optional(),
});
export type OEmbedResponse = z.infer<typeof OEmbedResponseSchema>;

/**
 * Normalize a syndication response into our internal PostModel.
 * Defensive: never throw on missing fields — fall back to "" or [].
 */
export function normalizeSyndication(raw: unknown): PostModel {
  const parsed = SyndicationResponseSchema.safeParse(raw);
  if (!parsed.success) {
    // Don't leak the raw response — just return a minimal model.
    return {
      id: "unknown",
      text: "",
      author: { id: "", name: "Unknown", username: "unknown" },
      metrics: {},
      createdAt: new Date().toISOString(),
      media: [],
      isThread: false,
      threadPosts: [],
    };
  }
  const d = parsed.data;
  const text = d.full_text || d.text || "";
  const createdAt = d.created_at
    ? new Date(d.created_at).toISOString()
    : new Date().toISOString();
  const media = extractMedia(d);

  let quotedPost: PostModel | undefined;
  if (d.quoted_tweet) {
    quotedPost = normalizeQuoted(d.quoted_tweet);
  }

  return {
    id: d.id_str || "",
    text,
    author: {
      id: d.user.id_str || "",
      name: d.user.name,
      username: d.user.screen_name,
      avatarUrl: d.user.profile_image_url_https
        ? d.user.profile_image_url_https.replace(/_normal\./, "_400x400.")
        : undefined,
      verified: d.user.verified,
    },
    metrics: {
      replies: d.reply_count,
      reposts: d.retweet_count,
      likes: d.favorite_count,
      views: d.view_count ? Number(d.view_count) : undefined,
    },
    createdAt,
    media,
    inReplyToId: d.in_reply_to_status_id_str,
    quotedPost,
    isThread: false, // set by caller after thread walking
    threadPosts: [], // set by caller after thread walking
  };
}

function extractMedia(d: SyndicationResponse): PostModel["media"] {
  const out: PostModel["media"] = [];
  const raw = d.extended_entities?.media ?? d.photos ?? [];
  for (const m of raw) {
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
  return out;
}

function normalizeQuoted(t: SyndicationTweet): PostModel {
  const text = t.full_text || t.text || "";
  const media = (t.extended_entities?.media ?? t.photos ?? []).map((m) => {
    const url = m.media_url_https || m.media_url;
    if (!url) return null;
    let type: "image" | "video" | "gif" = "image";
    if (m.type === "video") type = "video";
    else if (m.type === "animated_gif") type = "gif";
    return {
      type,
      url,
      width: m.original_info?.width,
      height: m.original_info?.height,
      alt: m.alt_text,
    };
  }).filter(Boolean) as PostModel["media"];
  return {
    id: t.id_str || "",
    text,
    author: {
      id: t.user.id_str || "",
      name: t.user.name,
      username: t.user.screen_name,
      avatarUrl: t.user.profile_image_url_https
        ? t.user.profile_image_url_https.replace(/_normal\./, "_400x400.")
        : undefined,
      verified: t.user.verified,
    },
    metrics: {
      replies: t.reply_count,
      reposts: t.retweet_count,
      likes: t.favorite_count,
      views: t.conversation_count,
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
  const parsed = OEmbedResponseSchema.safeParse(raw);
  if (!parsed.success) {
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
  const d = parsed.data;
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
      .replace(/— .*$/, "") // strip the "— Author (@user) date" footer
      .trim();
  }
  const authorName = d.author_name || "Unknown";
  // author_url is like "https://twitter.com/username"
  const usernameMatch = /twitter\.com\/([^/]+)$/i.exec(d.author_url || "");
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

/**
 * Mark a normalized post with derived time/date labels (used by the editor
 * when populating content fields from a freshly fetched post).
 */
export function deriveLabels(post: PostModel): { timeLabel: string; dateLabel: string } {
  return {
    timeLabel: formatTimeLabel(post.createdAt),
    dateLabel: formatDateLabel(post.createdAt),
  };
}
