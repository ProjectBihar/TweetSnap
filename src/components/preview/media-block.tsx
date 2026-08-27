"use client";

import { memo, useState } from "react";
import { Play } from "lucide-react";
import type { MediaItem } from "@/models/post";
import { THEME_TOKENS } from "@/config/themes";

type Props = {
  media: MediaItem[];
  theme: "light" | "dark";
  textSize: number;
  showMedia: boolean;
};

function MediaBlockBase({ media, theme, textSize, showMedia }: Props) {
  const tokens = THEME_TOKENS[theme];
  const [errored, setErrored] = useState<Record<string, boolean>>({});

  if (!showMedia || media.length === 0) return null;

  // Render as a masonry-ish grid. For 1 image → full width; for 2 → side-by-side;
  // for 3+ → first one big, rest in a row.
  const count = media.length;
  const gridTemplate =
    count === 1
      ? "1fr"
      : count === 2
        ? "1fr 1fr"
        : count === 3
          ? "2fr 1fr / 1fr 1fr"
          : "1fr 1fr";

  return (
    <div
      style={{
        marginTop: textSize * 0.7,
        display: "grid",
        gridTemplateColumns: count === 1 ? "1fr" : count === 2 ? "1fr 1fr" : "1fr 1fr",
        gridTemplateRows: count <= 2 ? "auto" : "auto auto",
        gap: 6,
        borderRadius: 16,
        overflow: "hidden",
      }}
    >
      {media.map((m, idx) => {
        const isVideo = m.type === "video" || m.type === "gif";
        const isErrored = errored[m.url + idx];
        const span =
          count === 3 && idx === 0
            ? { gridColumn: "1 / 2", gridRow: "1 / 3" }
            : count === 1
              ? { gridColumn: "1 / -1" }
              : {};

        if (isErrored) {
          return (
            <div
              key={m.url + idx}
              style={{
                ...span,
                minHeight: 200,
                background: theme === "dark" ? "#1F2026" : "#F1EEE5",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: tokens.textMuted,
                fontSize: 14,
                borderRadius: 16,
              }}
            >
              <span>media unavailable</span>
            </div>
          );
        }

        return (
          <div
            key={m.url + idx}
            style={{
              ...span,
              position: "relative",
              background: theme === "dark" ? "#1F2026" : "#F1EEE5",
              overflow: "hidden",
              borderRadius: 16,
              minHeight: 180,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <img
              src={m.url}
              alt={m.alt || "post media"}
              onError={() => setErrored((p) => ({ ...p, [m.url + idx]: true }))}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                display: "block",
                maxHeight: count === 1 ? 640 : 380,
              }}
            />
            {isVideo && (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  pointerEvents: "none",
                }}
              >
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 999,
                    background: "rgba(0,0,0,0.65)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#fff",
                  }}
                >
                  <Play size={22} fill="white" />
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export const MediaBlock = memo(MediaBlockBase);
