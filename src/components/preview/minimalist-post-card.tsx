"use client";

import { forwardRef, memo } from "react";
import type { EditorState } from "@/models/editor";
import type { PostModel } from "@/models/post";
import { formatRelativeTime } from "@/lib/sanitize";
import { Avatar } from "./author-row";
import { MediaBlock } from "./media-block";
import { TweetText } from "./tweet-text";
import { VerifiedBadge, CardLogo } from "./verified-badge";
import { getTokens, scaleTokens, CHIRP_FONT_STACK } from "@/config/tweet-tokens";

type MinimalistProps = {
  state: EditorState;
  post?: PostModel | null;
  asExportTarget?: boolean;
  cardWidth?: number;
  fillHeight?: boolean;
};

function getColors(theme: "light" | "dark") {
  return theme === "dark"
    ? { bg: "#15161A", text: "#F5F5F5", textMuted: "#71767B", border: "#2F3336", accent: "#1D9BF0", birdBlue: "#1D9BF0", quotedBg: "#1A1B20" }
    : { bg: "#FFFFFF", text: "#0F1419", textMuted: "#5F6B72", border: "#EFF3F4", accent: "#0F1419", birdBlue: "#1D9BF0", quotedBg: "#F7F9F9" };
}

/**
 * MinimalistPostCard — clean quote-card style.
 *
 * Completely separate from the Standard PostCard. Does NOT share rendering
 * logic — different header layout, no footer, smaller avatar/logo.
 *
 * Layout:
 *   [avatar 32px] [name] [verified] [@username] [relative time] [logo 25px]
 *   [body text — slightly larger]
 *   [media if present]
 *
 * NO footer (no engagement metrics, no views, no full timestamp).
 */
export const MinimalistPostCard = forwardRef<HTMLDivElement, MinimalistProps>(
  function MinimalistPostCard(
    { state, post, asExportTarget = false, cardWidth = 550, fillHeight = false },
    ref
  ) {
    const { appearance } = state;
    const colors = getColors(appearance.theme);
    const baseTokens = getTokens("parent");
    const textSizeMultiplier = appearance.textSize / 15;
    const paddingMultiplier = appearance.padding / 100;
    const tokens = scaleTokens(baseTokens, textSizeMultiplier, paddingMultiplier);

    // Resolve content — use state.post as fallback when `post` prop is not passed
    const sourcePost = post ?? state.post;
    const c = sourcePost
      ? {
          text: sourcePost.text,
          displayName: sourcePost.author.name,
          username: sourcePost.author.username,
          avatarUrl: sourcePost.author.avatarUrl,
          verified: sourcePost.verified ?? false,
          verifiedVariant: sourcePost.author.verifiedVariant,
          createdAt: sourcePost.createdAt,
          media: sourcePost.media || [],
        }
      : {
          text: state.content.text,
          displayName: state.content.displayName,
          username: state.content.username,
          avatarUrl: state.content.avatarUrl,
          verified: state.content.verified ?? false,
          verifiedVariant: undefined as any,
          createdAt: "",
          media: state.post?.media || [],
        };

    // Relative timestamp (e.g., "4w", "2d", "3h")
    const relativeTime = c.createdAt ? formatRelativeTime(c.createdAt) : "";

    // Minimalist-specific sizes (smaller than Standard)
    const avatarSize = Math.round(32 * Math.min(textSizeMultiplier, 1.2));
    const logoSize = Math.round(25 * Math.min(textSizeMultiplier, 1.2));
    const verifiedSize = Math.round(18.75 * Math.min(textSizeMultiplier, 1.2));

    // Body text is slightly larger than Standard
    const bodySize = Math.round(tokens.typography.bodySize * 1.1);
    const bodyLineHeight = Math.round(tokens.typography.bodyLineHeight * 1.1);

    return (
      <div
        ref={ref}
        style={{
          background: colors.bg,
          color: colors.text,
          borderRadius: fillHeight ? 0 : appearance.curve,
          paddingLeft: tokens.spacing.cardPaddingX,
          paddingRight: tokens.spacing.cardPaddingX,
          paddingTop: tokens.spacing.cardPaddingY,
          paddingBottom: tokens.spacing.cardPaddingY,
          width: cardWidth,
          height: fillHeight ? "100%" : "auto",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          justifyContent: fillHeight ? "center" : "flex-start",
          fontFamily: CHIRP_FONT_STACK,
          // No border, no shadow — card IS the canvas
          boxShadow: "none",
          border: "none",
          position: "relative",
          gap: tokens.spacing.bodyTopMargin,
        }}
      >
        {/* SINGLE-LINE HEADER:
            [avatar] [name] [verified] [@username] [relative time] [logo]
            All on one line, horizontally aligned. */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            minHeight: avatarSize,
          }}
        >
          {/* Avatar — smaller (32px) */}
          <Avatar
            author={{
              name: c.displayName,
              username: c.username,
              avatarUrl: c.avatarUrl,
              verified: c.verified,
              verifiedVariant: c.verifiedVariant,
            }}
            theme={appearance.theme}
            customSize={avatarSize}
          />

          {/* Name + verified + @username — inline, single line */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              minWidth: 0,
              flex: 1,
              whiteSpace: "nowrap",
              overflow: "hidden",
            }}
          >
            <span
              style={{
                fontWeight: 700,
                color: colors.text,
                fontSize: tokens.typography.displayNameSize,
                lineHeight: `${tokens.typography.bodyLineHeight}px`,
                overflow: "hidden",
                textOverflow: "ellipsis",
                flexShrink: 1,
                minWidth: 0,
              }}
            >
              {c.displayName || "Display Name"}
            </span>
            {c.verified && (
              <VerifiedBadge
                size={verifiedSize}
                variant={c.verifiedVariant || "blue"}
              />
            )}
            <span
              style={{
                color: colors.textMuted,
                fontSize: tokens.typography.usernameSize,
                lineHeight: `${tokens.typography.bodyLineHeight}px`,
                flexShrink: 0,
              }}
            >
              @{c.username || "username"}
            </span>
          </div>

          {/* Relative timestamp — inline on the right */}
          {relativeTime && (
            <span
              style={{
                color: colors.textMuted,
                fontSize: tokens.typography.footerMetricSize,
                flexShrink: 0,
                whiteSpace: "nowrap",
              }}
            >
              {relativeTime}
            </span>
          )}

          {/* Platform logo — smaller (25px), inline at the end */}
          {appearance.brandingMode !== "none" && (
            <CardLogo
              brandingMode={appearance.brandingMode}
              color={appearance.theme === "dark" ? colors.textMuted : "rgb(29, 29, 31)"}
              birdColor={colors.birdBlue}
            />
          )}
        </div>

        {/* BODY TEXT — slightly larger than Standard */}
        {(c.text || "").length > 0 && (
          <div style={{ marginTop: tokens.spacing.bodyTopMargin }}>
            <TweetText
              text={c.text}
              accentColor={colors.accent}
              textColor={colors.text}
              fontSize={bodySize}
              lineHeight={bodyLineHeight}
              paragraphSpacing={tokens.typography.paragraphSpacing}
            />
          </div>
        )}

        {/* MEDIA — same as Standard */}
        {c.media.length > 0 && (
          <div style={{ marginTop: tokens.spacing.mediaTopMargin }}>
            <MediaBlock media={c.media} theme={appearance.theme} borderRadius={tokens.card.mediaBorderRadius} />
          </div>
        )}

        {/* NO FOOTER — Minimalist has no engagement metrics, no views, no timestamp bar */}
      </div>
    );
  }
);

export default memo(MinimalistPostCard);
