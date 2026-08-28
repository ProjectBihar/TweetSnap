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
import {
  getTokens,
  scaleTokens,
  type TweetTokens,
} from "@/config/tweet-tokens";

type CardProps = {
  state: EditorState;
  post?: PostModel | null;
  asExportTarget?: boolean;
  fillContainer?: boolean;
  depth?: number;
  nested?: boolean;
};

function getColors(theme: "light" | "dark") {
  return theme === "dark"
    ? {
        bg: "#15161A",
        text: "#F5F5F5",
        textMuted: "#71767B",
        border: "#2F3336",
        accent: "#1D9BF0",
        birdBlue: "#1D9BF0",
        quotedBg: "#1A1B20",
        time: "#71767B",
      }
    : {
        bg: "#FFFFFF",
        text: "#0F1419",
        textMuted: "#536471",
        border: "#EFF3F4",
        accent: "#0F1419",
        birdBlue: "#1D9BF0",
        quotedBg: "#F7F9F9",
        time: "#536471",
      };
}

function resolveContent(state: EditorState, post: PostModel | null | undefined) {
  if (post) {
    return {
      text: post.text,
      displayName: post.author.name,
      username: post.author.username,
      avatarUrl: post.author.avatarUrl,
      verified: post.author.verified ?? false,
      verifiedVariant: post.author.verifiedVariant,
      metrics: post.metrics,
      createdAt: post.createdAt,
      media: post.media || [],
      quotedPost: post.quotedPost,
      inReplyToUsername: post.inReplyToUsername,
      lang: post.lang,
      source: post.source,
      card: post.card,
    };
  }
  const c = state.content;
  return {
    text: c.text,
    displayName: c.displayName,
    username: c.username,
    avatarUrl: c.avatarUrl,
    verified: c.verified ?? false,
    verifiedVariant: undefined,
    metrics: {
      replies: c.replies,
      reposts: c.reposts,
      likes: c.likes,
      views: c.views,
    },
    createdAt: "",
    media: state.post?.media || [],
    quotedPost: state.post?.quotedPost,
    inReplyToUsername: undefined,
    lang: undefined,
    source: undefined,
    card: state.post?.card,
  };
}

/**
 * The canonical PostCard — pure/presentational, mirrors a real X/Twitter post.
 *
 * DESIGN SYSTEM:
 *   Parent tweets and quoted tweets use DISTINCT design tokens (see
 *   tweet-tokens.ts). The visual hierarchy comes from:
 *     - Card border + light gray bg on quoted tweets
 *     - Smaller avatar on quoted tweets (32px vs 40px)
 *     - Tighter spacing/padding on quoted tweets
 *     - Modest typography difference (14px vs 15px body — NOT dramatic)
 *
 * QUOTED TWEET LAYOUT:
 *   The quoted tweet has display name + verified badge on top,
 *   @username · date below — same vertical hierarchy as the parent,
 *   just more compact.
 *
 * CRITICAL:
 *   - NO overflow:hidden, NO max-height, NO line-clamp.
 *   - Recursive: a quoted tweet renders as a nested PostCard.
 *   - Card grows vertically to fit content — never crops.
 */
export const PostCard = forwardRef<HTMLDivElement, CardProps>(function PostCard(
  { state, post, asExportTarget = false, fillContainer = false, depth = 0, nested = false },
  ref
) {
  const { appearance, thread } = state;
  const isDark = appearance.theme === "dark";
  const colors = getColors(appearance.theme);

  // Get design tokens for this variant (parent vs quoted).
  const variant = nested ? "quoted" : "parent";
  const baseTokens = getTokens(variant);

  // Scale tokens by the user's slider values.
  // textSize slider: 12-44px, default 15. Multiplier = textSize / 15.
  // padding slider: 50-200%, default 100. Multiplier = padding / 100.
  const textSizeMultiplier = appearance.textSize / 15;
  const paddingMultiplier = appearance.padding / 100;
  const tokens = scaleTokens(baseTokens, textSizeMultiplier, paddingMultiplier);

  const c = resolveContent(state, post);

  // Time/date labels.
  const mainTimeLabel = post ? formatTimeLabel(c.createdAt) : state.content.timeLabel;
  const mainDateLabel = post ? formatDateLabel(c.createdAt) : state.content.dateLabel;
  const quotedDateLabel = c.createdAt ? formatDateLabel(c.createdAt) : "";

  return (
    <div
      ref={ref}
      data-tweetsnap-card
      style={{
        background: nested ? colors.quotedBg : colors.bg,
        color: colors.text,
        borderRadius: nested ? tokens.card.nestedBorderRadius : appearance.curve,
        padding: tokens.spacing.cardPadding,
        width: "100%",
        height: fillContainer && !nested ? "100%" : "auto",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
        boxShadow: nested
          ? "none"
          : asExportTarget
            ? "0 4px 24px rgba(0,0,0,0.12)"
            : "0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)",
        border: `1px solid ${colors.border}`,
        position: "relative",
      }}
    >
      {/* X logo (top-right) — only on the main (non-nested) card.
          Aligned with the display-name row. Size is a design token. */}
      {!nested && tokens.icons.logoSize > 0 && (
        <div
          style={{
            position: "absolute",
            top: tokens.spacing.cardPadding + 8,
            right: tokens.spacing.cardPadding,
            width: 28,
            height: 28,
            borderRadius: 999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
          aria-hidden
        >
          <CardLogo
            logoStyle={appearance.logoStyle}
            color={colors.textMuted}
            birdColor={colors.birdBlue}
            size={tokens.icons.logoSize}
          />
        </div>
      )}

      {/* ─── AUTHOR ROW ───
          Avatar + (Display Name + verified badge on top, @username below)
          For quoted tweets: same vertical hierarchy, just more compact.
          No timestamp in the header — timestamp goes in the footer (parent)
          or below the username (quoted). */}
      <div style={{
        display: "flex",
        alignItems: "flex-start",
        gap: tokens.spacing.authorGap,
        paddingRight: nested ? 0 : 32,
      }}>
        <Avatar
          author={{
            name: c.displayName,
            username: c.username,
            avatarUrl: c.avatarUrl,
            verified: c.verified,
            verifiedVariant: c.verifiedVariant,
          }}
          theme={appearance.theme}
          size={tokens.avatar.size <= 24 ? "small" : tokens.avatar.size <= 36 ? "compact" : "standard"}
          customSize={tokens.avatar.size}
        />
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1, gap: 1 }}>
          {/* Top line: Display name + verified badge */}
          <div style={{ display: "flex", alignItems: "center", gap: 3, flexWrap: "wrap" }}>
            <span
              style={{
                fontWeight: tokens.typography.displayNameWeight,
                color: colors.text,
                fontSize: tokens.typography.displayNameSize,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                maxWidth: "60%",
              }}
            >
              {c.displayName || "Display Name"}
            </span>
            {c.verified && (
              <VerifiedBadge
                size={tokens.icons.verifiedBadgeSize}
                variant={c.verifiedVariant || "blue"}
              />
            )}
          </div>
          {/* Bottom line: @username (+ date for quoted tweets) */}
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 3,
            color: colors.textMuted,
            fontSize: tokens.typography.usernameSize,
            fontWeight: tokens.typography.usernameWeight,
          }}>
            <span>@{c.username || "username"}</span>
            {/* For quoted tweets: show date inline after username */}
            {nested && quotedDateLabel && (
              <>
                <span>·</span>
                <span>{quotedDateLabel}</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* "Replying to @user" indicator (parent only) */}
      {c.inReplyToUsername && !nested && (
        <div style={{
          marginTop: 6,
          color: colors.textMuted,
          fontSize: tokens.typography.metadataSize,
          paddingLeft: tokens.avatar.size + tokens.spacing.authorGap,
        }}>
          Replying to{" "}
          <span style={{ color: colors.birdBlue }}>@{c.inReplyToUsername}</span>
        </div>
      )}

      {/* ─── TWEET BODY ───
          Parent and quoted tweets use the SAME body text size (15px).
          The visual hierarchy comes from the card border, smaller avatar,
          and tighter spacing — NOT from a smaller body text size.
          
          IMPORTANT: In quoted tweets, @mentions and #hashtags are rendered
          in BLACK (same as body text), NOT blue. Only the parent tweet
          uses blue for links/mentions/hashtags. */}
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

      {/* Media (own tweet) */}
      {c.media.length > 0 && (
        <div style={{ marginTop: tokens.spacing.mediaTopMargin }}>
          <MediaBlock
            media={c.media}
            theme={appearance.theme}
            borderRadius={tokens.card.mediaBorderRadius}
          />
        </div>
      )}

      {/* ─── QUOTED TWEET ───
          Recursive nested PostCard with its own design tokens.
          The light gray bg + border + smaller avatar + tighter spacing
          make it feel secondary — NOT the text size (which is only
          modestly smaller). */}
      {thread.showQuotedPost && c.quotedPost && (
        <div style={{ marginTop: tokens.spacing.quoteTopMargin }}>
          <PostCard
            state={state}
            post={c.quotedPost}
            nested
            depth={depth + 1}
          />
        </div>
      )}

      {/* Link card (unfurl) — parent only */}
      {c.card && !nested && (
        <a
          href={c.card.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "block",
            marginTop: tokens.spacing.mediaTopMargin,
            border: `1px solid ${colors.border}`,
            borderRadius: tokens.card.mediaBorderRadius,
            overflow: "hidden",
            background: colors.quotedBg,
            textDecoration: "none",
            color: "inherit",
          }}
        >
          {c.card.imageUrl && (
            <img
              src={c.card.imageUrl}
              alt={c.card.title}
              crossOrigin="anonymous"
              style={{
                width: "100%",
                maxHeight: 280,
                objectFit: "cover",
                display: "block",
              }}
            />
          )}
          <div style={{ padding: 10 }}>
            {c.card.siteName && (
              <div style={{ color: colors.textMuted, fontSize: 11, marginBottom: 3 }}>
                {c.card.siteName}
              </div>
            )}
            <div style={{ color: colors.text, fontSize: 13, fontWeight: 600, marginBottom: 3 }}>
              {c.card.title}
            </div>
            {c.card.description && (
              <div style={{ color: colors.textMuted, fontSize: 12, lineHeight: 1.4 }}>
                {c.card.description}
              </div>
            )}
          </div>
        </a>
      )}

      {/* ─── FOOTER (parent only) ───
          Engagement icons + counts on left, timestamp + views on right.
          Quoted tweets have no footer. */}
      {!nested && (
        <div
          style={{
            marginTop: tokens.spacing.footerTopMargin,
            paddingTop: tokens.spacing.footerPaddingTop,
            borderTop: `1px solid ${colors.border}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          {/* Left: engagement icons + counts */}
          {/* Only show reply, repost, like — no bookmark (matches authentic X) */}
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <TwitterIcons.Comment
              size={tokens.icons.footerIconSize}
              color={colors.textMuted}
              count={c.metrics.replies}
            />
            <TwitterIcons.Repost
              size={tokens.icons.footerIconSize}
              color={colors.textMuted}
              count={c.metrics.reposts}
            />
            <TwitterIcons.Like
              size={tokens.icons.footerIconSize}
              color={colors.textMuted}
              count={c.metrics.likes}
            />
          </div>

          {/* Right: timestamp + views */}
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            color: colors.time,
            fontSize: tokens.typography.metadataSize,
            fontVariantNumeric: "tabular-nums",
          }}>
            {mainTimeLabel && <span>{mainTimeLabel}</span>}
            {mainTimeLabel && mainDateLabel && <span>·</span>}
            {mainDateLabel && <span>{mainDateLabel}</span>}
            {c.metrics.views !== undefined && (
              <>
                <span>·</span>
                <span style={{ color: colors.text, fontWeight: 700 }}>
                  {formatCount(c.metrics.views)} Views
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
});

/**
 * Thread card — stacks sub-posts vertically when full-thread mode is on.
 */
export function ThreadCard({
  state,
  ref,
}: {
  state: EditorState;
  ref?: React.Ref<HTMLDivElement>;
}) {
  const post = state.post;
  const subPosts = post?.threadPosts ?? [];
  if (subPosts.length === 0) {
    return <PostCard ref={ref} state={state} asExportTarget fillContainer />;
  }
  return (
    <div
      ref={ref}
      data-tweetsnap-card
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 10,
        width: "100%",
        height: "100%",
      }}
    >
      <PostCard state={state} asExportTarget />
      {subPosts.map((p, i) => (
        <PostCard key={p.id || i} state={state} post={p} />
      ))}
    </div>
  );
}

export default memo(PostCard);
