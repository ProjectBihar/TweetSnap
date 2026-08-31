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

    // Pattern configuration
    const BASE_SPACING = 12; // px — denser grid (was 24)
    const JITTER = 5; // px — random position offset per dot
    const MIN_RADIUS = 0.5; // px — smallest dot
    const MAX_RADIUS = 1.1; // px — largest dot
    const MIN_OPACITY = 0.3;
    const MAX_OPACITY = 0.8;
    const DRIFT_SPEED = 0.12; // px per frame — very slow
    const DRIFT_ANGLE = Math.PI / 7; // ~26° — subtle diagonal drift

    let driftX = 0;
    let driftY = 0;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Pre-generate dot positions (seeded pseudo-random so they don't reshuffle on resize)
    // Uses a simple hash-based PRNG for determinism.
    function seededRandom(seed: number): number {
      const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
      return x - Math.floor(x);
    }

    type Dot = {
      bx: number; // base x (grid position before jitter)
      by: number; // base y
      jx: number; // jitter x
      jy: number; // jitter y
      r: number; // radius
      o: number; // opacity
    };

    let dots: Dot[] = [];
    let cols = 0;
    let rows = 0;

    function generateDots(w: number, h: number) {
      cols = Math.ceil(w / BASE_SPACING) + 4;
      rows = Math.ceil(h / BASE_SPACING) + 4;
      dots = [];
      let seed = 0;
      for (let row = -2; row < rows; row++) {
        for (let col = -2; col < cols; col++) {
          const bx = col * BASE_SPACING;
          const by = row * BASE_SPACING;
          const jx = (seededRandom(seed++) - 0.5) * 2 * JITTER;
          const jy = (seededRandom(seed++) - 0.5) * 2 * JITTER;
          const r = MIN_RADIUS + seededRandom(seed++) * (MAX_RADIUS - MIN_RADIUS);
          const o = MIN_OPACITY + seededRandom(seed++) * (MAX_OPACITY - MIN_OPACITY);
          dots.push({ bx, by, jx, jy, r, o });
        }
      }
    }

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
      generateDots(w, h);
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

      for (const dot of dots) {
        const x = dot.bx + dot.jx + offsetX;
        const y = dot.by + dot.jy + offsetY;

        // Skip dots that are off-screen
        if (x < -2 || x > w + 2 || y < -2 || y > h + 2) continue;

        ctx.globalAlpha = dot.o;
        ctx.beginPath();
        ctx.arc(x, y, dot.r, 0, Math.PI * 2);
        ctx.fill();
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
