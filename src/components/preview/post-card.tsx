"use client";

import { forwardRef, memo, type ReactElement, type Ref } from "react";
import type { EditorState } from "@/models/editor";
import type { PostModel } from "@/models/post";
import { formatTimeLabel, formatDateLabel, formatCount, formatRelativeTime } from "@/lib/sanitize";
import { Avatar } from "./author-row";
import { LinkCard } from "./link-card";
import { MediaBlock } from "./media-block";
import { PollBlock } from "./poll-block";
import { TweetText } from "./tweet-text";
import { VerifiedBadge, CardLogo, brandingLogoColor } from "./verified-badge";
import { TwitterIcons } from "./twitter-icons";
import { getTokens, scaleTokens, CHIRP_FONT_STACK } from "@/config/tweet-tokens";
import { resolveRenderPost, selectThreadPosts, truncateQuotedText } from "@/lib/editor-view";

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
  /** Treat the outer post as part of a fixed-ratio canvas.
   *  Removes the floating-card edge while leaving nested quoted posts intact. */
  integratedCanvas?: boolean;
  /** When true, this card is rendered as a non-focal member of a ThreadStack.
   *  Suppresses the platform branding logo (only the focal card gets it).
   *  Used by ThreadStack for ancestor and descendant cards. */
  asThreadMember?: boolean;
  /** Apply the manual editor fields to this card. Defaults to true only when no post prop is supplied. */
  editableFocal?: boolean;
};

function getColors(theme: "light" | "dark") {
  return theme === "dark"
    ? { bg: "#15161A", text: "#F5F5F5", textMuted: "#71767B", border: "#2F3336", nestedBorder: "#3E4145", accent: "#1D9BF0", birdBlue: "#1D9BF0", quotedBg: "#1A1B20", time: "#71767B" }
    : { bg: "#FFFFFF", text: "#0F1419", textMuted: "#536471", border: "#EFF3F4", nestedBorder: "#CFD9DE", accent: "#0F1419", birdBlue: "#1D9BF0", quotedBg: "#F7F9F9", time: "#536471" };
}

function PostCardComponent(
  { state, post, asExportTarget = false, depth = 0, nested = false, cardWidth = 550, fillHeight = false, integratedCanvas = false, asThreadMember = false, editableFocal }: CardProps,
  ref: Ref<HTMLDivElement>,
): ReactElement {
  const { appearance, thread } = state;
  const colors = getColors(appearance.theme);
  const variant = nested ? "quoted" : "parent";
  const baseTokens = getTokens(variant);
  const textSizeMultiplier = appearance.textSize / 15;
  const paddingMultiplier = appearance.padding / 100;
  const tokens = scaleTokens(baseTokens, textSizeMultiplier, paddingMultiplier);
  const isEditableFocal = editableFocal ?? !post;
  const c = resolveRenderPost(state, post, isEditableFocal);
  const isCompactQuote = nested && (thread.quotedPostDisplay ?? "full") === "compact";
  const displayText = isCompactQuote ? truncateQuotedText(c.text) : c.text;
  const mainTimeLabel = isEditableFocal ? state.content.timeLabel : formatTimeLabel(c.createdAt);
  const mainDateLabel = isEditableFocal ? state.content.dateLabel : formatDateLabel(c.createdAt);
  const quotedDateLabel =
    c.customDateLabel !== undefined
      ? c.customDateLabel
      : c.createdAt
        ? formatDateLabel(c.createdAt)
        : "";

  return (
    <div
      ref={ref}
      data-tweetsnap-quoted-mode={nested ? (isCompactQuote ? "compact" : "full") : undefined}
      style={{
        background: nested ? colors.quotedBg : colors.bg,
        color: colors.text,
        borderRadius: nested ? tokens.card.nestedBorderRadius : integratedCanvas ? 0 : appearance.curve,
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
        boxShadow: (fillHeight || integratedCanvas) && !nested
          ? "none"
          : nested ? "none" : asExportTarget ? "0 4px 24px rgba(0,0,0,0.12)" : "0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)",
        border: (fillHeight || integratedCanvas) && !nested ? "none" : `1px solid ${nested ? colors.nestedBorder : colors.border}`,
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
            color={brandingLogoColor(appearance.theme)}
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
      {isCompactQuote ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            minWidth: 0,
          }}
        >
          <Avatar
            author={{
              name: c.displayName,
              username: c.username,
              avatarUrl: c.avatarUrl,
              verified: c.verified,
              verifiedVariant: c.verifiedVariant,
            }}
            theme={appearance.theme}
            customSize={Math.max(18, Math.round(tokens.avatar.size * 0.72))}
          />
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 3,
              minWidth: 0,
              flex: 1,
              whiteSpace: "nowrap",
              overflow: "hidden",
            }}
          >
            <span
              style={{
                fontWeight: tokens.typography.displayNameWeight,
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
                size={tokens.icons.verifiedBadgeSize}
                variant={c.verifiedVariant || "blue"}
              />
            )}
            <span
              style={{
                color: colors.textMuted,
                fontSize: tokens.typography.usernameSize,
                fontWeight: tokens.typography.usernameWeight,
                lineHeight: `${tokens.typography.bodyLineHeight}px`,
                overflow: "hidden",
                textOverflow: "ellipsis",
                flexShrink: 2,
                minWidth: 0,
              }}
            >
              @{c.username || "username"}
            </span>
          </div>
        </div>
      ) : (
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
      )}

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
      {(displayText || "").length > 0 && (
        <div style={{ marginTop: tokens.spacing.bodyTopMargin }}>
          <TweetText
            text={displayText}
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

      {/* Poll */}
      {c.poll && !isCompactQuote && (
        <div style={{ marginTop: tokens.spacing.mediaTopMargin }}>
          <PollBlock poll={c.poll} theme={appearance.theme} borderRadius={tokens.card.mediaBorderRadius} />
        </div>
      )}

      {/* Quoted tweet — recursive (skipped inside compact quote previews) */}
      {!isCompactQuote && thread.showQuotedPost && c.quotedPost && (
        <div style={{ marginTop: tokens.spacing.quoteTopMargin }}>
          <PostCard state={state} post={c.quotedPost} nested depth={depth + 1} />
        </div>
      )}

      {/* Link card (also shown inside non-compact quoted tweets) */}
      {c.card && !isCompactQuote && (
        <div style={{ marginTop: tokens.spacing.mediaTopMargin }}>
          <LinkCard card={c.card} theme={appearance.theme} borderRadius={tokens.card.mediaBorderRadius} />
        </div>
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
}

export const PostCard = forwardRef<HTMLDivElement, CardProps>(PostCardComponent);

/**
 * One post in a conversation thread — X / TwitterSnaps timeline layout:
 * avatar column + connector, single-line header, body/media/metrics in
 * the content column. Not a stack of independent cards.
 */
function ThreadItem({
  state,
  node,
  isFocal,
  isLast,
  tokens,
  colors,
}: {
  state: EditorState;
  node: PostModel;
  isFocal: boolean;
  isLast: boolean;
  tokens: ReturnType<typeof scaleTokens>;
  colors: ReturnType<typeof getColors>;
}): ReactElement {
  const { appearance, thread } = state;
  const avatarSize = tokens.avatar.size;
  const content = resolveRenderPost(state, node, isFocal);
  const { displayName, username, avatarUrl, text, metrics } = content;

  return (
    <div
      data-tweetsnap-thread-item
      style={{
        position: "relative",
        display: "flex",
        alignItems: "flex-start",
        gap: tokens.spacing.authorGap,
        paddingBottom: isLast ? 0 : 16,
      }}
    >
      {!isLast && (
        <div
          data-tweetsnap-thread-connector
          aria-hidden
          style={{
            position: "absolute",
            left: avatarSize / 2 - 1,
            top: avatarSize,
            bottom: 0,
            width: 2,
            background: appearance.theme === "dark" ? "#2F3336" : "#CFD9DE",
            zIndex: 0,
            pointerEvents: "none",
          }}
        />
      )}

      <div style={{ position: "relative", zIndex: 3, flexShrink: 0 }}>
        <Avatar
          author={{
            name: displayName,
            username,
            avatarUrl,
            verified: content.verified,
            verifiedVariant: content.verifiedVariant,
          }}
          theme={appearance.theme}
          customSize={avatarSize}
        />
      </div>

      <div style={{ flex: 1, minWidth: 0, paddingTop: 1 }}>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 4,
            minWidth: 0,
            fontSize: tokens.typography.displayNameSize,
            lineHeight: `${tokens.typography.bodyLineHeight}px`,
            flexWrap: "nowrap",
            paddingRight: appearance.brandingMode !== "none" ? tokens.icons.logoSize + 8 : 0,
          }}
        >
          <span
            style={{
              fontWeight: tokens.typography.displayNameWeight,
              color: colors.text,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              flexShrink: 1,
            }}
          >
            {displayName || "Display Name"}
          </span>
          {content.verified && (
            <span style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", position: "relative", top: 1 }}>
              <VerifiedBadge
                size={tokens.icons.verifiedBadgeSize}
                variant={content.verifiedVariant || "blue"}
              />
            </span>
          )}
          <span
            style={{
              color: colors.textMuted,
              fontWeight: tokens.typography.usernameWeight,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              flexShrink: 1,
            }}
          >
            @{username || "username"}
          </span>
          <span style={{ color: colors.textMuted, flexShrink: 0 }}>·</span>
          <span style={{ color: colors.textMuted, flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
            {content.customTimeLabel !== undefined
              ? content.customTimeLabel
              : formatRelativeTime(node.createdAt) || formatTimeLabel(node.createdAt)}
          </span>
        </div>

        {text ? (
          <div style={{ marginTop: 4 }}>
            <TweetText
              text={text}
              accentColor={colors.birdBlue}
              textColor={colors.text}
              fontSize={tokens.typography.bodySize}
              lineHeight={tokens.typography.bodyLineHeight}
              paragraphSpacing={tokens.typography.paragraphSpacing}
            />
          </div>
        ) : null}

        {content.media.length > 0 && (
          <div style={{ marginTop: tokens.spacing.mediaTopMargin }}>
            <MediaBlock
              media={content.media}
              theme={appearance.theme}
              borderRadius={tokens.card.mediaBorderRadius}
            />
          </div>
        )}

        {content.poll && (
          <div style={{ marginTop: tokens.spacing.mediaTopMargin }}>
            <PollBlock
              poll={content.poll}
              theme={appearance.theme}
              borderRadius={tokens.card.mediaBorderRadius}
            />
          </div>
        )}

        {content.card && (
          <div style={{ marginTop: tokens.spacing.mediaTopMargin }}>
            <LinkCard
              card={content.card}
              theme={appearance.theme}
              borderRadius={tokens.card.mediaBorderRadius}
            />
          </div>
        )}

        {thread.showQuotedPost && content.quotedPost && (
          <div style={{ marginTop: tokens.spacing.quoteTopMargin }}>
            <PostCard state={state} post={content.quotedPost} nested />
          </div>
        )}

        <div
          style={{
            marginTop: 12,
            display: "flex",
            alignItems: "center",
            gap: tokens.spacing.footerGroupGap,
          }}
        >
          <TwitterIcons.Comment
            size={tokens.icons.footerIconSize}
            color={colors.textMuted}
            count={metrics.replies}
            countFontSize={tokens.typography.footerMetricSize}
            countGap={tokens.spacing.iconCountGap}
          />
          <TwitterIcons.Repost
            size={tokens.icons.footerIconSize}
            color={colors.textMuted}
            count={metrics.reposts}
            countFontSize={tokens.typography.footerMetricSize}
            countGap={tokens.spacing.iconCountGap}
          />
          <TwitterIcons.Like
            size={tokens.icons.footerIconSize}
            color={colors.textMuted}
            count={metrics.likes}
            countFontSize={tokens.typography.footerMetricSize}
            countGap={tokens.spacing.iconCountGap}
          />
          {metrics.views !== undefined && (
            <TwitterIcons.Views
              size={tokens.icons.footerIconSize}
              color={colors.textMuted}
              count={metrics.views}
              countFontSize={tokens.typography.footerMetricSize}
              countGap={tokens.spacing.iconCountGap}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * ThreadStack — one conversation card (TwitterSnaps / X timeline), not a
 * pile of independent tweet cards.
 */
export function ThreadStack({
  state,
  ref,
  cardWidth = 550,
  integratedCanvas = false,
}: {
  state: EditorState;
  ref?: Ref<HTMLDivElement>;
  cardWidth?: number;
  integratedCanvas?: boolean;
}) {
  const post = state.post;
  if (!post) return null;

  const renderSet = selectThreadPosts(state);

  if (renderSet.length === 1) {
    return <PostCard ref={ref} state={state} asExportTarget cardWidth={cardWidth} integratedCanvas={integratedCanvas} />;
  }

  const colors = getColors(state.appearance.theme);
  const baseTokens = getTokens("parent");
  const tokens = scaleTokens(
    baseTokens,
    state.appearance.textSize / 15,
    state.appearance.padding / 100
  );

  return (
    <div
      ref={ref}
      style={{
        display: "flex",
        flexDirection: "column",
        width: cardWidth,
        height: "auto",
        background: colors.bg,
        color: colors.text,
        borderRadius: integratedCanvas ? 0 : state.appearance.curve,
        overflow: "hidden",
        border: integratedCanvas ? "none" : `1px solid ${colors.border}`,
        boxShadow: integratedCanvas ? "none" : "0 4px 24px rgba(0,0,0,0.12)",
        position: "relative",
        paddingLeft: tokens.spacing.cardPaddingX,
        paddingRight: tokens.spacing.cardPaddingX,
        paddingTop: tokens.spacing.cardPaddingY,
        paddingBottom: tokens.spacing.cardPaddingY,
        boxSizing: "border-box",
        fontFamily: CHIRP_FONT_STACK,
      }}
    >
      {state.appearance.brandingMode !== "none" && (
        <div
          style={{
            position: "absolute",
            top: tokens.spacing.cardPaddingY,
            right: tokens.spacing.cardPaddingX,
            zIndex: 4,
          }}
          aria-hidden
        >
          <CardLogo
            brandingMode={state.appearance.brandingMode}
            color={brandingLogoColor(state.appearance.theme)}
            birdColor={colors.birdBlue}
          />
        </div>
      )}
      {renderSet.map((node, i) => (
        <ThreadItem
          key={node.id || `node-${i}`}
          state={state}
          node={node}
          isFocal={node.id === post.id || (!post.id && i === renderSet.length - 1)}
          isLast={i === renderSet.length - 1}
          tokens={tokens}
          colors={colors}
        />
      ))}
    </div>
  );
}

// Backwards compat: ThreadCard is now an alias for ThreadStack.
// Existing imports of ThreadCard continue to work.
export const ThreadCard = ThreadStack;

export default memo(PostCard);
