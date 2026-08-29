"use client";

import { toPng } from "html-to-image";
import type { EditorState } from "@/models/editor";
import { resolveRatio } from "@/config/ratios";

export type PngProgress = (ratio: number) => void;

export async function exportPng(
  cardEl: HTMLElement,
  state: EditorState,
  onProgress?: PngProgress
): Promise<Blob> {
  const ratio = resolveRatio(state.output.ratio);
  const dpr = 3;
  const isPortrait = ["9-16", "1-1", "4-5"].includes(state.output.ratio);
  const naturalWidth = isPortrait ? ratio.width : 550;
  const naturalHeight = Math.ceil(cardEl.offsetHeight);

  const dataUrl = await toPng(cardEl, {
    width: naturalWidth,
    height: naturalHeight,
    pixelRatio: dpr,
    cacheBust: false,
    backgroundColor: undefined,
    skipFonts: false,
    style: {
      transform: "none",
      transformOrigin: "top left",
      width: `${naturalWidth}px`,
      height: `${naturalHeight}px`,
      // Preserve the card's borderRadius (don't override to "0").
      // The card's borderRadius comes from appearance.curve (user-controlled).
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
