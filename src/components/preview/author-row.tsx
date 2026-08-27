"use client";

import { memo } from "react";
import type { Author } from "@/models/post";
import { THEME_TOKENS } from "@/config/themes";

type Props = {
  author: Pick<Author, "name" | "username" | "avatarUrl" | "verified">;
  theme: "light" | "dark";
  size?: "standard" | "compact";
};

function AvatarBase({ author, theme, size = "standard" }: Props) {
  const tokens = THEME_TOKENS[theme];
  const px = size === "compact" ? 32 : 48;
  const fallbackInitial = (author.name || author.username || "?").charAt(0).toUpperCase();
  const ring = theme === "dark" ? "#2F3336" : "#EFF3F4";
  const placeholderBg = theme === "dark" ? "#1F2026" : "#CFD9DE";

  if (!author.avatarUrl) {
    return (
      <div
        aria-hidden
        style={{
          width: px,
          height: px,
          borderRadius: "9999px",
          background: placeholderBg,
          color: theme === "dark" ? "#71767B" : "#536471",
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
        alt={`${author.name}'s avatar`}
        width={px}
        height={px}
        onError={(e) => {
          const target = e.currentTarget as HTMLImageElement;
          target.style.display = "none";
          const parent = target.parentElement;
          if (parent && !parent.querySelector("[data-fallback]")) {
            const div = document.createElement("div");
            div.setAttribute("data-fallback", "1");
            div.style.cssText = `position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:${px * 0.45}px;color:${tokens.textMuted};background:${placeholderBg};`;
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
