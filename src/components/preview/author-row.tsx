"use client";

import { memo, useState } from "react";
import type { Author } from "@/models/post";

type Props = {
  author: Pick<Author, "name" | "username" | "avatarUrl" | "verified" | "verifiedVariant">;
  theme: "light" | "dark";
  size?: "standard" | "compact" | "small";
  /** Override the size with a custom px value (takes precedence over `size`). */
  customSize?: number;
};

/**
 * Avatar — circular profile image with graceful fallback to initial placeholder.
 *
 * Sizes (px diameter):
 *   - standard: 40 (parent tweet)
 *   - compact: 32 (quoted tweet)
 *   - small:   20 (minimalist mode)
 *
 * Use `customSize` to set an exact pixel size from design tokens.
 *
 * Image onError → hide the img and show a colored circle with the author's
 * first initial, so layout never collapses.
 */
function AvatarBase({ author, theme, size = "standard", customSize }: Props) {
  const [erroredUrl, setErroredUrl] = useState<string | null>(null);

  const px = customSize ?? (size === "small" ? 20 : size === "compact" ? 32 : 40);
  const fallbackInitial = (author.name || author.username || "?")
    .charAt(0)
    .toUpperCase();
  const placeholderBg = theme === "dark" ? "#1F2026" : "#CFD9DE";
  const textColor = theme === "dark" ? "#71767B" : "#536471";

  if (!author.avatarUrl || erroredUrl === author.avatarUrl) {
    return (
      <div
        aria-hidden
        style={{
          width: px,
          height: px,
          borderRadius: "9999px",
          background: placeholderBg,
          color: textColor,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 700,
          fontSize: px * 0.45,
          flexShrink: 0,
        }}
      >
        {fallbackInitial}
      </div>
    );
  }

  return (
    <div
      style={{
        width: px,
        height: px,
        borderRadius: "9999px",
        overflow: "hidden",
        flexShrink: 0,
        background: placeholderBg,
        position: "relative",
        // zIndex ensures the avatar renders ABOVE the thread connector line
        // (which has zIndex: 2 in ThreadStack). Without this, the line would
        // cross over the avatar instead of going behind it.
        zIndex: 3,
      }}
    >
      <img
        src={author.avatarUrl}
        alt={`${author.name || author.username}'s avatar`}
        width={px}
        height={px}
        crossOrigin="anonymous"
        referrerPolicy="no-referrer"
        onError={() => setErroredUrl(author.avatarUrl ?? null)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          display: "block",
        }}
      />
    </div>
  );
}

export const Avatar = memo(AvatarBase);
