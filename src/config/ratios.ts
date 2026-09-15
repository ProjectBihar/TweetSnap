import type { OutputRatioId } from "@/models/editor";

export type RatioType = "landscape" | "portrait" | "square";

export type RatioConfig = {
  id: OutputRatioId;
  name: string;
  /** Card width in px. The card ALWAYS renders at this width.
   *  Landscape ratios: height auto-grows with content.
   *  Portrait ratios: height is fixed (fixedHeight = true). */
  cardWidth: number;
  /** Card height in px. Only used for portrait ratios (fixedHeight = true).
   *  For landscape ratios, height is auto. */
  cardHeight?: number;
  hint: string;
  type: RatioType;
  /**
   * If true, the card height is FIXED at `cardHeight` and the card content
   * is scaled DOWN to fit if it overflows (portrait ratios: 9:16, 1:1, 4:5).
   * If false, the card height auto-grows with content (landscape ratios).
   */
  fixedHeight: boolean;
  /** Width of the tweet content region inside a fixed-ratio card canvas. */
  contentWidth?: number;
  /** Intentional empty space between the canvas and card. */
  canvasPaddingX?: number;
  canvasPaddingY?: number;
};

export type RatioComposition = {
  canvasWidth: number;
  canvasHeight?: number;
  contentWidth: number;
  paddingX: number;
  paddingY: number;
};

/**
 * Output ratio presets.
 *
 * ARCHITECTURE:
 *   - Each ratio defines its own output canvas width and optional height.
 *   - Landscape ratios (Compact, Standard, Wide): card height auto-grows
 *     with content and the card is the canvas.
 *   - Fixed ratios (9:16, 1:1, 4:5): the canvas is the outer card surface;
 *     its content is inset intentionally and scaled down only when it overflows.
 *   - Export = card natural dimensions × DPR (high-res).
 *
 * "best-fit" is a sentinel — it resolves to whichever concrete ratio fits
 * the current card best (computed at render time by best-fit.ts).
 */
export const RATIOS: Record<Exclude<OutputRatioId, "best-fit">, RatioConfig> = {
  compact: {
    id: "compact", name: "Compact", cardWidth: 450, hint: "Short cards",
    type: "landscape", fixedHeight: false,
  },
  standard: {
    id: "standard", name: "Standard", cardWidth: 550, hint: "General use",
    type: "landscape", fixedHeight: false,
  },
  wide: {
    id: "wide", name: "Wide", cardWidth: 720, hint: "Landscape",
    type: "landscape", fixedHeight: false,
  },
  "9-16": {
    id: "9-16", name: "9:16", cardWidth: 720, cardHeight: 1280, hint: "Stories / Reels",
    type: "portrait", fixedHeight: true,
    contentWidth: 600, canvasPaddingX: 60, canvasPaddingY: 88,
  },
  "1-1": {
    id: "1-1", name: "1:1", cardWidth: 720, cardHeight: 720, hint: "Social posts",
    type: "square", fixedHeight: true,
    contentWidth: 648, canvasPaddingX: 36, canvasPaddingY: 42,
  },
  "4-5": {
    id: "4-5", name: "4:5", cardWidth: 720, cardHeight: 900, hint: "Portrait posts",
    type: "portrait", fixedHeight: true,
    contentWidth: 628, canvasPaddingX: 46, canvasPaddingY: 52,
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

export function getRatioComposition(id: OutputRatioId): RatioComposition {
  const ratio = resolveRatio(id);
  return {
    canvasWidth: ratio.cardWidth,
    canvasHeight: ratio.fixedHeight ? ratio.cardHeight : undefined,
    contentWidth: ratio.contentWidth ?? ratio.cardWidth,
    paddingX: ratio.canvasPaddingX ?? 0,
    paddingY: ratio.canvasPaddingY ?? 0,
  };
}
