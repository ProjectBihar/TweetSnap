import { z } from "zod";

/**
 * Canonical domain model for any post the app handles.
 * Raw provider JSON (syndication / oEmbed) NEVER reaches the UI — it goes
 * through `normalize.ts` first to land in this shape.
 */
export const MediaItemSchema = z.object({
  type: z.enum(["image", "video", "gif"]),
  url: z.string().url(),
  width: z.number().optional(),
  height: z.number().optional(),
  alt: z.string().optional(),
});

export type MediaItem = z.infer<typeof MediaItemSchema>;

export const AuthorSchema = z.object({
  id: z.string(),
  name: z.string(),
  username: z.string().min(1),
  avatarUrl: z.string().url().optional(),
  verified: z.boolean().optional(),
});

export type Author = z.infer<typeof AuthorSchema>;

export const MetricsSchema = z.object({
  replies: z.number().optional(),
  reposts: z.number().optional(),
  likes: z.number().optional(),
  views: z.number().optional(),
});

export type Metrics = z.infer<typeof MetricsSchema>;

export const PostModelSchema: z.ZodType<PostModel> = z.lazy(() =>
  z.object({
    id: z.string(),
    text: z.string(),
    author: AuthorSchema,
    metrics: MetricsSchema,
    createdAt: z.string(),
    media: z.array(MediaItemSchema),
    inReplyToId: z.string().optional(),
    quotedPost: PostModelSchema.optional(),
    isThread: z.boolean(),
    threadPosts: z.array(PostModelSchema),
  })
);

export type PostModel = {
  id: string;
  text: string;
  author: Author;
  metrics: Metrics;
  createdAt: string; // ISO 8601
  media: MediaItem[];
  inReplyToId?: string;
  quotedPost?: PostModel;
  isThread: boolean;
  threadPosts: PostModel[];
};
