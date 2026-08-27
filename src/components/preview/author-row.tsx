"use client";

import { memo, useState } from "react";
import type { Author } from "@/models/post";

type Props = {
  author: Pick<Author, "name" | "username" | "avatarUrl" | "verified" | "verifiedVariant">;
  theme: "light" | "dark";
  size?: "standard" | "compact" | "small";
};

/**
 * Avatar — circular profile image with graceful fallback to initial placeholder.
 *
 * Sizes (px diameter):
 *   - standard: 48 (parent tweet)
 *   - compact: 32 (quoted tweet, thread sub-posts)
 *   - small:   20 (quoted tweet header in minimalist mode)
 *
 * Image onError → hide the img and show a colored circle with the author's
 * first initial, so layout never collapses.
 */
function AvatarBase({ author, theme, size = "standard" }: Props) {
  const [errored, setErrored] = useState(false);

  const px = size === "small" ? 20 : size === "compact" ? 32 : 48;
  const fallbackInitial = (author.name || author.username || "?")
    .charAt(0)
    .toUpperCase();
  const placeholderBg = theme === "dark" ? "#1F2026" : "#CFD9DE";
  const textColor = theme === "dark" ? "#71767B" : "#536471";

  if (!author.avatarUrl || errored) {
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
      }}
    >
      <img
        src={author.avatarUrl}
        alt={`${author.name || author.username}'s avatar`}
        width={px}
        height={px}
        crossOrigin="anonymous"
        onError={() => setErrored(true)}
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
