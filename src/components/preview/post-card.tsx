"use client";

import { forwardRef, memo } from "react";
import type { EditorState } from "@/models/editor";
import type { PostModel } from "@/models/post";
import { formatTimeLabel, formatDateLabel, formatCount } from "@/lib/sanitize";
import { Avatar } from "./author-row";
import { MediaBlock } from "./media-block";
import { TweetText } from "./tweet-text";
import { VerifiedBadge, CardLogo } from "./verified-badge";
import { TwitterIcons } from "./twitter-icons";
import { getTokens, scaleTokens, CHIRP_FONT_STACK } from "@/config/tweet-tokens";

type CardProps = {
  state: EditorState;
  post?: PostModel | null;
  asExportTarget?: boolean;
  depth?: number;
  nested?: boolean;
  /** Card width in px. Comes from the selected ratio's cardWidth.
   *  Defaults to 550 (Standard). Ignored for nested (quoted) tweets. */
  cardWidth?: number;
  /** When true, the card fills the full canvas height (portrait mode).
   *  Removes border/shadow (card = canvas) and centers content vertically. */
  fillHeight?: boolean;
};

function getColors(theme: "light" | "dark") {
  return theme === "dark"
    ? { bg: "#15161A", text: "#F5F5F5", textMuted: "#71767B", border: "#2F3336", nestedBorder: "#3E4145", accent: "#1D9BF0", birdBlue: "#1D9BF0", quotedBg: "#1A1B20", time: "#71767B" }
    : { bg: "#FFFFFF", text: "#0F1419", textMuted: "#536471", border: "#EFF3F4", nestedBorder: "#CFD9DE", accent: "#0F1419", birdBlue: "#1D9BF0", quotedBg: "#F7F9F9", time: "#536471" };
}

function resolveContent(state: EditorState, post: PostModel | null | undefined) {
  if (post) {
    return {
      text: post.text, displayName: post.author.name, username: post.author.username,
      avatarUrl: post.author.avatarUrl, verified: post.author.verified ?? false,
      verifiedVariant: post.author.verifiedVariant, metrics: post.metrics,
      createdAt: post.createdAt, media: post.media || [], quotedPost: post.quotedPost,
      inReplyToUsername: post.inReplyToUsername, lang: post.lang, source: post.source, card: post.card,
      parentPost: post.parentPost,
    };
  }
  const c = state.content;
  return {
    text: c.text, displayName: c.displayName, username: c.username,
    avatarUrl: c.avatarUrl, verified: c.verified ?? false, verifiedVariant: undefined,
    metrics: { replies: c.replies, reposts: c.reposts, likes: c.likes, views: c.views },
    createdAt: "", media: state.post?.media || [], quotedPost: state.post?.quotedPost,
    inReplyToUsername: undefined, lang: undefined, source: undefined, card: state.post?.card,
    parentPost: state.post?.parentPost,
  };
}

export const PostCard = forwardRef<HTMLDivElement, CardProps>(function PostCard(
  { state, post, asExportTarget = false, depth = 0, nested = false, cardWidth = 550, fillHeight = false },
  ref
) {
  const { appearance, thread } = state;
  const colors = getColors(appearance.theme);
  const variant = nested ? "quoted" : "parent";
  const baseTokens = getTokens(variant);
  const textSizeMultiplier = appearance.textSize / 15;
  const paddingMultiplier = appearance.padding / 100;
  const tokens = scaleTokens(baseTokens, textSizeMultiplier, paddingMultiplier);
  const c = resolveContent(state, post);
  const mainTimeLabel = post ? formatTimeLabel(c.createdAt) : state.content.timeLabel;
  const mainDateLabel = post ? formatDateLabel(c.createdAt) : state.content.dateLabel;
  const quotedDateLabel = c.createdAt ? formatDateLabel(c.createdAt) : "";

  return (
    <div
      ref={ref}
      style={{
        background: nested ? colors.quotedBg : colors.bg,
        color: colors.text,
        borderRadius: nested ? tokens.card.nestedBorderRadius : appearance.curve,
        paddingLeft: tokens.spacing.cardPaddingX,
        paddingRight: tokens.spacing.cardPaddingX,
        paddingTop: tokens.spacing.cardPaddingY,
        paddingBottom: tokens.spacing.cardPaddingY,
        width: nested ? "100%" : cardWidth,
        // Portrait mode: card fills the canvas height, content centered.
        // Landscape mode: auto height (grows with content).
        height: fillHeight && !nested ? "100%" : "auto",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        // Portrait mode: center content vertically inside the full-height card.
        justifyContent: fillHeight && !nested ? "center" : "flex-start",
        fontFamily: CHIRP_FONT_STACK,
        // Portrait mode: card IS the canvas — no border, no shadow.
        // Landscape mode: card has subtle border + shadow.
        boxShadow: fillHeight && !nested
          ? "none"
          : nested ? "none" : asExportTarget ? "0 4px 24px rgba(0,0,0,0.12)" : "0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)",
        border: fillHeight && !nested ? "none" : `1px solid ${nested ? colors.nestedBorder : colors.border}`,
        position: "relative",
      }}
    >
      {/* Platform branding logo (X logo / Twitter bird / none).
          Rendered for parent tweets only (not quoted).
          When BrandingMode.NONE, renders nothing at all. */}
      {!nested && appearance.brandingMode !== "none" && (
        <div style={{
          position: "absolute",
          top: tokens.spacing.cardPaddingY + 4,
          right: tokens.spacing.cardPaddingX,
        }} aria-hidden>
          <CardLogo
            brandingMode={appearance.brandingMode}
            color={appearance.theme === "dark" ? colors.textMuted : "rgb(29, 29, 31)"}
            birdColor={colors.birdBlue}
          />
        </div>
      )}

      {/* PARENT POST — when showParentPost is enabled and a parentPost exists.
          Renders the parent tweet ABOVE the current tweet as a separate block
          (matching X.com's reply thread display). */}
      {!nested && thread.showParentPost && c.parentPost && (
        <div style={{ marginBottom: 16, paddingBottom: 16, borderBottom: `1px solid ${colors.border}` }}>
          <PostCard state={state} post={c.parentPost} nested depth={depth + 1} cardWidth={cardWidth} />
        </div>
      )}

      {/* AUTHOR ROW: avatar + (display name top, @username below)
          Both parent and quoted: avatar VERTICALLY CENTERED against the
          2-line text block (display name + @username combined).

          This matches X.com's behavior:
          - The author row container uses `display: flex; align-items: center`
          - The avatar's vertical center aligns with the text block's vertical center
          - The avatar is NOT top-aligned with the display name

          Even though the 40px avatar is the same height as the 2-line text block
          (2 × 20px line-height = 40px), using `align-items: center` ensures
          consistent centering and matches X.com's authentic layout. */}
      <div style={{
        display: "flex",
        alignItems: "center",
        gap: tokens.spacing.authorGap,
        // Reserve space on the right for the branding logo (X logo 27px or bird 18px).
        // When BrandingMode.NONE, no space is reserved.
        paddingRight: nested || appearance.brandingMode === "none"
          ? 0
          : tokens.icons.logoSize + 8,
      }}>
        <Avatar
          author={{
            name: c.displayName, username: c.username,
            avatarUrl: c.avatarUrl, verified: c.verified, verifiedVariant: c.verifiedVariant,
          }}
          theme={appearance.theme}
          customSize={tokens.avatar.size}
        />
        {/* Text column — display name row + @username row.
            minWidth: 0 lets the flex child shrink properly so text-overflow
            ellipsis works on long display names. */}
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1, gap: 0 }}>
          {/* Display name + verified badge row.
              X.com uses display: flex; align-items: center on this row, with
              margin-left: 2px on the badge (no gap utility — the 2px is
              baked into the badge wrapper). We replicate exactly. */}
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 0, // no gap — badge uses its own marginLeft: 2px
            minHeight: tokens.typography.bodyLineHeight,
          }}>
            <span style={{
              fontWeight: tokens.typography.displayNameWeight,
              color: colors.text,
              fontSize: tokens.typography.displayNameSize,
              lineHeight: `${tokens.typography.bodyLineHeight}px`,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              flexShrink: 0,
              maxWidth: "calc(100% - 30px)", // leave room for badge if present
            }}>
              {c.displayName || "Display Name"}
            </span>
            {c.verified && (
              <VerifiedBadge
                size={tokens.icons.verifiedBadgeSize}
                variant={c.verifiedVariant || "blue"}
              />
            )}
          </div>
          {/* @username row — sibling div below the name row, same line-height. */}
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 3,
            color: colors.textMuted,
            fontSize: tokens.typography.usernameSize,
            fontWeight: tokens.typography.usernameWeight,
            lineHeight: `${tokens.typography.bodyLineHeight}px`,
          }}>
            <span style={{
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}>
              @{c.username || "username"}
            </span>
            {nested && quotedDateLabel && (
              <>
                <span>·</span>
                <span>{quotedDateLabel}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* "Replying to" indicator */}
      {c.inReplyToUsername && !nested && (
        <div style={{
          marginTop: 4, color: colors.textMuted,
          fontSize: tokens.typography.metadataSize,
          paddingLeft: tokens.avatar.size + tokens.spacing.authorGap,
        }}>
          Replying to <span style={{ color: colors.birdBlue }}>@{c.inReplyToUsername}</span>
        </div>
      )}

      {/* TWEET BODY — same size for parent and quoted */}
      {(c.text || "").length > 0 && (
        <div style={{ marginTop: tokens.spacing.bodyTopMargin }}>
          <TweetText
            text={c.text}
            accentColor={nested ? colors.text : colors.birdBlue}
            textColor={colors.text}
            fontSize={tokens.typography.bodySize}
            lineHeight={tokens.typography.bodyLineHeight}
            paragraphSpacing={tokens.typography.paragraphSpacing}
          />
        </div>
      )}

      {/* MEDIA — own media + optionally parent's media (showParentMedia).
          When showParentMedia is enabled and the parent post has media,
          the parent's media is prepended to the current tweet's media. */}
      {(() => {
        const parentMedia = (!nested && thread.showParentMedia && c.parentPost?.media)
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

      {/* Quoted tweet — recursive */}
      {thread.showQuotedPost && c.quotedPost && (
        <div style={{ marginTop: tokens.spacing.quoteTopMargin }}>
          <PostCard state={state} post={c.quotedPost} nested depth={depth + 1} />
        </div>
      )}

      {/* Link card */}
      {c.card && !nested && (
        <a href={c.card.url} target="_blank" rel="noopener noreferrer" style={{
          display: "block", marginTop: tokens.spacing.mediaTopMargin,
          border: `1px solid ${colors.border}`, borderRadius: tokens.card.mediaBorderRadius,
          overflow: "hidden", background: colors.quotedBg, textDecoration: "none", color: "inherit",
        }}>
          {c.card.imageUrl && (
            <img src={c.card.imageUrl} alt={c.card.title} crossOrigin="anonymous" style={{ width: "100%", maxHeight: 280, objectFit: "cover", display: "block" }} />
          )}
          <div style={{ padding: 10 }}>
            {c.card.siteName && <div style={{ color: colors.textMuted, fontSize: 11, marginBottom: 3 }}>{c.card.siteName}</div>}
            <div style={{ color: colors.text, fontSize: 13, fontWeight: 600, marginBottom: 3 }}>{c.card.title}</div>
            {c.card.description && <div style={{ color: colors.textMuted, fontSize: 12, lineHeight: 1.4 }}>{c.card.description}</div>}
          </div>
        </a>
      )}

      {/* FOOTER — parent only: reply, repost, like icons + timestamp + views
          No border-top separator (matches X.com — footer flows naturally
          below the content with just margin). */}
      {!nested && (
        <div style={{
          marginTop: tokens.spacing.footerTopMargin,
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap",
        }}>
          {/* Engagement icons — gap between metric groups scales with text+padding */}
          <div style={{ display: "flex", alignItems: "center", gap: tokens.spacing.footerGroupGap }}>
            <TwitterIcons.Comment size={tokens.icons.footerIconSize} color={colors.textMuted} count={c.metrics.replies} countFontSize={tokens.typography.footerMetricSize} countGap={tokens.spacing.iconCountGap} />
            <TwitterIcons.Repost size={tokens.icons.footerIconSize} color={colors.textMuted} count={c.metrics.reposts} countFontSize={tokens.typography.footerMetricSize} countGap={tokens.spacing.iconCountGap} />
            <TwitterIcons.Like size={tokens.icons.footerIconSize} color={colors.textMuted} count={c.metrics.likes} countFontSize={tokens.typography.footerMetricSize} countGap={tokens.spacing.iconCountGap} />
          </div>
          {/* Timestamp + views — font size scales with text size (footerMetricSize token) */}
          <div style={{
            display: "flex", alignItems: "center", gap: tokens.spacing.iconCountGap,
            color: colors.time, fontSize: tokens.typography.footerMetricSize, fontVariantNumeric: "tabular-nums",
          }}>
            {mainTimeLabel && <span>{mainTimeLabel}</span>}
            {mainTimeLabel && mainDateLabel && <span>·</span>}
            {mainDateLabel && <span>{mainDateLabel}</span>}
            {c.metrics.views !== undefined && (
              <>
                <span>·</span>
                <span style={{ color: colors.text, fontWeight: 700 }}>{formatCount(c.metrics.views)} Views</span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
});

export function ThreadCard({ state, ref, cardWidth = 550 }: { state: EditorState; ref?: React.Ref<HTMLDivElement>; cardWidth?: number }) {
  const post = state.post;
  const subPosts = post?.threadPosts ?? [];
  if (subPosts.length === 0) return <PostCard ref={ref} state={state} asExportTarget cardWidth={cardWidth} />;

  // Thread layout: main tweet + thread posts, connected by a vertical line
  // The line runs through the avatar area (left side), matching X.com's thread UI.
  // First tweet has the platform logo; subsequent tweets do NOT.
  return (
    <div
      ref={ref}
      style={{
        display: "flex",
        flexDirection: "column",
        width: cardWidth,
        height: "auto",
        background: state.appearance.theme === "dark" ? "#15161A" : "#FFFFFF",
        borderRadius: state.appearance.curve,
        overflow: "hidden",
        border: `1px solid ${state.appearance.theme === "dark" ? "#2F3336" : "#EFF3F4"}`,
      }}
    >
      {/* Main tweet (first in thread) — has platform logo */}
      <PostCard state={state} asExportTarget cardWidth={cardWidth} />

      {/* Thread posts — each with a vertical connector line on the left */}
      {subPosts.map((p, i) => (
        <div
          key={p.id || i}
          style={{
            position: "relative",
            borderTop: `1px solid ${state.appearance.theme === "dark" ? "#2F3336" : "#EFF3F4"}`,
          }}
        >
          {/* Vertical connector line — runs through the avatar area (left side) */}
          <div
            style={{
              position: "absolute",
              left: 20, // center of the 40px avatar (40/2 = 20)
              top: 0,
              bottom: 0,
              width: 2,
              background: state.appearance.theme === "dark" ? "#2F3336" : "#CFD9DE",
            }}
          />
          {/* Thread post — NO platform logo (nested=true hides it) */}
          <PostCard state={state} post={p} nested />
        </div>
      ))}
    </div>
  );
}

export default memo(PostCard);
