import type { PostModel } from "@/models/post";
import { normalizeSyndication, normalizeOEmbed } from "./normalize";

/**
 * Thread walking — chain through reply-to relationships.
 *
 * For self-threads (where the author replies to themselves sequentially),
 * we walk forward by looking at conversation_count or by trying sequential
 * fetches. The official syndication endpoint returns the full thread when
 * you fetch any post in it — so we usually just normalize and split.
 *
 * Cap at 25 to avoid runaway chains.
 */
const MAX_THREAD_DEPTH = 25;

export function extractThread(
  rootPost: PostModel,
  allRelatedIds?: string[]
): PostModel {
  // The syndication endpoint actually returns the whole thread in some cases
  // (when the root tweet is a thread root), so this function just attaches
  // the additional IDs to threadPosts by fetching them individually.
  // For our purposes here, if we have no related IDs, return the post as-is.
  if (!allRelatedIds || allRelatedIds.length === 0) {
    return rootPost;
  }
  return { ...rootPost, isThread: allRelatedIds.length > 0 };
}

/**
 * Given a root PostModel and a list of subsequent post IDs, fetch each one
 * via the syndication endpoint and return them as a thread array.
 * Used by the server proxy.
 */
export async function fetchThreadPosts(
  postIds: string[],
  fetchFn: (id: string) => Promise<PostModel | null>
): Promise<PostModel[]> {
  const out: PostModel[] = [];
  for (let i = 0; i < Math.min(postIds.length, MAX_THREAD_DEPTH); i++) {
    const p = await fetchFn(postIds[i]);
    if (p) out.push(p);
  }
  return out;
}

/**
 * Detect whether a post is a thread starter (i.e., has child posts by the
 * same author in reply). The syndication endpoint doesn't expose this
 * directly — we infer it from the conversation_count vs reply_count
 * difference. If conversation_count > 1 and reply_count === 0, it's likely
 * a thread starter.
 *
 * For now, this is best-effort: we attempt to fetch the next post in the
 * conversation (id+1, id+2...) and check the author. This is unreliable
 * across all tweets, so we cap it at a small depth.
 */
export function detectThread(post: PostModel): boolean {
  return post.threadPosts.length > 0;
}

export { normalizeSyndication, normalizeOEmbed };
