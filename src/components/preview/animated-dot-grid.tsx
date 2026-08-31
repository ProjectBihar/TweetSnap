"use client";

import { useEffect, useRef } from "react";

/**
 * AnimatedDotGrid — renders a synchronized drifting dot grid on a <canvas>.
 *
 * Matches the competitor's approach: a full-size <canvas> element behind
 * the card (z-index: 0, pointer-events: none) that draws dots and slowly
 * drifts the pattern in a smooth loop.
 *
 * Features:
 *   - Dots are drawn on a canvas (not CSS) for smooth animation
 *   - All dots move synchronously (same direction, same speed)
 *   - The drift is very slow and subtle — creates a "living background" effect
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

    // Dot configuration
    const DOT_RADIUS = 1.2; // px — small dots
    const DOT_SPACING = 24; // px — grid spacing (matches our previous CSS pattern)
    const DRIFT_SPEED = 0.15; // px per frame — very slow drift
    const DRIFT_ANGLE = Math.PI / 6; // 30° — diagonal drift direction

    // Drift offset (accumulates over time)
    let driftX = 0;
    let driftY = 0;

    // Check for reduced motion preference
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
      ctx.scale(dpr, dpr);
    }

    function draw() {
      if (!canvas || !ctx) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;

      // Clear the canvas
      ctx.clearRect(0, 0, w, h);

      // Parse the dot color
      ctx.fillStyle = color;

      // Calculate the offset for the drifting pattern
      // We wrap the offset within one dot spacing to create an infinite loop
      const offsetX = ((driftX % DOT_SPACING) + DOT_SPACING) % DOT_SPACING;
      const offsetY = ((driftY % DOT_SPACING) + DOT_SPACING) % DOT_SPACING;

      // Draw the dot grid with the current offset
      for (let x = -DOT_SPACING + offsetX; x < w + DOT_SPACING; x += DOT_SPACING) {
        for (let y = -DOT_SPACING + offsetY; y < h + DOT_SPACING; y += DOT_SPACING) {
          ctx.beginPath();
          ctx.arc(x, y, DOT_RADIUS, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!prefersReducedMotion) {
        // Advance the drift
        driftX += Math.cos(DRIFT_ANGLE) * DRIFT_SPEED;
        driftY += Math.sin(DRIFT_ANGLE) * DRIFT_SPEED;
        rafRef.current = requestAnimationFrame(draw);
      }
    }

    resize();
    draw();

    // Handle resize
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
