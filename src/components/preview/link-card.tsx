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

function shouldUseSummaryLayout(card: NonNullable<PostModel["card"]>): boolean {
  if (card.layout === "summary") return true;
  if (card.layout === "large") return false;
  if (!card.imageUrl) return true;
  if (card.imageWidth && card.imageHeight) {
    return card.imageWidth < 320 || card.imageWidth / card.imageHeight < 1.25;
  }
  return false;
}

/**
 * X-style link preview card.
 *
 * - Large cover card (landscape cover image): full-width rounded cover photo
 *   with the article title overlaid in a dark pill at the bottom-left and
 *   "From <domain>" underneath.
 * - Summary card (square/small thumbnail, e.g. 153×153 academic links):
 *   horizontal card with crisp square thumbnail on the left and domain /
 *   title / description on the right.
 * - Text-only fallback: clean bordered card if there is no cover image or
 *   it fails to load.
 */
function LinkCardBase({ card, theme, borderRadius = 16 }: LinkCardProps) {
  // Key error state by image URL so editing/replacing the URL immediately recovers.
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  const isDark = theme === "dark";
  const borderColor = isDark ? "#2F3336" : "#CFD9DE";
  const surfaceBg = isDark ? "#1A1B20" : "#F7F9F9";
  const textColor = isDark ? "#F5F5F5" : "#0F1419";
  const textMuted = isDark ? "#71767B" : "#536471";

  const domain = resolveDomain(card);
  const imageOk = !!card.imageUrl && failedImageUrl !== card.imageUrl;
  const isSummary = shouldUseSummaryLayout(card);

  if (imageOk && !isSummary) {
    return (
      <div data-tweetsnap-link-card data-tweetsnap-card-layout="large" style={{ width: "100%" }}>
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
            onError={() => setFailedImageUrl(card.imageUrl ?? null)}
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
      data-tweetsnap-card-layout="summary"
      style={{
        width: "100%",
        border: `1px solid ${borderColor}`,
        borderRadius,
        overflow: "hidden",
        background: surfaceBg,
        display: "flex",
        alignItems: "stretch",
      }}
    >
      {imageOk && (
        <div
          style={{
            width: 112,
            minHeight: 112,
            flexShrink: 0,
            borderRight: `1px solid ${borderColor}`,
            background: isDark ? "#15161A" : "#EFF3F4",
            overflow: "hidden",
          }}
        >
          <img
            src={card.imageUrl}
            alt={card.title || domain || "Link preview"}
            crossOrigin="anonymous"
            referrerPolicy="no-referrer"
            onError={() => setFailedImageUrl(card.imageUrl ?? null)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
            }}
          />
        </div>
      )}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          padding: "10px 12px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 2,
        }}
      >
        {domain && (
          <div
            style={{
              color: textMuted,
              fontSize: 12,
              lineHeight: "16px",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {domain}
          </div>
        )}
        {card.title && (
          <div
            style={{
              color: textColor,
              fontSize: 14,
              fontWeight: 600,
              lineHeight: 1.35,
            }}
          >
            {card.title}
          </div>
        )}
        {card.description && (
          <div
            style={{
              color: textMuted,
              fontSize: 13,
              lineHeight: 1.35,
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {card.description}
          </div>
        )}
      </div>
    </div>
  );
}

export const LinkCard = memo(LinkCardBase);
