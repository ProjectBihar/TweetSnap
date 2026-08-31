"use client";

import { useEffect, useRef } from "react";

/**
 * AnimatedDotGrid — renders a synchronized drifting, irregular dot field on a <canvas>.
 *
 * The pattern is NOT a perfect grid — each dot has a pseudo-random position
 * jitter and varying opacity/size, creating an organic, complex texture
 * that feels alive. All dots drift together synchronously.
 *
 * Features:
 *   - Irregular/complex pattern (jittered positions, varying sizes/opacities)
 *   - Small dots (0.6–1.2px radius), densely packed (~12px average spacing)
 *   - Synchronous drift (all dots move together, same direction/speed)
 *   - Resizes automatically with the container
 *   - Respects prefers-reduced-motion (disables animation)
 */
export function AnimatedDotGrid({ color = "#C4BCB0" }: { color?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Pattern configuration — organized uniform grid, small dense dots
    const BASE_SPACING = 12; // px — dense grid (was 24)
    const DOT_RADIUS = 0.8; // px — small uniform dots
    const DOT_OPACITY = 0.5; // uniform opacity
    const DRIFT_SPEED = 0.12; // px per frame — very slow
    const DRIFT_ANGLE = Math.PI / 7; // ~26° — subtle diagonal drift

    let driftX = 0;
    let driftY = 0;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function resize() {
      if (!canvas || !ctx) return;
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = window.devicePixelRatio || 1;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(1, 0, 0, 1, 0, 0); // reset before re-scaling
      ctx.scale(dpr, dpr);
    }

    function draw() {
      if (!canvas || !ctx) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;

      ctx.clearRect(0, 0, w, h);

      // Wrap drift within one spacing unit for seamless loop
      const offsetX = ((driftX % BASE_SPACING) + BASE_SPACING) % BASE_SPACING;
      const offsetY = ((driftY % BASE_SPACING) + BASE_SPACING) % BASE_SPACING;

      ctx.fillStyle = color;
      ctx.globalAlpha = DOT_OPACITY;

      // Draw organized uniform dot grid
      for (let x = -BASE_SPACING + offsetX; x < w + BASE_SPACING; x += BASE_SPACING) {
        for (let y = -BASE_SPACING + offsetY; y < h + BASE_SPACING; y += BASE_SPACING) {
          ctx.beginPath();
          ctx.arc(x, y, DOT_RADIUS, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;

      if (!prefersReducedMotion) {
        driftX += Math.cos(DRIFT_ANGLE) * DRIFT_SPEED;
        driftY += Math.sin(DRIFT_ANGLE) * DRIFT_SPEED;
        rafRef.current = requestAnimationFrame(draw);
      }
    }

    resize();
    draw();

    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (prefersReducedMotion) draw();
    });
    if (canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }

    return () => {
      cancelAnimationFrame(rafRef.current);
      resizeObserver.disconnect();
    };
  }, [color]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        zIndex: 0,
        pointerEvents: "none",
      }}
    />
  );
}
