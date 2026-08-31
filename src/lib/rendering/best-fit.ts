import type { EditorState, OutputRatioId } from "@/models/editor";
import { RATIOS } from "@/config/ratios";

/**
 * Best Fit algorithm.
 *
 * Goal: pick the ratio (and optionally nudge textSize/padding) so the current
 * card content fits without clipping. We score every concrete ratio by how
 * close it is to the natural aspect ratio of the content, then pick the
 * closest match.
 *
 * Heuristic for "natural" content height:
 *  - Base height = padding * 2 + ~140px (avatar + name + author row)
 *  - + text rows * textSize * 1.4 (line-height)
 *  - + media block (~320px if present)
 *  - + quoted post (~140px if present)
 *  - + metrics (~60px)
 *
 * Width: text wraps at ~ (1200 - padding*2)px, so text rows ≈ ceil(textLength / charsPerLine).
 * charsPerLine ≈ floor(availableWidth / (textSize * 0.55)) — average char width factor.
 */
export type BestFitResult = {
  ratioId: Exclude<OutputRatioId, "best-fit">;
  score: number;
  reason: string;
};

function estimateContentHeight(state: EditorState): number {
  const p = state.appearance.padding;
  const ts = state.appearance.textSize;
  const text = state.content.text || "";
  const isMinimalist = state.appearance.style === "minimalist";
  const hasMedia = (state.post?.media?.length ?? 0) > 0;
  const hasQuoted = !!state.post?.quotedPost && state.thread.showQuotedPost;

  // Approx chars per line at the Standard ratio's card width (550px).
  // Best-fit runs before a ratio is selected, so we use the default (Standard).
  const CARD_WIDTH = 550;
  const availableWidth = CARD_WIDTH - p * 2;
  const charsPerLine = Math.max(20, Math.floor(availableWidth / (ts * 0.55)));
  const lines = Math.max(1, Math.ceil(text.length / charsPerLine));

  let h = p * 2; // outer padding
  h += 40; // header logo
  h += 56; // author row
  h += p * 0.5; // gap to text
  h += lines * ts * 1.4; // text
  if (hasMedia && !isMinimalist) h += 320;
  if (hasQuoted) h += 140;
  h += 60; // metrics + timestamp
  return h;
}

function estimateContentWidth(_state: EditorState): number {
  // The card is always 550px wide (CARD_WIDTH). Content width = card width.
  return 550;
}

export function computeBestFit(
  state: EditorState,
  _stageW: number,
  _stageH: number
): BestFitResult {
  const contentH = estimateContentHeight(state);
  const contentW = estimateContentWidth(state);
  const naturalAspect = contentW / contentH;

  let best: BestFitResult | null = null;
  for (const id of Object.keys(RATIOS) as (keyof typeof RATIOS)[]) {
    const r = RATIOS[id];
    // For landscape ratios: aspect = cardWidth / contentHeight (auto height)
    // For portrait ratios: aspect = cardWidth / cardHeight (fixed)
    const ratioH = r.fixedHeight ? (r.cardHeight || 1) : contentH;
    const ratio = r.cardWidth / ratioH;
    // Score: lower = better. We measure deviation on a log scale so 1:1 vs 4:5
    // isn't dominated by absolute differences.
    const score = Math.abs(Math.log(ratio / naturalAspect));
    if (best === null || score < best.score) {
      best = {
        ratioId: id,
        score,
        reason: `content aspect ≈ ${naturalAspect.toFixed(2)} → closest to ${r.name} (${ratio.toFixed(2)})`,
      };
    }
  }
  return best!;
}

/**
 * Nudge textSize and padding down (within allowed ranges) until the content
 * fits inside the chosen ratio's height. Returns the recommended textSize /
 * padding, which the user can still override afterward.
 *
 * Updated for the new ranges: textSize 12-44, padding 50-200.
 */
export function shrinkToFit(
  state: EditorState,
  ratioId: Exclude<OutputRatioId, "best-fit">
): { textSize: number; padding: number } {
  const r = RATIOS[ratioId];
  const targetH = r.cardHeight || 1200;
  const ts = state.appearance.textSize;
  const p = state.appearance.padding;

  // Try reducing textSize first (down to 12), then padding (down to 50).
  for (let nts = ts; nts >= 12; nts -= 2) {
    for (let np = p; np >= 50; np -= 10) {
      const test: EditorState = {
        ...state,
        appearance: { ...state.appearance, textSize: nts, padding: np },
      };
      const h = estimateContentHeight(test);
      if (h <= targetH) {
        return { textSize: nts, padding: np };
      }
    }
  }
  return { textSize: 12, padding: 50 };
}
