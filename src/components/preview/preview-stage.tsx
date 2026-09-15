"use client";

import { forwardRef, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Maximize2, Minimize2, ZoomIn, ZoomOut } from "lucide-react";
import type { EditorState, OutputRatioId } from "@/models/editor";
import { getRatioComposition, resolveRatio } from "@/config/ratios";
import { THEME_TOKENS } from "@/config/themes";
import { PostCard, ThreadStack } from "./post-card";
import { MinimalistPostCard, MinimalistThreadStack } from "./minimalist-post-card";
import { AnimatedDotGrid } from "./animated-dot-grid";
import { computeBestFit } from "@/lib/rendering/best-fit";
import { useEditorStore } from "@/store/editor-store";

type Props = {
  state: EditorState;
};

/**
 * The preview stage. Renders the PostCard centered on a warm off-white canvas
 * with subtle dot grid background.
 *
 * FIT-TO-SCREEN BEHAVIOR:
 *   - The card is rendered at its natural size (full ratio width × natural height).
 *   - A ResizeObserver measures the card's actual rendered height.
 *   - The stage computes a scale that fits the card WITHIN the visible stage
 *     area (both width and height constraints).
 *   - Default zoom = 1 (i.e. "fit-to-screen"). User can override via the
 *     zoom controls (— 100% +) which multiply the fit-scale by their zoom factor.
 *   - The stage NEVER causes the page to scroll — the stage itself has
 *     `overflow: hidden`, and the card is always scaled to fit.
 *
 * For landscape ratios (Compact/Standard/Wide): card sizes to content (height: auto).
 * For portrait ratios (9:16/1:1/4:5): card fills the fixed-ratio frame.
 */
export const PreviewStage = forwardRef<HTMLDivElement, Props>(function PreviewStage(
  { state },
  _ref
) {
  const fetchStatus = useEditorStore((s) => s.fetchStatus);
  const stageRef = useRef<HTMLDivElement>(null);
  const cardContentRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const [cardSize, setCardSize] = useState({ w: 0, h: 0 });
  const [userZoom, setUserZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Observe stage size.
  useEffect(() => {
    if (!stageRef.current) return;
    const el = stageRef.current;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        setStageSize({ w: e.contentRect.width, h: e.contentRect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Observe card's natural rendered size (before scaling).
  useEffect(() => {
    if (!cardContentRef.current) return;
    const el = cardContentRef.current;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        // Get the actual content size (the unscaled card).
        setCardSize({ w: el.offsetWidth, h: el.offsetHeight });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compute best fit when ratio is "best-fit".
  const bestFit = useMemo(() => {
    if (state.output.ratio !== "best-fit") return null;
    return computeBestFit(state, stageSize.w || 1200, stageSize.h || 1200);
  }, [state, stageSize.w, stageSize.h]);

  const ratioId: OutputRatioId = bestFit?.ratioId ?? state.output.ratio;
  const ratio = resolveRatio(ratioId);
  const composition = getRatioComposition(ratioId);

  // Landscape ratios use a conventional floating card. Fixed ratios use the
  // full frame as the card surface, with the content inset for composition.
  const isFixedHeight = ratio.fixedHeight;
  const cardW = composition.canvasWidth;
  const contentW = composition.contentWidth;

  // For landscape: card height = auto (measured from DOM).
  // For portrait: card height = ratio.cardHeight (fixed).
  const cardNaturalH = cardSize.h || 400;
  const cardH = isFixedHeight
    ? (ratio.cardHeight || cardNaturalH)
    : cardNaturalH;

  // For portrait (fixedHeight): if content is taller than the fixed height,
  // scale the card down to fit (no clipping).
  const availableContentHeight = Math.max(
    1,
    cardH - composition.paddingY * 2,
  );
  const cardScale = isFixedHeight
    ? Math.min(1, availableContentHeight / cardNaturalH)
    : 1;

  // Determine if we should render ThreadStack (thread mode or context mode with ancestors).
  // ThreadStack handles: this-tweet mode, context mode (this-tweet + show parent),
  // and full-thread mode.
  const hasAncestors = (state.post?.parentChain?.length ?? 0) > 0;
  const hasDescendants = (state.post?.threadPosts?.length ?? 0) > 0;
  const showThread = state.thread.mode === "full-thread"
    || (state.thread.mode === "this-post" && state.thread.showParentPost && hasAncestors);
  const isMinimalist = state.appearance.style === "minimalist";

  // ── Dual-mode canvas ────────────────────────────────────────────────────
  // When the render set has <= 4 tweets: fit-to-screen (scale card to fit
  //   the stage; overflow: hidden on stage).
  // When > 4 tweets (long thread in full-thread mode): scrollable viewport
  //   (card at natural scale, stage scrolls vertically).
  //
  // Count render-set size to decide. We compute it from the same data
  // ThreadStack uses internally.
  const focalAncestorCount = state.post?.parentChain?.length ?? 0;
  const focalDescendantCount = state.post?.threadPosts?.length ?? 0;
  const renderSetSize = showThread
    ? (state.thread.mode === "full-thread"
        ? focalAncestorCount + 1 + focalDescendantCount
        : state.thread.showParentPost
          ? Math.min(focalAncestorCount, 3) + 1
          : 1)
    : 1;
  // Scroll mode kicks in when the thread is too long to fit readable text.
  // Threshold: > 4 tweets in the render set.
  const useScrollViewport = showThread && renderSetSize > 4;

  // Fit-to-screen: scale the card to fit within the stage.
  // For scroll mode: fit the WIDTH (never above 1x) so phones aren't clipped;
  // the stage scrolls vertically for the rest. Desktop wide columns resolve to 1.
  const stagePadding = 48;
  const zoomBarHeight = 56;
  const availW = Math.max(stageSize.w - stagePadding * 2, 0);
  const availH = Math.max(stageSize.h - stagePadding * 2 - zoomBarHeight, 0);
  const fitScale = useScrollViewport
    ? Math.min(availW / cardW, 1)  // fit width; user can zoom in/out
    : Math.min(
        availW / cardW,
        availH / cardH,
        1.5
      );
  const finalScale = (fitScale || 0.0001) * userZoom;

  // Stage background is ALWAYS light — the card theme only affects the
  // tweet card itself, not the surrounding canvas/stage.
  const lightTokens = THEME_TOKENS.light;
  const stageBg = lightTokens.bg;
  const canvasBg = THEME_TOKENS[state.appearance.theme].cardBg;

  const toggleFullscreen = () => {
    if (!stageRef.current) return;
    if (!document.fullscreenElement) {
      void stageRef.current.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      void document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  return (
    <div
      ref={stageRef}
      data-tweetsnap-stage
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        background: stageBg,
        // Dual-mode: fit-to-screen (overflow hidden) OR scrollable viewport.
        // For long threads (>4 tweets), allow vertical scroll so each tweet
        // card renders at its natural readable density.
        overflow: useScrollViewport ? "auto" : "hidden",
        // In scroll mode, don't center vertically — content starts at the top.
        // In fit mode, center the card.
        display: "flex",
        alignItems: useScrollViewport ? "flex-start" : "center",
        justifyContent: "center",
        // Scrollbar styling — match the warm off-white theme.
        scrollbarWidth: "thin",
        scrollbarColor: `${lightTokens?.cardBorder ?? "#C4BCB0"} transparent`,
      }}
    >
      {/* Animated dot grid background — canvas-based, dots drift synchronously */}
      <AnimatedDotGrid color="#C4BCB0" />

      {/* Card — scaled to fit the stage. Export uses [data-tweetsnap-card]
          on the inner node so capture is not cropped by this CSS scale. */}
      <div
        style={{
          width: cardW,
          height: isFixedHeight ? cardH : "auto",
          // The stage is display:flex — without this the wrapper flex-item
          // SHRINKS below its explicit width on narrow screens (550 -> 390px
          // on a phone), and its overflow:hidden then clips the right side of
          // the thread. That squeeze also corrupted PNG/PDF export measuring.
          flexShrink: 0,
          transform: `scale(${finalScale || 0.0001})`,
          transformOrigin: useScrollViewport ? "top center" : "center center",
          position: useScrollViewport ? "relative" : "absolute",
          top: useScrollViewport ? "auto" : "50%",
          left: useScrollViewport ? "auto" : "50%",
          marginTop: useScrollViewport ? (stagePadding) : -(cardH / 2),
          marginBottom: useScrollViewport ? (stagePadding + zoomBarHeight) : 0,
          marginLeft: useScrollViewport ? "auto" : -(cardW / 2),
          marginRight: useScrollViewport ? "auto" : 0,
          background: isFixedHeight ? canvasBg : "transparent",
          overflow: "hidden",
          // Apply corner curve to the canvas wrapper (not just the inner card).
          // Portrait: no radius (card fills canvas). Landscape: use appearance.curve.
          borderRadius: isFixedHeight ? 0 : state.appearance.curve,
        }}
      >
        {/* Export target — NOT the fit-to-screen wrapper. html-to-image uses
            getBoundingClientRect, which includes ancestor CSS scale and crops. */}
        <div
          data-tweetsnap-card
          data-tweetsnap-ratio={ratioId}
          style={{
            position: "relative",
            width: cardW,
            height: isFixedHeight ? cardH : "auto",
            minHeight: isFixedHeight ? cardH : undefined,
            background: isFixedHeight ? canvasBg : "transparent",
            overflow: isFixedHeight ? "hidden" : "visible",
            borderRadius: isFixedHeight ? 0 : state.appearance.curve,
            boxSizing: "border-box",
          }}
        >
          <div
            ref={cardContentRef}
            data-tweetsnap-card-content
            style={{
              width: contentW,
              position: isFixedHeight ? "absolute" : "relative",
              left: isFixedHeight ? "50%" : 0,
              top: isFixedHeight ? "50%" : 0,
              transform: isFixedHeight
                ? `translate(-50%, -50%) scale(${cardScale})`
                : "none",
              transformOrigin: "center center",
            }}
          >
            {fetchStatus === "loading" ? (
              <TweetCardSkeleton width={contentW} radius={isFixedHeight ? 0 : state.appearance.curve} />
            ) : showThread && isMinimalist ? (
              <MinimalistThreadStack state={state} cardWidth={contentW} integratedCanvas={isFixedHeight} />
            ) : showThread ? (
              <ThreadStack state={state} cardWidth={contentW} integratedCanvas={isFixedHeight} />
            ) : isMinimalist ? (
              <MinimalistPostCard
                state={state}
                asExportTarget
                cardWidth={contentW}
                integratedCanvas={isFixedHeight}
              />
            ) : (
              <PostCard state={state} asExportTarget cardWidth={contentW} integratedCanvas={isFixedHeight} />
            )}
          </div>
        </div>
      </div>

      {/* Top-right: dimensions badge + fullscreen */}
      <div
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          display: "flex",
          gap: 8,
          alignItems: "center",
          zIndex: 10,
        }}
      >
        <div
          style={{
            background: state.appearance.theme === "dark" ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.85)",
            backdropFilter: "blur(8px)",
            border: `1px solid ${lightTokens.cardBorder}`,
            borderRadius: 999,
            padding: "4px 10px",
            fontSize: 12,
            color: lightTokens.textMuted,
            fontVariantNumeric: "tabular-nums",
            fontWeight: 500,
          }}
        >
          {cardW} × {isFixedHeight ? cardH : Math.round(cardNaturalH)}
        </div>
        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          style={{
            width: 32,
            height: 32,
            borderRadius: 999,
            background: state.appearance.theme === "dark" ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.85)",
            border: `1px solid ${lightTokens.cardBorder}`,
            color: lightTokens.text,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>

      {/* Bottom-center: zoom controls */}
      <div
        style={{
          position: "absolute",
          bottom: 16,
          left: "50%",
          transform: "translateX(-50%)",
          background: state.appearance.theme === "dark" ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.85)",
          backdropFilter: "blur(8px)",
          border: `1px solid ${lightTokens.cardBorder}`,
          borderRadius: 999,
          padding: "4px",
          display: "flex",
          alignItems: "center",
          gap: 4,
          zIndex: 10,
        }}
      >
        <button
          type="button"
          onClick={() => setUserZoom((z) => Math.max(0.25, z - 0.1))}
          aria-label="Zoom out"
          style={{
            width: 28,
            height: 28,
            borderRadius: 999,
            border: "none",
            background: "transparent",
            color: lightTokens.textMuted,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <ZoomOut size={14} />
        </button>
        <button
          type="button"
          onClick={() => setUserZoom(1)}
          aria-label="Reset zoom (fit to screen)"
          style={{
            minWidth: 56,
            height: 28,
            padding: "0 8px",
            borderRadius: 999,
            border: "none",
            background: "transparent",
            color: lightTokens.textMuted,
            fontSize: 12,
            fontWeight: 500,
            fontVariantNumeric: "tabular-nums",
            cursor: "pointer",
          }}
        >
          {Math.round(userZoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => setUserZoom((z) => Math.min(2, z + 0.1))}
          aria-label="Zoom in"
          style={{
            width: 28,
            height: 28,
            borderRadius: 999,
            border: "none",
            background: "transparent",
            color: lightTokens.textMuted,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <ZoomIn size={14} />
        </button>
      </div>
    </div>
  );
});

function TweetCardSkeleton({ width, radius }: { width: number; radius: number }) {
  const bone: CSSProperties = {
    background: "#E7E5E0",
    borderRadius: 6,
  };
  return (
    <div
      style={{
        width,
        padding: 16,
        background: "#FFFFFF",
        borderRadius: radius,
        boxSizing: "border-box",
      }}
      aria-busy
      aria-label="Loading post"
    >
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <div className="animate-pulse" style={{ ...bone, width: 40, height: 40, borderRadius: 9999, flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <div className="animate-pulse" style={{ ...bone, width: "42%", height: 12 }} />
          <div className="animate-pulse" style={{ ...bone, width: "28%", height: 10, marginTop: 8 }} />
        </div>
      </div>
      <div className="animate-pulse" style={{ ...bone, width: "100%", height: 12, marginTop: 16 }} />
      <div className="animate-pulse" style={{ ...bone, width: "92%", height: 12, marginTop: 8 }} />
      <div className="animate-pulse" style={{ ...bone, width: "68%", height: 12, marginTop: 8 }} />
      <div className="animate-pulse" style={{ ...bone, width: "100%", height: 148, marginTop: 16, borderRadius: 12 }} />
      <div style={{ display: "flex", gap: 20, marginTop: 16 }}>
        <div className="animate-pulse" style={{ ...bone, width: 52, height: 10 }} />
        <div className="animate-pulse" style={{ ...bone, width: 52, height: 10 }} />
        <div className="animate-pulse" style={{ ...bone, width: 52, height: 10 }} />
      </div>
    </div>
  );
}
