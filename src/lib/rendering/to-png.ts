"use client";

import { toPng } from "html-to-image";
import type { EditorState } from "@/models/editor";

export type PngProgress = (ratio: number) => void;

const MAX_CANVAS_DIM = 16384;

// Apple devices silently blank canvases beyond WebKit's caps, which are far
// below desktop Chrome's. Threads render at DPR 3-5 and can hit these caps,
// producing an empty PNG — so clamp aggressively on Apple, leave desktop as-is.
const IS_APPLE =
  typeof navigator !== "undefined" &&
  (/iP(hone|o(d|ad))/.test(navigator.userAgent) ||
    // iPadOS 13+ masquerades as desktop Safari
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
const APPLE_MAX_DIM = 4096;
const APPLE_MAX_AREA = 16_777_216; // 4096 * 4096

const HIDE_BUTTONS = (node: unknown) => {
  if (typeof node === "object" && node !== null && "tagName" in node) {
    if ((node as HTMLElement).tagName === "BUTTON") return false;
  }
  return true;
};

export async function exportPng(
  cardEl: HTMLElement,
  state: EditorState,
  onProgress?: PngProgress,
): Promise<Blob> {
  const ancestorCount = state.post?.parentChain?.length ?? 0;
  const descendantCount = state.post?.threadPosts?.length ?? 0;
  const isThreadMode =
    state.thread.mode === "full-thread"
      ? ancestorCount + 1 + descendantCount > 1
      : state.thread.mode === "this-post" && state.thread.showParentPost
        ? Math.min(ancestorCount, 3) + 1 > 1
        : false;

  const renderSetCount = ancestorCount + 1 + descendantCount;
  const dpr = isThreadMode ? (renderSetCount > 10 ? 3 : 5) : 3;

  const canvasW = cardEl.offsetWidth;
  const canvasH = cardEl.offsetHeight;

  let pixelRatio = dpr;
  if (Math.ceil(canvasH * pixelRatio) > MAX_CANVAS_DIM) {
    pixelRatio = Math.max(1, Math.floor(MAX_CANVAS_DIM / canvasH));
  }
  if (Math.ceil(canvasW * pixelRatio) > MAX_CANVAS_DIM) {
    pixelRatio = Math.max(1, Math.floor(MAX_CANVAS_DIM / canvasW));
  }
  if (IS_APPLE) {
    if (Math.ceil(Math.max(canvasW, canvasH) * pixelRatio) > APPLE_MAX_DIM) {
      pixelRatio = Math.max(1, Math.floor(APPLE_MAX_DIM / Math.max(canvasW, canvasH)));
    }
    if (canvasW * canvasH * pixelRatio * pixelRatio > APPLE_MAX_AREA) {
      pixelRatio = Math.max(1, Math.floor(Math.sqrt(APPLE_MAX_AREA / (canvasW * canvasH))));
    }
  }

  if (onProgress) onProgress(0.1);

  const dataUrl = await toPng(cardEl, {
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
      overflow: "visible",
    },
    filter: HIDE_BUTTONS,
  });

  if (onProgress) onProgress(0.9);

  const res = await fetch(dataUrl);
  if (onProgress) onProgress(1);
  return await res.blob();
}
