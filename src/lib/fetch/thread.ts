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
const MAX_ANCESTOR_DEPTH = 25;
const ANCESTOR_WALK_TIMEOUT_MS = 8000;

export function extractThread(
  rootPost: PostModel,
  allRelatedIds?: string[]
): PostModel {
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
 * Walk UP the ancestor chain from a focal tweet.
 *
 * Strategy:
 *   1. Start at focal tweet (already fetched by caller).
 *   2. If focal has `inReplyToId`, fetch the parent.
 *   3. If parent's author === focal's author, prepend to chain and continue.
 *   4. If parent's author !== focal's author, STOP (we've crossed into
 *      someone else's reply tree — not part of the self-thread).
 *   5. Cycle protection: visited set keyed by post ID.
 *   6. Cap at MAX_ANCESTOR_DEPTH (25).
 *   7. Time budget: abort after ANCESTOR_WALK_TIMEOUT_MS (8s).
 *
 * Returns: chronological array of ancestors (oldest first), EXCLUDING focal.
 *
 * The caller is responsible for combining:
 *   renderSet = [...parentChain, focal, ...threadPosts]
 */
export async function fetchAncestorChain(
  focal: PostModel,
  fetchFn: (id: string) => Promise<PostModel | null>
): Promise<PostModel[]> {
  // If focal isn't a reply, no ancestors to fetch.
  if (!focal.inReplyToId) return [];

  const chain: PostModel[] = [];
  const visited = new Set<string>([focal.id]);
  const threadAuthor = focal.author.username;
  const startedAt = Date.now();

  let currentParentId: string | undefined = focal.inReplyToId;

  while (currentParentId && chain.length < MAX_ANCESTOR_DEPTH) {
    // Time budget check
    if (Date.now() - startedAt > ANCESTOR_WALK_TIMEOUT_MS) {
      console.warn(
        `[ancestor-walk] timed out after ${chain.length} ancestors (8s budget)`
      );
      break;
    }

    // Cycle protection
    if (visited.has(currentParentId)) {
      console.warn(
        `[ancestor-walk] cycle detected at id=${currentParentId}, stopping`
      );
      break;
    }
    visited.add(currentParentId);

    let parent: PostModel | null;
    try {
      parent = await fetchFn(currentParentId);
    } catch (e: any) {
      console.warn(
        `[ancestor-walk] error fetching parent id=${currentParentId}: ${e.message}`
      );
      break;
    }

    if (!parent) {
      // Parent deleted or unavailable — stop, but keep what we have.
      console.log(
        `[ancestor-walk] parent id=${currentParentId} unavailable, stopping`
      );
      break;
    }

    // Cross-author stop: if the parent's author differs from the focal tweet's
    // thread author, we've crossed into someone else's reply tree. Stop walking.
    if (parent.author.username !== threadAuthor) {
      console.log(
        `[ancestor-walk] crossed author boundary at id=${parent.id} ` +
        `(@${parent.author.username} != @${threadAuthor}), stopping`
      );
      break;
    }

    // Prepend to chain so chain ends up in chronological (oldest first) order.
    chain.unshift(parent);

    // Continue walking up.
    currentParentId = parent.inReplyToId;
  }

  console.log(
    `[ancestor-walk] walked ${chain.length} ancestors ` +
    `for focal id=${focal.id} (author=@${threadAuthor})`
  );

  return chain;
}

/**
 * Detect whether a post is a thread starter (i.e., has child posts by the
 * same author in reply).
 */
export function detectThread(post: PostModel): boolean {
  return post.threadPosts.length > 0;
}

/**
 * Build the full ordered render set for a thread.
 *
 * Combine ancestors (parentChain) + focal + descendants (threadPosts) into
 * a single chronological array.
 *
 * Order: [...parentChain, focal, ...threadPosts]
 *
 * The caller passes the focal post (which has `parentChain` and `threadPosts`
 * already populated by the fetch pipeline). Returns the ordered array of
 * all nodes for rendering.
 */
export function buildRenderSet(focal: PostModel): PostModel[] {
  const ancestors = focal.parentChain ?? [];
  const descendants = focal.threadPosts ?? [];
  return [...ancestors, focal, ...descendants];
}

/**
 * Slice the render set to the focal tweet + last N ancestors (context mode).
 *
 * If `n` is 0, returns just [focal].
 * If `n` >= ancestors.length, returns all ancestors + focal.
 */
export function sliceContextMode(
  focal: PostModel,
  n: number = 3
): PostModel[] {
  const ancestors = focal.parentChain ?? [];
  const lastN = ancestors.slice(Math.max(0, ancestors.length - n));
  return [...lastN, focal];
}

/**
 * Determine if the render set is "long" enough to require a scrollable
 * viewport instead of fit-to-screen scaling.
 *
 * Threshold: more than 4 tweets.
 */
export function shouldUseScrollViewport(renderSet: PostModel[]): boolean {
  return renderSet.length > 4;
}

export { normalizeSyndication, normalizeOEmbed };
