"use client";

import { toPng } from "html-to-image";
import type { EditorState } from "@/models/editor";
import { resolveRatio } from "@/config/ratios";

export type PngProgress = (ratio: number) => void;

/**
 * PNG export — render the PostCard off-screen at 2-3x device pixel ratio via
 * html-to-image. The card lives inside a fixed-ratio container so ratio
 * changes never distort the card itself.
 *
 * Filters: skip fonts to avoid a Chromium bug where loading external fonts
 * mid-render can cause a flash of system font in the output. We rely on the
 * self-hosted Geist font (loaded via next/font) which is already in scope.
 */
export async function exportPng(
  cardEl: HTMLElement,
  state: EditorState,
  onProgress?: PngProgress
): Promise<Blob> {
  const ratio = resolveRatio(state.output.ratio);
  const dpr = 3; // 3x for crisp output

  // Render off-screen at full target dimensions.
  const dataUrl = await toPng(cardEl, {
    width: ratio.width,
    height: ratio.height,
    pixelRatio: dpr,
    // cacheBust: false — when true, html-to-image appends a timestamp to
    // image URLs, which breaks Twitter CDN's query string format
    // (?format=jpg&name=orig&123456 → 404 not found). The images are already
    // loaded in the DOM with crossOrigin="anonymous", so the browser cache
    // is sufficient.
    cacheBust: false,
    backgroundColor: undefined, // PostCard has its own bg
    skipFonts: false,
    style: {
      transform: "none",
      transformOrigin: "top left",
      width: `${ratio.width}px`,
      height: `${ratio.height}px`,
      borderRadius: "0", // outer container is square; inner card keeps radius
      boxShadow: "none",
    },
    // Provide a callback so the caller can update a progress UI.
    ...(onProgress ? { progress: (n: number) => onProgress(n) } : {}),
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
