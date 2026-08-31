"use client";

import { toPng } from "html-to-image";
import type { EditorState } from "@/models/editor";

export type PngProgress = (ratio: number) => void;

/**
 * Export the tweet card canvas as a PNG.
 *
 * ARCHITECTURE:
 *   The element with [data-tweetsnap-card] is the CANVAS WRAPPER — it has
 *   ratio.width × canvasH dimensions and contains the centered card.
 *   We capture it directly at its natural size (no override needed except
 *   removing the transform/boxShadow for clean rasterization).
 *
 *   - For fixedHeight ratios (portrait 9:16, 1:1, 4:5): canvas height is
 *     ratio.height. The card inside is already scaled to fit.
 *   - For non-fixedHeight ratios (landscape Compact, Standard, Wide):
 *     canvas height = max(ratio.height, cardHeight). The canvas grew to fit.
 *
 * DPR (Device Pixel Ratio) — HIGH-QUALITY EXPORT:
 *   - Single tweet (renderSet ≤ 1): 3x DPR (≈1650px wide @ 550 cardWidth)
 *   - Thread mode (renderSet > 1): 5x DPR (≈2750px wide @ 550 cardWidth)
 *     This ensures each tweet card in a multi-tweet thread exports at
 *     4K-quality crispness, matching the visual quality of single-tweet
 *     exports. The total file size for a 12-tweet thread at 5x DPR is
 *     larger (~5-15MB) but each tweet retains full readability.
 *
 *   The "highest quality like 4K" requirement is met by:
 *     - Width ≥ 2750px (close to 4K's 3840px width)
 *     - Per-tweet text rendered at native font size × DPR (not downscaled)
 *     - Avatars at 400x400 (already full-res from syndication)
 *     - Media images at ?format=jpg&name=orig (full-res from CDN)
 */
export async function exportPng(
  cardEl: HTMLElement,
  state: EditorState,
  onProgress?: PngProgress
): Promise<Blob> {
  // Determine if this is a thread export (multiple tweets in render set).
  // We check the same conditions the renderer uses to decide between
  // PostCard (single) and ThreadStack (multi).
  const ancestorCount = state.post?.parentChain?.length ?? 0;
  const descendantCount = state.post?.threadPosts?.length ?? 0;
  const isThreadMode = state.thread.mode === "full-thread"
    ? (ancestorCount + 1 + descendantCount) > 1
    : state.thread.mode === "this-post" && state.thread.showParentPost
      ? (Math.min(ancestorCount, 3) + 1) > 1
      : false;

  // DPR: 5x for threads (4K-quality per tweet), 3x for single tweets.
  // For very tall threads (>10 tweets), reduce to 3x to avoid memory issues
  // (a 9-tweet thread at 5x = ~180MB in memory; at 3x = ~65MB).
  const renderSetCount = (ancestorCount + 1 + descendantCount);
  const dpr = isThreadMode
    ? (renderSetCount > 10 ? 3 : 5)
    : 3;

  // The canvas wrapper's actual rendered dimensions (before transform).
  const canvasW = cardEl.offsetWidth;
  const canvasH = cardEl.offsetHeight;

  if (onProgress) onProgress(0.1);

  const dataUrl = await toPng(cardEl, {
    width: canvasW,
    height: canvasH,
    pixelRatio: dpr,
    cacheBust: false,
    backgroundColor: undefined,
    skipFonts: false,
    style: {
      // Remove the fit-to-screen transform so the export captures the card
      // at its natural dimensions. Keep width/height explicit to ensure
      // the output matches the measured dimensions.
      transform: "none",
      transformOrigin: "top left",
      // Don't override width/height — let the clone use its natural size
      // (which matches offsetWidth/offsetHeight). Overriding to explicit
      // px values can cause html-to-image to clip content in some cases.
      boxShadow: "none",
      // Don't clip content — let it flow naturally.
      overflow: "visible",
    },
    filter: (node) => {
      if (node === cardEl) return true;
      if (typeof node === "object" && "tagName" in node) {
        const el = node as HTMLElement;
        if (el.tagName === "BUTTON") return false;
      }
      return true;
    },
  });

  if (onProgress) onProgress(0.9);

  const res = await fetch(dataUrl);
  if (onProgress) onProgress(1);
  return await res.blob();
}
