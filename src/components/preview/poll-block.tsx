"use client";

import { memo } from "react";
import type { PollModel } from "@/models/post";
import { formatCount } from "@/lib/sanitize";

type PollBlockProps = {
  poll: PollModel;
  theme: "light" | "dark";
  borderRadius?: number;
};

/** X-style poll renderer shared by Standard, Thread, and Minimalist cards. */
function PollBlockBase({ poll, theme, borderRadius = 12 }: PollBlockProps) {
  if (!poll.choices || poll.choices.length === 0) return null;

  const isDark = theme === "dark";
  const trackBg = isDark ? "#202327" : "#EFF3F4";
  const winBarBg = isDark ? "rgba(29, 155, 240, 0.35)" : "rgba(29, 155, 240, 0.22)";
  const loseBarBg = isDark ? "#2F3336" : "#CFD9DE";
  const textColor = isDark ? "#F5F5F5" : "#0F1419";
  const mutedColor = isDark ? "#71767B" : "#536471";

  const maxPercent = Math.max(...poll.choices.map((c) => c.percent), 0);

  return (
    <div data-tweetsnap-poll style={{ width: "100%", display: "flex", flexDirection: "column", gap: 6 }}>
      {poll.choices.map((choice, idx) => {
        const pct = Math.max(0, Math.min(100, Math.round(choice.percent)));
        const isWinner = pct > 0 && choice.percent === maxPercent;
        return (
          <div
            key={`${choice.label}-${idx}`}
            style={{
              position: "relative",
              height: 32,
              borderRadius: Math.min(borderRadius, 8),
              overflow: "hidden",
              background: trackBg,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 12px",
              fontSize: 14,
              lineHeight: "18px",
            }}
          >
            <div
              aria-hidden
              style={{
                position: "absolute",
                inset: 0,
                width: `${pct}%`,
                background: isWinner ? winBarBg : loseBarBg,
                borderRadius: Math.min(borderRadius, 8),
              }}
            />
            <span
              style={{
                position: "relative",
                zIndex: 1,
                color: textColor,
                fontWeight: isWinner ? 700 : 400,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                paddingRight: 8,
              }}
            >
              {choice.label}
            </span>
            <span
              style={{
                position: "relative",
                zIndex: 1,
                color: textColor,
                fontWeight: isWinner ? 700 : 500,
                fontVariantNumeric: "tabular-nums",
                flexShrink: 0,
              }}
            >
              {pct}%
            </span>
          </div>
        );
      })}
      <div
        style={{
          marginTop: 2,
          color: mutedColor,
          fontSize: 13,
          lineHeight: "18px",
        }}
      >
        {formatCount(poll.totalVotes)} {poll.totalVotes === 1 ? "vote" : "votes"}
        {poll.ended ? " · Final results" : ""}
      </div>
    </div>
  );
}

export const PollBlock = memo(PollBlockBase);
