"use client";

import { toPng } from "html-to-image";
import type { EditorState } from "@/models/editor";
import { mountUnscaledCard } from "@/lib/rendering/clone-card";

export type PngProgress = (ratio: number) => void;

async function captureUnscaled(cardEl: HTMLElement, pixelRatio: number): Promise<string> {
  const mounted = await mountUnscaledCard(cardEl);
  const { clone, width, height, backgroundColor, cleanup } = mounted;

  try {
    return await toPng(clone, {
      width,
      height,
      pixelRatio,
      cacheBust: true,
      skipFonts: false,
      backgroundColor,
      style: {
        transform: "none",
        overflow: "visible",
        width: `${width}px`,
        height: `${height}px`,
        margin: "0",
        position: "static",
      },
      filter: (node) => {
        if (typeof node === "object" && "tagName" in node) {
          const el = node as HTMLElement;
          if (el.tagName === "BUTTON") return false;
        }
        return true;
      },
    });
  } finally {
    cleanup();
  }
}

export async function exportPng(
  cardEl: HTMLElement,
  state: EditorState,
  onProgress?: PngProgress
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

  if (onProgress) onProgress(0.1);
  const dataUrl = await captureUnscaled(cardEl, dpr);
  if (onProgress) onProgress(0.9);

  const res = await fetch(dataUrl);
  if (onProgress) onProgress(1);
  return await res.blob();
}
