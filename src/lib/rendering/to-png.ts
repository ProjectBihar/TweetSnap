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
 */
export async function exportPng(
  cardEl: HTMLElement,
  _state: EditorState,
  onProgress?: PngProgress
): Promise<Blob> {
  const dpr = 3;

  // The canvas wrapper's actual rendered dimensions (before transform).
  const canvasW = cardEl.offsetWidth;
  const canvasH = cardEl.offsetHeight;

  const dataUrl = await toPng(cardEl, {
    width: canvasW,
    height: canvasH,
    pixelRatio: dpr,
    cacheBust: false,
    backgroundColor: undefined,
    skipFonts: false,
    style: {
      transform: "none",
      transformOrigin: "top left",
      width: `${canvasW}px`,
      height: `${canvasH}px`,
      // Preserve the card's borderRadius (don't override to "0").
      boxShadow: "none",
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

  const res = await fetch(dataUrl);
  return await res.blob();
}
