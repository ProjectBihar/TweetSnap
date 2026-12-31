import type { EditorState, OutputRatioId } from "@/models/editor";
import type { PostModel } from "@/models/post";
import { RATIOS } from "@/config/ratios";
import { getTokens, scaleTokens } from "@/config/tweet-tokens";
import { selectThreadPosts, truncateQuotedText } from "@/lib/editor-view";

export type BestFitResult = {
  ratioId: Exclude<OutputRatioId, "best-fit">;
  score: number;
  reason: string;
};

function textLineCount(text: string, availableWidth: number, fontSize: number): number {
  if (!text) return 0;
  const charsPerLine = Math.max(8, Math.floor(availableWidth / (fontSize * 0.54)));
  return text.split("\n").reduce(
    (total, paragraph) => total + Math.max(1, Math.ceil(paragraph.length / charsPerLine)),
    0,
  );
}

function mediaHeight(post: PostModel | null | undefined, availableWidth: number): number {
  const media = post?.media ?? [];
  if (media.length === 0) return 0;
  if (media.length === 1) {
    const item = media[0];
    if (item.width && item.height) {
      return availableWidth * (item.height / item.width);
    }
    return Math.min(360, availableWidth * 0.65);
  }
  return media.length === 2 ? Math.min(320, availableWidth * 0.62) : 280;
}

function cardHeight(post: PostModel | null | undefined, availableWidth: number): number {
  const card = post?.card;
  if (!card) return 0;
  if (card.layout === "summary" || !card.imageUrl) return 112;
  if (card.imageWidth && card.imageHeight) {
    return Math.min(320, availableWidth * (card.imageHeight / card.imageWidth)) + 24;
  }
  return Math.min(300, availableWidth * 0.52) + 24;
}

function pollHeight(post: PostModel | null | undefined): number {
  const choices = post?.poll?.choices?.length ?? 0;
  if (choices === 0) return 0;
  return choices * 38 + 24;
}

function estimatePostHeight(
  state: EditorState,
  width: number,
  post: PostModel | null | undefined,
  focal: boolean,
  isCompactQuote = false,
): number {
  const tokens = scaleTokens(
    getTokens(isCompactQuote ? "quoted" : "parent"),
    state.appearance.textSize / 15,
    state.appearance.padding / 100,
  );
  const availableWidth = Math.max(80, width - tokens.spacing.cardPaddingX * 2);
  const rawText = focal ? state.content.text : post?.text ?? "";
  const text = isCompactQuote ? truncateQuotedText(rawText) : rawText;
  const lines = textLineCount(text, availableWidth, tokens.typography.bodySize);
  const minimalist = state.appearance.style === "minimalist";

  let height = tokens.spacing.cardPaddingY * 2 + tokens.avatar.size;
  if (lines > 0) {
    height += tokens.spacing.bodyTopMargin + lines * tokens.typography.bodyLineHeight;
  }
  const media = mediaHeight(post, availableWidth);
  if (media > 0) height += tokens.spacing.mediaTopMargin + media;
  if (!isCompactQuote) {
    const poll = pollHeight(post);
    if (poll > 0) height += tokens.spacing.mediaTopMargin + poll;
    const card = cardHeight(post, availableWidth);
    if (card > 0) height += tokens.spacing.mediaTopMargin + card;
    if (state.thread.showQuotedPost && post?.quotedPost) {
      height += tokens.spacing.quoteTopMargin;
      const compact = (state.thread.quotedPostDisplay ?? "full") === "compact";
      const qHeight = estimatePostHeight(state, availableWidth, post.quotedPost, false, compact);
      height += compact ? Math.min(480, qHeight) : qHeight;
    }
  }
  if (!minimalist && !isCompactQuote) height += tokens.spacing.footerTopMargin + tokens.icons.footerIconSize;
  return Math.ceil(height);
}

/** Estimate unscaled height using the same percentage/token model as the card. */
export function estimateContentHeight(state: EditorState, width: number): number {
  const posts = selectThreadPosts(state);
  if (posts.length <= 1) return estimatePostHeight(state, width, state.post, true);
  const items = posts.reduce(
    (height, post) => height + estimatePostHeight(state, width, post, post === state.post),
    0,
  );
  return Math.ceil(items + Math.max(0, posts.length - 1) * 16);
}

export function computeBestFit(
  state: EditorState,
  stageWidth: number,
  stageHeight: number,
): BestFitResult {
  const availableStageWidth = Math.max(240, stageWidth - 96);
  const availableStageHeight = Math.max(240, stageHeight - 152);
  let best: BestFitResult | null = null;

  for (const id of Object.keys(RATIOS) as (keyof typeof RATIOS)[]) {
    const ratio = RATIOS[id];
    const contentHeight = estimateContentHeight(state, ratio.cardWidth);
    const outputHeight = ratio.fixedHeight ? ratio.cardHeight ?? contentHeight : contentHeight;
    const contentScale = ratio.fixedHeight ? Math.min(1, outputHeight / contentHeight) : 1;
    const previewScale = Math.min(
      1,
      availableStageWidth / ratio.cardWidth,
      availableStageHeight / outputHeight,
    );
    const readableScale = contentScale * previewScale;
    const unusedHeight = ratio.fixedHeight
      ? Math.max(0, outputHeight - contentHeight) / outputHeight
      : 0;
    const score = readableScale - unusedHeight * 0.12;
    if (!best || score > best.score) {
      best = {
        ratioId: id,
        score,
        reason: `${ratio.name} keeps about ${Math.round(readableScale * 100)}% readable scale in the current preview`,
      };
    }
  }
  return best ?? { ratioId: "standard", score: 0, reason: "Standard fallback" };
}

export function shrinkToFit(
  state: EditorState,
  ratioId: Exclude<OutputRatioId, "best-fit">,
): { textSize: number; padding: number } {
  const ratio = RATIOS[ratioId];
  if (!ratio.fixedHeight || !ratio.cardHeight) {
    return { textSize: state.appearance.textSize, padding: state.appearance.padding };
  }
  for (let textSize = state.appearance.textSize; textSize >= 12; textSize -= 1) {
    for (let padding = state.appearance.padding; padding >= 50; padding -= 2) {
      const candidate: EditorState = {
        ...state,
        appearance: { ...state.appearance, textSize, padding },
      };
      if (estimateContentHeight(candidate, ratio.cardWidth) <= ratio.cardHeight) {
        return { textSize, padding };
      }
    }
  }
  return { textSize: 12, padding: 50 };
}
