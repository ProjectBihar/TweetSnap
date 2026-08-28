import { z } from "zod";

/**
 * Defensive Zod schema for the syndication endpoint's raw response.
 *
 * CRITICAL: This is an UNOFFICIAL endpoint. Its shape is NOT a stable public
 * contract and may drift without notice. We model it permissively — every
 * field is optional/nullable, and the normalizer picks fields with individual
 * fallbacks. One unexpected/missing field degrades only that one piece of
 * the post, NOT the whole tweet.
 *
 * This schema is used for parsing only — it never throws on missing fields.
 * It only validates that the response is an object (not an error page).
 */

// ─────────────────────────────────────────────────────────────────────────────
// Sub-schemas — all permissive
// ─────────────────────────────────────────────────────────────────────────────

const urlEntitySchema = z.object({
  url: z.string().optional(),
  expanded_url: z.string().optional(),
  display_url: z.string().optional(),
  indices: z.tuple([z.number(), z.number()]).optional(),
});

const mentionEntitySchema = z.object({
  screen_name: z.string().optional(),
  name: z.string().optional(),
  id_str: z.string().optional(),
  indices: z.tuple([z.number(), z.number()]).optional(),
});

const hashtagEntitySchema = z.object({
  text: z.string().optional(),
  indices: z.tuple([z.number(), z.number()]).optional(),
});

const symbolEntitySchema = z.object({
  text: z.string().optional(),
  indices: z.tuple([z.number(), z.number()]).optional(),
});

const mediaEntitySchema = z.object({
  id_str: z.string().optional(),
  media_url_https: z.string().optional(),
  media_url: z.string().optional(),
  url: z.string().optional(),
  display_url: z.string().optional(),
  expanded_url: z.string().optional(),
  type: z.string().optional(), // "photo" | "video" | "animated_gif"
  indices: z.tuple([z.number(), z.number()]).optional(),
  ext_alt_text: z.string().optional(),
  original_info: z
    .object({
      width: z.number().optional(),
      height: z.number().optional(),
    })
    .optional(),
  video_info: z
    .object({
      variants: z
        .array(
          z.object({
            bitrate: z.number().optional(),
            content_type: z.string().optional(),
            url: z.string().optional(),
          })
        )
        .optional(),
    })
    .optional(),
});

const entitiesSchema = z.object({
  urls: z.array(urlEntitySchema).optional(),
  user_mentions: z.array(mentionEntitySchema).optional(),
  hashtags: z.array(hashtagEntitySchema).optional(),
  symbols: z.array(symbolEntitySchema).optional(),
  media: z.array(mediaEntitySchema).optional(),
});

const userSchema = z.object({
  id_str: z.string().optional(),
  name: z.string().optional(),
  screen_name: z.string().optional(),
  profile_image_url_https: z.string().optional(),
  verified: z.boolean().optional(),
  is_blue_verified: z.boolean().optional(),
  verified_type: z.string().optional(), // "Business" | "Government" | undefined
  profile_image_shape: z.string().optional(),
});

const noteTweetSchema = z.object({
  id: z.string().optional(),
  // The syndication endpoint sometimes returns note_tweet with only {id}
  // (no text). In that case, the scraper must fetch the full text from x.com.
  text: z.string().optional(),
  entities: z.any().optional(),
  richtype: z.number().optional(),
});

const editControlSchema = z.object({
  edit_tweet_ids: z.array(z.string()).optional(),
  editable_until_msecs: z.string().optional(),
  edits_remaining: z.string().optional(),
  is_edit_eligible: z.boolean().optional(),
});

// ─────────────────────────────────────────────────────────────────────────────
// Main tweet schema — permissive
// ─────────────────────────────────────────────────────────────────────────────

export const rawTweetSchema = z.object({
  __typename: z.string().optional(),
  id_str: z.string().optional(),
  text: z.string().optional().default(""),
  full_text: z.string().optional(), // legacy field
  note_tweet: noteTweetSchema.optional(),
  created_at: z.string().optional(),
  lang: z.string().optional(),
  display_text_range: z.tuple([z.number(), z.number()]).optional(),
  favorite_count: z.number().optional(),
  reply_count: z.number().optional(),
  retweet_count: z.number().optional(),
  bookmark_count: z.number().optional(),
  quote_count: z.number().optional(),
  conversation_count: z.number().optional(),
  view_count: z.coerce.string().optional(),
  in_reply_to_status_id_str: z.string().optional(),
  in_reply_to_screen_name: z.string().optional(),
  in_reply_to_user_id_str: z.string().optional(),
  possibly_sensitive: z.boolean().optional(),
  news_action_type: z.string().optional(),
  isEdited: z.boolean().optional(),
  isStaleEdit: z.boolean().optional(),

  user: userSchema.optional(),
  entities: entitiesSchema.optional(),
  edit_control: editControlSchema.optional(),

  // Media — multiple possible locations
  mediaDetails: z.array(mediaEntitySchema).optional(),
  photos: z
    .array(
      z.object({
        url: z.string().optional(),
        width: z.number().optional(),
        height: z.number().optional(),
        alt_text: z.string().optional(),
      })
    )
    .optional(),
  extended_entities: z
    .object({
      media: z.array(mediaEntitySchema).optional(),
    })
    .optional(),
  video: z.any().optional(),

  // Nested tweets
  quoted_tweet: z.lazy(() => rawTweetSchema).optional(),
  parent: z.lazy(() => rawTweetSchema).optional(),
  self_thread: z
    .object({
      id_str: z.string().optional(),
    })
    .optional(),

  // Card (link unfurl)
  card: z.any().optional(),

  // Allow any extra fields — don't fail on unknown keys.
  // This is critical for an unofficial endpoint that may add fields.
}).passthrough();

export type RawTweet = z.infer<typeof rawTweetSchema>;

/**
 * Parse a raw syndication response. Returns null if the response is not a
 * valid tweet object (e.g. error page, empty, tombstone).
 */
export function parseRawTweet(raw: unknown): RawTweet | null {
  if (!raw || typeof raw !== "object") return null;
  // Check for tombstone / empty responses.
  const r = raw as any;
  if (r.__typename === "TweetTombstone") return null;
  if (Object.keys(r).length === 0) return null;
  // Use safeParse — never throw on missing fields.
  const result = rawTweetSchema.safeParse(raw);
  if (!result.success) {
    // Log the parse error but don't crash — return what we can.
    console.warn(
      "[parseRawTweet] schema parse failed, using raw:",
      result.error.issues.slice(0, 3)
    );
    return raw as RawTweet;
  }
  return result.data;
}
