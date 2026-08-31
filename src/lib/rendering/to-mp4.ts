"use client";

import type { EditorState } from "@/models/editor";

/**
 * MP4/Video export — client-side only.
 *
 * Supports TWO modes:
 *  1. NO video in card: 45-frame reveal animation (fade + slide), ~1.5s
 *  2. VIDEO in card: captures the card background + overlays playing video
 *     frames onto a composite canvas. Duration = video duration (capped 30s).
 *
 * Encoding:
 *  - Primary: ffmpeg.wasm → true .mp4 (libx264)
 *  - Fallback: MediaRecorder → .webm (VP9/VP8)
 *
 * Video CORS handling:
 *  - Tries crossOrigin="anonymous" for canvas capture
 *  - If CORS blocked, falls back to the poster image (static frame)
 *
 * Progress: 0-20% preload, 20-60% capture, 60-100% encode
 */

export type Mp4Progress = (progress: number, total: number) => void;

const FPS = 30;
const VIDEO_FPS = 15; // Reduced FPS for video exports (halves frame count)
const REVEAL_FRAMES = 45; // 1.5s reveal animation
const MAX_VIDEO_FRAMES = 150; // 10s max at 15fps (keep export reasonable)

type VideoInfo = {
  el: HTMLVideoElement;
  /** Position within the card (relative to card top-left), in card-natural px */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Whether the video can be drawn to canvas (CORS works) */
  canvasReady: boolean;
  /** Fallback poster image if CORS fails */
  posterImg?: HTMLImageElement;
};

/**
 * Pre-load videos found in the clone. Tests CORS by drawing to a test canvas.
 * Returns an array of VideoInfo with positions relative to the card.
 */
async function preloadVideos(
  clone: HTMLElement,
  cardWidth: number,
  cardHeight: number
): Promise<VideoInfo[]> {
  const videoEls = Array.from(clone.querySelectorAll("video"));
  if (videoEls.length === 0) return [];

  const cardRect = clone.getBoundingClientRect();
  const scaleX = cardWidth / cardRect.width;
  const scaleY = cardHeight / cardRect.height;

  const results: VideoInfo[] = [];

  for (const videoEl of videoEls) {
    // Get the original src — it may already be proxied by MediaBlock
    let src = videoEl.src || videoEl.querySelector("source")?.src;
    if (!src) continue;

    // If the src is already a proxy URL, use it as-is
    // If it's a direct video.twimg.com URL, route through proxy
    // If it's a relative URL (e.g., /api/media-proxy?...), use as-is
    if (src.startsWith("/api/media-proxy") || src.startsWith("http://localhost") || src.startsWith(window.location.origin)) {
      // Already proxied — use as-is
    } else if (src.startsWith("http") && (src.includes("video.twimg.com") || src.includes("ton.twimg.com"))) {
      // Direct Twitter CDN URL — needs proxy
      src = `/api/media-proxy?url=${encodeURIComponent(src)}`;
    }

    // Load a CORS-enabled copy of the video for canvas drawing
    const testVideo = document.createElement("video");
    testVideo.crossOrigin = "anonymous";
    testVideo.muted = true;
    testVideo.playsInline = true;
    testVideo.preload = "auto";

    let canvasReady = false;
    let posterImg: HTMLImageElement | undefined;

    try {
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("video load timeout")), 15000);
        testVideo.onloadeddata = () => {
          clearTimeout(timeout);
          // Test CORS by drawing to canvas
          try {
            const testCanvas = document.createElement("canvas");
            testCanvas.width = 2;
            testCanvas.height = 2;
            const testCtx = testCanvas.getContext("2d")!;
            testCtx.drawImage(testVideo, 0, 0, 2, 2);
            testCtx.getImageData(0, 0, 1, 1); // throws if CORS blocked
            canvasReady = true;
            resolve();
          } catch {
            canvasReady = false;
            resolve(); // CORS blocked — not an error, just fallback to poster
          }
        };
        testVideo.onerror = () => {
          clearTimeout(timeout);
          resolve(); // load failed — fallback to poster
        };
        testVideo.src = src;
      });
    } catch {
      canvasReady = false;
    }

    // Load poster image as fallback
    const posterSrc = videoEl.poster;
    if (posterSrc) {
      posterImg = new Image();
      posterImg.crossOrigin = "anonymous";
      try {
        await new Promise<void>((resolve, reject) => {
          posterImg!.onload = () => resolve();
          posterImg!.onerror = () => reject();
          posterImg!.src = posterSrc;
        });
      } catch {
        posterImg = undefined;
      }
    }

    // Get position relative to card
    const videoRect = videoEl.getBoundingClientRect();
    results.push({
      el: testVideo,
      x: (videoRect.left - cardRect.left) * scaleX,
      y: (videoRect.top - cardRect.top) * scaleY,
      w: videoRect.width * scaleX,
      h: videoRect.height * scaleY,
      canvasReady,
      posterImg,
    });
  }

  return results;
}

/**
 * Capture a single composite frame:
 * 1. Capture the card (with videos filtered out) via html-to-image
 * 2. Overlay video frames (or poster) at their positions
 */
async function captureCompositeFrame(
  clone: HTMLElement,
  width: number,
  height: number,
  t: number,
  videos: VideoInfo[],
  hasReveal: boolean
): Promise<ImageBitmap | null> {
  try {
    // Apply reveal animation to the clone
    if (hasReveal) {
      clone.style.opacity = String(Math.min(1, t * 1.4));
      clone.style.transform = `translateY(${(1 - t) * 24}px)`;
    } else {
      clone.style.opacity = "1";
      clone.style.transform = "none";
    }

    // Capture card background (filter out video elements so they don't
    // render as black/broken boxes in the html-to-image output)
    const { toCanvas } = await import("html-to-image");
    const bgCanvas = await toCanvas(clone, {
      pixelRatio: 2,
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
          if (el.tagName === "VIDEO") return false; // we'll draw video manually
          if (el.tagName === "SOURCE") return false;
        }
        return true;
      },
    });

    // Create composite canvas
    const composite = document.createElement("canvas");
    const dpr = 2;
    composite.width = width * dpr;
    composite.height = height * dpr;
    const ctx = composite.getContext("2d")!;

    // Draw card background
    ctx.drawImage(bgCanvas, 0, 0, composite.width, composite.height);

    // Overlay each video at its position
    for (const v of videos) {
      const vx = v.x * dpr;
      const vy = v.y * dpr;
      const vw = v.w * dpr;
      const vh = v.h * dpr;

      if (v.canvasReady) {
        try {
          // Seek video to the right time
          const videoTime = t * (v.el.duration || 0);
          if (v.el.currentTime !== videoTime) {
            v.el.currentTime = videoTime;
            // Wait for seek to complete
            await new Promise<void>((resolve) => {
              const onSeeked = () => {
                v.el.removeEventListener("seeked", onSeeked);
                resolve();
              };
              v.el.addEventListener("seeked", onSeeked);
              setTimeout(resolve, 100); // timeout fallback
            });
          }
          ctx.drawImage(v.el, vx, vy, vw, vh);
        } catch {
          // Fallback to poster
          if (v.posterImg) {
            ctx.drawImage(v.posterImg, vx, vy, vw, vh);
          }
        }
      } else if (v.posterImg) {
        // CORS blocked — use poster image
        ctx.drawImage(v.posterImg, vx, vy, vw, vh);
      }
    }

    return await createImageBitmap(composite);
  } catch (e) {
    console.error("[mp4] captureCompositeFrame error:", e);
    return null;
  }
}

/**
 * Encode frames using ffmpeg.wasm — produces a true .mp4 file.
 */
async function encodeFFmpeg(
  frames: ImageBitmap[],
  width: number,
  height: number,
  onProgress?: (frame: number, total: number) => void,
  hasVideo: boolean = false
): Promise<Blob> {
  const { FFmpeg } = await import("@ffmpeg/ffmpeg");
  const { toBlobURL } = await import("@ffmpeg/util");

  const ffmpeg = new FFmpeg();
  const coreURL = await toBlobURL(
    "https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.js",
    "text/javascript"
  );
  const wasmURL = await toBlobURL(
    "https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.wasm",
    "application/wasm"
  );
  await ffmpeg.load({ coreURL, wasmURL });

  const dpr = 2;
  for (let i = 0; i < frames.length; i++) {
    const canvas = document.createElement("canvas");
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(frames[i], 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
    if (!blob) continue;
    const buf = await blob.arrayBuffer();
    await ffmpeg.writeFile(`frame_${String(i).padStart(4, "0")}.png`, new Uint8Array(buf));
    onProgress?.(i, frames.length);
  }

  await ffmpeg.exec([
    "-framerate", String(hasVideo ? VIDEO_FPS : FPS),
    "-i", "frame_%04d.png",
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-movflags", "+faststart",
    "-preset", "fast",
    "-crf", "20",
    "out.mp4",
  ]);

  const data = await ffmpeg.readFile("out.mp4");
  return new Blob([data as BlobPart], { type: "video/mp4" });
}

/**
 * Encode frames using MediaRecorder — produces a .webm file.
 */
async function encodeMediaRecorder(
  frames: ImageBitmap[],
  width: number,
  height: number,
  onProgress?: (frame: number, total: number) => void,
  fps: number = FPS
): Promise<Blob> {
  const dpr = 2;
  const canvas = document.createElement("canvas");
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const stream = canvas.captureStream(fps);
  const mimeCandidates = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

  return new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
    recorder.onerror = (e) => reject(e);
    recorder.start();

    let frameIdx = 0;
    const frameDuration = 1000 / fps;
    const drawNext = () => {
      if (frameIdx >= frames.length) { recorder.stop(); return; }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(frames[frameIdx], 0, 0, canvas.width, canvas.height);
      onProgress?.(frameIdx, frames.length);
      frameIdx++;
      setTimeout(drawNext, frameDuration);
    };
    void drawNext();
  });
}

/**
 * Create an off-screen clone of the card for frame capture.
 */
function createOffscreenClone(cardEl: HTMLElement): {
  clone: HTMLElement; width: number; height: number; cleanup: () => void;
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

  return { clone, width, height, cleanup: () => document.body.removeChild(clone) };
}

export async function exportMp4(
  cardEl: HTMLElement,
  _state: EditorState,
  onProgress?: Mp4Progress
): Promise<{ blob: Blob; mime: string; ext: string }> {
  const { clone, width, height, cleanup } = createOffscreenClone(cardEl);

  try {
    // Phase 0: Pre-load videos (0-20%)
    onProgress?.(0, 100);
    const videos = await preloadVideos(clone, width, height);
    onProgress?.(20, 100);

    // Determine total frames and whether to include reveal animation
    let totalFrames: number;
    let hasReveal: boolean;

    if (videos.length > 0) {
      // Has video: capture for the video's duration (capped), at 15fps
      const maxVideoDuration = Math.max(...videos.map((v) => v.el.duration || 0));
      const videoFrames = Math.min(
        Math.ceil(maxVideoDuration * VIDEO_FPS),
        MAX_VIDEO_FRAMES
      );
      // Skip reveal animation for video tweets — go straight to video playback
      totalFrames = videoFrames;
      hasReveal = false;
    } else {
      // No video: just the reveal animation at 30fps
      totalFrames = REVEAL_FRAMES;
      hasReveal = true;
    }

    // Phase 1: Capture composite frames (20-60%)
    const frames: ImageBitmap[] = [];
    for (let i = 0; i < totalFrames; i++) {
      const t = i / totalFrames;
      const bmp = await captureCompositeFrame(clone, width, height, t, videos, hasReveal);
      if (bmp) frames.push(bmp);
      const pct = 20 + Math.round((i / totalFrames) * 40);
      onProgress?.(pct, 100);
    }

    if (frames.length === 0) {
      throw new Error("No frames were captured — the card may contain cross-origin content.");
    }

    // Phase 2: Encode (60-100%)
    const encodeProgress = (frame: number, total: number) => {
      const pct = 60 + Math.round((frame / total) * 40);
      onProgress?.(pct, 100);
    };

    try {
      const blob = await encodeFFmpeg(frames, width, height, encodeProgress, videos.length > 0);
      return { blob, mime: "video/mp4", ext: "mp4" };
    } catch (ffmpegErr) {
      console.warn("[mp4] ffmpeg.wasm failed, falling back to MediaRecorder:", ffmpegErr);
      try {
        const blob = await encodeMediaRecorder(frames, width, height, encodeProgress, videos.length > 0 ? VIDEO_FPS : FPS);
        return { blob, mime: "video/webm", ext: "webm" };
      } catch {
        throw new Error("Video encoding failed — both ffmpeg.wasm and MediaRecorder unavailable.");
      }
    }
  } finally {
    // Pause all test videos to free resources
    cleanup();
  }
}
