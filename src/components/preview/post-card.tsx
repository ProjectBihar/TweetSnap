"use client";

import { forwardRef, memo } from "react";
import type { EditorState } from "@/models/editor";
import type { PostModel } from "@/models/post";
import { formatTimeLabel, formatDateLabel, formatRelativeTime, formatCount } from "@/lib/sanitize";
import { Avatar } from "./author-row";
import { MetricsRow } from "./metrics-row";
import { MediaBlock } from "./media-block";
import { TweetText } from "./tweet-text";
import { VerifiedBadge, CardLogo } from "./verified-badge";

type CardProps = {
  state: EditorState;
  /** When provided, the card renders from this PostModel (used for thread
   * sub-posts, quoted tweets, and parent posts). When omitted, the card
   * renders from the editor's `content` fields. */
  post?: PostModel | null;
  /** Ref forwarded onto the outer card element so exporters can grab the DOM node. */
  asExportTarget?: boolean;
  /**
   * When true, the card fills its container (used for portrait ratios
   * where the export frame is fixed-size). When false (default), the card
   * sizes to its content — no large gaps, no clipping.
   */
  fillContainer?: boolean;
  /**
   * Nesting depth — 0 for top-level tweet, 1 for quoted, 2 for quoted-of-quoted.
   * Used to scale down the typography slightly per Twitter's actual behavior.
   */
  depth?: number;
  /**
   * When true, this card is rendered as a quoted/embedded tweet inside
   * another card. Affects border, padding, background, and typography scale.
   */
  nested?: boolean;
};

/**
 * Twitter color palette (light + dark) — kept inline to avoid an extra
 * import dance with the recursive renderer.
 */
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
        accent: "#1D9BF0",
        birdBlue: "#1D9BF0",
        quotedBg: "#F7F9F9",
        time: "#536471",
      };
}

/**
 * Resolve the content fields from either a PostModel (passed for thread
 * sub-posts / quoted tweets / parent posts) or from the editor's `content`
 * state (for the main tweet being edited).
 */
function resolveContent(state: EditorState, post: PostModel | null | undefined, depth: number) {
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
    createdAt: "", // For main tweet, time/date come from content.timeLabel/dateLabel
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
 * CRITICAL ARCHITECTURAL RULES:
 *
 * 1. NEVER clip content. There is no `overflow: hidden`, no `max-height`,
 *    no line-clamping. A tweet that's 2000px tall renders as 2000px tall.
 *
 * 2. NEVER truncate text. The TweetText component renders the full string.
 *
 * 3. Recursive: a quoted tweet renders as a PostCard with `nested=true`,
 *    which can itself contain another PostCard (also `nested=true`).
 *    Arbitrary depth is supported.
 *
 * 4. Generic: the same component renders top-level tweets, thread sub-posts,
 *    quoted tweets, and parent tweets — only the `nested` and `depth` props
 *    change behavior (scaling + border).
 *
 * 5. The live preview AND every exporter (PNG/PDF/MP4) MUST render from this
 *    exact component. Never fork a separate markup path for export.
 */
export const PostCard = forwardRef<HTMLDivElement, CardProps>(function PostCard(
  { state, post, asExportTarget = false, fillContainer = false, depth = 0, nested = false },
  ref
) {
  const { appearance, thread } = state;
  const isDark = appearance.theme === "dark";
  const showMinimalist = appearance.style === "minimalist";
  const colors = getColors(appearance.theme);

  const c = resolveContent(state, post, depth);

  // Compute font sizes based on depth (quoted tweets are slightly smaller).
  // depth=0 (main): full textSize; depth=1 (quoted): 0.7x; depth>=2: 0.6x.
  const depthScale = depth === 0 ? 1 : depth === 1 ? 0.7 : 0.6;
  const baseTextSize = Math.max(12, Math.round(appearance.textSize * depthScale));
  const authorNameSize = depth === 0
    ? Math.max(13, appearance.textSize * 0.7)
    : Math.max(12, appearance.textSize * 0.55);
  const handleSize = depth === 0
    ? Math.max(12, appearance.textSize * 0.6)
    : Math.max(11, appearance.textSize * 0.5);

  // Padding for nested cards is smaller.
  const cardPadding = nested ? 12 : appearance.padding;

  // Time/date labels — use post.createdAt if available (ISO), else editor labels.
  const timeLabel = post
    ? formatTimeLabel(c.createdAt)
    : state.content.timeLabel;
  const dateLabel = post
    ? formatDateLabel(c.createdAt)
    : state.content.dateLabel;
  const relativeTime = post && c.createdAt ? formatRelativeTime(c.createdAt) : "";

  // For minimalist, hide the metrics icon row and show inline text.
  // For nested cards, always show metrics in compact form.
  const showFullMetrics = !showMinimalist;
  const showInlineMetrics = showMinimalist || (nested && depth >= 1);

  return (
    <div
      ref={ref}
      data-tweetsnap-card
      style={{
        background: nested ? colors.quotedBg : colors.bg,
        color: colors.text,
        borderRadius: nested ? 16 : appearance.curve,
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
        // CRITICAL: do NOT use overflow: hidden here — it would clip
        // nested content. We want the card to grow vertically.
        position: "relative",
      }}
    >
      {/* Top-right logo (X mark or Twitter bird) — only on the main card,
          not on nested quoted tweets (Twitter's quoted tweets don't have it). */}
      {!nested && (
        <div
          style={{
            position: "absolute",
            top: cardPadding * 0.3,
            right: cardPadding * 0.3,
            width: 36,
            height: 36,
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
            size={22}
          />
        </div>
      )}

      {/* Author row: avatar + name + verified badge + @handle (+ relative time in minimalist) */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12, paddingRight: nested ? 0 : 36 }}>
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
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1, gap: 2 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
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
                size={Math.round(authorNameSize)}
                variant={c.verifiedVariant || "blue"}
              />
            )}
            <span style={{ color: colors.textMuted, fontSize: handleSize }}>
              @{c.username || "username"}
            </span>
            {showMinimalist && relativeTime && (
              <>
                <span style={{ color: colors.textMuted, fontSize: handleSize }}>·</span>
                <span style={{ color: colors.textMuted, fontSize: handleSize }}>{relativeTime}</span>
              </>
            )}
          </div>
          {/* Sub-line: @handle is moved above; show timestamp here when not minimalist. */}
          {!showMinimalist && (timeLabel || dateLabel) && (
            <span style={{ color: colors.textMuted, fontSize: Math.max(11, handleSize * 0.92), fontWeight: 400 }}>
              {timeLabel}{timeLabel && dateLabel ? " · " : ""}{dateLabel}
            </span>
          )}
          {/* For nested quoted tweets, show the date on its own line like Twitter does. */}
          {nested && !showMinimalist && dateLabel && !timeLabel && (
            <span style={{ color: colors.textMuted, fontSize: Math.max(11, handleSize * 0.92) }}>
              {dateLabel}
            </span>
          )}
        </div>
      </div>

      {/* Tweet body — full content, paragraphs preserved, links colored. */}
      {(c.text || "").length > 0 && (
        <div style={{ marginTop: 12, paddingRight: nested ? 0 : 36 }}>
          <TweetText
            text={c.text}
            accentColor={colors.birdBlue}
            textColor={colors.text}
            fontSize={baseTextSize}
          />
        </div>
      )}

      {/* "Replying to @user" indicator — when this tweet is a reply. */}
      {c.inReplyToUsername && !nested && (
        <div style={{ marginTop: 8, color: colors.textMuted, fontSize: Math.max(12, baseTextSize * 0.7) }}>
          Replying to{" "}
          <span style={{ color: colors.birdBlue }}>@{c.inReplyToUsername}</span>
        </div>
      )}

      {/* Media — full grid, aspect ratios preserved. */}
      {c.media.length > 0 && (
        <div style={{ marginTop: 12, paddingRight: nested ? 0 : 0 }}>
          <MediaBlock
            media={c.media}
            theme={appearance.theme}
            scale={nested ? 0.7 : 1}
          />
        </div>
      )}

      {/* Quoted post — RECURSIVE: render a nested PostCard. */}
      {thread.showQuotedPost && c.quotedPost && (
        <div style={{ marginTop: 12, paddingRight: nested ? 0 : 0 }}>
          <PostCard
            state={state}
            post={c.quotedPost}
            nested
            depth={depth + 1}
          />
        </div>
      )}

      {/* Link card (unfurl) — when a tweet shares a link with card preview. */}
      {c.card && !nested && (
        <a
          href={c.card.url}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "block",
            marginTop: 12,
            border: `1px solid ${colors.border}`,
            borderRadius: 16,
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
              style={{
                width: "100%",
                maxHeight: 280,
                objectFit: "cover",
                display: "block",
              }}
            />
          )}
          <div style={{ padding: 12 }}>
            {c.card.siteName && (
              <div style={{ color: colors.textMuted, fontSize: 12, marginBottom: 4 }}>
                {c.card.siteName}
              </div>
            )}
            <div style={{ color: colors.text, fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
              {c.card.title}
            </div>
            {c.card.description && (
              <div style={{ color: colors.textMuted, fontSize: 13, lineHeight: 1.4 }}>
                {c.card.description}
              </div>
            )}
            <div style={{ color: colors.textMuted, fontSize: 12, marginTop: 6 }}>
              {c.card.url}
            </div>
          </div>
        </a>
      )}

      {/* Footer — timestamp + engagement. */}
      {/* In minimalist mode, hide engagement icons; show inline text only. */}
      {/* In nested mode, show compact engagement. */}
      <div
        style={{
          marginTop: nested ? 12 : 16,
          paddingTop: !showMinimalist && !nested ? 12 : 0,
          borderTop: !showMinimalist && !nested ? `1px solid ${colors.border}` : "none",
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        {/* Timestamp + views line — only on the main (non-nested) card. */}
        {!nested && (timeLabel || dateLabel) && !showMinimalist && (
          <div style={{ color: colors.time, fontSize: Math.max(12, baseTextSize * 0.65) }}>
            {timeLabel}{timeLabel && dateLabel ? " · " : ""}{dateLabel}
            {c.metrics.views !== undefined && (
              <>
                <span style={{ margin: "0 4px" }}>·</span>
                <strong style={{ color: colors.text, fontWeight: 700 }}>
                  {formatCount(c.metrics.views)} Views
                </strong>
              </>
            )}
          </div>
        )}

        {/* Engagement row. */}
        {showFullMetrics ? (
          <MetricsRow
            metrics={c.metrics}
            theme={appearance.theme}
            style={appearance.style}
            scale={nested ? 0.85 : 1}
          />
        ) : showInlineMetrics ? (
          <MetricsRow
            metrics={c.metrics}
            theme={appearance.theme}
            style="minimalist"
            scale={nested ? 0.85 : 1}
          />
        ) : null}
      </div>
    </div>
  );
});

/**
 * Thread card — stacks sub-posts vertically when `state.thread.mode === "full-thread"`.
 * Each sub-post is rendered as a PostCard with `post` prop (so it uses the
 * post's raw fields, not the editor's editable fields).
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
        gap: 12,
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
