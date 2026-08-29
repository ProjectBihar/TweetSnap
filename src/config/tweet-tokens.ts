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
 *   X logo: width="27" height="27" (production DOM)
 *   Footer icons: width="18" height="18" (production DOM)
 *   Footer count/timestamp: font-size:12px (production DOM)
 *   Footer group gap: column-gap:12px (production DOM)
 *   Icon-to-count gap: column-gap:4px (production DOM)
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
    footerMetricSize: number; // footer counts + timestamp (12px in X.com production)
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
    footerGroupGap: number; // gap between engagement metric groups (reply, repost, like)
    iconCountGap: number;   // gap between icon and its count number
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
    footerMetricSize: 12, // X.com production: font-size:12px on count + timestamp
    paragraphSpacing: 0.4,
  },
  spacing: {
    cardPaddingX: 16, // .px-horizontal
    cardPaddingY: 12, // .py-vertical
    authorGap: 8, // X.com uses gap-2 (8px) between avatar and text block
    bodyTopMargin: 10,
    mediaTopMargin: 10,
    quoteTopMargin: 10,
    footerTopMargin: 8,
    footerPaddingTop: 0, // no padding (no border-top)
    footerGroupGap: 12, // X.com production: column-gap:12px between metric groups
    iconCountGap: 4,   // X.com production: column-gap:4px between icon and count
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
    footerMetricSize: 11, // smaller than parent (12px) — quoted has no footer, but token exists for consistency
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
    footerGroupGap: 0, // no footer on quoted
    iconCountGap: 0,   // no footer on quoted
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
 * TWO-AXIS SCALING MODEL:
 *
 * TEXT SIZE SLIDER (12-44px):
 *   - Scales ALL font sizes (body, display name, username, metadata, footer metrics)
 *   - Scales ALL icon sizes (avatar, logo, verified badge, footer icons) — capped at 1.2x
 *   - Scales ALL spacing values (gaps, margins, padding) — as a base multiplier
 *
 * PADDING SLIDER (50-180%):
 *   - Scales ALL spacing values — as an ADDITIONAL multiplier on top of text size
 *   - Scales border radius — bigger card → bigger radius for visual harmony
 *   - Does NOT scale fonts or icons
 *
 * FORMULA:
 *   finalFontSize = baseFontSize × textSizeMultiplier
 *   finalIconSize = baseIconSize × min(textSizeMultiplier, 1.2)   [capped to prevent huge icons]
 *   finalSpacing  = baseSpacing × textSizeMultiplier × paddingMultiplier
 *   finalRadius   = baseRadius × paddingMultiplier
 *
 * RESULT AT VARIOUS SETTINGS:
 *   Text Size | Padding | Fonts/Icons | Spacing
 *   1.0x (15px) | 100%  | base        | base × 1.0 × 1.0 = base
 *   1.5x (22px) | 100%  | 1.5x        | base × 1.5 × 1.0 = 1.5x (proportional)
 *   1.0x (15px) | 150%  | base        | base × 1.0 × 1.5 = 1.5x (more room)
 *   1.5x (22px) | 150%  | 1.5x        | base × 1.5 × 1.5 = 2.25x (large + spacious)
 *
 * WHAT DOES NOT SCALE:
 *   - Border width (always 1px)
 *   - SVG path data (icon shapes don't change)
 *   - Color values (independent of size)
 */
export function scaleTokens(
  tokens: TweetTokens,
  textSizeMultiplier: number,
  paddingMultiplier: number
): TweetTokens {
  // Clamp padding multiplier to valid range.
  const pMul = Math.max(0.5, Math.min(1.8, paddingMultiplier));

  // Icon scaling is capped at 1.2x to prevent icons from getting too large
  // relative to the text (per design decision).
  const iconScale = Math.min(textSizeMultiplier, 1.2);

  // Spacing scales with BOTH text size AND padding multiplier.
  // This ensures the entire card breathes uniformly when either slider moves.
  const spacingMul = textSizeMultiplier * pMul;

  return {
    ...tokens,
    typography: {
      ...tokens.typography,
      // Font sizes scale with text size only (NOT padding).
      bodySize: Math.max(12, Math.round(tokens.typography.bodySize * textSizeMultiplier)),
      bodyLineHeight: Math.round(tokens.typography.bodyLineHeight * textSizeMultiplier),
      displayNameSize: Math.max(12, Math.round(tokens.typography.displayNameSize * textSizeMultiplier)),
      usernameSize: Math.max(11, Math.round(tokens.typography.usernameSize * textSizeMultiplier)),
      metadataSize: Math.max(10, Math.round(tokens.typography.metadataSize * textSizeMultiplier)),
      footerMetricSize: Math.max(9, Math.round(tokens.typography.footerMetricSize * textSizeMultiplier)),
    },
    spacing: {
      // ALL spacing values scale with text size × padding multiplier.
      cardPaddingX: Math.max(4, Math.round(tokens.spacing.cardPaddingX * spacingMul)),
      cardPaddingY: Math.max(4, Math.round(tokens.spacing.cardPaddingY * spacingMul)),
      authorGap: Math.max(2, Math.round(tokens.spacing.authorGap * spacingMul)),
      bodyTopMargin: Math.max(2, Math.round(tokens.spacing.bodyTopMargin * spacingMul)),
      mediaTopMargin: Math.max(2, Math.round(tokens.spacing.mediaTopMargin * spacingMul)),
      quoteTopMargin: Math.max(0, Math.round(tokens.spacing.quoteTopMargin * spacingMul)),
      footerTopMargin: Math.max(0, Math.round(tokens.spacing.footerTopMargin * spacingMul)),
      footerPaddingTop: Math.max(0, Math.round(tokens.spacing.footerPaddingTop * spacingMul)),
      footerGroupGap: Math.max(0, Math.round(tokens.spacing.footerGroupGap * spacingMul)),
      iconCountGap: Math.max(0, Math.round(tokens.spacing.iconCountGap * spacingMul)),
    },
    card: {
      // Border radius scales with padding multiplier only (bigger card → bigger radius).
      // Border width does NOT scale (always 1px).
      ...tokens.card,
      borderRadius: Math.max(4, Math.round(tokens.card.borderRadius * pMul)),
      mediaBorderRadius: Math.max(4, Math.round(tokens.card.mediaBorderRadius * pMul)),
      nestedBorderRadius: Math.max(4, Math.round(tokens.card.nestedBorderRadius * pMul)),
    },
    avatar: {
      size: Math.round(tokens.avatar.size * iconScale),
    },
    icons: {
      ...tokens.icons,
      logoSize: tokens.icons.logoSize > 0
        ? Math.round(tokens.icons.logoSize * iconScale)
        : 0,
      footerIconSize: tokens.icons.footerIconSize > 0
        ? Math.round(tokens.icons.footerIconSize * iconScale)
        : 0,
      verifiedBadgeSize: Math.round(tokens.icons.verifiedBadgeSize * iconScale),
    },
  };
}
