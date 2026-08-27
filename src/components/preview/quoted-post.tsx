"use client";

import { memo } from "react";
import type { PostModel } from "@/models/post";
import { THEME_TOKENS } from "@/config/themes";
import { parseTweetSegments } from "@/lib/sanitize";
import { Avatar } from "./author-row";
import { VerifiedBadge } from "./post-card";

type Props = {
  post: Pick<PostModel, "text" | "author" | "metrics" | "createdAt" | "quotedPost" | "media">;
  theme: "light" | "dark";
  textSize: number;
  showQuotedPost: boolean;
  nested?: boolean;
};

function renderText(text: string, accent: string) {
  return parseTweetSegments(text).map((seg, i) => {
    if (seg.kind === "text") return <span key={i}>{seg.value}</span>;
    return (
      <span key={i} style={{ color: accent, fontWeight: 400 }}>
        {seg.value}
      </span>
    );
  });
}

function QuotedPostBase({ post, theme, textSize, showQuotedPost }: Props) {
  if (!showQuotedPost || !post.quotedPost) return null;
  const q = post.quotedPost;
  const isDark = theme === "dark";
  const colors = isDark
    ? {
        bg: "#1A1B20",
        border: "#2F3336",
        text: "#F5F5F5",
        textMuted: "#71767B",
        birdBlue: "#1D9BF0",
      }
    : {
        bg: "#F7F9F9",
        border: "#EFF3F4",
        text: "#0F1419",
        textMuted: "#536471",
        birdBlue: "#1D9BF0",
      };

  return (
    <div
      style={{
        marginTop: 12,
        padding: 12,
        border: `1px solid ${colors.border}`,
        borderRadius: 16,
        background: colors.bg,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Avatar author={q.author} theme={theme} size="compact" />
        <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}>
          <span
            style={{
              fontWeight: 700,
              color: colors.text,
              fontSize: 14,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              maxWidth: 200,
            }}
          >
            {q.author.name}
          </span>
          {q.author.verified && <VerifiedBadge size={14} />}
          <span style={{ color: colors.textMuted, fontSize: 14 }}>@{q.author.username}</span>
        </div>
      </div>
      <p
        style={{
          margin: "8px 0 0 0",
          color: colors.text,
          fontSize: Math.max(13, textSize * 0.65),
          lineHeight: 1.4,
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
        }}
      >
        {renderText(q.text, colors.birdBlue)}
      </p>
    </div>
  );
}

export const QuotedPost = memo(QuotedPostBase);
