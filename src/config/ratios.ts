import type { OutputRatioId } from "@/models/editor";

export type RatioConfig = {
  id: OutputRatioId;
  name: string;
  width: number;
  height: number;
  hint: string;
};

/**
 * Output ratio presets. Source of truth for the ratio selector, best-fit math,
 * and print stylesheet @page sizing.
 *
 * "best-fit" is a sentinel — it resolves to whichever concrete ratio fits the
 * current card best (computed at render time by best-fit.ts).
 */
export const RATIOS: Record<Exclude<OutputRatioId, "best-fit">, RatioConfig> = {
  compact: { id: "compact", name: "Compact", width: 1200, height: 900, hint: "Short cards" },
  standard: { id: "standard", name: "Standard", width: 1200, height: 1200, hint: "General use" },
  wide: { id: "wide", name: "Wide", width: 1600, height: 900, hint: "Landscape" },
  "9-16": { id: "9-16", name: "9:16", width: 1080, height: 1920, hint: "Stories / Reels" },
  "1-1": { id: "1-1", name: "1:1", width: 1080, height: 1080, hint: "Social posts" },
  "4-5": { id: "4-5", name: "4:5", width: 1080, height: 1350, hint: "Portrait posts" },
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
