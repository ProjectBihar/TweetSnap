"use client";

import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import type { EditorState, OutputRatioId } from "@/models/editor";
import { RATIOS, resolveRatio } from "@/config/ratios";
import { THEME_TOKENS } from "@/config/themes";
import { PostCard, ThreadCard } from "./post-card";
import { computeBestFit } from "@/lib/rendering/best-fit";

type Props = {
  state: EditorState;
};

/**
 * The preview stage. Renders the PostCard inside a fixed-ratio container
 * with the warm off-white background. The card is scaled down to fit the
 * available screen space — the actual export uses the same PostCard at
 * full resolution via html-to-image (PNG), print stylesheet (PDF), or
 * requestAnimationFrame capture (MP4).
 */
export const PreviewStage = forwardRef<HTMLDivElement, Props>(function PreviewStage(
  { state },
  _ref
) {
  const innerRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Watch stage size so we can scale the card.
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

  // Compute best fit when ratio is "best-fit" — derived from state, so useMemo.
  const bestFit = useMemo(() => {
    if (state.output.ratio !== "best-fit") return null;
    return computeBestFit(state, stageSize.w || 1200, stageSize.h || 1200);
  }, [state, stageSize.w, stageSize.h]);

  const ratioId: OutputRatioId = bestFit?.ratioId ?? state.output.ratio;
  const ratio = resolveRatio(ratioId);

  // Compute scale so the card fits inside the stage without clipping.
  const padding = 32;
  const availW = Math.max(stageSize.w - padding * 2, 0);
  const availH = Math.max(stageSize.h - padding * 2, 0);
  const scale = Math.min(availW / ratio.width, availH / ratio.height);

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
        borderRadius: 24,
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* Grid background */}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `radial-gradient(${state.appearance.theme === "dark" ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)"} 1px, transparent 1px)`,
          backgroundSize: "24px 24px",
          pointerEvents: "none",
        }}
      />

      {/* Card canvas */}
      <div
        style={{
          position: "relative",
          width: ratio.width,
          height: ratio.height,
          transform: `scale(${scale || 0.0001})`,
          transformOrigin: "center center",
        }}
      >
        {showThread ? (
          <ThreadCard state={state} />
        ) : (
          <PostCard state={state} asExportTarget />
        )}
      </div>

      {/* Top-right controls */}
      <div
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          display: "flex",
          gap: 8,
          alignItems: "center",
        }}
      >
        <div
          style={{
            background: state.appearance.theme === "dark" ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.7)",
            backdropFilter: "blur(8px)",
            border: `1px solid ${tokens.cardBorder}`,
            borderRadius: 999,
            padding: "4px 10px",
            fontSize: 12,
            color: tokens.textMuted,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {ratio.width}×{ratio.height}
        </div>
        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          style={{
            width: 32,
            height: 32,
            borderRadius: 999,
            background: state.appearance.theme === "dark" ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.7)",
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
    </div>
  );
});
