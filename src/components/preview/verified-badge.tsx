"use client";

import { memo } from "react";
import { BrandingMode } from "@/models/editor";

/**
 * X.com authentic icon set — EXACT SVG paths from X.com's production icons.
 *
 * Source: extracted from X.com's server-rendered HTML.
 * All icons use fill="currentColor", viewBox="0 0 24 24" (except verified = 0 0 22 22).
 *
 * Engagement icons use the "-stroke" variant (outline style) matching X.com's
 * icon-reply-stroke, icon-retweet-stroke, icon-heart-stroke, etc.
 */

export type VerifiedVariant = "blue" | "gold" | "gray";

/**
 * Verified badge — X.com's exact scalloped-circle SVG (viewBox 0 0 22 22).
 * Supports blue (standard + Premium X), gold (business), gray (government).
 */
export function VerifiedBadge({
  size = 15,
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
        : "#1D9BF0"; // Twitter verified blue

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 22 22"
      fill="currentColor"
      aria-label="Verified account"
      role="img"
      style={{
        display: "inline-block",
        verticalAlign: "middle",
        flexShrink: 0,
        marginLeft: 2,
        color: fillColor,
      }}
    >
      <path d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816zM9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246-4.683 5.206z" />
    </svg>
  );
}

/**
 * X logo — X.com's exact SVG path (icon-x).
 * Size: 27px (X.com production: width="27" height="27").
 * Color: rgb(29, 29, 31) by default (X.com's near-black).
 * SVG attributes match X.com production: fill="none" on svg, fill="currentColor" on path.
 */
export function XLogo({ color, size = 27 }: { color: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      style={{ color, display: "block" }}
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817-5.963 6.817H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" fill="currentColor" />
    </svg>
  );
}

/**
 * Classic Twitter bird logo — the original Twitter logo (pre-X rebrand).
 * Renders at 18×18 px (per user spec) using the classic bird path.
 * Color defaults to Twitter blue (#1DA1F2), overridable via `color`.
 *
 * Asset: public/twitter.svg (same path data, used for static asset reference).
 */
export function TwitterBirdLogo({ color = "#1DA1F2", size = 18 }: { color?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
      style={{ color, display: "block" }}
    >
      <path d="M23.953 4.57a10 10 0 01-2.825.775 4.958 4.958 0 002.163-2.723 10.054 10.054 0 01-3.127 1.184 4.92 4.92 0 00-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 00-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 01-2.228-.616v.06a4.923 4.923 0 003.946 4.827 4.996 4.996 0 01-2.212.085 4.937 4.937 0 004.604 3.417 9.868 9.868 0 01-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 007.557 2.209c9.054 0 13.999-7.496 13.999-13.986 0-.209 0-.42-.015-.63A9.936 9.936 0 0024 4.59l-.047-.02z" />
    </svg>
  );
}

/**
 * Single resolver for which platform branding icon (if any) to render.
 *
 *   BrandingMode.TWITTER_BIRD → <TwitterBirdLogo /> (18×18, classic bird)
 *   BrandingMode.X_LOGO       → <XLogo /> (27×27, official X logo)
 *   BrandingMode.NONE         → null (no branding at all)
 *
 * This is the ONLY place that maps BrandingMode → rendered icon.
 * post-card.tsx calls this helper; no duplicated rendering logic elsewhere.
 */
export function brandingLogoColor(theme: "light" | "dark"): string {
  return theme === "dark" ? "#E7E9EA" : "rgb(29, 29, 31)";
}

export function CardLogo({
  brandingMode,
  color,
  birdColor,
  size,
}: {
  brandingMode: BrandingMode;
  /** Color for the X logo (near-black by default). */
  color: string;
  /** Color for the classic Twitter bird (Twitter blue by default). */
  birdColor?: string;
  /** Optional size override. Each logo has its own default if omitted. */
  size?: number;
}) {
  switch (brandingMode) {
    case BrandingMode.TWITTER_BIRD:
      return <TwitterBirdLogo color={birdColor} size={size ?? 18} />;
    case BrandingMode.X_LOGO:
      return <XLogo color={color} size={size ?? 27} />;
    case BrandingMode.NONE:
      return null;
    default:
      return null;
  }
}

export default memo(VerifiedBadge);
