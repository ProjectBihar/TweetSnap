"use client";

import type { EditorState } from "@/models/editor";

/**
 * MP4/Video export — card-styled animation (v4: with the tweet's audio).
 *
 * Architecture (v2 base, v3 fixes ratio stability + video alignment + length,
 * v4 adds the video's AUDIO to the recording):
 *
 *   1. CLONE THE STAGE FRAME — the card's parent wrapper IS the output
 *      canvas: it carries the exact size chosen in "Output Ratio"
 *      (portrait 9:16/1:1/4:5 → fixed 720×1280 / 720×720 / 720×900;
 *      landscape → ratio width × content height, same as PNG exports).
 *      v2 cloned the bare inner card, whose layout size changes with
 *      content (scale-compensation reflow) → drifting output ratio.
 *
 *   2. RESERVE THE VIDEO BOX — every <video> in the clone is replaced by a
 *      same-size themed placeholder before the bitmap render. v2 stripped
 *      video elements from the bitmap, collapsing the card layout (caption
 *      slid up under the video, white band at the bottom → "cropped" look).
 *
 *   3. RENDER ONCE — the card is serialized exactly ONCE via html-to-image
 *      into a high-resolution bitmap (pixelRatio 2). Video overlays are
 *      cheap bitmap draws on a single composite canvas, with proper
 *      object-fit contain/cover math (v2 stretched frames into the box →
 *      distortion for portrait videos / cover grids).
 *
 *   4. RECORD FULL LENGTH — real-time canvas.captureStream() + MediaRecorder,
 *      H.264-in-MP4 first (Chrome/Edge 126+, Safari, Android), webm fallback.
 *      v2 capped video tweets at 10 seconds (MAX_VIDEO_MS); v3 records the
 *      whole clip. Export runs in real time — a 3:25 video takes ~3:25 and
 *      the tab must stay visible. Bitrate adapts to length to keep the blob
 *      memory-safe on phones.
 *
 *   5. RECORD THE AUDIO (v4) — the capture videos play MUTED out loud;
 *      their sound is routed through Web Audio into a recording-only
 *      MediaStreamAudioDestinationNode that is NEVER connected to the
 *      speakers, so the tweet's voice lands in the file without leaking
 *      from the user's device. The AudioContext is created synchronously
 *      inside the click handler (contexts created outside a user gesture
 *      start suspended → recorded silence). Mime selection then prefers
 *      audio-capable recorders (avc1+mp4a for mp4, vp9/vp8+opus for webm).
 *
 * Progress: 0–20% load videos, 20–30% render, 30–95% record, 100% done.
 */

export type Mp4Progress = (progress: number, total: number) => void;

const FPS = 30;
const REVEAL_MS = 1500; // 1.5s fade + slide reveal (unchanged visual)
const FALLBACK_VIDEO_MS = 10_000; // used only when the duration is unknown
const DPR = 2; // crisp exports (matches old pixelRatio 2)
const BITRATE_SHORT = 12_000_000; // 12 Mbps — visually lossless for card UI
const BITRATE_LONG = 6_000_000; // long clips: halves memory, still crisp
const LONG_CLIP_MS = 60_000; // > 60s → use BITRATE_LONG

const MP4_MIMES = [
  "video/mp4;codecs=avc1.640028",
  "video/mp4;codecs=avc1.42E01E",
  "video/mp4;codecs=avc1",
  "video/mp4",
];
const WEBM_MIMES = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
/** Preferred when the recording carries an audio track (the tweet's sound). */
const MP4_MIMES_WITH_AUDIO = [
  "video/mp4;codecs=avc1.640028,mp4a.40.2",
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/mp4",
];
const WEBM_MIMES_WITH_AUDIO = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];

function pickRecorder(withAudio: boolean): { mimeType: string; ext: "mp4" | "webm" } | null {
  if (typeof MediaRecorder === "undefined") return null;
  if (typeof HTMLCanvasElement === "undefined" || !HTMLCanvasElement.prototype.captureStream) {
    return null;
  }
  const lists = withAudio
    ? [MP4_MIMES_WITH_AUDIO, WEBM_MIMES_WITH_AUDIO, MP4_MIMES, WEBM_MIMES]
    : [MP4_MIMES, WEBM_MIMES];
  for (const list of lists) {
    for (const m of list) {
      if (MediaRecorder.isTypeSupported(m)) {
        return { mimeType: m, ext: m.startsWith("video/mp4") ? "mp4" : "webm" };
      }
    }
  }
  return null;
}

type VideoInfo = {
  /** Capture copy of the card's <video> (muted, CORS-tested). */
  el: HTMLVideoElement;
  /** Element box within the card, in card-natural px. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** How the card displays this video (matches CSS object-fit). */
  fit: "contain" | "cover";
  /** Playback length in ms (finite; 0 if unknown). */
  durationMs: number;
  /** Whether frames can be drawn to canvas (CORS ok). */
  canvasReady: boolean;
  /** Poster image fallback when CORS blocks the video. */
  posterImg?: HTMLImageElement;
};

/** Resolve once the element has enough metadata to be measured. */
function waitForMetadata(el: HTMLVideoElement, capMs = 3000): Promise<void> {
  if (el.readyState >= 1) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => resolve();
    el.onloadedmetadata = done;
    el.onerror = done;
    setTimeout(done, capMs);
  });
}

/**
 * Load CORS-enabled capture copies of every <video> in the clone and
 * measure their positions relative to the card. Each cloned <video> is then
 * replaced by a same-size placeholder div so the card bitmap keeps its
 * layout when video elements are stripped from the render. Videos that fail
 * to load are skipped; videos that taint the canvas fall back to poster.
 */
async function loadCaptureVideos(
  clone: HTMLElement,
  cardWidth: number,
): Promise<VideoInfo[]> {
  const videoEls = Array.from(clone.querySelectorAll("video"));
  if (videoEls.length === 0) return [];

  // The clone's <video> elements start loading only when appended (cloneNode
  // copies the src). Wait for metadata so the measured boxes are the real
  // display boxes, not the 300×150 default. Capped so a dead URL can't hang.
  await Promise.all(videoEls.map((el) => waitForMetadata(el)));

  const cardRect = clone.getBoundingClientRect();
  // The clone root is fixed-position and untransformed, so rects are already
  // in card-space px (any transform lives on an inner node and is included
  // in getBoundingClientRect) — no extra scaling needed.
  const scaleX = cardWidth / (cardRect.width || 1);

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
        // Warm playback right away while muted (muted autoplay is always
        // allowed — no gesture needed). Buffering during the CORS probe
        // means the element is ready the moment recording starts, and the
        // play() call happens inside the click's activation window.
        testVideo.play().catch(() => {});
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

    const computedFit = getComputedStyle(videoEl).objectFit;
    const fit: "contain" | "cover" = computedFit === "cover" ? "cover" : "contain";

    results.push({
      el: testVideo,
      x: (rect.left - cardRect.left) * scaleX,
      y: rect.top - cardRect.top,
      w: rect.width * scaleX,
      h: rect.height,
      fit,
      durationMs,
      canvasReady,
      posterImg,
    });

    // Reserve the video's box in the card bitmap: replace the live element
    // with a same-size placeholder so the layout doesn't collapse when the
    // bitmap render strips <video> nodes. The themed background matches what
    // MediaBlock shows behind/around the video.
    const placeholder = document.createElement("div");
    placeholder.style.width = `${rect.width}px`;
    placeholder.style.height = `${rect.height}px`;
    placeholder.style.display = "block";
    placeholder.style.background =
      getComputedStyle(videoEl).backgroundColor || "#F1EEE5";
    videoEl.replaceWith(placeholder);
  }

  return results;
}

/**
 * Render the card ONCE into a high-res bitmap. `filter` strips buttons and
 * any leftover video elements (videos are overlaid manually during
 * recording; their boxes are already reserved by placeholders).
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
 * Draw the video frame into its element box the way CSS object-fit does,
 * so the overlay matches the on-screen card exactly.
 */
function drawFitted(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  box: { x: number; y: number; w: number; h: number },
  fit: "contain" | "cover",
  dpr: number,
) {
  const vw = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const vh = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!vw || !vh) return;

  const bx = box.x * dpr;
  const by = box.y * dpr;
  const bw = box.w * dpr;
  const bh = box.h * dpr;
  const scale = fit === "cover" ? Math.max(bw / vw, bh / vh) : Math.min(bw / vw, bh / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  const dx = bx + (bw - dw) / 2;
  const dy = by + (bh - dh) / 2;

  ctx.save();
  ctx.beginPath();
  // Rounded clip mirrors the media block's overflow-hidden rounded grid
  // (MediaBlock renders its grid with border-radius 16).
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(bx, by, bw, bh, 16 * dpr);
  } else {
    ctx.rect(bx, by, bw, bh);
  }
  ctx.clip();
  ctx.drawImage(source, dx, dy, dw, dh);
  ctx.restore();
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
  bitrate: number,
  drawFrame: (tMs: number) => void,
  onProgress?: (fraction: number) => void,
  audioTracks: MediaStreamTrack[] = [],
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    let stream: MediaStream;
    try {
      stream = canvas.captureStream(FPS);
      for (const t of audioTracks) {
        try {
          stream.addTrack(t);
        } catch {
          /* track unusable — record video-only */
        }
      }
    } catch {
      reject(new Error("Canvas capture is not supported in this browser."));
      return;
    }

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate });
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
 * Off-screen clone of the card's STAGE FRAME for capture. The frame is the
 * output canvas: fixed width per Output Ratio, fixed height for portrait
 * ratios (9:16 / 1:1 / 4:5) and content height for landscape ones — exactly
 * what PNG exports produce. Cloning the bare card instead would re-measure
 * its compensating layout scale and let the ratio drift with content.
 *
 * Height is NOT measured here: the cloned <video> elements have no metadata
 * yet (they start loading on append), so content height would be wrong.
 * Call finalizeHeight() AFTER loadCaptureVideos() has replaced the videos
 * with exact-size placeholders.
 */
function createOffscreenClone(cardEl: HTMLElement): {
  clone: HTMLElement;
  width: number;
  cleanup: () => void;
  finalizeHeight: () => number;
} {
  const frame =
    cardEl.parentElement instanceof HTMLElement &&
    cardEl.parentElement.querySelector("[data-tweetsnap-card]") === cardEl
      ? cardEl.parentElement
      : cardEl;

  const clone = frame.cloneNode(true) as HTMLElement;

  clone.style.position = "fixed";
  clone.style.left = "-99999px";
  clone.style.top = "0";
  clone.style.transform = "none";
  clone.style.opacity = "1";
  clone.style.margin = "0";
  clone.style.zIndex = "-1";
  document.body.appendChild(clone);

  const width = Math.max(1, Math.round(clone.offsetWidth));
  // Portrait frames carry an explicit px height (the ratio canvas).
  const explicitHeight = /^\d+(\.\d+)?px$/.test(clone.style.height);

  const finalizeHeight = () => {
    const height = explicitHeight
      ? Math.max(1, Math.round(clone.offsetHeight))
      : Math.max(1, Math.ceil(clone.scrollHeight || clone.offsetHeight));
    clone.style.height = `${height}px`;
    clone.style.overflow = "hidden";
    return height;
  };

  return { clone, width, cleanup: () => clone.remove(), finalizeHeight };
}

export async function exportMp4(
  cardEl: HTMLElement,
  _state: EditorState,
  onProgress?: Mp4Progress
): Promise<{ blob: Blob; mime: string; ext: string }> {
  // Web Audio graph — created SYNCHRONOUSLY inside the click handler so the
  // context starts "running" (created outside a user gesture it stays
  // suspended and we would record silence). It carries the tweet video's
  // sound into the recording WITHOUT playing it through the speakers.
  let audioCtx: AudioContext | null = null;
  try {
    const AC = window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) audioCtx = new AC();
    void audioCtx?.resume().catch(() => {});
  } catch {
    audioCtx = null;
  }

  const recorder = pickRecorder(false);
  if (!recorder) {
    throw new Error(
      "Video export needs Chrome, Edge or Safari — PNG and PDF still work in this browser."
    );
  }

  const { clone, width, cleanup, finalizeHeight } = createOffscreenClone(cardEl);
  let videos: VideoInfo[] = [];
  let audioTracks: MediaStreamTrack[] = [];
  let audioSources: MediaElementAudioSourceNode[] = [];

  try {
    // 0–20%: load capture copies of any <video> in the card (also swaps the
    // cloned videos for exact-size placeholders). MUST run before the height
    // is finalized, so landscape frames measure their real content height.
    onProgress?.(0, 100);
    videos = await loadCaptureVideos(clone, width);

    const height = finalizeHeight();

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
      const blob = await recordCanvas(
        canvas, recorder.mimeType, REVEAL_MS, BITRATE_SHORT, drawReveal,
        (f) => onProgress?.(30 + Math.round(f * 65), 100)
      );
      onProgress?.(100, 100);
      return { blob, mime: recorder.mimeType.split(";")[0], ext: recorder.ext };
    }

    // Video tweet: record the FULL clip in real time (element audio routed
    // through Web Audio, never through the speakers) over the static card.
    // The output keeps the exact Output Ratio of the card frame.
    const durationMs = Math.max(...videos.map((v) => v.durationMs), 0) || FALLBACK_VIDEO_MS;
    const bitrate = durationMs > LONG_CLIP_MS ? BITRATE_LONG : BITRATE_SHORT;

    // ── Audio capture (v4) ──────────────────────────────────────────────
    // Route each capture video's sound into a recording-only destination.
    // Elements keep playing muted until their routing is live, then unmute —
    // from that moment the audio flows into the graph only, not out loud.
    const routed = new Set<HTMLVideoElement>();
    if (audioCtx) {
      try {
        if (audioCtx.state !== "running") await audioCtx.resume();
      } catch {
        /* stays suspended → silent video-only fallback below */
      }
      if (audioCtx.state === "running") {
        try {
          const dest = audioCtx.createMediaStreamDestination();
          for (const v of videos) {
            if (!v.canvasReady) continue;
            const srcNode = audioCtx.createMediaElementSource(v.el);
            srcNode.connect(dest);
            audioSources.push(srcNode);
            routed.add(v.el);
          }
          if (audioSources.length > 0) {
            audioTracks = dest.stream.getAudioTracks();
          }
        } catch {
          audioTracks = [];
        }
      }
    }
    // Use an audio-capable recorder only when we actually have audio AND a
    // mime that supports it — otherwise the recorder would reject the mixed
    // stream and we would lose the export entirely.
    const audioRecorder = audioTracks.length > 0 ? pickRecorder(true) : null;
    const useRecorder = audioRecorder ?? recorder;

    for (const v of videos) {
      if (v.canvasReady) {
        try {
          v.el.pause();
          v.el.currentTime = 0;
          await v.el.play();
          // Unmute ONLY when this element's audio is routed into the Web
          // Audio graph — otherwise the sound would leak out loud.
          if (routed.has(v.el)) v.el.muted = false;
        } catch {
          /* autoplay guard — poster frame still draws */
        }
      }
    }

    const drawPlayback = () => {
      paintBase();
      for (const v of videos) {
        const box = { x: v.x, y: v.y, w: v.w, h: v.h };
        if (v.canvasReady && v.el.readyState >= 2) {
          try {
            drawFitted(ctx, v.el, box, v.fit, DPR);
            continue;
          } catch {
            /* fall through to poster */
          }
        }
        if (v.posterImg) drawFitted(ctx, v.posterImg, box, v.fit, DPR);
      }
    };

    const blob = await recordCanvas(
      canvas, useRecorder.mimeType, durationMs, bitrate, drawPlayback,
      (f) => onProgress?.(30 + Math.round(f * 65), 100),
      audioRecorder ? audioTracks : []
    );
    onProgress?.(100, 100);
    return { blob, mime: useRecorder.mimeType.split(";")[0], ext: useRecorder.ext };
  } finally {
    videos.forEach((v) => {
      try {
        v.el.muted = true;
        v.el.pause();
      } catch {
        /* ignore */
      }
    });
    for (const s of audioSources) {
      try {
        s.disconnect();
      } catch {
        /* ignore */
      }
    }
    try {
      void audioCtx?.close();
    } catch {
      /* ignore */
    }
    cleanup();
  }
}
