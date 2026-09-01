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
};

/**
 * Output ratio presets.
 *
 * ARCHITECTURE (matching competitor's approach):
 *   - Each ratio defines its OWN card width (cardWidth).
 *   - The card ALWAYS fills the canvas — no centering, no empty space.
 *   - Landscape ratios (Compact, Standard, Wide): card height auto-grows
 *     with content. No fixed height.
 *   - Portrait ratios (9:16, 1:1, 4:5): card height is fixed at cardHeight.
 *     If content overflows, the card is scaled down to fit.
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
  },
  "1-1": {
    id: "1-1", name: "1:1", cardWidth: 720, cardHeight: 720, hint: "Social posts",
    type: "square", fixedHeight: true,
  },
  "4-5": {
    id: "4-5", name: "4:5", cardWidth: 720, cardHeight: 900, hint: "Portrait posts",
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
