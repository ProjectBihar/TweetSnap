"use client";

import type { CSSProperties } from "react";

/**
 * X.com authentic engagement icons — EXACT SVG paths from X.com's production icons.
 *
 * The heart OUTLINE uses a proper two-subpath shape (outer + inner) with
 * fill-rule="nonzero" so the inner subpath creates a clean "hole" in the
 * center — this is how the official X.com heart outline is constructed.
 *
 * Rendering as FILL (not STROKE) guarantees pixel-perfect rendering in
 * html-to-image exports — no clipped strokes, no jagged edges, no notch.
 *
 * The heart FILLED (liked) state uses only the OUTER subpath filled solid.
 */

const COMMENT_PATH = "M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.183-3.51-8.183-8.01zm8.005-6c-3.314 0-6.005 2.69-6.005 6 0 3.37 2.77 6.08 6.138 6.01l.351-.01h1.761v2.3l5.087-2.81c1.951-1.08 3.16-3.13 3.16-5.36 0-3.39-2.744-6.13-6.129-6.13H9.756z";

const REPOST_PATH = "M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z";

// Heart outline path — two subpaths (outer + inner) creating a true heart ring.
// With fill-rule="nonzero", the inner subpath (opposite winding) creates a hole,
// yielding a clean outline shape with no stroke artifacts.
// Coordinates use 0–90 range (matches the source SVG's transform scale of 2.81
// on a 256 viewBox → 90-unit base coordinate system).
const HEART_OUTLINE_PATH = "M45 84.334 L6.802 46.136 C2.416 41.75 0 35.918 0 29.716 c0 -6.203 2.416 -12.034 6.802 -16.42 c4.386 -4.386 10.217 -6.802 16.42 -6.802 c6.203 0 12.034 2.416 16.42 6.802 L45 18.654 l5.358 -5.358 c4.386 -4.386 10.218 -6.802 16.42 -6.802 c6.203 0 12.034 2.416 16.42 6.802 l0 0 l0 0 C87.585 17.682 90 23.513 90 29.716 c0 6.203 -2.415 12.034 -6.802 16.42 L45 84.334 z M23.222 10.494 c-5.134 0 -9.961 2 -13.592 5.63 S4 24.582 4 29.716 s2 9.961 5.63 13.592 L45 78.678 l35.37 -35.37 C84.001 39.677 86 34.85 86 29.716 s-1.999 -9.961 -5.63 -13.592 l0 0 c-3.631 -3.63 -8.457 -5.63 -13.592 -5.63 c-5.134 0 -9.961 2 -13.592 5.63 L45 24.311 l-8.187 -8.187 C33.183 12.494 28.356 10.494 23.222 10.494 z";

// Heart filled (solid) path — just the OUTER subpath of HEART_OUTLINE_PATH,
// rendered as a solid filled heart for the "liked" active state.
const HEART_FILLED_PATH = "M45 84.334 L6.802 46.136 C2.416 41.75 0 35.918 0 29.716 c0 -6.203 2.416 -12.034 6.802 -16.42 c4.386 -4.386 10.217 -6.802 16.42 -6.802 c6.203 0 12.034 2.416 16.42 6.802 L45 18.654 l5.358 -5.358 c4.386 -4.386 10.218 -6.802 16.42 -6.802 c6.203 0 12.034 2.416 16.42 6.802 l0 0 l0 0 C87.585 17.682 90 23.513 90 29.716 c0 6.203 -2.415 12.034 -6.802 16.42 L45 84.334 z";

const VIEWS_PATH = "M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4zm9.248 0v-7h2v7h-2z";

const BOOKMARK_PATH = "M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z";

const HOVER_COLORS: Record<string, string> = {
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
  /** Override the muted/base color (used when not active). Useful for dark mode. */
  color?: string;
  style?: CSSProperties;
};

type IconVariant = "reply" | "repost" | "like" | "bookmark" | "views";

function EngagementIcon({
  variant,
  size = 22,
  count,
  active = false,
  color,
  style,
}: IconProps & {
  variant: IconVariant;
}) {
  const hoverColor = HOVER_COLORS[variant];
  const baseColor = color ?? MUTED_COLOR;
  const currentColor = active ? hoverColor : baseColor;

  // Heart: select path based on active state.
  //   - Outline (not liked): HEART_OUTLINE_PATH (two subpaths, nonzero → ring/hole)
  //   - Filled (liked):      HEART_FILLED_PATH  (single subpath, solid heart)
  // Other icons always use their single fill path.
  const isHeart = variant === "like";

  // Lookup table for non-heart variants.
  const PATHS: Record<Exclude<IconVariant, "like">, string> = {
    reply: COMMENT_PATH,
    repost: REPOST_PATH,
    bookmark: BOOKMARK_PATH,
    views: VIEWS_PATH,
  };

  const pathData = isHeart
    ? (active ? HEART_FILLED_PATH : HEART_OUTLINE_PATH)
    : PATHS[variant as Exclude<IconVariant, "like">];

  // Heart uses a 0–90 viewBox (matches the source SVG's coordinate system).
  // All other icons use 0–24.
  const viewBox = isHeart ? "0 0 90 90" : "0 0 24 24";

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
        e.currentTarget.style.color = active ? hoverColor : baseColor;
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox={viewBox}
        fill="currentColor"
        fillRule={isHeart ? "nonzero" : "evenodd"}
        aria-hidden
        style={{ display: "block", flexShrink: 0 }}
      >
        <path d={pathData} />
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
    <EngagementIcon variant="reply" {...props} />
  ),
  Repost: (props: IconProps) => (
    <EngagementIcon variant="repost" {...props} />
  ),
  Like: (props: IconProps) => (
    <EngagementIcon variant="like" {...props} />
  ),
  Bookmark: (props: IconProps) => (
    <EngagementIcon
      variant="bookmark"
      {...props}
    />
  ),
  Views: (props: IconProps) => (
    <EngagementIcon variant="views" {...props} />
  ),
};

export default TwitterIcons;
