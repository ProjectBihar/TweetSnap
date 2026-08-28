"use client";

import type { CSSProperties } from "react";

/**
 * X.com authentic engagement icons — EXACT SVG paths from X.com's production icons.
 *
 * Source: extracted from X.com's server-rendered HTML.
 * All icons use fill="currentColor", viewBox="0 0 24 24".
 *
 * Features:
 *   - Normal state: muted gray (#536471)
 *   - Hover state: icon changes color (reply=blue, repost=green, like=red/pink)
 *   - Active state: filled icon + colored count (like=red filled heart, repost=green)
 *   - Exact X.com proportions: 22px icons, 15px counts, 4px gap
 *
 * IMPORTANT: The heart outline is rendered as TWO separate <path> elements
 * (outer + inner cutout) instead of relying on fill-rule="evenodd".
 * This is because html-to-image (used for PNG export) does NOT preserve
 * the fill-rule attribute, causing the heart to appear solid/filled in
 * exports. Two paths with different fill colors works reliably in both
 * live preview and exported PNG.
 */

// X.com's exact icon paths
const COMMENT_PATH = "M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.183-3.51-8.183-8.01zm8.005-6c-3.314 0-6.005 2.69-6.005 6 0 3.37 2.77 6.08 6.138 6.01l.351-.01h1.761v2.3l5.087-2.81c1.951-1.08 3.16-3.13 3.16-5.36 0-3.39-2.744-6.13-6.129-6.13H9.756z";

const REPOST_PATH = "M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z";

// Heart outline: split into OUTER and INNER paths for reliable rendering.
// The outer path draws the full heart shape (filled with currentColor).
// The inner path draws the cutout (filled with the card background color).
// This approach works in both live preview AND html-to-image exports.
const HEART_OUTER_PATH = "M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09-.806-1.09C9.984 6.01 8.526 5.44 7.304 5.5c-1.243.07-2.349.78-2.91 1.91-.552 1.12-.633 2.78.207 4.29.816 1.575 2.517 3.234 5.463 4.713l.042.022.041-.022c2.946-1.479 4.647-3.138 5.463-4.713.84-1.62.759-3.17.207-4.29-.562-1.13-1.668-1.84-2.91-1.91z";

const HEART_INNER_PATH = "M20.821 13.86c-1.04 2-3.07 3.97-6.245 5.55l-.041.022-.042-.022c-3.176-1.58-5.206-3.55-6.245-5.55-1.047-2.014-.946-3.95-.224-5.412.79-1.597 2.298-2.564 3.864-2.654 1.56-.09 3.155.55 4.243 2.02 1.088-1.47 2.683-2.11 4.243-2.02 1.566.09 3.074 1.057 3.864 2.654.722 1.462.823 3.398-.224 5.412z";

// Filled heart path (active/liked state) — solid fill
const LIKE_FILLED_PATH = "M20.884 13.19c-1.351 2.48-4.001 5.12-8.379 7.67l-.073.04-.073-.04c-4.379-2.55-7.029-5.19-8.381-7.67-1.36-2.514-1.41-4.86-.514-6.67.887-1.797 2.647-2.91 4.601-3.01 1.651-.086 3.155.55 4.243 2.02.504.684 1.004 1.446 1.504 2.208.5-.762 1-1.524 1.504-2.208 1.088-1.47 2.592-2.106 4.243-2.02 1.954.1 3.714 1.213 4.601 3.01.896 1.81.846 4.156-.514 6.67z";

const VIEWS_PATH = "M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4zm9.248 0v-7h2v7h-2z";

// X.com's hover/active colors
const HOVER_COLORS = {
  reply: "#1D9BF0",
  repost: "#00BA7C",
  like: "#F91880",
  bookmark: "#1D9BF0",
  views: "#1D9BF0",
};

const MUTED_COLOR = "#536471";

function formatCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) {
    const v = n / 1000;
    return (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + "K";
  }
  const v = n / 1_000_000;
  return (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + "M";
}

type IconProps = {
  size?: number;
  count?: number | undefined;
  active?: boolean;
  style?: CSSProperties;
  /** Card background color — used for the heart cutout fill */
  cardBg?: string;
};

type IconVariant = "reply" | "repost" | "like" | "bookmark" | "views";

function EngagementIcon({
  variant,
  path,
  filledPath,
  size = 22,
  count,
  active = false,
  style,
  cardBg = "#FFFFFF",
}: IconProps & {
  variant: IconVariant;
  path: string;
  filledPath?: string;
}) {
  const hoverColor = HOVER_COLORS[variant];
  const currentColor = active ? hoverColor : MUTED_COLOR;

  // For the heart outline, render as two paths:
  // 1. Outer heart (filled with currentColor)
  // 2. Inner cutout (filled with cardBg to create the "hole")
  const isHeart = variant === "like";
  const useOutline = isHeart && !active;

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        cursor: "pointer",
        color: currentColor,
        transition: "color 0.15s ease",
        ...style,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.color = hoverColor;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.color = active ? hoverColor : MUTED_COLOR;
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden
        style={{ display: "block", flexShrink: 0 }}
      >
        {useOutline ? (
          <>
            {/* Outer heart shape (filled with icon color) */}
            <path d={HEART_OUTER_PATH} />
            {/* Inner cutout (filled with card background to create the hole) */}
            <path d={HEART_INNER_PATH} fill={cardBg} />
          </>
        ) : (
          /* Single path for all other icons (reply, repost, filled heart, etc.) */
          <path d={active && filledPath ? filledPath : path} />
        )}
      </svg>
      {count !== undefined && count !== null && (
        <span style={{
          fontSize: 15,
          color: "inherit",
          fontVariantNumeric: "tabular-nums",
          fontWeight: 400,
          lineHeight: "normal",
        }}>
          {formatCount(count)}
        </span>
      )}
    </div>
  );
}

export const TwitterIcons = {
  Comment: (props: IconProps) => (
    <EngagementIcon variant="reply" path={COMMENT_PATH} {...props} />
  ),
  Repost: (props: IconProps) => (
    <EngagementIcon variant="repost" path={REPOST_PATH} {...props} />
  ),
  Like: (props: IconProps) => (
    <EngagementIcon
      variant="like"
      path={HEART_OUTER_PATH}
      filledPath={LIKE_FILLED_PATH}
      {...props}
    />
  ),
  Bookmark: (props: IconProps) => (
    <EngagementIcon
      variant="bookmark"
      path="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z"
      {...props}
    />
  ),
  Views: (props: IconProps) => (
    <EngagementIcon
      variant="views"
      path={VIEWS_PATH}
      {...props}
    />
  ),
};

export default TwitterIcons;
