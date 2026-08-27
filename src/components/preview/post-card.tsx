"use client";

import { forwardRef, memo } from "react";
import type { EditorState } from "@/models/editor";
import type { PostModel } from "@/models/post";
import { parseTweetSegments, formatRelativeTime } from "@/lib/sanitize";
import { Avatar } from "./author-row";
import { MetricsRow } from "./metrics-row";
import { MediaBlock } from "./media-block";
import { QuotedPost } from "./quoted-post";

type CardProps = {
  state: EditorState;
  post?: PostModel | null;
  asExportTarget?: boolean;
  /** When true, the card fills its container (used for portrait ratios
   * where the export frame is fixed-size). When false, the card sizes to
   * its content (used for landscape ratios like Compact/Standard/Wide so
   * there are no large gaps). */
  fillContainer?: boolean;
};

function renderTweetText(text: string, accent: string) {
  return parseTweetSegments(text).map((seg, i) => {
    if (seg.kind === "text") return <span key={i}>{seg.value}</span>;
    return (
      <span key={i} style={{ color: accent, fontWeight: 400 }}>
        {seg.value}
      </span>
    );
  });
}

/**
 * The X close button — Twitter's modern "X" mark, sized for visibility.
 * Sized at 22px to match the reference app's prominent placement.
 */
function XCloseButton({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"
        fill={color}
      />
    </svg>
  );
}

/**
 * The classic Twitter bird logo — used when `appearance.logoStyle === "classic"`.
 * Pulled from /public/twitter-bird.svg (the actual Twitter bird icon).
 */
function TwitterBirdLogo({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill={color} aria-hidden>
      <path d="M5.026 15c6.038 0 9.341-5.003 9.341-9.334q.002-.211-.006-.422A6.7 6.7 0 0 0 16 3.542a6.7 6.7 0 0 1-1.889.518 3.3 3.3 0 0 0 1.447-1.817 6.5 6.5 0 0 1-2.087.793A3.286 3.286 0 0 0 7.875 6.03a9.32 9.32 0 0 1-6.767-3.429 3.29 3.29 0 0 0 1.018 4.382A3.3 3.3 0 0 1 .64 6.575v.045a3.29 3.29 0 0 0 2.632 3.218 3.2 3.2 0 0 1-.865.115 3 3 0 0 1-.614-.057 3.28 3.28 0 0 0 3.067 2.277A6.6 6.6 0 0 1 .78 13.58a6 6 0 0 1-.78-.045A9.34 9.34 0 0 0 5.026 15" />
    </svg>
  );
}

/**
 * The canonical PostCard — pure/presentational, mirrors a real X/Twitter post.
 *
 * Layout follows Twitter's web client:
 *   - 48px avatar (left)
 *   - Author row (name + verified badge + @handle · time)
 *   - Tweet text (15-28px, line-height 1.4)
 *   - Media (optional)
 *   - Quoted post (optional)
 *   - Timestamp line (Time · Date · Views)
 *   - Metrics row (replies, reposts, likes, views) with icons
 *
 * Card chrome:
 *   - Pure white background (light) / #15161A (dark)
 *   - Subtle 1px border, soft shadow
 *   - Rounded corners (configurable via appearance.curve)
 *   - X logo top-right (the modern X mark, or classic Twitter bird when
 *     appearance.logoStyle === "classic")
 *
 * CRITICAL: the live preview AND every exporter (PNG/PDF/MP4) MUST render
 * from this exact component. Never fork a separate markup path for export.
 */
export const PostCard = forwardRef<HTMLDivElement, CardProps>(function PostCard(
  { state, post, asExportTarget = false, fillContainer = false },
  ref
) {
  const { content, appearance, thread } = state;
  const isDark = appearance.theme === "dark";
  const showMinimalist = appearance.style === "minimalist";

  // Twitter color palette
  const colors = isDark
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

  // The content fields come from `state.content` (user-edited) when no post is
  // explicitly passed; when a `post` is passed (e.g. thread sub-posts), use
  // the post's raw fields.
  const text = post ? post.text : content.text;
  const displayName = post ? post.author.name : content.displayName;
  const username = post ? post.author.username : content.username;
  const avatarUrl = post ? post.author.avatarUrl : content.avatarUrl;
  const verified = post ? post.author.verified : content.verified;
  const metrics = post
    ? post.metrics
    : {
        replies: content.replies,
        reposts: content.reposts,
        likes: content.likes,
        views: content.views,
      };
  const createdAt = post?.createdAt || "";
  const timeLabel = post ? "" : content.timeLabel;
  const dateLabel = post ? "" : content.dateLabel;
  const media = post?.media ?? [];
  const quotedPost = post?.quotedPost;

  // Base text size — for "standard" style, use the user-set textSize.
  // For minimalist, slightly smaller.
  const baseTextSize = showMinimalist
    ? Math.round(appearance.textSize * 0.85)
    : appearance.textSize;

  // For minimalist style, use relative time ("3w", "2d", "5h") like Twitter's
  // compact timeline view.
  const relativeTime = showMinimalist && createdAt ? formatRelativeTime(createdAt) : "";

  // Logo to display in top-right corner
  const Logo = appearance.logoStyle === "classic" ? TwitterBirdLogo : XCloseButton;
  const logoColor = appearance.logoStyle === "classic" ? colors.birdBlue : colors.textMuted;

  return (
    <div
      ref={ref}
      data-tweetsnap-card
      style={{
        background: colors.bg,
        color: colors.text,
        borderRadius: appearance.curve,
        padding: appearance.padding,
        width: "100%",
        height: fillContainer ? "100%" : "auto",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
        boxShadow: asExportTarget
          ? "0 4px 24px rgba(0,0,0,0.12)"
          : "0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)",
        border: `1px solid ${colors.border}`,
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* X close button (or Twitter bird) — top-right corner, sized for visibility */}
      <div
        style={{
          position: "absolute",
          top: appearance.padding * 0.4,
          right: appearance.padding * 0.4,
          width: 36,
          height: 36,
          borderRadius: 999,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        aria-hidden
      >
        <Logo color={logoColor} size={22} />
      </div>

      {/* Author row: avatar + name + verified badge + handle */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12, paddingRight: 36 }}>
        <Avatar
          author={{ name: displayName, username, avatarUrl, verified }}
          theme={appearance.theme}
          size="standard"
        />
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1, gap: 2 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
            <span
              style={{
                fontWeight: 700,
                color: colors.text,
                fontSize: showMinimalist ? 15 : 17,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                maxWidth: "60%",
              }}
            >
              {displayName || "Display Name"}
            </span>
            {verified && <VerifiedBadge size={showMinimalist ? 16 : 18} />}
            <span style={{ color: colors.textMuted, fontSize: showMinimalist ? 14 : 15 }}>
              @{username || "username"}
            </span>
            {showMinimalist && relativeTime && (
              <>
                <span style={{ color: colors.textMuted, fontSize: 14 }}>·</span>
                <span style={{ color: colors.textMuted, fontSize: 14 }}>{relativeTime}</span>
              </>
            )}
          </div>
          {!showMinimalist && (
            <span style={{ color: colors.textMuted, fontSize: 14, fontWeight: 400 }}>
              {(timeLabel || dateLabel) ? `${timeLabel}${timeLabel && dateLabel ? " · " : ""}${dateLabel}` : ""}
            </span>
          )}
        </div>
      </div>

      {/* Tweet text */}
      <p
        style={{
          margin: 0,
          marginTop: 12,
          color: colors.text,
          fontSize: baseTextSize,
          lineHeight: 1.4,
          fontWeight: 400,
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          letterSpacing: "-0.01em",
        }}
      >
        {renderTweetText(text || "", colors.birdBlue)}
      </p>

      {/* Media */}
      <MediaBlock
        media={media}
        theme={appearance.theme}
        textSize={appearance.textSize}
        showMedia={!showMinimalist}
      />

      {/* Quoted post */}
      <QuotedPost
        post={{ text, author: { name: displayName, username, avatarUrl, verified }, metrics, createdAt: "", quotedPost, media }}
        theme={appearance.theme}
        textSize={appearance.textSize}
        showQuotedPost={thread.showQuotedPost && !showMinimalist && !!quotedPost}
      />

      {/* Footer — timestamp + metrics. In minimalist mode, metrics are hidden. */}
      {!showMinimalist && (
        <div
          style={{
            marginTop: fillContainer ? "auto" : 16,
            paddingTop: 12,
            borderTop: `1px solid ${colors.border}`,
          }}
        >
          {(timeLabel || dateLabel) && (
            <div style={{ color: colors.time, fontSize: 13, marginBottom: 8 }}>
              {timeLabel}{timeLabel && dateLabel ? " · " : ""}{dateLabel}
              {metrics.views !== undefined && (
                <>
                  <span style={{ margin: "0 4px" }}>·</span>
                  <strong style={{ color: colors.text, fontWeight: 700 }}>
                    {formatViewCount(metrics.views)} Views
                  </strong>
                </>
              )}
            </div>
          )}
          <MetricsRow metrics={metrics} theme={appearance.theme} style={appearance.style} />
        </div>
      )}

      {/* In minimalist mode, show inline reply/repost/likes counts (no icons) */}
      {showMinimalist && (
        <div style={{ marginTop: 8, color: colors.textMuted, fontSize: 13 }}>
          {metrics.replies !== undefined && <span>{metrics.replies} replies</span>}
          {metrics.replies !== undefined && metrics.reposts !== undefined && <span> · </span>}
          {metrics.reposts !== undefined && <span>{metrics.reposts} reposts</span>}
          {metrics.reposts !== undefined && metrics.likes !== undefined && <span> · </span>}
          {metrics.likes !== undefined && <span>{metrics.likes} likes</span>}
        </div>
      )}
    </div>
  );
});

function formatViewCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) {
    const v = n / 1000;
    return (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + "K";
  }
  const v = n / 1_000_000;
  return (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + "M";
}

/**
 * Verified badge — supports blue (standard + Premium X), gold (business),
 * gray (government). Default is blue, mirroring Twitter's individual
 * verified account.
 */
export function VerifiedBadge({
  size = 18,
  variant = "blue",
}: {
  size?: number;
  variant?: "blue" | "gold" | "gray";
}) {
  const fillColor =
    variant === "gold"
      ? "#E7CE7D"
      : variant === "gray"
        ? "#8B98A5"
        : "#1D9BF0";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 22 22"
      aria-label="Verified account"
      role="img"
      style={{ display: "inline-block", verticalAlign: "middle", flexShrink: 0 }}
    >
      <g>
        <path
          d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.13-.634-.437-1.218-.882-1.687-.47-.445-1.053-.752-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.21 11 1.21c-.646 0-1.28.196-1.821.55-.54.354-.972.852-1.245 1.44-.607-.223-1.264-.27-1.897-.14-.634.13-1.218.437-1.687.882-.445.47-.752 1.053-.882 1.687-.13.633-.083 1.29.14 1.897-.587.274-1.086.705-1.44 1.246-.354.54-.55 1.17-.55 1.817 0 .646.196 1.28.55 1.82.354.54.853.97 1.44 1.245-.223.607-.27 1.264-.14 1.898.13.634.437 1.218.882 1.687.47.444 1.053.752 1.687.882.633.13 1.29.083 1.897-.14.274.587.705 1.086 1.246 1.44.54.354 1.17.55 1.816.55.647 0 1.28-.196 1.821-.55.54-.354.97-.853 1.245-1.44.607.223 1.264.27 1.897.14.634-.13 1.218-.437 1.687-.882.444-.47.752-1.053.882-1.687.13-.633.083-1.29-.14-1.897.587-.274 1.086-.705 1.44-1.246.354-.54.55-1.17.55-1.816z"
          fill={fillColor}
        />
        <path
          d="M9.484 14.62l-2.41-2.41 1.06-1.06 1.35 1.35 3.54-3.54 1.06 1.06-4.6 4.6z"
          fill="#FFF"
        />
      </g>
    </svg>
  );
}

/**
 * Thread card — stacks sub-posts vertically when `state.thread.mode === "full-thread"`.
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
      style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%", height: "100%" }}
    >
      <PostCard state={state} asExportTarget />
      {subPosts.map((p, i) => (
        <PostCard key={p.id || i} state={state} post={p} />
      ))}
    </div>
  );
}

export default memo(PostCard);
