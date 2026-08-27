"use client";

import { memo } from "react";
import { MessageCircle, Repeat2, Heart, BarChart3 } from "lucide-react";
import type { Metrics } from "@/models/post";
import { THEME_TOKENS } from "@/config/themes";
import { formatCount } from "@/lib/sanitize";

type Props = {
  metrics: Metrics;
  theme: "light" | "dark";
  style: "standard" | "minimalist";
  size?: "standard" | "compact";
};

function MetricsRowBase({ metrics, theme, style, size = "standard" }: Props) {
  const tokens = THEME_TOKENS[theme];
  const iconSize = size === "compact" ? 16 : 18;
  const muted = tokens.textMuted;

  const items: { icon: typeof Heart; label: string; value: number | undefined; color?: string }[] = [
    { icon: MessageCircle, label: "replies", value: metrics.replies },
    { icon: Repeat2, label: "reposts", value: metrics.reposts },
    { icon: Heart, label: "likes", value: metrics.likes, color: theme === "dark" ? "#F87171" : "#EF4444" },
    { icon: BarChart3, label: "views", value: metrics.views },
  ];

  if (style === "minimalist") {
    // Minimalist: render plain "123 likes · 456 reposts" text inline, no icons.
    const parts: string[] = [];
    if (metrics.replies !== undefined) parts.push(`${formatCount(metrics.replies)} replies`);
    if (metrics.reposts !== undefined) parts.push(`${formatCount(metrics.reposts)} reposts`);
    if (metrics.likes !== undefined) parts.push(`${formatCount(metrics.likes)} likes`);
    if (metrics.views !== undefined) parts.push(`${formatCount(metrics.views)} views`);
    if (parts.length === 0) return null;
    return (
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "6px 14px",
          color: muted,
          fontSize: size === "compact" ? 13 : 14,
          marginTop: 12,
        }}
      >
        {parts.map((p, i) => (
          <span key={i}>{p}</span>
        ))}
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: size === "compact" ? 18 : 28,
        marginTop: 14,
        color: muted,
      }}
    >
      {items.map(({ icon: Icon, label, value, color }) => (
        <div
          key={label}
          style={{ display: "flex", alignItems: "center", gap: 6 }}
          aria-label={`${formatCount(value) || 0} ${label}`}
        >
          <Icon size={iconSize} strokeWidth={1.8} style={{ color: color ?? muted }} />
          <span style={{ fontSize: size === "compact" ? 13 : 14, color: muted, fontVariantNumeric: "tabular-nums" }}>
            {value !== undefined ? formatCount(value) : ""}
          </span>
        </div>
      ))}
    </div>
  );
}

export const MetricsRow = memo(MetricsRowBase);
