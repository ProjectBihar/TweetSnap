import { fetchJson } from "./http";
import {
  type FxEnvelope,
  type FxStatus,
  collectFxStatuses,
  fxStatusToNode,
  nodeToPost,
} from "./fx-normalize";
import { assembleThreadPost } from "./thread-graph";
import type { PostModel } from "@/models/post";

const FX_BASE = "https://api.fxtwitter.com/2";
const STATUS_TIMEOUT_MS = 8000;
const PARENT_FILL_TIMEOUT_MS = 5000;
const MAX_PARENT_FILLS = 20;

export type AcquireSignal = { signal?: AbortSignal };

function envelopeFromUnknown(json: unknown): FxEnvelope {
  return json && typeof json === "object" ? (json as FxEnvelope) : {};
}

async function fetchFx(
  kind: "thread" | "status",
  id: string,
  opts: AcquireSignal,
  timeoutMs = STATUS_TIMEOUT_MS
): Promise<FxEnvelope | null> {
  const res = await fetchJson(`${FX_BASE}/${kind}/${encodeURIComponent(id)}`, {
    timeoutMs,
    signal: opts.signal,
    retries: 2,
    maxBytes: 4 * 1024 * 1024,
  });
  if (!res.ok) return null;
  const env = envelopeFromUnknown(res.json);
  if (env.code && env.code !== 200) return null;
  return env;
}

async function fillMissingParents(
  startReplyTo: string | undefined,
  knownIds: Set<string>,
  opts: AcquireSignal
): Promise<FxStatus[]> {
  const extra: FxStatus[] = [];
  let current = startReplyTo;
  for (let i = 0; i < MAX_PARENT_FILLS && current; i++) {
    if (knownIds.has(current)) break;
    if (opts.signal?.aborted) break;
    const env = await fetchFx("status", current, opts, PARENT_FILL_TIMEOUT_MS);
    const raw = env?.status ?? env?.tweet;
    if (!raw?.id) break;
    extra.push(raw);
    knownIds.add(String(raw.id));
    const node = fxStatusToNode(raw);
    current = node?.inReplyToId;
  }
  return extra;
}

export function normalizeFxQuote(
  raw?: FxStatus,
  depth = 0,
  seen = new Set<string>(),
): PostModel | undefined {
  if (!raw || depth >= 4) return undefined;
  const node = fxStatusToNode(raw);
  if (!node || seen.has(node.id)) return undefined;
  seen.add(node.id);
  // Quote payloads have the same media/quote shape as the focal status.
  // Preserve that tree recursively, while keeping thread expansion disabled.
  return nodeToPost(node, normalizeFxQuote(node.quoted, depth + 1, seen));
}

/**
 * Primary acquisition path (Twittersnaps / FixTweet).
 * Works in the browser (CORS) and on the server.
 */
export async function acquireFromFxTwitter(
  id: string,
  opts: AcquireSignal = {}
): Promise<PostModel | null> {
  let env = await fetchFx("thread", id, opts);
  if (!env?.status && !env?.tweet) {
    env = await fetchFx("status", id, opts);
  }
  if (!env) return null;

  const { focal: focalRaw, extras: extraRaw } = collectFxStatuses(env);
  if (!focalRaw) return null;
  const focal = fxStatusToNode(focalRaw);
  if (!focal) return null;

  const extraNodes = extraRaw
    .map((s) => fxStatusToNode(s))
    .filter((n): n is NonNullable<typeof n> => !!n);

  const known = new Set<string>([focal.id, ...extraNodes.map((n) => n.id)]);

  // Walk missing parents starting from the EARLIEST known node with an
  // unfetched `inReplyToId` (not only focal.inReplyToId). This repairs
  // truncated chains where /2/thread stopped mid-way up.
  const findNextMissingParent = (): string | undefined => {
    if (focal.inReplyToId && !known.has(focal.inReplyToId)) return focal.inReplyToId;
    for (const node of extraNodes) {
      if (node.inReplyToId && !known.has(node.inReplyToId)) return node.inReplyToId;
    }
    return undefined;
  };

  let missingParent = findNextMissingParent();
  if (missingParent) {
    const filled = await fillMissingParents(missingParent, known, opts);
    for (const s of filled) {
      const n = fxStatusToNode(s);
      if (n) extraNodes.push(n);
    }

    // If we found an earlier ancestor and originally had to fall back to /2/status
    // (or had no extras), try /2/thread on the oldest known node to pick up any
    // remaining siblings in the thread.
    if (extraRaw.length === 0 && extraNodes.length > 0 && !opts.signal?.aborted) {
      const oldest = extraNodes[extraNodes.length - 1];
      const rootEnv = await fetchFx("thread", oldest.id, opts, PARENT_FILL_TIMEOUT_MS);
      if (rootEnv) {
        const { extras: rootExtras } = collectFxStatuses(rootEnv);
        for (const s of rootExtras) {
          const n = fxStatusToNode(s);
          if (n && !known.has(n.id)) {
            known.add(n.id);
            extraNodes.push(n);
          }
        }
      }
    }
  }

  return assembleThreadPost(focal, extraNodes, normalizeFxQuote);
}
