"use client";

import { memo, useState } from "react";
import type { PostModel } from "@/models/post";

type LinkCardProps = {
  card: NonNullable<PostModel["card"]>;
  theme: "light" | "dark";
  borderRadius?: number;
};

function resolveDomain(card: NonNullable<PostModel["card"]>): string {
  if (card.siteName) return card.siteName.replace(/^www\./i, "");
  if (card.url) {
    try {
      return new URL(card.url).hostname.replace(/^www\./i, "");
    } catch {
      return "";
    }
  }
  return "";
}

/**
 * X-style link preview card.
 *
 * When a cover image is present, renders the full-width rounded cover photo
 * with the article title overlaid in a dark pill at the bottom-left and
 * "From <domain>" underneath — matching X's large summary card layout.
 * Falls back to a compact text card if there is no cover image or it fails.
 */
function LinkCardBase({ card, theme, borderRadius = 16 }: LinkCardProps) {
  const [imageFailed, setImageFailed] = useState(false);

  const isDark = theme === "dark";
  const borderColor = isDark ? "#2F3336" : "#CFD9DE";
  const surfaceBg = isDark ? "#1A1B20" : "#F7F9F9";
  const textColor = isDark ? "#F5F5F5" : "#0F1419";
  const textMuted = isDark ? "#71767B" : "#536471";

  const domain = resolveDomain(card);
  const showCover = !!card.imageUrl && !imageFailed;

  if (showCover) {
    return (
      <div data-tweetsnap-link-card style={{ width: "100%" }}>
        <div
          style={{
            position: "relative",
            width: "100%",
            borderRadius,
            overflow: "hidden",
            border: `1px solid ${borderColor}`,
            background: surfaceBg,
          }}
        >
          <img
            src={card.imageUrl}
            alt={card.title || domain || "Link preview"}
            crossOrigin="anonymous"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            style={{
              width: "100%",
              maxHeight: 320,
              objectFit: "cover",
              display: "block",
            }}
          />
          {card.title && (
            <div
              style={{
                position: "absolute",
                left: 12,
                right: 12,
                bottom: 12,
                display: "flex",
                pointerEvents: "none",
              }}
            >
              <span
                style={{
                  background: "rgba(0, 0, 0, 0.77)",
                  color: "#FFFFFF",
                  borderRadius: 4,
                  padding: "2px 6px",
                  fontSize: 13,
                  fontWeight: 500,
                  lineHeight: "18px",
                  width: "fit-content",
                  maxWidth: "100%",
                }}
              >
                {card.title}
              </span>
            </div>
          )}
        </div>
        {domain && (
          <div
            style={{
              marginTop: 4,
              color: textMuted,
              fontSize: 13,
              lineHeight: "18px",
            }}
          >
            From {domain}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      data-tweetsnap-link-card
      style={{
        width: "100%",
        border: `1px solid ${borderColor}`,
        borderRadius,
        overflow: "hidden",
        background: surfaceBg,
        padding: "10px 12px",
      }}
    >
      {domain && (
        <div style={{ color: textMuted, fontSize: 12, marginBottom: 2 }}>
          {domain}
        </div>
      )}
      {card.title && (
        <div style={{ color: textColor, fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>
          {card.title}
        </div>
      )}
      {card.description && (
        <div style={{ color: textMuted, fontSize: 13, lineHeight: 1.4, marginTop: 2 }}>
          {card.description}
        </div>
      )}
    </div>
  );
}

export const LinkCard = memo(LinkCardBase);
