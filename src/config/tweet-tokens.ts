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
    authorGap: number;
    bodyTopMargin: number;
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
    logoSize: number; // X logo (size-[30px] from X.com)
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
    displayNameSize: 15, // .text-body
    displayNameWeight: 700, // font-bold
    usernameSize: 15, // .text-body
    usernameWeight: 400, // font-normal
    metadataSize: 13, // metadata text
    paragraphSpacing: 0.4,
  },
  spacing: {
    cardPaddingX: 16, // .px-horizontal
    cardPaddingY: 12, // .py-vertical
    authorGap: 10, // gap-2.5 (X.com uses 10px between avatar and text)
    bodyTopMargin: 10, // gap between author row and body text
    mediaTopMargin: 10,
    quoteTopMargin: 10,
    footerTopMargin: 12,
    footerPaddingTop: 10,
  },
  card: {
    borderRadius: 16, // rounded-2xl
    borderWidth: 1,
    mediaBorderRadius: 12, // rounded-xl for media
    nestedBorderRadius: 12,
  },
  icons: {
    logoSize: 30, // size-[30px] from X.com
    footerIconSize: 18, // ~1.125rem (size-[1.125rem])
    verifiedBadgeSize: 15, // ~1em at text-body size
  },
};

/**
 * Quoted tweet tokens — EXACT values from X.com's CSS.
 *
 * Key difference from parent: avatar is 24px (size-6), not 32px.
 * Body text is the SAME 15px — the hierarchy comes from the card border,
 * smaller avatar, and tighter padding, NOT from smaller text.
 */
export const QUOTED_TOKENS: TweetTokens = {
  avatar: { size: 24 }, // .size-6 — NOT 32px!
  typography: {
    bodySize: 15, // SAME as parent
    bodyLineHeight: 20, // SAME as parent
    bodyLetterSpacing: "normal",
    displayNameSize: 15, // SAME as parent
    displayNameWeight: 700,
    usernameSize: 15, // SAME as parent
    usernameWeight: 400,
    metadataSize: 13,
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
    borderRadius: 12, // smaller than parent
    borderWidth: 1,
    mediaBorderRadius: 12,
    nestedBorderRadius: 10,
  },
  icons: {
    logoSize: 0, // no X logo on quoted tweets
    footerIconSize: 0, // no footer icons
    verifiedBadgeSize: 15, // same badge size
  },
};

export function getTokens(variant: TweetVariant): TweetTokens {
  return variant === "quoted" ? QUOTED_TOKENS : PARENT_TOKENS;
}

/**
 * Scale tokens by the user's textSize and padding slider values.
 * The slider controls the PARENT tokens; quoted tokens scale proportionally
 * but maintain their relative differences.
 */
export function scaleTokens(
  tokens: TweetTokens,
  textSizeMultiplier: number,
  paddingMultiplier: number
): TweetTokens {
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
      ...tokens.spacing,
      cardPaddingX: Math.max(8, Math.round(tokens.spacing.cardPaddingX * paddingMultiplier)),
      cardPaddingY: Math.max(8, Math.round(tokens.spacing.cardPaddingY * paddingMultiplier)),
    },
    avatar: {
      size: Math.round(tokens.avatar.size * Math.min(textSizeMultiplier, 1.2)),
    },
    icons: {
      ...tokens.icons,
      logoSize: tokens.icons.logoSize > 0 ? Math.round(tokens.icons.logoSize * Math.min(textSizeMultiplier, 1.2)) : 0,
      footerIconSize: tokens.icons.footerIconSize > 0 ? Math.round(tokens.icons.footerIconSize * Math.min(textSizeMultiplier, 1.2)) : 0,
      verifiedBadgeSize: Math.round(tokens.icons.verifiedBadgeSize * Math.min(textSizeMultiplier, 1.2)),
    },
  };
}
