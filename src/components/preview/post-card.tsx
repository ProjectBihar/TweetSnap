"use client";

import { forwardRef, memo } from "react";
import type { EditorState } from "@/models/editor";
import type { PostModel } from "@/models/post";
import { formatTimeLabel, formatDateLabel, formatRelativeTime, formatCount } from "@/lib/sanitize";
import { Avatar } from "./author-row";
import { MediaBlock } from "./media-block";
import { TweetText } from "./tweet-text";
import { VerifiedBadge, CardLogo } from "./verified-badge";
import { TwitterIcons } from "./twitter-icons";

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
 * Typography and spacing match the reference app (twittersnaps.vercel.app):
 *   - Avatar: 40px (compact, not oversized)
 *   - Display name: 15px bold
 *   - Username: 15px regular, gray, below display name
 *   - Tweet body: 15px, line-height 1.4, tight paragraph spacing
 *   - Quoted tweet: light gray bg (#F7F9F9), 12px padding, 12px radius
 *   - Footer: 13px gray, icons + counts + timestamp + views
 *   - Card padding: 16px (tight, not 24-32px)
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
  const showMinimalist = appearance.style === "minimalist";
  const colors = getColors(appearance.theme);

  const c = resolveContent(state, post);

  // Typography — match the reference's compact, dense feel.
  // Base text size comes from the slider (12-44px), but we scale it to feel
  // like Twitter's actual 15px body text at the default setting.
  // For nested quoted tweets, use 0.9x scale (slightly smaller).
  const depthScale = nested ? 0.9 : 1;
  const baseTextSize = Math.max(12, Math.round(appearance.textSize * depthScale));
  const authorNameSize = Math.max(13, Math.round(baseTextSize * 0.65));
  const handleSize = Math.max(12, Math.round(baseTextSize * 0.6));
  const footerSize = Math.max(11, Math.round(baseTextSize * 0.55));

  // Card padding — tight, matching the reference (16px default).
  // The slider controls this (50-200%), with 100% = 16px.
  const cardPadding = nested ? 12 : Math.round(16 * (appearance.padding / 100));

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
        borderRadius: nested ? 12 : appearance.curve,
        padding: cardPadding,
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
        border: nested ? `1px solid ${colors.border}` : `1px solid ${colors.border}`,
        position: "relative",
      }}
    >
      {/* Logo (top-right) — only on the main (non-nested) card.
          Aligned with the display-name row. */}
      {!nested && (
        <div
          style={{
            position: "absolute",
            top: cardPadding + 8,
            right: cardPadding,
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
            size={18}
          />
        </div>
      )}

      {/* HEADER ROW
          Avatar (left, 40px) + (Display Name + verified badge on top, @username below)
          No timestamp here — timestamp goes in the footer. */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10, paddingRight: nested ? 0 : 32 }}>
        <Avatar
          author={{
            name: c.displayName,
            username: c.username,
            avatarUrl: c.avatarUrl,
            verified: c.verified,
            verifiedVariant: c.verifiedVariant,
          }}
          theme={appearance.theme}
          size={nested ? "compact" : "standard"}
        />
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1, gap: 1 }}>
          {/* Top line: Display name + verified badge (+ inline date for quoted tweets) */}
          <div style={{ display: "flex", alignItems: "center", gap: 3, flexWrap: "wrap" }}>
            <span
              style={{
                fontWeight: 700,
                color: colors.text,
                fontSize: authorNameSize,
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
                size={Math.round(authorNameSize * 0.9)}
                variant={c.verifiedVariant || "blue"}
              />
            )}
            {/* For nested quoted tweets: show @username + date inline on the same row */}
            {nested && (
              <>
                <span style={{ color: colors.textMuted, fontSize: handleSize }}>
                  @{c.username || "username"}
                </span>
                {quotedDateLabel && (
                  <>
                    <span style={{ color: colors.textMuted, fontSize: handleSize }}>·</span>
                    <span style={{ color: colors.textMuted, fontSize: handleSize }}>
                      {quotedDateLabel}
                    </span>
                  </>
                )}
              </>
            )}
            {/* Minimalist relative time (only on main tweet) */}
            {showMinimalist && !nested && c.createdAt && (
              <>
                <span style={{ color: colors.textMuted, fontSize: handleSize }}>·</span>
                <span style={{ color: colors.textMuted, fontSize: handleSize }}>
                  {formatRelativeTime(c.createdAt)}
                </span>
              </>
            )}
          </div>
          {/* Bottom line: @username (only on the main tweet; nested already shows it inline above) */}
          {!nested && (
            <span style={{ color: colors.textMuted, fontSize: handleSize, fontWeight: 400 }}>
              @{c.username || "username"}
            </span>
          )}
        </div>
      </div>

      {/* "Replying to @user" indicator */}
      {c.inReplyToUsername && !nested && (
        <div style={{ marginTop: 6, color: colors.textMuted, fontSize: Math.max(12, baseTextSize * 0.65), paddingLeft: 50 }}>
          Replying to{" "}
          <span style={{ color: colors.birdBlue }}>@{c.inReplyToUsername}</span>
        </div>
      )}

      {/* Tweet body — tight line-height, proper paragraph spacing */}
      {(c.text || "").length > 0 && (
        <div style={{ marginTop: 10, paddingRight: nested ? 0 : 0 }}>
          <TweetText
            text={c.text}
            accentColor={colors.birdBlue}
            textColor={colors.text}
            fontSize={baseTextSize}
          />
        </div>
      )}

      {/* Media (own tweet) — proper grid, no clipping */}
      {c.media.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <MediaBlock
            media={c.media}
            theme={appearance.theme}
            scale={nested ? 0.75 : 1}
          />
        </div>
      )}

      {/* Quoted tweet — RECURSIVE nested PostCard with light gray bg */}
      {thread.showQuotedPost && c.quotedPost && (
        <div style={{ marginTop: 10 }}>
          <PostCard
            state={state}
            post={c.quotedPost}
            nested
            depth={depth + 1}
          />
        </div>
      )}

      {/* Link card (unfurl) */}
      {c.card && !nested && (
        <a
          href={c.card.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "block",
            marginTop: 10,
            border: `1px solid ${colors.border}`,
            borderRadius: 12,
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

      {/* FOOTER (only on the main tweet, not nested)
          Layout per the reference:
            Left side:  💬 4   🔁 19   ❤️ 106     (engagement icons + counts)
            Right side: 11:07 PM · Aug 27, 2026 · 3.6K Views   (timestamp + views)
          Minimalist mode: just inline text counts. */}
      {!nested && (
        <div
          style={{
            marginTop: 12,
            paddingTop: 10,
            borderTop: `1px solid ${colors.border}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          {/* Left: engagement icons + counts */}
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <TwitterIcons.Comment size={16} color={colors.textMuted} count={c.metrics.replies} />
            <TwitterIcons.Repost size={16} color={colors.textMuted} count={c.metrics.reposts} />
            <TwitterIcons.Like size={16} color={colors.textMuted} count={c.metrics.likes} />
            {c.metrics.bookmarks !== undefined && (
              <TwitterIcons.Bookmark size={16} color={colors.textMuted} count={c.metrics.bookmarks} />
            )}
          </div>

          {/* Right: timestamp + views */}
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: 4,
            color: colors.time,
            fontSize: footerSize,
            fontVariantNumeric: "tabular-nums",
          }}>
            {mainTimeLabel && (
              <span>{mainTimeLabel}</span>
            )}
            {mainTimeLabel && mainDateLabel && (
              <span>·</span>
            )}
            {mainDateLabel && (
              <span>{mainDateLabel}</span>
            )}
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

      {/* Minimalist inline metrics — only when minimalist AND not nested */}
      {showMinimalist && !nested && (
        <div style={{
          marginTop: 6,
          color: colors.textMuted,
          fontSize: footerSize,
          display: "flex",
          flexWrap: "wrap",
          gap: "2px 12px",
        }}>
          {c.metrics.replies !== undefined && <span>{c.metrics.replies} replies</span>}
          {c.metrics.reposts !== undefined && <span>{c.metrics.reposts} reposts</span>}
          {c.metrics.likes !== undefined && <span>{c.metrics.likes} likes</span>}
          {c.metrics.views !== undefined && <span>{formatCount(c.metrics.views)} views</span>}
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
