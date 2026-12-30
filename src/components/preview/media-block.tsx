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
  mediaWidth,
  mediaHeight,
  duration,
  onFullyFailed,
}: {
  src: string;
  poster?: string;
  type: "video" | "gif";
  isSingle: boolean;
  scale: number;
  placeholderBg: string;
  placeholderColor: string;
  mediaWidth?: number;
  mediaHeight?: number;
  duration?: number;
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

  return (
    <video
      ref={videoRef}
      src={src}
      poster={poster}
      crossOrigin="anonymous"
      preload="metadata"
      data-tweetsnap-video
      data-media-src={src}
      data-media-poster={poster || undefined}
      data-media-duration-ms={duration ? Math.round(duration * 1000) : undefined}
      {...({ referrerPolicy: "no-referrer" } as Record<string, string>)}
      controls={type === "video"}
      autoPlay={type === "gif"}
      loop={type === "gif"}
      muted
      playsInline
      onLoadedData={handleLoadedData}
      onError={handleError}
      style={{
        width: "100%",
        height: isSingle ? "auto" : "100%",
        maxHeight: isSingle ? Math.round(506 * scale) : undefined,
        objectFit: isSingle ? "contain" : "cover",
        ...(mediaWidth && mediaHeight ? { aspectRatio: `${mediaWidth} / ${mediaHeight}` } : {}),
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
 * Media block — 1 / 2 / 3 / 4+ images.
 *
 *   SINGLE: full width, aspect preserved, objectFit contain.
 *   TWO: side-by-side with a gutter; contain (no crop) so both stay readable.
 *   3 / 4+: X-style cover grid with fixed cell height.
 */
function MediaBlockBase({ media, theme, scale = 1, borderRadius = 16 }: Props) {
  const [errored, setErrored] = useState<Record<string, boolean>>({});

  if (!media || media.length === 0) return null;

  const count = media.length;
  const isSingle = count === 1;
  const isTwoUp = count === 2;
  const containMedia = isSingle || isTwoUp;
  const gap = isTwoUp ? 8 : 2;

  const placeholderBg = theme === "dark" ? "#1F2026" : "#F1EEE5";
  const placeholderColor = theme === "dark" ? "#71767B" : "#536471";
  const frameBorder = theme === "dark" ? "rgba(255,255,255,0.08)" : "rgba(15,20,25,0.08)";

  let gridTemplateColumns: string;
  let gridTemplateRows: string;
  let cellSpans: Record<number, React.CSSProperties> = {};
  let cellHeight: string | number;

  if (isSingle) {
    gridTemplateColumns = "1fr";
    gridTemplateRows = "auto";
    cellHeight = "auto";
  } else if (isTwoUp) {
    gridTemplateColumns = "1fr 1fr";
    gridTemplateRows = "auto";
    cellHeight = "auto";
  } else if (count === 3) {
    gridTemplateColumns = "1fr 1fr";
    gridTemplateRows = "1fr 1fr";
    cellSpans = {
      0: { gridColumn: "1", gridRow: "1 / span 2" },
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
        display: "grid",
        gridTemplateColumns,
        gridTemplateRows,
        gap,
        alignItems: isTwoUp ? "start" : undefined,
        borderRadius,
        overflow: "hidden",
        border: `1px solid ${frameBorder}`,
      }}
    >
      {media.slice(0, 4).map((m, idx) => {
        const isVideo = m.type === "video" || m.type === "gif";
        const isErrored = errored[m.url + idx];
        const span = cellSpans[idx] || {};
        const cropH = typeof cellHeight === "number" ? cellHeight : undefined;

        const imgStyle: React.CSSProperties = containMedia
          ? {
              width: "100%",
              height: "auto",
              display: "block",
              ...(m.width && m.height ? { aspectRatio: `${m.width} / ${m.height}` } : {}),
            }
          : {
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
              maxHeight: cropH,
            };

        const cellBase: React.CSSProperties = {
          ...span,
          position: "relative",
          minWidth: 0,
          minHeight: 0,
          width: "100%",
          overflow: "hidden",
          background: isVideo || isErrored ? placeholderBg : "transparent",
        };

        if (isErrored) {
          return (
            <div
              key={m.url + idx}
              style={{
                ...cellBase,
                minHeight: cropH ?? 200,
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
              ...cellBase,
              ...(containMedia
                ? {}
                : {
                    minHeight: cropH ?? 200,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }),
            }}
          >
            {isVideo ? (
              <VideoMedia
                src={m.url}
                poster={m.posterUrl}
                type={m.type as "video" | "gif"}
                isSingle={containMedia}
                scale={scale}
                placeholderBg={placeholderBg}
                placeholderColor={placeholderColor}
                mediaWidth={m.width}
                mediaHeight={m.height}
                duration={m.duration}
                onFullyFailed={() => setErrored((p) => ({ ...p, [m.url + idx]: true }))}
              />
            ) : (
              <img
                src={m.url}
                alt={m.alt || "post media"}
                crossOrigin="anonymous"
                referrerPolicy="no-referrer"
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
