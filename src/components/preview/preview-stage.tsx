"use client";

import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minimize2, ZoomIn, ZoomOut } from "lucide-react";
import type { EditorState, OutputRatioId } from "@/models/editor";
import { resolveRatio } from "@/config/ratios";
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
 * Behavior:
 *   - For landscape ratios (Compact, Standard, Wide): the card sizes to its
 *     content (height: auto). The frame is the card + padding. No large gaps.
 *   - For portrait ratios (9:16, 1:1, 4:5): the card fills the fixed-ratio
 *     frame.
 *   - The card NEVER clips content. If the card is taller than the visible
 *     stage, the canvas scrolls vertically to reveal the full content.
 *
 * The export uses the same PostCard at full resolution via html-to-image (PNG),
 * print stylesheet (PDF), or requestAnimationFrame capture (MP4).
 */
export const PreviewStage = forwardRef<HTMLDivElement, Props>(function PreviewStage(
  { state },
  _ref
) {
  const innerRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!innerRef.current) return;
    const el = innerRef.current;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        setStageSize({ w: e.contentRect.width, h: e.contentRect.height });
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

  // Portrait ratios enforce a fixed height; landscape lets the card grow.
  const isPortrait = ["9-16", "1-1", "4-5"].includes(ratioId);
  const fillContainer = isPortrait;

  const frameWidth = ratio.width;
  const frameHeight = isPortrait ? ratio.height : 0; // 0 = auto

  // Compute scale so the card fits inside the stage (when fit-to-screen).
  // For landscape, we only constrain by width — the card grows vertically.
  const padding = 48;
  const availW = Math.max(stageSize.w - padding * 2, 0);
  const availH = Math.max(stageSize.h - padding * 2, 0);
  const baseScale = isPortrait
    ? Math.min(availW / frameWidth, availH / frameHeight)
    : availW / frameWidth;
  const scale = (baseScale || 0.0001) * zoom;

  const tokens = THEME_TOKENS[state.appearance.theme];

  const toggleFullscreen = () => {
    if (!innerRef.current) return;
    if (!document.fullscreenElement) {
      void innerRef.current.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      void document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const showThread = state.thread.mode === "full-thread" && state.post?.threadPosts?.length;

  return (
    <div
      ref={innerRef}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        background: tokens.bg,
        overflow: "auto", // allow vertical scroll for tall cards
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

      {/* Card canvas — scaled to fit */}
      <div
        style={{
          position: "relative",
          width: frameWidth,
          height: isPortrait ? frameHeight : "auto",
          minHeight: isPortrait ? frameHeight : "auto",
          transform: `scale(${scale || 0.0001})`,
          transformOrigin: "center center",
          margin: "auto",
        }}
      >
        {showThread ? (
          <ThreadCard state={state} />
        ) : (
          <PostCard state={state} asExportTarget fillContainer={fillContainer} />
        )}
      </div>

      {/* Top-right: dimensions badge + fullscreen */}
      <div
        style={{
          position: "sticky",
          top: 12,
          right: 12,
          alignSelf: "flex-end",
          marginLeft: "auto",
          marginBottom: isPortrait ? 0 : -52,
          display: "flex",
          gap: 8,
          alignItems: "center",
          pointerEvents: "auto",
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
          {ratio.width} × {ratio.height}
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
          position: "sticky",
          bottom: 16,
          left: "50%",
          alignSelf: "center",
          background: state.appearance.theme === "dark" ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.85)",
          backdropFilter: "blur(8px)",
          border: `1px solid ${tokens.cardBorder}`,
          borderRadius: 999,
          padding: "4px",
          display: "flex",
          alignItems: "center",
          gap: 4,
          pointerEvents: "auto",
        }}
      >
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.25, z - 0.1))}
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
          onClick={() => setZoom(1)}
          aria-label="Reset zoom"
          style={{
            minWidth: 48,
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
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2, z + 0.1))}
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
