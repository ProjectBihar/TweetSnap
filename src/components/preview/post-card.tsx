"use client";

import { forwardRef, memo } from "react";
import { Twitter } from "lucide-react";
import type { EditorState } from "@/models/editor";
import type { PostModel } from "@/models/post";
import { THEME_TOKENS } from "@/config/themes";
import { parseTweetSegments } from "@/lib/sanitize";
import { Avatar, VerifiedBadge } from "./author-row";
import { MetricsRow } from "./metrics-row";
import { MediaBlock } from "./media-block";
import { QuotedPost } from "./quoted-post";

type CardProps = {
  state: EditorState;
  /** When provided, the card renders from this PostModel (used for thread sub-posts). */
  post?: PostModel | null;
  /** Ref forwarded onto the outer card element so exporters can grab the DOM node. */
  asExportTarget?: boolean;
};

function renderTweetText(text: string, accent: string) {
  return parseTweetSegments(text).map((seg, i) => {
    if (seg.kind === "text") return <span key={i}>{seg.value}</span>;
    return (
      <span key={i} style={{ color: accent, fontWeight: 500 }}>
        {seg.value}
      </span>
    );
  });
}

/**
 * The canonical PostCard. Pure/presentational — no fetching, no side effects.
 *
 * CRITICAL: the live preview AND every exporter (PNG/PDF/MP4) MUST render
 * from this exact component. Never fork a separate markup path for export —
 * that's how preview/export mismatches happen.
 */
export const PostCard = forwardRef<HTMLDivElement, CardProps>(function PostCard(
  { state, post, asExportTarget = false },
  ref
) {
  const { content, appearance, thread } = state;
  const tokens = THEME_TOKENS[appearance.theme];
  const showMinimalist = appearance.style === "minimalist";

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
  const timeLabel = post ? "" : content.timeLabel;
  const dateLabel = post ? "" : content.dateLabel;
  const media = post?.media ?? [];
  const quotedPost = post?.quotedPost;

  return (
    <div
      ref={ref}
      data-tweetsnap-card
      style={{
        background: tokens.cardBg,
        color: tokens.text,
        borderRadius: appearance.curve,
        padding: appearance.padding,
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        gap: 0,
        boxShadow: asExportTarget
          ? "0 4px 30px rgba(0,0,0,0.10)"
          : "0 4px 24px rgba(0,0,0,0.06)",
        border: `1px solid ${tokens.cardBorder}`,
        fontFamily: "var(--font-geist-sans), system-ui, -apple-system, sans-serif",
        overflow: "hidden",
      }}
    >
      {/* Header: logo mark */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: appearance.padding * 0.4,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {appearance.logoStyle === "current" ? (
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 999,
                background: "#0F1419",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-label="X logo">
                <path d="M3 3L21 21M21 3L3 21" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
              </svg>
            </div>
          ) : (
            <div style={{ width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Twitter size={28} style={{ color: "#1DA1F2" }} fill="#1DA1F2" />
            </div>
          )}
          {showMinimalist && (
            <span style={{ fontWeight: 700, color: tokens.text, fontSize: 14, letterSpacing: "-0.01em" }}>
              Tweet
            </span>
          )}
        </div>
      </div>

      {/* Author row */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Avatar
          author={{ name: displayName, username, avatarUrl, verified }}
          theme={appearance.theme}
          size={showMinimalist ? "compact" : "standard"}
        />
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span
              style={{
                fontWeight: 700,
                color: tokens.text,
                fontSize: showMinimalist ? 16 : 18,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                maxWidth: "100%",
              }}
            >
              {displayName || "Display Name"}
            </span>
            {verified && <VerifiedBadge theme={appearance.theme} size={18} />}
          </div>
          <span style={{ color: tokens.textMuted, fontSize: showMinimalist ? 13 : 15 }}>
            @{username || "username"}
          </span>
        </div>
      </div>

      {/* Tweet text */}
      <p
        style={{
          margin: 0,
          marginTop: appearance.padding * 0.5,
          color: tokens.text,
          fontSize: appearance.textSize,
          lineHeight: 1.4,
          fontWeight: 400,
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          letterSpacing: "-0.01em",
        }}
      >
        {renderTweetText(text || "", tokens.accent)}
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

      {/* Timestamp + metrics */}
      <div
        style={{
          marginTop: "auto",
          paddingTop: appearance.padding * 0.4,
        }}
      >
        {(timeLabel || dateLabel) && (
          <div style={{ color: tokens.textMuted, fontSize: 13, marginBottom: 6 }}>
            {timeLabel}{timeLabel && dateLabel ? " · " : ""}{dateLabel}
          </div>
        )}
        <MetricsRow
          metrics={metrics}
          theme={appearance.theme}
          style={appearance.style}
        />
      </div>
    </div>
  );
});

/**
 * Renders the full thread: the main post + each thread sub-post stacked
 * vertically. Used when `state.thread.mode === "full-thread"`.
 */
export function ThreadCard({
  state,
  ref,
}: { state: EditorState; ref?: React.Ref<HTMLDivElement> }) {
  const post = state.post;
  const subPosts = post?.threadPosts ?? [];
  if (subPosts.length === 0) {
    return <PostCard ref={ref} state={state} asExportTarget />;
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
