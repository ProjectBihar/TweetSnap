"use client";

import { memo, useState, useRef, useEffect } from "react";
import type { MediaItem } from "@/models/post";

/**
 * VideoMedia — handles video rendering with graceful fallback.
 *
 * States:
 *  1. Loading: show poster image (or black box) while video loads
 *  2. Loaded: show <video> with controls (or autoplay for GIFs)
 *  3. Failed: show poster image (NOT "media unavailable") if video fails
 *     but poster is accessible
 *  4. Fully failed: show "media unavailable" only if BOTH video AND poster fail
 *
 * This fixes the issue where video.twimg.com URLs fail in some browsers
 * (CSP, CORS, or network issues) — the poster image from pbs.twimg.com
 * is shown as fallback instead of a broken "media unavailable" message.
 */
function VideoMedia({
  src,
  poster,
  type,
  isSingle,
  scale,
  placeholderBg,
  placeholderColor,
  onFullyFailed,
}: {
  src: string;
  poster?: string;
  type: "video" | "gif";
  isSingle: boolean;
  scale: number;
  placeholderBg: string;
  placeholderColor: string;
  onFullyFailed: () => void;
}) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [posterFailed, setPosterFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Set a 10s timeout — if video doesn't load, mark as failed
  useEffect(() => {
    timeoutRef.current = setTimeout(() => {
      setStatus((prev) => (prev === "loading" ? "failed" : prev));
    }, 10000);
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleLoadedData = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setStatus("ready");
  };

  const handleError = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setStatus("failed");
    // If poster also failed, notify parent to show "media unavailable"
    if (posterFailed || !poster) {
      onFullyFailed();
    }
  };

  // If video failed but poster works, show poster as an <img>
  if (status === "failed") {
    if (poster && !posterFailed) {
      return (
        <img
          src={poster}
          alt="video thumbnail"
          crossOrigin="anonymous"
          onError={() => {
            setPosterFailed(true);
            onFullyFailed();
          }}
          style={{
            width: "100%",
            height: isSingle ? "auto" : "100%",
            maxHeight: isSingle ? Math.round(506 * scale) : undefined,
            objectFit: isSingle ? "contain" : "cover",
            display: "block",
          }}
        />
      );
    }
    // Both failed — parent will show "media unavailable"
    return null;
  }

  // Route video through our proxy to bypass Twitter CDN's Referer restriction.
  // video.twimg.com returns 403 when Referer is from non-Twitter domains.
  // Images from pbs.twimg.com work fine without proxy.
  const proxiedSrc = src.startsWith("http")
    ? `/api/media-proxy?url=${encodeURIComponent(src)}`
    : src;

  return (
    <video
      ref={videoRef}
      src={proxiedSrc}
      poster={poster}
      controls={type === "video"}
      autoPlay={type === "gif"}
      loop
      muted
      playsInline
      onLoadedData={handleLoadedData}
      onError={handleError}
      style={{
        width: "100%",
        height: isSingle ? "auto" : "100%",
        maxHeight: isSingle ? Math.round(506 * scale) : undefined,
        objectFit: isSingle ? "contain" : "cover",
        display: "block",
        background: placeholderBg, // show dark bg while loading
      }}
    />
  );
}

type Props = {
  media: MediaItem[];
  theme: "light" | "dark";
  /** Scale factor for sizing (quoted tweets render slightly smaller). */
  scale?: number;
  /** Border radius in px (default 16). */
  borderRadius?: number;
};

/**
 * Media block — renders 1, 2, 3, or 4+ images with Twitter-style grid layouts.
 *
 * Layout rules (matching X.com):
 *
 *   SINGLE IMAGE (count === 1):
 *     - Full width, aspect ratio PRESERVED (no cropping)
 *     - Height is natural (determined by aspect ratio)
 *     - maxHeight caps very tall images at 506px (X.com's cap)
 *     - objectFit: "contain" ensures the ENTIRE image is always visible
 *     - This matches X.com's behavior — single images are NEVER cropped
 *
 *   MULTI-IMAGE GRIDS (count >= 2):
 *     - 2 images: side-by-side, square crop (each 1:1)
 *     - 3 images: one large + two small in a grid
 *     - 4+ images: 2×2 grid
 *     - Grid cells use objectFit: "cover" (X.com DOES crop grid images)
 *     - Fixed cellHeight ensures uniform grid cell sizes
 *
 * Videos and GIFs render with a play overlay.
 *
 * Image onError → graceful fallback to a placeholder so layout never breaks.
 */
function MediaBlockBase({ media, theme, scale = 1, borderRadius = 16 }: Props) {
  const [errored, setErrored] = useState<Record<string, boolean>>({});

  if (!media || media.length === 0) return null;

  const count = media.length;
  const gap = 2;

  const placeholderBg = theme === "dark" ? "#1F2026" : "#F1EEE5";
  const placeholderColor = theme === "dark" ? "#71767B" : "#536471";

  // Compute the grid template based on count.
  let gridTemplateColumns: string;
  let gridTemplateRows: string;
  let cellSpans: Record<number, React.CSSProperties> = {};
  let cellHeight: string | number;
  const isSingle = count === 1;

  if (isSingle) {
    // Single image: natural aspect ratio, no fixed height.
    // The container uses "auto" height so the image's aspect ratio
    // determines the rendered height. maxHeight caps very tall images.
    gridTemplateColumns = "1fr";
    gridTemplateRows = "auto";
    cellHeight = "auto";
  } else if (count === 2) {
    gridTemplateColumns = "1fr 1fr";
    gridTemplateRows = "auto";
    cellHeight = Math.round(280 * scale);
  } else if (count === 3) {
    gridTemplateColumns = "1fr 1fr";
    gridTemplateRows = "1fr 1fr";
    cellSpans = {
      0: { gridColumn: "1", gridRow: "1 / span 2" }, // big left
    };
    cellHeight = Math.round(280 * scale);
  } else {
    gridTemplateColumns = "1fr 1fr";
    gridTemplateRows = "1fr 1fr";
    cellHeight = Math.round(220 * scale);
  }

  return (
    <div
      style={{
        marginTop: 12,
        display: "grid",
        gridTemplateColumns,
        gridTemplateRows,
        gap,
        borderRadius,
        overflow: "hidden",
      }}
    >
      {media.slice(0, 4).map((m, idx) => {
        const isVideo = m.type === "video" || m.type === "gif";
        const isErrored = errored[m.url + idx];
        const span = cellSpans[idx] || {};

        // For single images, use natural aspect ratio (no fixed height).
        // For grids, use fixed cellHeight with objectFit: cover.
        const containerMinHeight = isSingle
          ? undefined
          : typeof cellHeight === "number"
            ? cellHeight
            : 200;

        // Image styling: single images use "contain" (no crop),
        // grid images use "cover" (crop to fill cell).
        const imgStyle: React.CSSProperties = isSingle
          ? {
              width: "100%",
              height: "auto",
              maxHeight: Math.round(506 * scale),
              objectFit: "contain",
              display: "block",
            }
          : {
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
              maxHeight: typeof cellHeight === "number" ? cellHeight : undefined,
            };

        if (isErrored) {
          return (
            <div
              key={m.url + idx}
              style={{
                ...span,
                minHeight: typeof cellHeight === "number" ? cellHeight : 200,
                background: placeholderBg,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: placeholderColor,
                fontSize: 13,
              }}
            >
              <span>media unavailable</span>
            </div>
          );
        }

        return (
          <div
            key={m.url + idx}
            style={{
              ...span,
              position: "relative",
              background: placeholderBg,
              overflow: "hidden",
              minHeight: containerMinHeight,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {isVideo ? (
              <VideoMedia
                src={m.url}
                poster={m.posterUrl}
                type={m.type as "video" | "gif"}
                isSingle={isSingle}
                scale={scale}
                placeholderBg={placeholderBg}
                placeholderColor={placeholderColor}
                onFullyFailed={() => setErrored((p) => ({ ...p, [m.url + idx]: true }))}
              />
            ) : (
              <img
                src={m.url}
                alt={m.alt || "post media"}
                crossOrigin="anonymous"
                loading="lazy"
                onError={() => setErrored((p) => ({ ...p, [m.url + idx]: true }))}
                style={imgStyle}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export const MediaBlock = memo(MediaBlockBase);
