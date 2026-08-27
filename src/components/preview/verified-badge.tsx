"use client";

import { memo } from "react";

/**
 * Verified badge — supports blue (standard + Premium X), gold (business),
 * gray (government). Default is blue, mirroring Twitter's individual
 * verified account.
 *
 * The badge uses Twitter's actual scalloped-circle SVG path (not a generic
 * checkmark) so it renders pixel-faithfully across print, screenshot, and
 * video frames.
 */
export type VerifiedVariant = "blue" | "gold" | "gray";

export function VerifiedBadge({
  size = 18,
  variant = "blue",
}: {
  size?: number;
  variant?: VerifiedVariant;
}) {
  const fillColor =
    variant === "gold"
      ? "#E7CE7D"
      : variant === "gray"
        ? "#8B98A5"
        : "#1D9BF0";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 22 22"
      aria-label="Verified account"
      role="img"
      style={{
        display: "inline-block",
        verticalAlign: "middle",
        flexShrink: 0,
        marginLeft: 2,
      }}
    >
      <g>
        <path
          d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.13-.634-.437-1.218-.882-1.687-.47-.445-1.053-.752-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.21 11 1.21c-.646 0-1.28.196-1.821.55-.54.354-.972.852-1.245 1.44-.607-.223-1.264-.27-1.897-.14-.634.13-1.218.437-1.687.882-.445.47-.752 1.053-.882 1.687-.13.633-.083 1.29.14 1.897-.587.274-1.086.705-1.44 1.246-.354.54-.55 1.17-.55 1.817 0 .646.196 1.28.55 1.82.354.54.853.97 1.44 1.245-.223.607-.27 1.264-.14 1.898.13.634.437 1.218.882 1.687.47.444 1.053.752 1.687.882.633.13 1.29.083 1.897-.14.274.587.705 1.086 1.246 1.44.54.354 1.17.55 1.816.55.647 0 1.28-.196 1.821-.55.54-.354.97-.853 1.245-1.44.607.223 1.264.27 1.897.14.634-.13 1.218-.437 1.687-.882.444-.47.752-1.053.882-1.687.13-.633.083-1.29-.14-1.897.587-.274 1.086-.705 1.44-1.246.354-.54.55-1.17.55-1.816z"
          fill={fillColor}
        />
        <path
          d="M9.484 14.62l-2.41-2.41 1.06-1.06 1.35 1.35 3.54-3.54 1.06 1.06-4.6 4.6z"
          fill="#FFF"
        />
      </g>
    </svg>
  );
}

/**
 * The X close button — Twitter's modern "X" mark, used as the card's
 * top-right "logo" / close affordance when `logoStyle === "current"`.
 */
export function XLogo({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"
        fill={color}
      />
    </svg>
  );
}

/**
 * The classic Twitter bird logo — used when `appearance.logoStyle === "classic"`.
 * Renders the actual Twitter bird icon path.
 */
export function TwitterBirdLogo({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill={color} aria-hidden>
      <path d="M5.026 15c6.038 0 9.341-5.003 9.341-9.334q.002-.211-.006-.422A6.7 6.7 0 0 0 16 3.542a6.7 6.7 0 0 1-1.889.518 3.3 3.3 0 0 0 1.447-1.817 6.5 6.5 0 0 1-2.087.793A3.286 3.286 0 0 0 7.875 6.03a9.32 9.32 0 0 1-6.767-3.429 3.29 3.29 0 0 0 1.018 4.382A3.3 3.3 0 0 1 .64 6.575v.045a3.29 3.29 0 0 0 2.632 3.218 3.2 3.2 0 0 1-.865.115 3 3 0 0 1-.614-.057 3.28 3.28 0 0 0 3.067 2.277A6.6 6.6 0 0 1 .78 13.58a6 6 0 0 1-.78-.045A9.34 9.34 0 0 0 5.026 15" />
    </svg>
  );
}

/**
 * Pick the right logo based on the appearance.logoStyle state.
 */
export function CardLogo({
  logoStyle,
  color,
  birdColor,
  size = 22,
}: {
  logoStyle: "current" | "classic";
  color: string;
  birdColor: string;
  size?: number;
}) {
  return logoStyle === "classic" ? (
    <TwitterBirdLogo color={birdColor} size={size} />
  ) : (
    <XLogo color={color} size={size} />
  );
}

export default memo(VerifiedBadge);
