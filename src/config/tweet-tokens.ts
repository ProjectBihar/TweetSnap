/**
 * Design tokens for the tweet renderer.
 *
 * Parent tweets and quoted tweets use DISTINCT typography/spacing scales.
 * The visual hierarchy comes from:
 *   - Card border + light gray bg on quoted tweets
 *   - Smaller avatar on quoted tweets
 *   - Tighter spacing/padding on quoted tweets
 *   - Modest (not dramatic) typography difference
 *
 * Both remain fully readable and belong to the same typographic system.
 */

export type TweetVariant = "parent" | "quoted";

export type TweetTokens = {
  avatar: {
    size: number;
  };
  typography: {
    bodySize: number;
    bodyLineHeight: number;
    bodyLetterSpacing: string;
    displayNameSize: number;
    displayNameWeight: number;
    usernameSize: number;
    usernameWeight: number;
    metadataSize: number;
    paragraphSpacing: number; // multiplier on bodySize
  };
  spacing: {
    cardPadding: number;
    authorGap: number; // gap between avatar and text block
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
    logoSize: number;
    footerIconSize: number;
    verifiedBadgeSize: number;
  };
};

/**
 * Parent tweet tokens — the primary tweet.
 * Typography matches Twitter's actual web client at 15px body text.
 */
export const PARENT_TOKENS: TweetTokens = {
  avatar: {
    // Avatar height should match the 2-line text block (display name + username).
    // At 15px font size with ~1.2 line-height = 18px per line × 2 = 36px.
    // Use 40px to give a tiny bit of padding (aligns top/bottom with text).
    size: 40,
  },
  typography: {
    bodySize: 15,
    bodyLineHeight: 1.4,
    bodyLetterSpacing: "-0.01em",
    displayNameSize: 15,
    displayNameWeight: 700,
    usernameSize: 15,
    usernameWeight: 400,
    metadataSize: 13,
    paragraphSpacing: 0.4,
  },
  spacing: {
    cardPadding: 16,
    authorGap: 10,
    bodyTopMargin: 10,
    mediaTopMargin: 10,
    quoteTopMargin: 10,
    footerTopMargin: 12,
    footerPaddingTop: 10,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    mediaBorderRadius: 12,
    nestedBorderRadius: 12,
  },
  icons: {
    logoSize: 18,
    footerIconSize: 18, // matches reference (reply/repost/like are ~18-20px)
    verifiedBadgeSize: 15,
  },
};

/**
 * Quoted tweet tokens — the secondary, nested tweet.
 *
 * The key principle: the body text is only MODESTLY smaller (14px vs 15px).
 * The visual distinction comes primarily from:
 *   - The bordered card with light gray background
 *   - Smaller avatar (32px vs 40px)
 *   - Tighter spacing/padding
 *   - No footer engagement row
 *
 * The quoted tweet should feel like an authentic embedded X post,
 * NOT a miniature version of the parent.
 */
export const QUOTED_TOKENS: TweetTokens = {
  avatar: {
    size: 32,
  },
  typography: {
    // SAME body text size as parent — the hierarchy comes from the card
    // border, smaller avatar, and tighter spacing, NOT from smaller text.
    bodySize: 15,
    bodyLineHeight: 1.4,
    bodyLetterSpacing: "-0.01em",
    displayNameSize: 15,
    displayNameWeight: 700,
    usernameSize: 15,
    usernameWeight: 400,
    metadataSize: 13,
    paragraphSpacing: 0.4,
  },
  spacing: {
    cardPadding: 12,
    authorGap: 8,
    bodyTopMargin: 8,
    mediaTopMargin: 8,
    quoteTopMargin: 0, // no nested quotes inside quotes typically
    footerTopMargin: 0, // no footer in quoted tweets
    footerPaddingTop: 0,
  },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    mediaBorderRadius: 10,
    nestedBorderRadius: 10,
  },
  icons: {
    logoSize: 0, // no X logo on quoted tweets
    footerIconSize: 0, // no footer icons
    verifiedBadgeSize: 14,
  },
};

/**
 * Get the tokens for a given variant.
 */
export function getTokens(variant: TweetVariant): TweetTokens {
  return variant === "quoted" ? QUOTED_TOKENS : PARENT_TOKENS;
}

/**
 * Scale tokens by the user's textSize and padding slider values.
 * The slider controls the PARENT tokens; quoted tokens scale proportionally
 * but maintain their relative difference.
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
      displayNameSize: Math.max(12, Math.round(tokens.typography.displayNameSize * textSizeMultiplier)),
      usernameSize: Math.max(11, Math.round(tokens.typography.usernameSize * textSizeMultiplier)),
      metadataSize: Math.max(10, Math.round(tokens.typography.metadataSize * textSizeMultiplier)),
    },
    spacing: {
      ...tokens.spacing,
      cardPadding: Math.max(8, Math.round(tokens.spacing.cardPadding * paddingMultiplier)),
    },
    avatar: {
      size: Math.round(tokens.avatar.size * Math.min(textSizeMultiplier, 1.2)),
    },
    icons: {
      ...tokens.icons,
      logoSize: Math.round(tokens.icons.logoSize * Math.min(textSizeMultiplier, 1.2)),
      footerIconSize: Math.round(tokens.icons.footerIconSize * Math.min(textSizeMultiplier, 1.2)),
      verifiedBadgeSize: Math.round(tokens.icons.verifiedBadgeSize * Math.min(textSizeMultiplier, 1.2)),
    },
  };
}
