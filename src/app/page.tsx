"use client";

import { useEffect, useState, useRef, useMemo } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { Download, Sparkles, RotateCcw, Film, Clapperboard, Images } from "lucide-react";
import { useEditorStore } from "@/store/editor-store";
import { FIXTURE_POST, ALL_FIXTURES } from "@/lib/fixtures";
import { resolveRatio } from "@/config/ratios";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { SourceInput } from "@/components/editor/source-input";
import { EditDetails } from "@/components/editor/edit-details";
import { OutputRatio } from "@/components/editor/output-ratio";
import { AppearanceControls } from "@/components/editor/appearance-controls";
import { StyleControls } from "@/components/editor/style-controls";
import { SizingSpacingControls } from "@/components/editor/sizing-spacing-controls";
import { ThreadControls } from "@/components/editor/thread-controls";
import { FormatTabs } from "@/components/export/format-tabs";
import { exportPng } from "@/lib/rendering/to-png";
import { exportPdf } from "@/lib/rendering/to-pdf";
import { exportMp4 } from "@/lib/rendering/to-mp4";
import type { MediaItem, PostModel } from "@/models/post";

// ─────────────────────────────────────────────────────────────────────────────
// Original-video download (MP4 format + video tweet)
//
// The tweet's REAL video file — full length, uncropped — is fetched DIRECTLY
// from Twitter's CDN (video.twimg.com sends Access-Control-Allow-Origin: * ,
// and only 403s on the Referer header, which referrerPolicy:"no-referrer"
// removes). Going direct avoids the serverless proxy entirely: proxy
// responses are truncated (~4.5 MB) on Vercel, which produced broken
// "7-second" files for long videos.
// ─────────────────────────────────────────────────────────────────────────────

type VariantOption = {
  url: string;
  /** Parsed from the CDN path (e.g. 720 from /vid/avc1/1280x720/…). 0 if unknown. */
  height: number;
};

/** Build the quality list for a video media item. Backward compatible: posts
 *  fetched before videoVariants existed carry only the highest-bitrate `url`. */
function buildVariantOptions(media: MediaItem | undefined): VariantOption[] {
  if (!media) return [];
  const raw = media.videoVariants?.length
    ? media.videoVariants.map((v) => ({ url: v.url, height: v.height ?? 0 }))
    : [{ url: media.url, height: media.height ?? 0 }];
  return raw.filter((v) => !!v.url);
}

/** Stream a video into a Blob with progress. Direct from Twitter's CDN. */
async function fetchVideoBlob(
  url: string,
  onProgress: (fraction: number) => void
): Promise<Blob> {
  const res = await fetch(url, { referrerPolicy: "no-referrer" });
  if (!res.ok) throw new Error(`CDN returned ${res.status}`);
  if (!res.body) return await res.blob(); // very old browsers — no progress
  const total = Number(res.headers.get("content-length")) || 0;
  const reader = res.body.getReader();
  const chunks: BlobPart[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    if (total > 0) onProgress(Math.min(1, received / total));
  }
  return new Blob(chunks, { type: "video/mp4" });
}

/**
 * "Include media" toggle support — hide the tweet's photos/videos for a
 * text-only card. Hiding is implemented by handing the preview a copy of
 * the post tree with every `media` array emptied, so the card renderer,
 * the thread stack, quoted tweets AND every export (which captures the
 * preview DOM) all show a text-only card — zero renderer changes.
 * The original-video download is NOT affected: it reads the unfiltered
 * state, so a video tweet can still be downloaded while the card hides it.
 */
function stripPostMedia(p: PostModel): PostModel {
  return {
    ...p,
    media: [],
    quotedPost: p.quotedPost ? stripPostMedia(p.quotedPost) : undefined,
    parentPost: p.parentPost ? stripPostMedia(p.parentPost) : undefined,
    parentChain: p.parentChain?.map(stripPostMedia),
    threadPosts: p.threadPosts?.map(stripPostMedia),
  };
}

const PreviewStage = dynamic(
  () => import("@/components/preview/preview-stage").then((m) => m.PreviewStage),
  { ssr: false }
);

export default function Home() {
  const [hydrated, setHydrated] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [savingVideo, setSavingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [qualityUrl, setQualityUrl] = useState<string>("");
  const [variantSizes, setVariantSizes] = useState<Record<string, number>>({});
  const state = useEditorStore((s) => s.state);
  const loadPostIntoEditor = useEditorStore((s) => s.loadPostIntoEditor);
  const setSourceUrl = useEditorStore((s) => s.setSourceUrl);
  const setTextSize = useEditorStore((s) => s.setTextSize);
  const setPadding = useEditorStore((s) => s.setPadding);
  const setRatio = useEditorStore((s) => s.setRatio);

  // Hydrate persisted store on mount.
  useEffect(() => {
    useEditorStore.persist.rehydrate();
    setHydrated(true);
  }, []);

  // Seed with fixture on first mount.
  useEffect(() => {
    if (hydrated && !state.post && !state.content.text) {
      loadPostIntoEditor(FIXTURE_POST);
    }
  }, [hydrated, state.post, state.content.text, loadPostIntoEditor]);

  // Dev-only: load a fixture via ?fixture=<key> URL param (for testing).
  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams(window.location.search);
    const key = params.get("fixture");
    if (key && ALL_FIXTURES[key]) {
      loadPostIntoEditor(ALL_FIXTURES[key]);
    }
  }, [hydrated, loadPostIntoEditor]);

  // Auto-fetch from ?url=<tweet-url> query param (for testing + shareable links).
  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams(window.location.search);
    const url = params.get("url");
    if (url) {
      setSourceUrl(url);
    }
  }, [hydrated, setSourceUrl]);

  // NOTE: The card theme is decoupled from the page chrome theme.
  // The page chrome (header, sidebar, preview bg) stays on its current
  // light theme regardless of the card's appearance.theme setting.
  // The card's theme is applied locally inside PostCard via inline styles.

  // Video/GIF tweets: offer the tweet's ORIGINAL video file (full length,
  // uncropped) as the MP4 download. The styled-card animation stays available
  // as a separate "Card animation" action in the sidebar.
  const videoMedia = useMemo(
    () => state.post?.media?.find((m) => m.type === "video" || m.type === "gif"),
    [state.post]
  );
  const variantOptions = useMemo(() => buildVariantOptions(videoMedia), [videoMedia]);

  // "Include media" toggle — ON by default. Shown only when the loaded tweet
  // actually carries media (own, quoted, or thread members'). When OFF, the
  // preview + exports render a text-only card via stripPostMedia().
  const [includeMedia, setIncludeMedia] = useState(true);
  const postHasMedia = useMemo(() => {
    const has = (p?: PostModel | null): boolean =>
      !!p && ((p.media?.length ?? 0) > 0
        || has(p.quotedPost)
        || (p.parentChain ?? []).some(has)
        || (p.threadPosts ?? []).some(has));
    return has(state.post);
  }, [state.post]);
  const displayState = useMemo(() => {
    if (includeMedia || !state.post) return state;
    return { ...state, post: stripPostMedia(state.post) };
  }, [state, includeMedia]);

  // Exact file sizes for the quality labels (HEAD requests are tiny + parallel).
  useEffect(() => {
    let alive = true;
    setVariantSizes({});
    for (const o of variantOptions) {
      fetch(o.url, { method: "HEAD", referrerPolicy: "no-referrer" })
        .then((r) => {
          const len = Number(r.headers.get("content-length")) || 0;
          if (alive && r.ok && len > 0) {
            setVariantSizes((s) => ({ ...s, [o.url]: len }));
          }
        })
        .catch(() => {
          /* label just shows the quality name */
        });
    }
    return () => {
      alive = false;
    };
  }, [variantOptions]);

  // Default quality: highest rendition ≤720p (sane for phones); falls back to
  // the highest available. The user can always switch in the sidebar.
  const defaultVideoUrl = useMemo(() => {
    const sane = variantOptions.filter((o) => o.height > 0 && o.height <= 720);
    return (sane[0] ?? variantOptions[0])?.url ?? "";
  }, [variantOptions]);
  const selectedVideoUrl =
    variantOptions.find((o) => o.url === qualityUrl)?.url ?? defaultVideoUrl;
  const selectedSizeBytes = variantSizes[selectedVideoUrl];
  const selectedHeight =
    variantOptions.find((o) => o.url === selectedVideoUrl)?.height ?? 0;

  const onDownloadVideo = async () => {
    if (!selectedVideoUrl || savingVideo || exporting) return;
    setSavingVideo(true);
    setVideoProgress(0);
    toast.info("Downloading original video — full length, uncropped…");
    const filename = `tweetsnap-video-${Date.now()}.mp4`;
    try {
      // Primary: direct from Twitter's CDN (no size limit, full speed).
      const blob = await fetchVideoBlob(selectedVideoUrl, (f) =>
        setVideoProgress(Math.round(f * 100))
      );
      triggerDownload(blob, filename);
      toast.success("Video downloaded");
    } catch {
      // Fallback: stream through our own proxy (smaller files / odd networks).
      try {
        const res = await fetch(
          `/api/media-proxy?url=${encodeURIComponent(selectedVideoUrl)}`
        );
        if (!res.ok) throw new Error("proxy failed");
        triggerDownload(await res.blob(), filename);
        toast.success("Video downloaded");
      } catch {
        toast.error(
          "Download failed — check your connection or pick a lower quality."
        );
      }
    } finally {
      setSavingVideo(false);
      setVideoProgress(0);
    }
  };

  // MP4 + video tweet → the primary button downloads the ORIGINAL video;
  // otherwise it runs the card export pipeline (PNG / PDF / card animation).
  const isVideoDownload = state.output.format === "mp4" && variantOptions.length > 0;
  const onPrimaryExport = () => {
    if (isVideoDownload) {
      onDownloadVideo();
    } else {
      onExport();
    }
  };

  const onExport = async () => {
    const cardEl = document.querySelector<HTMLElement>("[data-tweetsnap-card]");
    if (!cardEl) {
      toast.error("Couldn't find card to export");
      return;
    }
    setExporting(true);
    setExportProgress(0);
    try {
      if (state.output.format === "png") {
        const blob = await exportPng(cardEl, displayState, (p) => setExportProgress(Math.round(p * 100)));
        triggerDownload(blob, `tweetsnap-${Date.now()}.png`);
        toast.success("PNG downloaded");
      } else if (state.output.format === "pdf") {
        await exportPdf(cardEl, displayState);
        toast.success("Choose Save as PDF — turn off Headers and footers");
      } else {
        toast.info(
          "Recording the card animation in real time — keep this tab visible until it finishes…",
          { duration: 6000 }
        );
        const { blob, ext } = await exportMp4(cardEl, displayState, (f, total) => {
          setExportProgress(Math.round((f / total) * 100));
        });
        triggerDownload(blob, `tweetsnap-${Date.now()}.${ext}`);
        toast.success(`${ext.toUpperCase()} downloaded`);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExporting(false);
      setTimeout(() => setExportProgress(0), 1500);
    }
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };

  const onBestFit = async () => {
    const { shrinkToFit, computeBestFit } = await import("@/lib/rendering/best-fit");
    if (state.output.ratio === "best-fit") {
      const bf = computeBestFit(displayState, 1200, 1200);
      const fit = shrinkToFit(displayState, bf.ratioId);
      setTextSize(fit.textSize);
      setPadding(fit.padding);
      setRatio(bf.ratioId);
      toast.success(`Best fit: ${bf.ratioId}`);
    } else {
      const fit = shrinkToFit(displayState, state.output.ratio);
      setTextSize(fit.textSize);
      setPadding(fit.padding);
      toast.success("Adjusted to fit");
    }
  };

  const onReset = () => {
    useEditorStore.getState().resetEditor();
    loadPostIntoEditor(FIXTURE_POST);
    toast.info("Reset to defaults");
  };

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-sm text-muted-foreground">Loading TweetSnap…</div>
      </div>
    );
  }

  const ratio = resolveRatio(state.output.ratio);

  // Format-aware button label, matching the reference app.
  const downloadLabel =
    state.output.format === "png" ? "Download image"
      : state.output.format === "pdf" ? "Save as PDF…"
        : "Download video";

  return (
    // h-dvh instead of h-screen (100vh): on iPhone Safari 100vh is taller than
    // the visible area, pushing bottom controls behind the browser toolbar.
    <div className="h-dvh flex flex-col bg-[#EAE6E0] overflow-hidden">
      {/* Header — fixed top */}
      <header className="h-14 border-b border-border bg-white flex-shrink-0 flex items-center justify-between px-4 sm:px-6">
        {/* Left: brand */}
        <div className="flex items-center gap-3 min-w-0">
          <Image
            src="/tweetsnap-logo.svg"
            alt="TweetSnap"
            width={32}
            height={32}
            className="flex-shrink-0"
            priority
          />
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-base font-bold tracking-tight text-foreground truncate">
              TweetSnap
            </h1>
          </div>
        </div>

        {/* Right: dimensions + format tabs + download */}
        <div className="flex items-center gap-3">
          <span className="hidden lg:inline text-xs font-mono text-muted-foreground tabular-nums">
            {ratio.cardWidth} × {ratio.cardHeight ?? "auto"}
          </span>
          <FormatTabs compact />
          <Button
            onClick={onPrimaryExport}
            disabled={exporting || savingVideo}
            size="sm"
            className="h-9 bg-foreground hover:bg-foreground/90"
          >
            {exporting || savingVideo ? (
              <>
                <div className="h-3.5 w-3.5 mr-1.5 rounded-full border-2 border-current border-r-transparent animate-spin" />
                {savingVideo ? `${videoProgress}%` : `${exportProgress}%`}
              </>
            ) : (
              <>
                <Download size={14} className="mr-1.5" />
                {downloadLabel}
              </>
            )}
          </Button>
        </div>
      </header>

      {/* Main — two-column on desktop; on mobile the preview row is fixed at 45vh
          (280px floor via min-h on the section below) and the control panel takes
          the rest. Without explicit rows the auto-sized preview row collapses to 0
          height (its child is height:100% — circular) and the canvas disappears
          on phones. */}
      <main className="flex-1 grid grid-cols-1 grid-rows-[45vh_1fr] lg:grid-rows-1 lg:grid-cols-[1fr_340px] overflow-hidden">
        {/* Preview area */}
        <section className="relative min-h-[280px] bg-[#EAE6E0] overflow-hidden">
          <PreviewStage state={displayState} />
        </section>

        {/* Control panel — scrolls internally */}
        <aside
          aria-label="Editor controls"
          className="bg-white border-l border-border overflow-y-auto"
          style={{ scrollbarWidth: "thin" }}
        >
          <div className="p-4 space-y-4">
            <SourceInput />

            {/* Best fit + Reset */}
            <div className="flex gap-2">
              <Button onClick={onBestFit} size="sm" className="flex-1 h-9 bg-foreground hover:bg-foreground/90">
                <Sparkles size={14} className="mr-1.5" />
                Best fit
              </Button>
              <Button onClick={onReset} variant="outline" size="sm" className="h-9">
                <RotateCcw size={14} className="mr-1.5" />
                Reset
              </Button>
            </div>

            <OutputRatio />

            {/* Include media — show/hide the tweet's photos/videos.
                Hidden = text-only card (preview + all exports). Shown only
                when the loaded tweet actually carries media. */}
            {postHasMedia && (
              <section className="space-y-1.5" aria-label="Include media">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                    <Images size={14} />
                    Include media
                  </h2>
                  <Switch
                    checked={includeMedia}
                    onCheckedChange={setIncludeMedia}
                    aria-label="Include media"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {includeMedia
                    ? "The tweet's photos/videos are shown in the card."
                    : "Text-only card — the tweet's photos/videos are hidden. Original video download is not affected."}
                </p>
              </section>
            )}

            {/* Video download — quality picker for the tweet's original file.
                Only shown when the MP4 tab is active and the tweet has video. */}
            {state.output.format === "mp4" && variantOptions.length > 0 && (
              <section className="space-y-2" aria-label="Video download">
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                  <Film size={14} />
                  Video download
                </h2>
                <p className="text-xs text-muted-foreground">
                  Downloads the tweet's original video — full length, uncropped.
                  Card styling and output ratio don't apply to it.
                </p>
                <label className="block">
                  <span className="text-xs font-medium text-muted-foreground">Quality</span>
                  <select
                    value={selectedVideoUrl}
                    onChange={(e) => setQualityUrl(e.target.value)}
                    className="mt-1 h-9 w-full rounded-md border border-border bg-background px-2 text-sm"
                  >
                    {variantOptions.map((o) => (
                      <option key={o.url} value={o.url}>
                        {o.height > 0 ? `${o.height}p` : "Original"}
                        {variantSizes[o.url]
                          ? ` · ${Math.round(variantSizes[o.url] / 1_000_000)} MB`
                          : ""}
                      </option>
                    ))}
                  </select>
                </label>
                {selectedSizeBytes > 40_000_000 && (
                  <p className="text-xs text-amber-600">
                    Large file (~{Math.round(selectedSizeBytes / 1_000_000)} MB
                    {selectedHeight > 0 ? `, ${selectedHeight}p` : ""}) — Wi-Fi recommended.
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Prefer a standard shape? Pick 9:16, 1:1 or 4:5 under Output
                  Ratio — the card animation follows it (full video length).
                </p>
                <Button
                  onClick={onExport}
                  disabled={exporting || savingVideo}
                  variant="outline"
                  size="sm"
                  className="h-9 w-full"
                  title="Export the styled tweet card with the video playing inside it — full length, real-time recording"
                >
                  <Clapperboard size={14} className="mr-1.5" />
                  Card animation (full length)
                </Button>
              </section>
            )}

            <StyleControls />
            <AppearanceControls />
            <SizingSpacingControls />
            <ThreadControls />

            {/* Edit details — placed last so it's collapsed by default */}
            <details className="border rounded-lg">
              <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold select-none">
                Edit details
              </summary>
              <div className="p-3 pt-0">
                <EditDetails />
              </div>
            </details>
          </div>
        </aside>
      </main>

      <Toaster richColors position="bottom-right" />
    </div>
  );
}
