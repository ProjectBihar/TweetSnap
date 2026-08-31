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
  /** When true, this card is rendered as a non-focal member of a ThreadStack.
   *  Suppresses the platform branding logo (only the focal card gets it).
   *  Used by ThreadStack for ancestor and descendant cards. */
  asThreadMember?: boolean;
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
  { state, post, asExportTarget = false, depth = 0, nested = false, cardWidth = 550, fillHeight = false, asThreadMember = false },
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
          Rendered for the FOCAL tweet only (not quoted, not thread members).
          When BrandingMode.NONE, renders nothing at all. */}
      {!nested && !asThreadMember && appearance.brandingMode !== "none" && (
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

      {/* MEDIA — own media only.
          In ThreadStack mode, each card renders its own media independently
          (no parent media merge — ancestor cards are separate stack members
          with their own MediaBlock). */}
      {(() => {
        if (c.media.length === 0) return null;
        return (
          <div style={{ marginTop: tokens.spacing.mediaTopMargin }}>
            <MediaBlock media={c.media} theme={appearance.theme} borderRadius={tokens.card.mediaBorderRadius} />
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

/**
 * ThreadStack — renders a vertical stack of tweet cards connected by a
 * continuous vertical line (matching X.com's thread UI).
 *
 * Three render modes (determined by `state.thread.mode` + `showParentPost`):
 *
 *   1. "this-post" + showParentPost=false → just focal (1 card)
 *   2. "this-post" + showParentPost=true  → focal + up to 3 ancestors (context mode)
 *   3. "full-thread"                      → entire thread: ancestors + focal + descendants
 *
 * Layout:
 *   - Container: cardWidth wide, auto height, white/dark bg, single border + radius.
 *   - Each card: full PostCard with footer (per-tweet metrics).
 *   - Focal card (last in this-post/context mode, middle in full-thread):
 *     gets the platform branding logo. Ancestors/descendants don't.
 *   - Vertical connector line: absolute-positioned div spanning full stack
 *     height, in the avatar column (left: avatarSize/2). Color: border gray.
 *
 * The line is rendered as a SINGLE continuous div per card, but each div
 * extends from the top of its card to the bottom — so visually they
 * concatenate into one unbroken line spanning the entire stack.
 */
export function ThreadStack({
  state,
  ref,
  cardWidth = 550,
}: {
  state: EditorState;
  ref?: React.Ref<HTMLDivElement>;
  cardWidth?: number;
}) {
  const post = state.post;
  if (!post) return null;

  const ancestors = post.parentChain ?? [];
  const descendants = post.threadPosts ?? [];

  // Determine render set based on mode + Reply Focus toggle.
  let renderSet: PostModel[];
  if (state.thread.mode === "full-thread") {
    // Full thread: ancestors + focal + descendants.
    renderSet = [...ancestors, post, ...descendants];
  } else if (state.thread.showParentPost && ancestors.length > 0) {
    // Context mode: focal + last 3 ancestors (or fewer).
    const contextDepth = 3;
    const contextAncestors = ancestors.slice(Math.max(0, ancestors.length - contextDepth));
    renderSet = [...contextAncestors, post];
  } else {
    // This-tweet mode: just focal.
    renderSet = [post];
  }

  // If only 1 card, render a plain PostCard (no stack wrapper).
  if (renderSet.length === 1) {
    return <PostCard ref={ref} state={state} asExportTarget cardWidth={cardWidth} />;
  }

  const theme = state.appearance.theme;
  const isDark = theme === "dark";
  const stackBg = isDark ? "#15161A" : "#FFFFFF";
  const stackBorder = isDark ? "#2F3336" : "#EFF3F4";
  const connectorColor = isDark ? "#2F3336" : "#CFD9DE";

  // Compute scaled tokens (same logic as PostCard uses internally) so the
  // connector line position stays aligned with the avatar at all slider
  // settings. Without this, the line would drift away from the avatar when
  // the user changes Text Size or Padding.
  const baseTokens = getTokens("parent");
  const textSizeMultiplier = state.appearance.textSize / 15;
  const paddingMultiplier = state.appearance.padding / 100;
  const tokens = scaleTokens(baseTokens, textSizeMultiplier, paddingMultiplier);
  const AVATAR_SIZE = tokens.avatar.size;
  const CARD_PAD_X = tokens.spacing.cardPaddingX;
  const CARD_PAD_Y = tokens.spacing.cardPaddingY;
  // Connector line center is at the avatar's center (so the line passes
  // through the middle of every avatar). The -1 offsets for the 2px line
  // width so the line is centered on the avatar center.
  const connectorLeft = CARD_PAD_X + AVATAR_SIZE / 2 - 1;
  // Avatar's vertical center measured from the top of the card.
  // = cardPaddingY + avatarRadius.
  const avatarCenterY = CARD_PAD_Y + AVATAR_SIZE / 2;

  return (
    <div
      ref={ref}
      style={{
        display: "flex",
        flexDirection: "column",
        width: cardWidth,
        height: "auto",
        background: stackBg,
        borderRadius: state.appearance.curve,
        overflow: "hidden",
        border: `1px solid ${stackBorder}`,
        position: "relative",
      }}
    >
      {renderSet.map((node, i) => {
        const isActuallyFocal = node.id === post.id || (!post.id && i === renderSet.length - 1);
        const isFirst = i === 0;
        const isLast = i === renderSet.length - 1;

        // Connector line geometry:
        //   - First card: line starts at avatar center (top: avatarCenterY),
        //     extends to bottom of card.
        //   - Last card: line starts at top of card, extends to avatar center
        //     (bottom: cardHeight - avatarCenterY).
        //   - Middle cards: line spans full height (top: 0, bottom: 0).
        //
        // This produces a single continuous line from the first avatar's
        // center to the last avatar's center, passing through all middle
        // avatars. Matches X.com's thread UI.
        const lineTop = isFirst ? avatarCenterY : 0;
        const lineBottom = isLast ? `calc(100% - ${avatarCenterY}px)` : 0;

        return (
          <div
            key={node.id || `node-${i}`}
            style={{
              position: "relative",
              // Border between cards (except before the first).
              borderTop: i === 0 ? "none" : `1px solid ${stackBorder}`,
            }}
          >
            {/* Vertical connector line — runs through the avatar column.
                Rendered ON TOP of the PostCard (zIndex 2 > PostCard's 1)
                so it's visible over the card's white background.
                The avatar inside the PostCard has its own stacking context
                (position: relative) and a solid background, so it renders
                ABOVE the line where they overlap — matching X.com's behavior
                where the line is hidden behind the avatar. */}
            <div
              aria-hidden
              style={{
                position: "absolute",
                left: connectorLeft,
                top: lineTop,
                bottom: lineBottom,
                width: 2,
                background: connectorColor,
                zIndex: 2,
                pointerEvents: "none",
              }}
            />

            {/* The tweet card itself.
                - Focal: full PostCard with branding logo (asThreadMember=false).
                - Ancestors/descendants: PostCard with asThreadMember=true
                  (no branding logo). */}
            <div style={{ position: "relative", zIndex: 1 }}>
              <PostCard
                state={state}
                post={node}
                asExportTarget
                asThreadMember={!isActuallyFocal}
                cardWidth={cardWidth}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Backwards compat: ThreadCard is now an alias for ThreadStack.
// Existing imports of ThreadCard continue to work.
export const ThreadCard = ThreadStack;

export default memo(PostCard);
