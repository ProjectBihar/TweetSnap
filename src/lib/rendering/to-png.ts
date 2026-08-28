"use client";

import { toPng } from "html-to-image";
import type { EditorState } from "@/models/editor";
import { resolveRatio } from "@/config/ratios";

export type PngProgress = (ratio: number) => void;

/**
 * PNG export — render the PostCard at its NATURAL size (dynamic height).
 *
 * The reference app (twittersnaps.vercel.app) exports at the card's actual
 * rendered dimensions — width is fixed (e.g. 1200px for Standard ratio) but
 * height is dynamic, driven by content length. This produces tall, portrait
 * exports that show the COMPLETE tweet without cropping.
 *
 * We do the same: measure the card's actual height, then export at that size
 * with 3x DPR for crisp output.
 */
export async function exportPng(
  cardEl: HTMLElement,
  state: EditorState,
  onProgress?: PngProgress
): Promise<Blob> {
  const ratio = resolveRatio(state.output.ratio);
  const dpr = 3; // 3x for crisp output

  // Measure the card's actual rendered dimensions.
  // Width = 550px (mobile tweet width) for landscape ratios, or ratio.width for portrait.
  // Height = the card's natural content height (dynamic).
  const isPortrait = ["9-16", "1-1", "4-5"].includes(state.output.ratio);
  const naturalWidth = isPortrait ? ratio.width : 550;
  const naturalHeight = Math.ceil(cardEl.offsetHeight);

  // Render at the card's natural size — no forced height.
  const dataUrl = await toPng(cardEl, {
    width: naturalWidth,
    height: naturalHeight,
    pixelRatio: dpr,
    // cacheBust: false — when true, html-to-image appends a timestamp to
    // image URLs, which breaks Twitter CDN's query string format
    // (?format=jpg&name=orig&123456 → 404 not found).
    cacheBust: false,
    backgroundColor: undefined, // PostCard has its own bg
    skipFonts: false,
    style: {
      transform: "none",
      transformOrigin: "top left",
      width: `${naturalWidth}px`,
      height: `${naturalHeight}px`,
      borderRadius: "0", // outer container is square; inner card keeps radius
      boxShadow: "none",
    },
    // Filter out the preview-stage controls (top-right buttons, grid background).
    filter: (node) => {
      if (node === cardEl) return true;
      if (typeof node === "object" && "tagName" in node) {
        const el = node as HTMLElement;
        // Exclude buttons and badges that are preview-only chrome.
        if (el.tagName === "BUTTON") return false;
      }
      return true;
    },
  });

  // Convert data URL → Blob.
  const res = await fetch(dataUrl);
  return await res.blob();
}
