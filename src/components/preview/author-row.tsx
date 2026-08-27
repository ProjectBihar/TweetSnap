"use client";

import { memo } from "react";
import Image from "next/image";
import { BadgeCheck } from "lucide-react";
import type { Author } from "@/models/post";
import { THEME_TOKENS } from "@/config/themes";

type Props = {
  author: Pick<Author, "name" | "username" | "avatarUrl" | "verified">;
  theme: "light" | "dark";
  size?: "standard" | "compact";
};

function AvatarBase({ author, theme, size = "standard" }: Props) {
  const tokens = THEME_TOKENS[theme];
  const px = size === "compact" ? 36 : 48;
  const fallbackInitial = (author.name || author.username || "?").charAt(0).toUpperCase();
  const ring = theme === "dark" ? "#27282E" : "#EAE6DD";

  if (!author.avatarUrl) {
    return (
      <div
        aria-hidden
        style={{
          width: px,
          height: px,
          borderRadius: "9999px",
          background: theme === "dark" ? "#27282E" : "#EFEDE5",
          color: tokens.textMuted,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontWeight: 700,
          fontSize: px * 0.5,
          border: `1px solid ${ring}`,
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
        border: `1px solid ${ring}`,
        background: theme === "dark" ? "#27282E" : "#EFEDE5",
        position: "relative",
      }}
    >
      <img
        src={author.avatarUrl}
        alt={`${author.name}'s avatar`}
        width={px}
        height={px}
        onError={(e) => {
          // Replace with a placeholder so layout never collapses.
          const target = e.currentTarget as HTMLImageElement;
          target.style.display = "none";
          const parent = target.parentElement;
          if (parent && !parent.querySelector("[data-fallback]")) {
            const div = document.createElement("div");
            div.setAttribute("data-fallback", "1");
            div.style.cssText = `position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:${px * 0.5}px;color:${tokens.textMuted};`;
            div.textContent = fallbackInitial;
            parent.appendChild(div);
          }
        }}
        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
      />
    </div>
  );
}

export const Avatar = memo(AvatarBase);

/**
 * Inline-verified badge — uses a small SVG checkmark so it renders consistently
 * across print, screenshot, and video frames.
 */
export function VerifiedBadge({ theme, size = 18 }: { theme: "light" | "dark"; size?: number }) {
  const fill = theme === "dark" ? "#3B82F6" : "#1D9BF0";
  return (
    <span
      aria-label="Verified"
      title="Verified account"
      style={{ display: "inline-flex", verticalAlign: "middle", marginLeft: 4, lineHeight: 0 }}
    >
      <BadgeCheck size={size} style={{ color: fill, strokeWidth: 2.2 }} />
    </span>
  );
}
