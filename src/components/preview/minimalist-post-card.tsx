"use client";

import { forwardRef, memo } from "react";
import type { EditorState } from "@/models/editor";
import type { PostModel } from "@/models/post";
import { formatRelativeTime } from "@/lib/sanitize";
import { Avatar } from "./author-row";
import { LinkCard } from "./link-card";
import { MediaBlock } from "./media-block";
import { PollBlock } from "./poll-block";
import { TweetText } from "./tweet-text";
import { VerifiedBadge, CardLogo, brandingLogoColor } from "./verified-badge";
import { PostCard } from "./post-card";
import { getTokens, scaleTokens, CHIRP_FONT_STACK } from "@/config/tweet-tokens";
import { resolveRenderPost, selectThreadPosts } from "@/lib/editor-view";

type MinimalistProps = {
  state: EditorState;
  post?: PostModel | null;
  asExportTarget?: boolean;
  cardWidth?: number;
  fillHeight?: boolean;
  integratedCanvas?: boolean;
  editableFocal?: boolean;
  asThreadMember?: boolean;
  suppressContext?: boolean;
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
    { state, post, asExportTarget = false, cardWidth = 550, fillHeight = false, integratedCanvas = false, editableFocal, asThreadMember = false, suppressContext = false },
    ref
  ) {
    const { appearance } = state;
    const colors = getColors(appearance.theme);
    const baseTokens = getTokens("parent");
    const textSizeMultiplier = appearance.textSize / 15;
    const paddingMultiplier = appearance.padding / 100;
    const tokens = scaleTokens(baseTokens, textSizeMultiplier, paddingMultiplier);

    const isEditableFocal = editableFocal ?? !post;
    const c = resolveRenderPost(state, post, isEditableFocal);

    // Relative timestamp (e.g., "4w", "2d", "3h")
    const relativeTime =
      c.customTimeLabel !== undefined
        ? c.customTimeLabel
        : c.createdAt
          ? formatRelativeTime(c.createdAt)
          : "";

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
          borderRadius: fillHeight || integratedCanvas ? 0 : appearance.curve,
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
        {/* PARENT POST — when showParentPost is enabled and a parentPost exists.
            Renders the parent tweet above the current tweet using Standard PostCard
            (parent posts always show in standard format, even in Minimalist mode). */}
        {!suppressContext && state.thread.showParentPost && c.parentPost && (
          <div style={{ marginBottom: 16, paddingBottom: 16, borderBottom: `1px solid ${colors.border}` }}>
            <PostCard state={state} post={c.parentPost} nested cardWidth={cardWidth - 40} />
          </div>
        )}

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
          {!asThreadMember && appearance.brandingMode !== "none" && (
            <CardLogo
              brandingMode={appearance.brandingMode}
              color={brandingLogoColor(appearance.theme)}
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

        {/* MEDIA — own media + optionally parent's media when parent card is NOT already rendered */}
        {(() => {
          const showingParentCard = !suppressContext && state.thread.showParentPost && !!c.parentPost;
          const parentMedia = (!showingParentCard && state.thread.showParentMedia && c.parentPost?.media)
            ? c.parentPost.media
            : [];
          const allMedia = [...parentMedia, ...c.media];
          if (allMedia.length === 0) return null;
          return (
            <div style={{ marginTop: tokens.spacing.mediaTopMargin }}>
              <MediaBlock media={allMedia} theme={appearance.theme} borderRadius={tokens.card.mediaBorderRadius} />
            </div>
          );
        })()}

        {/* POLL */}
        {c.poll && (
          <div style={{ marginTop: tokens.spacing.mediaTopMargin }}>
            <PollBlock
              poll={c.poll}
              theme={appearance.theme}
              borderRadius={tokens.card.mediaBorderRadius}
            />
          </div>
        )}

        {/* LINK CARD — cover preview for shared links */}
        {c.card && (
          <div style={{ marginTop: tokens.spacing.mediaTopMargin }}>
            <LinkCard
              card={c.card}
              theme={appearance.theme}
              borderRadius={tokens.card.mediaBorderRadius}
            />
          </div>
        )}

        {/* "Replying to" indicator — same as Standard */}
        {c.inReplyToUsername && (
          <div style={{
            marginTop: 4, color: colors.textMuted,
            fontSize: tokens.typography.metadataSize,
          }}>
            Replying to <span style={{ color: colors.birdBlue }}>@{c.inReplyToUsername}</span>
          </div>
        )}

        {/* QUOTED POST — render as a nested Standard PostCard.
            Minimalist style only affects the MAIN tweet; quoted tweets
            keep their standard appearance (like the competitor does). */}
        {state.thread.showQuotedPost && c.quotedPost && (
          <div style={{ marginTop: tokens.spacing.quoteTopMargin }}>
            <PostCard state={state} post={c.quotedPost} nested cardWidth={cardWidth - 40} />
          </div>
        )}

        {/* NO FOOTER — Minimalist has no engagement metrics, no views, no timestamp bar */}
      </div>
    );
  }
);

export default memo(MinimalistPostCard);

/** Minimalist conversation renderer used for context and full-thread modes. */
export function MinimalistThreadStack({
  state,
  cardWidth = 550,
  integratedCanvas = false,
}: {
  state: EditorState;
  cardWidth?: number;
  integratedCanvas?: boolean;
}) {
  const posts = selectThreadPosts(state);
  if (posts.length <= 1) {
    return <MinimalistPostCard state={state} cardWidth={cardWidth} asExportTarget integratedCanvas={integratedCanvas} />;
  }
  const colors = getColors(state.appearance.theme);
  return (
    <div
      style={{
        width: cardWidth,
        background: colors.bg,
        borderRadius: integratedCanvas ? 0 : state.appearance.curve,
        overflow: "hidden",
        border: integratedCanvas ? "none" : `1px solid ${colors.border}`,
        boxShadow: integratedCanvas ? "none" : "0 4px 24px rgba(0,0,0,0.12)",
      }}
    >
      {posts.map((node, index) => (
        <div
          key={node.id || `minimal-thread-${index}`}
          style={{ borderBottom: index === posts.length - 1 ? "none" : `1px solid ${colors.border}` }}
        >
          <MinimalistPostCard
            state={state}
            post={node}
            editableFocal={node === state.post}
            asThreadMember={node !== state.post}
            suppressContext
            cardWidth={cardWidth}
          />
        </div>
      ))}
    </div>
  );
}
