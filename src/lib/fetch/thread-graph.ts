import type { PostModel } from "@/models/post";
import {
  type FxNode,
  nodeToPost,
  type FxStatus,
} from "./fx-normalize";

export const MAX_THREAD_NODES = 50;

function sameAuthor(a: FxNode, b: FxNode): boolean {
  if (a.author.id && b.author.id) return a.author.id === b.author.id;
  return a.author.username.toLowerCase() === b.author.username.toLowerCase();
}

/**
 * Compare two posts chronologically using Twitter/X Snowflake IDs (millisecond +
 * sequence precision) when both IDs are numeric. Falls back to `createdAt`
 * timestamps when IDs are non-numeric (e.g. fixtures or synthetic IDs).
 */
export function compareChronological(a: FxNode, b: FxNode): number {
  const aIsSnowflake = /^\d+$/.test(a.id);
  const bIsSnowflake = /^\d+$/.test(b.id);
  if (aIsSnowflake && bIsSnowflake) {
    const aId = BigInt(a.id);
    const bId = BigInt(b.id);
    if (aId < bId) return -1;
    if (aId > bId) return 1;
    return 0;
  }
  const ta = Date.parse(a.createdAt);
  const tb = Date.parse(b.createdAt);
  if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) {
    return ta - tb;
  }
  return a.id.localeCompare(b.id);
}

function indexNodes(focal: FxNode, extras: FxNode[]): Map<string, FxNode> {
  const map = new Map<string, FxNode>();
  for (const n of extras) {
    if (n.id) map.set(n.id, n);
  }
  map.set(focal.id, focal);
  return map;
}

function childrenIndex(nodes: Map<string, FxNode>): Map<string, FxNode[]> {
  const kids = new Map<string, FxNode[]>();
  for (const n of nodes.values()) {
    if (!n.inReplyToId) continue;
    const list = kids.get(n.inReplyToId) ?? [];
    list.push(n);
    kids.set(n.inReplyToId, list);
  }
  for (const list of kids.values()) {
    list.sort(compareChronological);
  }
  return kids;
}

/**
 * Same-author contiguous chain around focal, using reply-to edges plus
 * Snowflake-ordered recovery for disconnected segments (e.g. when a provider
 * returns `replying_to: null` or omits a deleted tombstone in the middle).
 */
export function buildSameAuthorThread(
  focal: FxNode,
  extras: FxNode[],
  cap = MAX_THREAD_NODES
): { ancestors: FxNode[]; descendants: FxNode[] } {
  const nodes = indexNodes(focal, extras);
  const kids = childrenIndex(nodes);

  const ancestors: FxNode[] = [];
  const seen = new Set<string>([focal.id]);
  let cursor: FxNode | undefined = focal;
  while (cursor?.inReplyToId && ancestors.length + 1 < cap) {
    const parent = nodes.get(cursor.inReplyToId);
    // Ancestors are reply context, so their authors may differ from the
    // focal post's author. Keep walking the verified reply-to path; the
    // same-author restriction belongs only to descendant thread expansion,
    // where it prevents unrelated replies from being included.
    if (!parent || seen.has(parent.id)) break;
    ancestors.push(parent);
    seen.add(parent.id);
    cursor = parent;
  }
  ancestors.reverse();

  const descendants: FxNode[] = [];
  cursor = focal;
  while (ancestors.length + descendants.length + 1 < cap) {
    if (!cursor) break;
    const next: FxNode | undefined = (kids.get(cursor.id) ?? []).find(
      (n) => sameAuthor(n, focal) && !seen.has(n.id)
    );
    if (!next) break;
    descendants.push(next);
    seen.add(next.id);
    cursor = next;
  }

  if (ancestors.length === 0 && descendants.length === 0) {
    return chronologicalFallback(focal, extras, cap);
  }

  // Some providers (including FxTwitter /2/thread) return all posts of a thread
  // even when one tweet in the middle has a null/missing `replying_to` link or
  // was deleted (tombstone). Recover disconnected same-author segments ordered
  // by Snowflake ID (not 1-second createdAt, which drops same-second tweets!)
  // while excluding side-branch replies to an already-chained parent.
  const claimedParents = new Set<string>();
  for (const n of [...ancestors, focal, ...descendants]) {
    if (n.inReplyToId) claimedParents.add(n.inReplyToId);
  }
  const candidates = extras
    .filter((n) => !seen.has(n.id) && sameAuthor(n, focal))
    .sort(compareChronological);

  const disconnected: FxNode[] = [];
  for (const n of candidates) {
    if (n.inReplyToId && (seen.has(n.inReplyToId) || claimedParents.has(n.inReplyToId))) {
      continue;
    }
    disconnected.push(n);
    if (n.inReplyToId) claimedParents.add(n.inReplyToId);
  }

  if (disconnected.length > 0) {
    const headNode = ancestors[0] ?? focal;
    const tailNode = descendants[descendants.length - 1] ?? focal;
    const earliestIsSameAuthor = ancestors.length === 0 || sameAuthor(ancestors[0], focal);

    const earlier = earliestIsSameAuthor
      ? disconnected.filter((n) => compareChronological(n, headNode) < 0)
      : [];
    const later = disconnected.filter((n) => compareChronological(n, tailNode) > 0);

    let remaining = cap - 1 - ancestors.length - descendants.length;
    if (earlier.length > 0 && remaining > 0) {
      const takeEarlier = earlier.slice(-remaining);
      ancestors.unshift(...takeEarlier);
      remaining -= takeEarlier.length;
    }
    if (later.length > 0 && remaining > 0) {
      const takeLater = later.slice(0, remaining);
      descendants.push(...takeLater);
    }
  }

  return { ancestors, descendants };
}

function chronologicalFallback(
  focal: FxNode,
  extras: FxNode[],
  cap: number
): { ancestors: FxNode[]; descendants: FxNode[] } {
  const same = extras.filter((n) => n.id !== focal.id && sameAuthor(n, focal));
  if (same.length === 0) return { ancestors: [], descendants: [] };
  same.sort(compareChronological);
  const ancestors = same.filter((n) => compareChronological(n, focal) < 0);
  const descendants = same.filter((n) => compareChronological(n, focal) > 0);
  const budget = cap - 1;
  const aTake = Math.min(ancestors.length, budget);
  const dTake = Math.min(descendants.length, Math.max(0, budget - aTake));
  return {
    ancestors: ancestors.slice(-aTake),
    descendants: descendants.slice(0, dTake),
  };
}

export function assembleThreadPost(
  focal: FxNode,
  extras: FxNode[],
  quoteOf: (raw?: FxStatus) => PostModel | undefined
): PostModel {
  const { ancestors, descendants } = buildSameAuthorThread(focal, extras);
  const toPost = (n: FxNode): PostModel => nodeToPost(n, quoteOf(n.quoted));
  const post = toPost(focal);
  if (ancestors.length > 0) {
    post.parentChain = ancestors.map(toPost);
    post.parentPost = post.parentChain[post.parentChain.length - 1];
    post.threadRootId = post.parentChain[0].id;
    post.isThread = true;
  }
  if (descendants.length > 0) {
    post.threadPosts = descendants.map(toPost);
    post.isThread = true;
    if (!post.threadRootId) post.threadRootId = post.id;
  }
  return post;
}
