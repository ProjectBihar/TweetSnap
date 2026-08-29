/**
 * Design tokens for the tweet renderer — extracted from X.com's production CSS.
 *
 * Source: https://abs.twimg.com/x-web/x-web/assets/styles-DqRfDLSm.css
 *
 * EXACT values confirmed from X.com's CSS:
 *   .size-10 { width: 40px; height: 40px }    — parent avatar
 *   .size-6  { width: 24px; height: 24px }    — quoted tweet avatar
 *   .px-horizontal { padding-inline: 16px }    — card horizontal padding
 *   .py-vertical   { padding-block: 12px }    — card vertical padding
 *   .text-body { font-size: 15px; line-height: 20px }  — tweet body text
 *   .font-chirp { font-family: TwitterChirp, ... }
 *   X logo: size-[30px] = 30px
 */

export type TweetVariant = "parent" | "quoted";

export type TweetTokens = {
  avatar: { size: number };
  typography: {
    bodySize: number;
    bodyLineHeight: number; // exact px, not ratio
    bodyLetterSpacing: string;
    displayNameSize: number;
    displayNameWeight: number;
    usernameSize: number;
    usernameWeight: number;
    metadataSize: number;
    paragraphSpacing: number;
  };
  spacing: {
    cardPaddingX: number; // horizontal padding (px-horizontal)
    cardPaddingY: number; // vertical padding (py-vertical)
    authorGap: number;     // gap between avatar and text block
    bodyTopMargin: number; // gap between author row and body text
    mediaTopMargin: number;
    quoteTopMargin: number;
    footerTopMargin: number;
    footerPaddingTop: number;
  };
  card: {
    borderRadius: number;
    borderWidth: number;
    mediaBorderRadius: number;
    nestedBorderRadius: number;
  };
  icons: {
    logoSize: number;
    footerIconSize: number;
    verifiedBadgeSize: number;
  };
};

/** Font stack — exact match to X.com's .font-chirp class */
export const CHIRP_FONT_STACK =
  'TwitterChirp, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", "Twemoji Mozilla", sans-serif';

/**
 * Parent tweet tokens — EXACT values from X.com's CSS.
 */
export const PARENT_TOKENS: TweetTokens = {
  avatar: { size: 40 }, // .size-10
  typography: {
    bodySize: 15, // .text-body
    bodyLineHeight: 20, // .text-body line-height (1.333 ratio)
    bodyLetterSpacing: "normal",
    displayNameSize: 15,
    displayNameWeight: 700,
    usernameSize: 15,
    usernameWeight: 400,
    metadataSize: 13,
    paragraphSpacing: 0.4,
  },
  spacing: {
    cardPaddingX: 16, // .px-horizontal
    cardPaddingY: 12, // .py-vertical
    authorGap: 8, // X.com uses gap-2 (8px) between avatar and text block
    bodyTopMargin: 10,
    mediaTopMargin: 10,
    quoteTopMargin: 10,
    footerTopMargin: 8, // reduced to match reference (was 12)
    footerPaddingTop: 0, // no padding (no border-top)
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    mediaBorderRadius: 12,
    nestedBorderRadius: 12,
  },
  icons: {
    logoSize: 27, // X.com production: width="27" height="27" on X logo SVG
    footerIconSize: 18, // X.com production: width="18" height="18" on engagement SVGs
    verifiedBadgeSize: 18.75, // X.com uses 1.25em height (r-1xvli5t) — 1.25 × 15px = 18.75px
  },
};

/**
 * Quoted tweet tokens — lower visual hierarchy than parent.
 *
 * The quoted tweet should have:
 *   - smaller body text (14px vs 15px)
 *   - smaller display name (14px vs 15px)
 *   - smaller username (14px vs 15px)
 *   - smaller metadata (12px vs 13px)
 *   - smaller avatar (24px vs 40px)
 *   - tighter spacing
 *
 * This creates a clear visual hierarchy: the quoted tweet reads as a
 * secondary, subordinate embedded post — not a miniature copy of the parent.
 */
export const QUOTED_TOKENS: TweetTokens = {
  avatar: { size: 24 }, // .size-6
  typography: {
    bodySize: 14, // smaller than parent (15px)
    bodyLineHeight: 18, // proportionally smaller (14 * 1.286 ≈ 18)
    bodyLetterSpacing: "normal",
    displayNameSize: 14, // smaller than parent
    displayNameWeight: 700,
    usernameSize: 14, // smaller than parent
    usernameWeight: 400,
    metadataSize: 12, // smaller than parent (13px)
    paragraphSpacing: 0.4,
  },
  spacing: {
    cardPaddingX: 16, // .px-horizontal
    cardPaddingY: 12, // .py-vertical
    authorGap: 8, // tighter than parent
    bodyTopMargin: 8,
    mediaTopMargin: 8,
    quoteTopMargin: 0,
    footerTopMargin: 0,
    footerPaddingTop: 0,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    mediaBorderRadius: 12,
    nestedBorderRadius: 10,
  },
  icons: {
    logoSize: 0, // no X logo on quoted tweets
    footerIconSize: 0, // no footer icons
    verifiedBadgeSize: 17.5, // 1.25 × 14px = 17.5px (proportional to quoted body size)
  },
};

export function getTokens(variant: TweetVariant): TweetTokens {
  return variant === "quoted" ? QUOTED_TOKENS : PARENT_TOKENS;
}

/**
 * Scale tokens by the user's textSize and padding slider values.
 *
 * TEXT SIZE SLIDER (12-44px):
 *   Multiplies font sizes and avatar/icon dimensions proportionally.
 *
 * PADDING SLIDER (50-180%):
 *   Scales ALL internal spacing proportionally — not just card padding,
 *   but every gap: author gap, body top margin, media top margin,
 *   quote top margin, footer top margin, footer padding top.
 *   This ensures the entire card breathes uniformly.
 *
 *   At 100% → baseline X.com values (16px/12px padding, 10px gaps).
 *   At 50%  → compact layout (8px/6px padding, 5px gaps).
 *   At 180% → spacious layout (29px/22px padding, 18px gaps).
 */
export function scaleTokens(
  tokens: TweetTokens,
  textSizeMultiplier: number,
  paddingMultiplier: number
): TweetTokens {
  // Clamp padding multiplier to valid range.
  const pMul = Math.max(0.5, Math.min(1.8, paddingMultiplier));

  return {
    ...tokens,
    typography: {
      ...tokens.typography,
      bodySize: Math.max(12, Math.round(tokens.typography.bodySize * textSizeMultiplier)),
      bodyLineHeight: Math.round(tokens.typography.bodyLineHeight * textSizeMultiplier),
      displayNameSize: Math.max(12, Math.round(tokens.typography.displayNameSize * textSizeMultiplier)),
      usernameSize: Math.max(11, Math.round(tokens.typography.usernameSize * textSizeMultiplier)),
      metadataSize: Math.max(10, Math.round(tokens.typography.metadataSize * textSizeMultiplier)),
    },
    spacing: {
      // ALL spacing values scale proportionally with the padding multiplier.
      cardPaddingX: Math.max(4, Math.round(tokens.spacing.cardPaddingX * pMul)),
      cardPaddingY: Math.max(4, Math.round(tokens.spacing.cardPaddingY * pMul)),
      authorGap: Math.max(2, Math.round(tokens.spacing.authorGap * pMul)),
      bodyTopMargin: Math.max(2, Math.round(tokens.spacing.bodyTopMargin * pMul)),
      mediaTopMargin: Math.max(2, Math.round(tokens.spacing.mediaTopMargin * pMul)),
      quoteTopMargin: Math.max(0, Math.round(tokens.spacing.quoteTopMargin * pMul)),
      footerTopMargin: Math.max(0, Math.round(tokens.spacing.footerTopMargin * pMul)),
      footerPaddingTop: Math.max(0, Math.round(tokens.spacing.footerPaddingTop * pMul)),
    },
    avatar: {
      size: Math.round(tokens.avatar.size * Math.min(textSizeMultiplier, 1.2)),
    },
    icons: {
      ...tokens.icons,
      logoSize: tokens.icons.logoSize > 0
        ? Math.round(tokens.icons.logoSize * Math.min(textSizeMultiplier, 1.2))
        : 0,
      footerIconSize: tokens.icons.footerIconSize > 0
        ? Math.round(tokens.icons.footerIconSize * Math.min(textSizeMultiplier, 1.2))
        : 0,
      verifiedBadgeSize: Math.round(tokens.icons.verifiedBadgeSize * Math.min(textSizeMultiplier, 1.2)),
    },
  };
}
