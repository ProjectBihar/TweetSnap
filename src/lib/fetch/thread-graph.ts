import type { PostModel } from "@/models/post";
import {
  type FxNode,
  fxStatusToNode,
  nodeToPost,
  type FxStatus,
} from "./fx-normalize";

export const MAX_THREAD_NODES = 50;

function sameAuthor(a: FxNode, b: FxNode): boolean {
  if (a.author.id && b.author.id) return a.author.id === b.author.id;
  return a.author.username.toLowerCase() === b.author.username.toLowerCase();
}

function timeKey(n: FxNode): number {
  const t = Date.parse(n.createdAt);
  if (Number.isFinite(t)) return t;
  try {
    return Number(BigInt(n.id));
  } catch {
    return 0;
  }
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
    list.sort((a, b) => timeKey(a) - timeKey(b));
  }
  return kids;
}

/**
 * Same-author contiguous chain around focal, using reply-to edges.
 * Falls back to chronological split when the provider gave a thread list
 * without usable reply links.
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
  return { ancestors, descendants };
}

function chronologicalFallback(
  focal: FxNode,
  extras: FxNode[],
  cap: number
): { ancestors: FxNode[]; descendants: FxNode[] } {
  const same = extras.filter((n) => n.id !== focal.id && sameAuthor(n, focal));
  if (same.length === 0) return { ancestors: [], descendants: [] };
  const focalT = timeKey(focal);
  same.sort((a, b) => timeKey(a) - timeKey(b));
  const ancestors = same.filter((n) => timeKey(n) < focalT);
  const descendants = same.filter((n) => timeKey(n) >= focalT);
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
