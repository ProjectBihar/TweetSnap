"use client";

import type { EditorState } from "@/models/editor";

/**
 * MP4/Video export — client-side, fast path (v2).
 *
 * Architecture, rewritten for SPEED and RELIABILITY:
 *
 *   1. RENDER ONCE — the card is serialized exactly ONCE via html-to-image
 *      into a high-resolution bitmap (pixelRatio 2). The old pipeline
 *      re-serialized the whole DOM for EVERY frame (45× for the reveal,
 *      up to 150× for video tweets) — that alone took ~10s.
 *
 *   2. ANIMATE ON CANVAS — the reveal (fade + slide) and video overlays are
 *      cheap bitmap draws on a single composite canvas.
 *
 *   3. RECORD NATIVELY — canvas.captureStream() + MediaRecorder, preferring
 *      an H.264-in-MP4 mime (Chrome/Edge 126+, Safari, Android) so the
 *      hardware encoder produces a TRUE .mp4 in real time: a 1.5s reveal
 *      exports in ~2s. Falls back to .webm (Firefox, older Chromium).
 *
 *   NO ffmpeg.wasm, NO CDN fetches. The old pipeline downloaded the ~30 MB
 *   ffmpeg core from unpkg.com AT EXPORT TIME — the #1 failure mode
 *   ("MP4 not working": unpkg slow/blocked → webm fallback → nothing on
 *   iOS, which cannot record webm) and a large part of the latency.
 *
 * Progress: 0–20% load videos, 20–30% render, 30–95% record, 100% done.
 */

export type Mp4Progress = (progress: number, total: number) => void;

const FPS = 30;
const REVEAL_MS = 1500; // 1.5s fade + slide reveal (unchanged visual)
const MAX_VIDEO_MS = 10_000; // cap video-tweet recordings at 10s
const DPR = 2; // crisp exports (matches old pixelRatio 2)
const BITRATE = 12_000_000; // 12 Mbps — visually lossless for card UI

const MP4_MIMES = [
  "video/mp4;codecs=avc1.640028",
  "video/mp4;codecs=avc1.42E01E",
  "video/mp4;codecs=avc1",
  "video/mp4",
];
const WEBM_MIMES = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];

function pickRecorder(): { mimeType: string; ext: "mp4" | "webm" } | null {
  if (typeof MediaRecorder === "undefined") return null;
  if (typeof HTMLCanvasElement === "undefined" || !HTMLCanvasElement.prototype.captureStream) {
    return null;
  }
  for (const m of MP4_MIMES) {
    if (MediaRecorder.isTypeSupported(m)) return { mimeType: m, ext: "mp4" };
  }
  for (const m of WEBM_MIMES) {
    if (MediaRecorder.isTypeSupported(m)) return { mimeType: m, ext: "webm" };
  }
  return null;
}

type VideoInfo = {
  /** Capture copy of the card's <video> (muted, CORS-tested). */
  el: HTMLVideoElement;
  /** Position within the card, in card-natural px. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Playback length in ms (finite; 0 if unknown). */
  durationMs: number;
  /** Whether frames can be drawn to canvas (CORS ok). */
  canvasReady: boolean;
  /** Poster image fallback when CORS blocks the video. */
  posterImg?: HTMLImageElement;
};

/**
 * Load CORS-enabled capture copies of every <video> in the clone and
 * measure their positions relative to the card. Videos are routed through
 * /api/media-proxy (same-origin) so crossOrigin="anonymous" succeeds and
 * the canvas stays untainted. Videos that fail to load are skipped; videos
 * that taint the canvas fall back to their poster image.
 */
async function loadCaptureVideos(
  clone: HTMLElement,
  cardWidth: number,
  cardHeight: number,
): Promise<VideoInfo[]> {
  const videoEls = Array.from(clone.querySelectorAll("video"));
  if (videoEls.length === 0) return [];

  const cardRect = clone.getBoundingClientRect();
  const scaleX = cardWidth / (cardRect.width || 1);
  const scaleY = cardHeight / (cardRect.height || 1);

  const results: VideoInfo[] = [];

  for (const videoEl of videoEls) {
    let src = videoEl.src || videoEl.querySelector("source")?.src || "";
    if (!src) continue;

    // MediaBlock normally already routes through the proxy; re-route any
    // direct Twitter CDN URL that slipped through (Referer 403 otherwise).
    if (!src.startsWith("/api/media-proxy") && !src.startsWith(window.location.origin)) {
      if (/video\.twimg\.com|ton\.twimg\.com/.test(src)) {
        src = `/api/media-proxy?url=${encodeURIComponent(src)}`;
      }
    }

    const testVideo = document.createElement("video");
    testVideo.crossOrigin = "anonymous";
    testVideo.muted = true;
    testVideo.playsInline = true;
    testVideo.preload = "auto";

    let canvasReady = false;
    try {
      await new Promise<void>((resolve) => {
        const timeout = setTimeout(resolve, 10_000);
        testVideo.onloadeddata = () => {
          clearTimeout(timeout);
          // Probe CORS: drawing + reading a 1px frame throws if tainted.
          try {
            const probe = document.createElement("canvas");
            probe.width = 2;
            probe.height = 2;
            const pctx = probe.getContext("2d")!;
            pctx.drawImage(testVideo, 0, 0, 2, 2);
            pctx.getImageData(0, 0, 1, 1);
            canvasReady = true;
          } catch {
            canvasReady = false;
          }
          resolve();
        };
        testVideo.onerror = () => {
          clearTimeout(timeout);
          resolve(); // load failed — skip this video (poster fallback below)
        };
        testVideo.src = src;
      });
    } catch {
      /* keep canvasReady = false */
    }

    // Poster fallback image (also CORS-loaded so it can be drawn).
    let posterImg: HTMLImageElement | undefined;
    const posterSrc = videoEl.poster;
    if (posterSrc) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      try {
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("poster failed"));
          img.src = posterSrc;
        });
        posterImg = img;
      } catch {
        posterImg = undefined;
      }
    }

    if (!canvasReady && !posterImg) continue; // nothing drawable — skip

    const rect = videoEl.getBoundingClientRect();
    const rawDuration = testVideo.duration;
    const durationMs =
      Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration * 1000 : 0;

    results.push({
      el: testVideo,
      x: (rect.left - cardRect.left) * scaleX,
      y: (rect.top - cardRect.top) * scaleY,
      w: rect.width * scaleX,
      h: rect.height * scaleY,
      durationMs,
      canvasReady,
      posterImg,
    });
  }

  return results;
}

/**
 * Render the card ONCE into a high-res bitmap. `filter` strips buttons and
 * video elements (videos are overlaid manually during recording).
 */
async function renderCardBitmap(
  clone: HTMLElement,
  width: number,
  height: number,
): Promise<ImageBitmap> {
  const { toCanvas } = await import("html-to-image");
  const bgCanvas = await toCanvas(clone, {
    pixelRatio: DPR,
    width,
    height,
    backgroundColor: "#ffffff",
    style: {
      transform: "none",
      opacity: "1",
      width: `${width}px`,
      height: `${height}px`,
      margin: "0",
      position: "static",
    },
    filter: (node) => {
      if (node === clone) return true;
      if (typeof node === "object" && "tagName" in node) {
        const el = node as HTMLElement;
        if (el.tagName === "BUTTON") return false;
        if (el.tagName === "VIDEO") return false; // overlaid during recording
        if (el.tagName === "SOURCE") return false;
      }
      return true;
    },
  });
  return createImageBitmap(bgCanvas);
}

/**
 * Record `durationMs` of real-time canvas painting via MediaRecorder.
 * `drawFrame(tMs)` paints the composite for time t. Progress maps the
 * recording window onto 0..1.
 */
function recordCanvas(
  canvas: HTMLCanvasElement,
  mimeType: string,
  durationMs: number,
  drawFrame: (tMs: number) => void,
  onProgress?: (fraction: number) => void,
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    let stream: MediaStream;
    try {
      stream = canvas.captureStream(FPS);
    } catch {
      reject(new Error("Canvas capture is not supported in this browser."));
      return;
    }

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: BITRATE });
    } catch {
      reject(new Error("Video recording is not supported in this browser."));
      return;
    }

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    recorder.onerror = () => reject(new Error("Recording failed mid-export."));
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType.split(";")[0] });
      if (blob.size < 1000) {
        reject(new Error("Recording produced no data — try exporting as PNG."));
      } else {
        resolve(blob);
      }
    };

    const t0 = performance.now();
    const loop = () => {
      const t = performance.now() - t0;
      if (t >= durationMs) {
        drawFrame(durationMs); // final frame, fully revealed
        // Small tail so the last frame lands in the container.
        setTimeout(() => {
          if (recorder.state !== "inactive") recorder.stop();
        }, 150);
        return;
      }
      drawFrame(t);
      onProgress?.(t / durationMs);
      setTimeout(loop, 1000 / FPS);
    };

    recorder.start(100);
    requestAnimationFrame(loop);
  });
}

/**
 * Off-screen clone of the card for capture (same measuring rules as the
 * PDF pipeline: natural width, measured height, no fit-to-screen scale).
 */
function createOffscreenClone(cardEl: HTMLElement): {
  clone: HTMLElement;
  width: number;
  height: number;
  cleanup: () => void;
} {
  const width = Math.max(1, Math.round(cardEl.offsetWidth));
  const clone = cardEl.cloneNode(true) as HTMLElement;

  clone.style.position = "fixed";
  clone.style.left = "-99999px";
  clone.style.top = "0";
  clone.style.transform = "none";
  clone.style.width = `${width}px`;
  clone.style.height = "auto";
  clone.style.overflow = "visible";
  clone.style.opacity = "1";
  clone.style.margin = "0";
  clone.style.zIndex = "-1";
  document.body.appendChild(clone);
  const height = Math.max(1, Math.ceil(clone.scrollHeight || clone.offsetHeight));
  clone.style.height = `${height}px`;

  return { clone, width, height, cleanup: () => clone.remove() };
}

export async function exportMp4(
  cardEl: HTMLElement,
  _state: EditorState,
  onProgress?: Mp4Progress
): Promise<{ blob: Blob; mime: string; ext: string }> {
  const recorder = pickRecorder();
  if (!recorder) {
    throw new Error(
      "Video export needs Chrome, Edge or Safari — PNG and PDF still work in this browser."
    );
  }

  const { clone, width, height, cleanup } = createOffscreenClone(cardEl);
  let videos: VideoInfo[] = [];

  try {
    // 0–20%: load capture copies of any <video> in the card.
    onProgress?.(0, 100);
    videos = await loadCaptureVideos(clone, width, height);

    // 20–30%: render the card ONCE at full quality.
    onProgress?.(20, 100);
    const bg = await renderCardBitmap(clone, width, height);
    onProgress?.(30, 100);

    const canvas = document.createElement("canvas");
    canvas.width = width * DPR;
    canvas.height = height * DPR;
    const ctx = canvas.getContext("2d")!;

    const paintBase = () => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bg, 0, 0, canvas.width, canvas.height);
    };

    if (videos.length === 0) {
      // Reveal animation: fade in + slide up, identical envelope to v1
      // (opacity min(1, t*1.4), translateY (1-t)*24px) — just drawn as a
      // bitmap transform instead of re-serializing the DOM per frame.
      const drawReveal = (tMs: number) => {
        const t = Math.max(0, Math.min(1, tMs / REVEAL_MS));
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = Math.min(1, t * 1.4);
        ctx.drawImage(bg, 0, (1 - t) * 24 * DPR, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
      };
      const blob = await recordCanvas(canvas, recorder.mimeType, REVEAL_MS, drawReveal, (f) =>
        onProgress?.(30 + Math.round(f * 65), 100)
      );
      onProgress?.(100, 100);
      return { blob, mime: recorder.mimeType.split(";")[0], ext: recorder.ext };
    }

    // Video tweet: record real playback (muted) over the static card.
    // Real-time capture replaces 150 seek+re-render cycles — a 5s clip now
    // takes ~5s instead of tens of seconds.
    const durationMs = Math.min(
      Math.max(...videos.map((v) => v.durationMs), 1000),
      MAX_VIDEO_MS
    );
    for (const v of videos) {
      if (v.canvasReady) {
        try {
          v.el.currentTime = 0;
          await v.el.play();
        } catch {
          /* autoplay guard — poster frame still draws */
        }
      }
    }

    const drawPlayback = () => {
      paintBase();
      for (const v of videos) {
        const dx = v.x * DPR;
        const dy = v.y * DPR;
        const dw = v.w * DPR;
        const dh = v.h * DPR;
        if (v.canvasReady && v.el.readyState >= 2) {
          try {
            ctx.drawImage(v.el, dx, dy, dw, dh);
            continue;
          } catch {
            /* fall through to poster */
          }
        }
        if (v.posterImg) ctx.drawImage(v.posterImg, dx, dy, dw, dh);
      }
    };

    const blob = await recordCanvas(
      canvas,
      recorder.mimeType,
      durationMs,
      drawPlayback,
      (f) => onProgress?.(30 + Math.round(f * 65), 100)
    );
    onProgress?.(100, 100);
    return { blob, mime: recorder.mimeType.split(";")[0], ext: recorder.ext };
  } finally {
    videos.forEach((v) => {
      try {
        v.el.pause();
      } catch {
        /* ignore */
      }
    });
    cleanup();
  }
}
