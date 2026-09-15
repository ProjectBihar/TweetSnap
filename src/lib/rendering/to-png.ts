"use client";

import { toPng as htmlToPng } from "html-to-image";
import type { EditorState } from "@/models/editor";
import { selectThreadPosts } from "@/lib/editor-view";
import { normalizeExportDimensions, pngPixelRatio } from "@/lib/rendering/export-math";
import {
  mountUnscaledCard,
  replaceCloneVideosWithPosters,
  waitForExportMedia,
} from "@/lib/rendering/clone-card";

export type PngProgress = (ratio: number) => void;
export type RenderedCardPng = { dataUrl: string; width: number; height: number };

// Apple devices silently blank canvases beyond WebKit's caps, which are far
// below desktop Chrome's. Threads render at DPR 3-5 and can hit these caps,
// producing an empty PNG — so clamp aggressively on Apple, leave desktop as-is.
const IS_APPLE =
  typeof navigator !== "undefined" &&
  (/iP(hone|o(d|ad))/.test(navigator.userAgent) ||
    // iPadOS 13+ masquerades as desktop Safari
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
const HIDE_BUTTONS = (node: unknown) => {
  if (typeof node === "object" && node !== null && "tagName" in node) {
    if ((node as HTMLElement).tagName === "BUTTON") return false;
  }
  return true;
};

export async function renderCardPng(
  cardEl: HTMLElement,
  state: EditorState,
  onProgress?: PngProgress,
): Promise<RenderedCardPng> {
  const { width: canvasW, height: canvasH } = normalizeExportDimensions(
    cardEl.offsetWidth,
    cardEl.offsetHeight,
  );
  const pixelRatio = pngPixelRatio(
    { width: canvasW, height: canvasH },
    { threadCount: selectThreadPosts(state).length, isApple: IS_APPLE },
  );

  onProgress?.(0.05);
  const mounted = await mountUnscaledCard(cardEl);
  try {
    await replaceCloneVideosWithPosters(mounted.clone, cardEl);
    await waitForExportMedia(mounted.clone, document, 2500);
    onProgress?.(0.2);

    const dataUrl = await htmlToPng(mounted.clone, {
      width: canvasW,
      height: canvasH,
      pixelRatio,
      cacheBust: false,
      backgroundColor: undefined,
      skipFonts: false,
      style: {
        transform: "none",
        transformOrigin: "top left",
        boxShadow: "none",
        overflow: getComputedStyle(cardEl).overflow,
        width: `${canvasW}px`,
        height: `${canvasH}px`,
      },
      filter: HIDE_BUTTONS,
    });
    onProgress?.(0.9);
    return { dataUrl, width: canvasW, height: canvasH };
  } finally {
    mounted.cleanup();
  }
}

export async function exportPng(
  cardEl: HTMLElement,
  state: EditorState,
  onProgress?: PngProgress,
): Promise<Blob> {
  const { dataUrl } = await renderCardPng(cardEl, state, onProgress);

  const res = await fetch(dataUrl);
  onProgress?.(1);
  return await res.blob();
}
