"use client";

import { forwardRef, useEffect, useMemo, useRef, useState, useLayoutEffect } from "react";
import { Maximize2, Minimize2, ZoomIn, ZoomOut } from "lucide-react";
import type { EditorState, OutputRatioId } from "@/models/editor";
import { resolveRatio, CARD_WIDTH } from "@/config/ratios";
import { THEME_TOKENS } from "@/config/themes";
import { PostCard, ThreadCard } from "./post-card";
import { computeBestFit } from "@/lib/rendering/best-fit";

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
  const stageRef = useRef<HTMLDivElement>(null);
  const cardWrapperRef = useRef<HTMLDivElement>(null);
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
    if (!cardWrapperRef.current) return;
    const el = cardWrapperRef.current;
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

  // The card is ALWAYS CARD_WIDTH (450px) wide, auto-height.
  // The canvas (output image) is ratio.width × ratio.height.
  // For fixedHeight ratios (portrait): canvas height is fixed; card is
  //   scaled DOWN if content is taller than the canvas.
  // For non-fixedHeight ratios (landscape/square): canvas height grows to
  //   fit the card (max(ratio.height, cardHeight)).
  const isFixedHeight = ratio.fixedHeight;

  // Measure the card's natural height (at 450px width, unscaled).
  // cardSize.h is measured from the card wrapper via ResizeObserver.
  const cardNaturalH = cardSize.h || 400;

  // For fixedHeight: if card is taller than the canvas, scale the card down
  // to fit within the canvas height (preserving aspect ratio).
  // For non-fixedHeight: the canvas grows — no card scaling needed.
  const cardScale = isFixedHeight
    ? Math.min(1, ratio.height / cardNaturalH)
    : 1;

  // Canvas dimensions:
  //   width = ratio.width (always — the output image width)
  //   height = fixedHeight ? ratio.height : max(ratio.height, cardNaturalH)
  const canvasW = ratio.width;
  const canvasH = isFixedHeight
    ? ratio.height
    : Math.max(ratio.height, cardNaturalH);

  // Fit-to-screen: scale the entire canvas to fit within the stage.
  const stagePadding = 48;
  const zoomBarHeight = 56;
  const availW = Math.max(stageSize.w - stagePadding * 2, 0);
  const availH = Math.max(stageSize.h - stagePadding * 2 - zoomBarHeight, 0);
  const fitScale = Math.min(
    availW / canvasW,
    availH / canvasH,
    1.5
  );
  const finalScale = (fitScale || 0.0001) * userZoom;

  const tokens = THEME_TOKENS[state.appearance.theme];

  const toggleFullscreen = () => {
    if (!stageRef.current) return;
    if (!document.fullscreenElement) {
      void stageRef.current.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      void document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const showThread = state.thread.mode === "full-thread" && state.post?.threadPosts?.length;

  return (
    <div
      ref={stageRef}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        background: tokens.bg,
        overflow: "hidden", // NEVER scroll the page — always fit.
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* Dot grid background */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `radial-gradient(${state.appearance.theme === "dark" ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.06)"} 1px, transparent 1px)`,
          backgroundSize: "24px 24px",
          pointerEvents: "none",
        }}
      />

      {/* Canvas — ratio.width × canvasH, scaled to fit the stage.
          The card is centered inside this canvas.
          data-tweetsnap-card is on this wrapper so the export captures
          the full canvas (ratio dimensions), not just the inner card. */}
      <div
        ref={cardWrapperRef}
        data-tweetsnap-card
        style={{
          width: canvasW,
          height: canvasH,
          transform: `scale(${finalScale || 0.0001})`,
          transformOrigin: "center center",
          position: "absolute",
          top: "50%",
          left: "50%",
          marginLeft: -(canvasW / 2),
          marginTop: -(canvasH / 2),
          background: tokens.cardBg,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {/* Card — always 450px wide, scaled by cardScale if portrait overflow */}
        <div style={{
          transform: `scale(${cardScale})`,
          transformOrigin: "center center",
        }}>
          {showThread ? (
            <ThreadCard state={state} />
          ) : (
            <PostCard state={state} asExportTarget />
          )}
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
            border: `1px solid ${tokens.cardBorder}`,
            borderRadius: 999,
            padding: "4px 10px",
            fontSize: 12,
            color: tokens.textMuted,
            fontVariantNumeric: "tabular-nums",
            fontWeight: 500,
          }}
        >
          {canvasW} × {canvasH}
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
            border: `1px solid ${tokens.cardBorder}`,
            color: tokens.text,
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
          border: `1px solid ${tokens.cardBorder}`,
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
            color: tokens.textMuted,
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
            color: tokens.textMuted,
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
            color: tokens.textMuted,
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
