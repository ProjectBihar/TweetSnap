import type { EditorState } from "@/models/editor";
import type { MediaItem, Metrics, PostModel, VerifiedVariant } from "@/models/post";

export type RenderPostContent = {
  text: string;
  displayName: string;
  username: string;
  avatarUrl?: string;
  verified: boolean;
  verifiedVariant?: VerifiedVariant;
  metrics: Metrics;
  createdAt: string;
  media: PostModel["media"];
  quotedPost?: PostModel;
  inReplyToUsername?: string;
  lang?: string;
  source?: string;
  card?: PostModel["card"];
  poll?: PostModel["poll"];
  parentPost?: PostModel;
  customDateLabel?: string;
  customTimeLabel?: string;
};

/** Resolve card content while preserving deliberate empty manual edits. */
export function resolveRenderPost(
  state: EditorState,
  post: PostModel | null | undefined,
  editableFocal: boolean,
): RenderPostContent {
  const source = post ?? state.post;

  if (editableFocal) {
    const content = state.content;
    return {
      text: content.text,
      displayName: content.displayName,
      username: content.username,
      avatarUrl: content.avatarUrl,
      verified: content.verified ?? false,
      verifiedVariant: content.verified ? source?.author.verifiedVariant : undefined,
      metrics: {
        replies: content.replies,
        reposts: content.reposts,
        likes: content.likes,
        views: content.views,
        bookmarks: source?.metrics.bookmarks,
        quotes: source?.metrics.quotes,
      },
      createdAt: source?.createdAt ?? "",
      media: source?.media ?? [],
      quotedPost: source?.quotedPost,
      inReplyToUsername: source?.inReplyToUsername,
      lang: source?.lang,
      source: source?.source,
      card: source?.card,
      poll: source?.poll,
      parentPost: source?.parentPost,
      customDateLabel: source?.customDateLabel,
      customTimeLabel: source?.customTimeLabel,
    };
  }

  if (source) {
    return {
      text: source.text,
      displayName: source.author.name,
      username: source.author.username,
      avatarUrl: source.author.avatarUrl,
      verified: source.author.verified ?? false,
      verifiedVariant: source.author.verifiedVariant,
      metrics: source.metrics,
      createdAt: source.createdAt,
      media: source.media ?? [],
      quotedPost: source.quotedPost,
      inReplyToUsername: source.inReplyToUsername,
      lang: source.lang,
      source: source.source,
      card: source.card,
      poll: source.poll,
      parentPost: source.parentPost,
      customDateLabel: source.customDateLabel,
      customTimeLabel: source.customTimeLabel,
    };
  }

  return resolveRenderPost(state, null, true);
}

/** Return the exact conversation subset used by both thread renderers. */
export function selectThreadPosts(state: EditorState): PostModel[] {
  const focal = state.post;
  if (!focal) return [];
  const ancestors = focal.parentChain ?? [];
  if (state.thread.mode === "full-thread") {
    return [...ancestors, focal, ...(focal.threadPosts ?? [])];
  }
  if (state.thread.showParentPost && ancestors.length > 0) {
    return [...ancestors.slice(-3), focal];
  }
  return [focal];
}

/** Shorten long quoted-post text at a clean word boundary for compact preview mode. */
export const COMPACT_QUOTE_MAX_CHARS = 280;

export function truncateQuotedText(
  text: string,
  maxChars = COMPACT_QUOTE_MAX_CHARS,
): string {
  if (!text || text.length <= maxChars) return text;
  let slice = text.slice(0, maxChars);
  const nextChar = text[maxChars];
  if (nextChar && !/\s/.test(nextChar)) {
    const lastSpace = Math.max(slice.lastIndexOf(" "), slice.lastIndexOf("\n"));
    if (lastSpace > Math.floor(maxChars * 0.6)) {
      slice = slice.slice(0, lastSpace);
    }
  }
  return `${slice.replace(/[\s,;:–—-]+$/, "")}…`;
}

/** Videos visible in the current card, including recursively quoted posts. */
export function selectRenderedVideos(state: EditorState): MediaItem[] {
  const videos: MediaItem[] = [];
  const seenPosts = new Set<string>();
  const seenMedia = new Set<string>();

  const visit = (post?: PostModel) => {
    if (!post || seenPosts.has(post.id)) return;
    seenPosts.add(post.id);
    for (const media of post.media) {
      if ((media.type === "video" || media.type === "gif") && !seenMedia.has(media.url)) {
        seenMedia.add(media.url);
        videos.push(media);
      }
    }
    if (state.thread.showQuotedPost) visit(post.quotedPost);
  };

  for (const post of selectThreadPosts(state)) visit(post);
  return videos;
}
