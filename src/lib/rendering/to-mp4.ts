"use client";

import type { EditorState } from "@/models/editor";

/**
 * MP4/Video export — client-side only.
 *
 * Strategy:
 *  1. Clone the card element off-screen at natural size (no preview scale).
 *  2. Capture ~45 frames at 30fps (≈1.5s reveal: fade-in + slight slide-up).
 *  3. Encode via ffmpeg.wasm (true MP4) or fall back to MediaRecorder (WebM).
 *
 * The card is cloned to an off-screen container so the preview isn't disturbed
 * during frame capture. The clone is rendered at the card's natural dimensions
 * (before the preview stage's scale transform).
 */

export type Mp4Progress = (frame: number, totalFrames: number) => void;

const TOTAL_FRAMES = 45;
const FPS = 30;

/**
 * Capture a single frame of the reveal animation.
 * Uses an off-screen clone of the card to avoid disturbing the live preview.
 */
async function captureFrame(
  clone: HTMLElement,
  width: number,
  height: number,
  t: number
): Promise<ImageBitmap | null> {
  try {
    // Apply reveal animation styles to the clone
    clone.style.opacity = String(Math.min(1, t * 1.4));
    clone.style.transform = `translateY(${(1 - t) * 24}px)`;

    const { toCanvas } = await import("html-to-image");
    const canvas = await toCanvas(clone, {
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
          // Skip buttons (they're not part of the card content)
          if (el.tagName === "BUTTON") return false;
        }
        return true;
      },
    });

    return await createImageBitmap(canvas);
  } catch (e) {
    console.error("[mp4] captureFrame error:", e);
    return null;
  }
}

/**
 * Create an off-screen clone of the card for frame capture.
 * The clone is positioned off-screen but rendered at natural size.
 */
function createOffscreenClone(cardEl: HTMLElement): { clone: HTMLElement; width: number; height: number; cleanup: () => void } {
  const width = cardEl.offsetWidth;
  const height = cardEl.offsetHeight;

  // Clone the card element
  const clone = cardEl.cloneNode(true) as HTMLElement;

  // Position off-screen at natural size (no scale transform)
  clone.style.position = "fixed";
  clone.style.left = "-99999px";
  clone.style.top = "0";
  clone.style.transform = "none";
  clone.style.width = `${width}px`;
  clone.style.height = `${height}px`;
  clone.style.opacity = "1";
  clone.style.margin = "0";
  clone.style.zIndex = "-1";

  document.body.appendChild(clone);

  return {
    clone,
    width,
    height,
    cleanup: () => {
      document.body.removeChild(clone);
    },
  };
}

/**
 * Encode frames using ffmpeg.wasm — produces a true .mp4 file.
 */
async function encodeFFmpeg(
  frames: ImageBitmap[],
  width: number,
  height: number,
  onProgress?: Mp4Progress
): Promise<Blob> {
  const { FFmpeg } = await import("@ffmpeg/ffmpeg");
  const { fetchFile, toBlobURL } = await import("@ffmpeg/util");

  const ffmpeg = new FFmpeg();

  // Load ffmpeg core from CDN
  const coreURL = await toBlobURL(
    "https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.js",
    "text/javascript"
  );
  const wasmURL = await toBlobURL(
    "https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.wasm",
    "application/wasm"
  );
  await ffmpeg.load({ coreURL, wasmURL });

  // Write each frame as PNG → ffmpeg input
  for (let i = 0; i < frames.length; i++) {
    const canvas = document.createElement("canvas");
    canvas.width = width * 2; // 2x for quality
    canvas.height = height * 2;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(frames[i], 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
    if (!blob) continue;
    const buf = await blob.arrayBuffer();
    await ffmpeg.writeFile(`frame_${String(i).padStart(4, "0")}.png`, new Uint8Array(buf));
    onProgress?.(i, frames.length);
  }

  // Encode to MP4
  await ffmpeg.exec([
    "-framerate", String(FPS),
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
 * Fallback when ffmpeg.wasm is unavailable or fails to load.
 */
async function encodeMediaRecorder(
  frames: ImageBitmap[],
  width: number,
  height: number,
  onProgress?: Mp4Progress
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const stream = canvas.captureStream(FPS);
  const mimeCandidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
    recorder.onerror = (e) => reject(e);

    recorder.start();
    let frameIdx = 0;
    const frameDuration = 1000 / FPS;

    const drawNext = () => {
      if (frameIdx >= frames.length) {
        recorder.stop();
        return;
      }
      const bmp = frames[frameIdx];
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      onProgress?.(frameIdx, frames.length);
      frameIdx++;
      setTimeout(drawNext, frameDuration);
    };
    void drawNext();
  });
}

export async function exportMp4(
  cardEl: HTMLElement,
  _state: EditorState,
  onProgress?: Mp4Progress
): Promise<{ blob: Blob; mime: string; ext: string }> {
  // Create an off-screen clone at natural size (no preview scale)
  const { clone, width, height, cleanup } = createOffscreenClone(cardEl);

  try {
    // Phase 1: capture frames with reveal animation
    const frames: ImageBitmap[] = [];
    const total = TOTAL_FRAMES;
    for (let i = 0; i < total; i++) {
      const t = i / total;
      const bmp = await captureFrame(clone, width, height, t);
      if (bmp) frames.push(bmp);
      // Report progress as 0-50% (capture phase)
      onProgress?.(Math.round((i / total) * 50), 100);
    }

    if (frames.length === 0) {
      throw new Error("No frames were captured — the card may contain cross-origin content that blocks rendering.");
    }

    // Phase 2: encode. Try ffmpeg.wasm first (true MP4), fall back to MediaRecorder (WebM).
    // Report progress as 50-100% (encode phase)
    const encodeProgress = (frame: number, totalFrames: number) => {
      const pct = 50 + Math.round((frame / totalFrames) * 50);
      onProgress?.(pct, 100);
    };

    try {
      const blob = await encodeFFmpeg(frames, width, height, encodeProgress);
      return { blob, mime: "video/mp4", ext: "mp4" };
    } catch (ffmpegErr) {
      console.warn("[mp4] ffmpeg.wasm failed, falling back to MediaRecorder:", ffmpegErr);
      try {
        const blob = await encodeMediaRecorder(frames, width, height, encodeProgress);
        return { blob, mime: "video/webm", ext: "webm" };
      } catch (recErr) {
        throw new Error("Video encoding failed — both ffmpeg.wasm and MediaRecorder unavailable.");
      }
    }
  } finally {
    cleanup();
  }
}
