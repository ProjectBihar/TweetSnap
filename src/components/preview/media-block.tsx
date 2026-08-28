"use client";

import { memo, useState } from "react";
import { Play } from "lucide-react";
import type { MediaItem } from "@/models/post";

type Props = {
  media: MediaItem[];
  theme: "light" | "dark";
  /** Scale factor for sizing (quoted tweets render slightly smaller). */
  scale?: number;
  /** Border radius in px (default 16). */
  borderRadius?: number;
};

/**
 * Media block — renders 1, 2, 3, or 4+ images with Twitter-style grid layouts.
 *
 * Layout rules (matching Twitter):
 *   - 1 image: full width, height capped at 360px (Twitter caps at 506px
 *     but we cap smaller for compactness). Aspect ratio preserved.
 *   - 2 images: side-by-side, square crop (each 1:1).
 *   - 3 images: one large + two small in a grid.
 *   - 4+ images: 2×2 grid.
 *
 * Videos and GIFs render with a play overlay.
 *
 * Image onError → graceful fallback to a placeholder so layout never breaks.
 */
function MediaBlockBase({ media, theme, scale = 1, borderRadius = 16 }: Props) {
  const [errored, setErrored] = useState<Record<string, boolean>>({});

  if (!media || media.length === 0) return null;

  const count = media.length;
  const gap = 2;

  const placeholderBg = theme === "dark" ? "#1F2026" : "#F1EEE5";
  const placeholderColor = theme === "dark" ? "#71767B" : "#536471";

  // Compute the grid template based on count.
  let gridTemplateColumns: string;
  let gridTemplateRows: string;
  let cellSpans: Record<number, React.CSSProperties> = {};
  let cellHeight: string | number;

  if (count === 1) {
    gridTemplateColumns = "1fr";
    gridTemplateRows = "auto";
    cellHeight = Math.round(360 * scale);
  } else if (count === 2) {
    gridTemplateColumns = "1fr 1fr";
    gridTemplateRows = "auto";
    cellHeight = Math.round(280 * scale);
  } else if (count === 3) {
    gridTemplateColumns = "1fr 1fr";
    gridTemplateRows = "1fr 1fr";
    cellSpans = {
      0: { gridColumn: "1", gridRow: "1 / span 2" }, // big left
    };
    cellHeight = Math.round(280 * scale);
  } else {
    gridTemplateColumns = "1fr 1fr";
    gridTemplateRows = "1fr 1fr";
    cellHeight = Math.round(220 * scale);
  }

  return (
    <div
      style={{
        marginTop: 12,
        display: "grid",
        gridTemplateColumns,
        gridTemplateRows,
        gap,
        borderRadius,
        overflow: "hidden",
      }}
    >
      {media.slice(0, 4).map((m, idx) => {
        const isVideo = m.type === "video" || m.type === "gif";
        const isErrored = errored[m.url + idx];
        const span = cellSpans[idx] || {};

        if (isErrored) {
          return (
            <div
              key={m.url + idx}
              style={{
                ...span,
                minHeight: typeof cellHeight === "number" ? cellHeight : 200,
                background: placeholderBg,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: placeholderColor,
                fontSize: 13,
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
              background: placeholderBg,
              overflow: "hidden",
              minHeight: typeof cellHeight === "number" ? cellHeight : 200,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <img
              src={m.url}
              alt={m.alt || "post media"}
              crossOrigin="anonymous"
              loading="lazy"
              onError={() => setErrored((p) => ({ ...p, [m.url + idx]: true }))}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                display: "block",
                maxHeight: typeof cellHeight === "number" ? cellHeight : undefined,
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
