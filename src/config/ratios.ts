import type { OutputRatioId } from "@/models/editor";

export type RatioType = "landscape" | "portrait" | "square";

export type RatioConfig = {
  id: OutputRatioId;
  name: string;
  width: number;
  height: number;
  hint: string;
  type: RatioType;
  /**
   * If true, the canvas height is FIXED at `height` and the card is scaled
   * DOWN to fit if content overflows (portrait ratios: 9:16, 1:1, 4:5).
   * If false, the canvas GROWS taller to fit the card content (landscape
   * ratios: Compact, Standard, Wide).
   */
  fixedHeight: boolean;
};

/**
 * The fixed design width at which the tweet card always renders.
 * The card never changes width — only the output canvas changes.
 * Portrait ratios center the 450px card inside a wider canvas.
 * Landscape ratios center the 450px card inside an even wider canvas.
 */
export const CARD_WIDTH = 450;

/**
 * Output ratio presets. Source of truth for the ratio selector, best-fit math,
 * and print stylesheet @page sizing.
 *
 * ARCHITECTURE:
 *   - The card is ALWAYS 450px wide (CARD_WIDTH), auto-height.
 *   - The canvas (output image) is ratio.width × ratio.height.
 *   - For landscape ratios (fixedHeight=false): canvas height = max(ratio.height, cardHeight + padding).
 *   - For portrait ratios (fixedHeight=true): canvas height = ratio.height (fixed); card is
 *     scaled down to fit if content is taller than the canvas.
 *   - The card is always centered (horizontally + vertically) inside the canvas.
 *
 * "best-fit" is a sentinel — it resolves to whichever concrete ratio fits the
 * current card best (computed at render time by best-fit.ts).
 */
export const RATIOS: Record<Exclude<OutputRatioId, "best-fit">, RatioConfig> = {
  compact: {
    id: "compact", name: "Compact", width: 1200, height: 900, hint: "Short cards",
    type: "landscape", fixedHeight: false,
  },
  standard: {
    id: "standard", name: "Standard", width: 1200, height: 1200, hint: "General use",
    type: "square", fixedHeight: false,
  },
  wide: {
    id: "wide", name: "Wide", width: 1600, height: 900, hint: "Landscape",
    type: "landscape", fixedHeight: false,
  },
  "9-16": {
    id: "9-16", name: "9:16", width: 1080, height: 1920, hint: "Stories / Reels",
    type: "portrait", fixedHeight: true,
  },
  "1-1": {
    id: "1-1", name: "1:1", width: 1080, height: 1080, hint: "Social posts",
    type: "square", fixedHeight: true,
  },
  "4-5": {
    id: "4-5", name: "4:5", width: 1080, height: 1350, hint: "Portrait posts",
    type: "portrait", fixedHeight: true,
  },
};

export const RATIO_ORDER: OutputRatioId[] = [
  "compact",
  "standard",
  "wide",
  "9-16",
  "1-1",
  "4-5",
  "best-fit",
];

export const BEST_FIT_SENTINEL = "best-fit";

export function resolveRatio(id: OutputRatioId): RatioConfig {
  if (id === "best-fit") {
    // Caller should run the best-fit algorithm. Fallback to standard.
    return RATIOS.standard;
  }
  return RATIOS[id];
}
