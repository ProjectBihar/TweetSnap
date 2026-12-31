import { z } from "zod";

/**
 * Canonical domain model for any post the app handles.
 * Raw provider JSON (syndication / oEmbed) NEVER reaches the UI — it goes
 * through `normalize.ts` first to land in this shape.
 *
 * The model is deliberately complete: every field a tweet can have in the
 * source data is represented here, so the renderer can display the full
 * tweet without information loss. Optional fields default to undefined,
 * and the renderer treats undefined as "do not render this field".
 */

/**
 * A downloadable MP4 rendition of a video/gif tweet. Twitter serves several
 * bitrates per video; we keep ALL of them so the UI can offer a quality
 * picker — the highest-bitrate rendition alone can exceed 100 MB for long
 * videos, which is too much for a one-click mobile download.
 */
export const VideoVariantSchema = z.object({
  url: z.string().url(),
  bitrate: z.number(),
  width: z.number().optional(),
  height: z.number().optional(),
});
export type VideoVariant = z.infer<typeof VideoVariantSchema>;

export const MediaItemSchema = z.object({
  type: z.enum(["image", "video", "gif"]),
  url: z.string().url(),
  width: z.number().optional(),
  height: z.number().optional(),
  alt: z.string().optional(),
  /** For videos/gifs: thumbnail/poster URL. */
  posterUrl: z.string().url().optional(),
  /** Duration in seconds for video media. */
  duration: z.number().optional(),
  /** All MP4 renditions (highest bitrate first) for video/gif media. */
  videoVariants: z.array(VideoVariantSchema).optional(),
});

export type MediaItem = z.infer<typeof MediaItemSchema>;

/**
 * Verified variant — mirrors Twitter/X's actual verified badge system:
 *   - "blue"   = standard verified individuals + Premium X subscribers
 *   - "gold"   = business accounts
 *   - "gray"   = government accounts
 *   - undefined / false = not verified
 */
export type VerifiedVariant = "blue" | "gold" | "gray";

export const AuthorSchema = z.object({
  id: z.string(),
  name: z.string(),
  username: z.string().min(1),
  avatarUrl: z.string().url().optional(),
  verified: z.boolean().optional(),
  /** Verified variant — "blue" by default when verified === true. */
  verifiedVariant: z.enum(["blue", "gold", "gray"]).optional(),
});

export type Author = z.infer<typeof AuthorSchema>;

export const MetricsSchema = z.object({
  replies: z.number().optional(),
  reposts: z.number().optional(),
  likes: z.number().optional(),
  views: z.number().optional(),
  bookmarks: z.number().optional(),
  quotes: z.number().optional(), // quote tweets of this tweet
});

export type Metrics = z.infer<typeof MetricsSchema>;

/**
 * A rich-text entity extracted from tweet text (mentions, hashtags, URLs, etc).
 * Used by the renderer to color links/mentions/hashtags appropriately.
 */
export type Entity = {
  type: "url" | "mention" | "hashtag" | "cashtag" | "symbol";
  text: string; // the substring of the tweet text
  url?: string; // expanded URL for urls; profile URL for mentions
};

export const PollChoiceSchema = z.object({
  label: z.string(),
  count: z.number(),
  percent: z.number(),
});
export type PollChoice = z.infer<typeof PollChoiceSchema>;

export const PollSchema = z.object({
  choices: z.array(PollChoiceSchema),
  totalVotes: z.number(),
  ended: z.boolean().optional(),
});
export type PollModel = z.infer<typeof PollSchema>;

export const PostModelSchema: z.ZodType<PostModel> = z.lazy(() =>
  z.object({
    id: z.string(),
    text: z.string(),
    author: AuthorSchema,
    metrics: MetricsSchema,
    createdAt: z.string(),
    media: z.array(MediaItemSchema),
    /** Parsed rich-text entities (mentions/hashtags/URLs). Optional. */
    entities: z.array(z.any()).optional(),
    inReplyToId: z.string().optional(),
    inReplyToUsername: z.string().optional(),
    /** Quoted / embedded tweet — recursively rendered. */
    quotedPost: PostModelSchema.optional(),
    /** Card preview (link unfurls, like Twitter's article summaries). */
    card: z.any().optional(),
    /** Poll data (choices, percentages, total votes). */
    poll: PollSchema.optional(),
    /** Direct parent (single-level, for backwards compat).
     *  Prefer `parentChain` for the full ancestor walk. */
    parentPost: PostModelSchema.optional(),
    /** Full ancestor chain — chronological (oldest first), capped at 25.
     *  Populated by `fetchAncestorChain` when focal is a reply.
     *  Each entry is a fully-normalized PostModel with its own metrics,
     *  media, timestamp, and author.
     *  Used by "context mode" (Reply Focus → Show parent tweet(s) ON). */
    parentChain: z.array(PostModelSchema).optional(),
    isThread: z.boolean(),
    threadPosts: z.array(PostModelSchema),
    /** ID of the thread root (self_thread.id_str from syndication, or
     *  the oldest ancestor's id). Used for cache-by-root + graph building. */
    threadRootId: z.string().optional(),
    /** Language code (e.g. "en", "ja") — affects typography. */
    lang: z.string().optional(),
    /** Source client (e.g. "Twitter Web App"). */
    source: z.string().optional(),
    textMayBeTruncated: z.boolean().optional(),
    customDateLabel: z.string().optional(),
    customTimeLabel: z.string().optional(),
  })
);

export type PostModel = {
  id: string;
  text: string;
  author: Author;
  metrics: Metrics;
  createdAt: string; // ISO 8601
  media: MediaItem[];
  entities?: Entity[];
  inReplyToId?: string;
  inReplyToUsername?: string;
  /** Quoted / embedded tweet — recursively rendered. */
  quotedPost?: PostModel;
  /** Card preview (link unfurls / X Articles). */
  card?: {
    url: string;
    title: string;
    description?: string;
    imageUrl?: string;
    imageWidth?: number;
    imageHeight?: number;
    siteName?: string;
    layout?: "large" | "summary";
  };
  /** Poll attached to this post. */
  poll?: PollModel;
  /** Direct parent (single-level, for backwards compat).
   *  Prefer `parentChain` for the full ancestor walk. */
  parentPost?: PostModel;
  /** Full ancestor chain — chronological (oldest first), capped at 25.
   *  Populated by `fetchAncestorChain` when focal is a reply.
   *  Each entry is a fully-normalized PostModel with its own metrics,
   *  media, timestamp, and author.
   *  Used by "context mode" (Reply Focus → Show parent tweet(s) ON). */
  parentChain?: PostModel[];
  isThread: boolean;
  threadPosts: PostModel[];
  /** ID of the thread root (self_thread.id_str from syndication, or
   *  the oldest ancestor's id). Used for cache-by-root + graph building. */
  threadRootId?: string;
  lang?: string;
  source?: string;
  /** True when an unofficial fallback exposed only a shortened long-form post. */
  textMayBeTruncated?: boolean;
  /** Optional manual override for date display (e.g. quoted post date). */
  customDateLabel?: string;
  /** Optional manual override for relative/time display in threads/minimalist. */
  customTimeLabel?: string;
};
