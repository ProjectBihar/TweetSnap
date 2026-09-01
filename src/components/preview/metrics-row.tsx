"use client";

import { memo } from "react";
import type { Metrics } from "@/models/post";

type Props = {
  metrics: Metrics;
  theme: "light" | "dark";
  style: "standard" | "minimalist";
  /** Scale: 1 = full size (parent tweet), 0.85 = quoted tweet (slightly smaller). */
  scale?: number;
};

function formatCount(n: number | undefined): string {
  if (n === undefined || n === null || Number.isNaN(n)) return "";
  if (n < 1000) return String(n);
  if (n < 1_000_000) {
    const v = n / 1000;
    return (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + "K";
  }
  const v = n / 1_000_000;
  return (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + "M";
}

// Inline SVG icons matching Twitter's actual icon style.
function CommentIcon({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.183-3.51-8.183-8.01zm8.005-6c-3.314 0-6.005 2.69-6.005 6 0 3.37 2.77 6.08 6.138 6.01l.351-.01h1.761v2.01l3.66-2.03c1.95-1.08 3.16-3.13 3.16-5.36 0-3.39-2.76-6.13-6.129-6.13H9.756z" fill={color} />
    </svg>
  );
}

function RepostIcon({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM18.5 20.12l-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2H11V4h6.5c2.209 0 4 1.79 4 4v9.45l2.068-1.93 1.364 1.46-4.432 4.14z" fill={color} />
    </svg>
  );
}

function LikeIcon({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09-.806-1.09C9.984 6.01 8.526 5.44 7.304 5.5c-1.243.07-2.349.78-2.91 1.91-.552 1.12-.633 2.67.207 4.29.816 1.575 2.517 3.234 5.463 4.713l.042.022.041-.022c2.946-1.479 4.647-3.138 5.463-4.713.84-1.62.759-3.17.207-4.29-.562-1.13-1.668-1.84-2.91-1.91zm4.124 8.36c-1.04 2-3.07 3.97-6.245 5.55l-.041.022-.042-.022c-3.176-1.58-5.206-3.55-6.245-5.55-1.047-2.014-.946-3.95-.224-5.412.79-1.597 2.298-2.564 3.864-2.654 1.56-.09 3.155.55 4.243 2.02 1.088-1.47 2.683-2.11 4.243-2.02 1.566.09 3.074 1.057 3.864 2.654.722 1.462.823 3.398-.224 5.412z" fill={color} />
    </svg>
  );
}

function ViewsIcon({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4.5 21l.01-9H6.5v9h-2zM13.5 21v-6h2v6h-2z" fill={color} />
    </svg>
  );
}

function BookmarkIcon({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 4.5C4 3.12 5.119 2 6.5 2h11C18.881 2 20 3.12 20 4.5v18.44l-8-5.71-8 5.71V4.5zM6.5 4c-.276 0-.5.22-.5.5v14.56l6-4.29 6 4.29V4.5c0-.28-.224-.5-.5-.5h-11z" fill={color} />
    </svg>
  );
}

function MetricsRowBase({ metrics, theme, style: stylePreset, scale = 1 }: Props) {
  const muted = theme === "dark" ? "#71767B" : "#536471";

  // Collect all metrics that are actually present in the source data.
  const items: { icon: typeof CommentIcon; label: string; value: number | undefined }[] = [
    { icon: CommentIcon, label: "Replies", value: metrics.replies },
    { icon: RepostIcon, label: "Reposts", value: metrics.reposts },
    { icon: LikeIcon, label: "Likes", value: metrics.likes },
    { icon: BookmarkIcon, label: "Bookmarks", value: metrics.bookmarks },
    { icon: ViewsIcon, label: "Views", value: metrics.views },
  ].filter((it) => it.value !== undefined && it.value !== null) as typeof items;

  if (items.length === 0) return null;

  // Minimalist: plain text with no icons, joined by middle dots.
  if (stylePreset === "minimalist") {
    const parts = items.map((it) => `${formatCount(it.value)} ${it.label.toLowerCase()}`);
    return (
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "4px 14px",
          color: muted,
          fontSize: 13 * scale,
          marginTop: 8,
        }}
      >
        {parts.map((p, i) => (
          <span key={i}>{p}</span>
        ))}
      </div>
    );
  }

  // Standard: icon + count, spaced evenly.
  const iconSize = Math.round(18 * scale);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: Math.round(28 * scale),
        color: muted,
      }}
    >
      {items.map(({ icon: Icon, label, value }) => (
        <div
          key={label}
          style={{ display: "flex", alignItems: "center", gap: 6 }}
          aria-label={`${value ?? 0} ${label.toLowerCase()}`}
        >
          <Icon size={iconSize} color={muted} />
          <span style={{
            fontSize: 14 * scale,
            color: muted,
            fontVariantNumeric: "tabular-nums",
          }}>
            {formatCount(value)}
          </span>
        </div>
      ))}
    </div>
  );
}

export const MetricsRow = memo(MetricsRowBase);
