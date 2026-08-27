"use client";

import { memo } from "react";
import type { PostModel } from "@/models/post";
import { THEME_TOKENS } from "@/config/themes";
import { parseTweetSegments } from "@/lib/sanitize";
import { Avatar, VerifiedBadge } from "./author-row";

type Props = {
  post: Pick<PostModel, "text" | "author" | "metrics" | "createdAt" | "quotedPost" | "media">;
  theme: "light" | "dark";
  textSize: number;
  showQuotedPost: boolean;
  nested?: boolean;
};

function renderText(text: string, color: string, accent: string) {
  const segments = parseTweetSegments(text);
  return segments.map((seg, i) => {
    if (seg.kind === "text") return <span key={i}>{seg.value}</span>;
    return (
      <span key={i} style={{ color: accent, fontWeight: 500 }}>
        {seg.value}
      </span>
    );
    // We don't actually render <a> here — keep the card screenshot-safe and
    // export-friendly. Color is the affordance.
    void color;
  });
}

function QuotedPostBase({ post, theme, textSize, showQuotedPost }: Props) {
  const tokens = THEME_TOKENS[theme];
  if (!showQuotedPost || !post.quotedPost) return null;
  const q = post.quotedPost;

  return (
    <div
      style={{
        marginTop: textSize * 0.7,
        padding: 14,
        border: `1px solid ${tokens.cardBorder}`,
        borderRadius: 16,
        background: theme === "dark" ? "#1A1B20" : "#FBFAF6",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Avatar author={q.author} theme={theme} size="compact" />
        <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}>
          <span style={{ fontWeight: 700, color: tokens.text, fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {q.author.name}
          </span>
          {q.author.verified && <VerifiedBadge theme={theme} size={14} />}
          <span style={{ color: tokens.textMuted, fontSize: 13 }}>@{q.author.username}</span>
        </div>
      </div>
      <p
        style={{
          margin: "8px 0 0 0",
          color: tokens.text,
          fontSize: Math.max(14, textSize * 0.6),
          lineHeight: 1.4,
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
        }}
      >
        {renderText(q.text, tokens.text, tokens.accent)}
      </p>
    </div>
  );
}

export const QuotedPost = memo(QuotedPostBase);
