"use client";

import { useEffect, useState, useRef } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { Download, Copy, Sparkles, RotateCcw } from "lucide-react";
import { useEditorStore } from "@/store/editor-store";
import { FIXTURE_POST, ALL_FIXTURES } from "@/lib/fixtures";
import { resolveRatio } from "@/config/ratios";
import { Button } from "@/components/ui/button";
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

const PreviewStage = dynamic(
  () => import("@/components/preview/preview-stage").then((m) => m.PreviewStage),
  { ssr: false }
);

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const state = useEditorStore((s) => s.state);
  const loadPostIntoEditor = useEditorStore((s) => s.loadPostIntoEditor);
  const setSourceUrl = useEditorStore((s) => s.setSourceUrl);
  const setTextSize = useEditorStore((s) => s.setTextSize);
  const setPadding = useEditorStore((s) => s.setPadding);
  const setRatio = useEditorStore((s) => s.setRatio);

  // Hydrate persisted store on mount.
  useEffect(() => {
    useEditorStore.persist.rehydrate();
    setMounted(true);
  }, []);

  // Seed with fixture on first mount.
  useEffect(() => {
    if (mounted && !state.post && !state.content.text) {
      loadPostIntoEditor(FIXTURE_POST);
    }
  }, [mounted, state.post, state.content.text, loadPostIntoEditor]);

  // Dev-only: load a fixture via ?fixture=<key> URL param (for testing).
  useEffect(() => {
    if (!mounted) return;
    const params = new URLSearchParams(window.location.search);
    const key = params.get("fixture");
    if (key && ALL_FIXTURES[key]) {
      loadPostIntoEditor(ALL_FIXTURES[key]);
    }
  }, [mounted, loadPostIntoEditor]);

  // Auto-fetch from ?url=<tweet-url> query param (for testing + shareable links).
  useEffect(() => {
    if (!mounted) return;
    const params = new URLSearchParams(window.location.search);
    const url = params.get("url");
    if (url) {
      setSourceUrl(url);
    }
  }, [mounted, setSourceUrl]);

  // NOTE: The card theme is decoupled from the page chrome theme.
  // The page chrome (header, sidebar, preview bg) stays on its current
  // light theme regardless of the card's appearance.theme setting.
  // The card's theme is applied locally inside PostCard via inline styles.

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
        const blob = await exportPng(cardEl, state, (p) => setExportProgress(Math.round(p * 100)));
        triggerDownload(blob, `tweetsnap-${Date.now()}.png`);
        toast.success("PNG downloaded");
      } else if (state.output.format === "pdf") {
        await exportPdf(cardEl, state);
        toast.success("Print dialog opened — choose 'Save as PDF'");
      } else {
        toast.info("Capturing video — this may take a minute...", { duration: 5000 });
        const { blob, ext } = await exportMp4(cardEl, state, (f, total) => {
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
      const bf = computeBestFit(state, 1200, 1200);
      const fit = shrinkToFit(state, bf.ratioId);
      setTextSize(fit.textSize);
      setPadding(fit.padding);
      setRatio(bf.ratioId);
      toast.success(`Best fit: ${bf.ratioId}`);
    } else {
      const fit = shrinkToFit(state, state.output.ratio);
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

  if (!mounted) {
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
      : state.output.format === "pdf" ? "Download PDF"
        : "Download video";

  return (
    <div className="h-screen flex flex-col bg-[#EAE6E0] overflow-hidden">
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
            onClick={onExport}
            disabled={exporting}
            size="sm"
            className="h-9 bg-foreground hover:bg-foreground/90"
          >
            {exporting ? (
              <>
                <div className="h-3.5 w-3.5 mr-1.5 rounded-full border-2 border-current border-r-transparent animate-spin" />
                {exportProgress}%
              </>
            ) : (
              <>
                <Download size={14} className="mr-1.5" />
                {downloadLabel}
              </>
            )}
          </Button>
          <Button variant="outline" size="icon" className="h-9 w-9" disabled aria-label="Copy image">
            <Copy size={14} />
          </Button>
        </div>
      </header>

      {/* Main — two-column, no page scroll */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_380px] overflow-hidden">
        {/* Preview area */}
        <section className="relative bg-[#EAE6E0] overflow-hidden">
          <PreviewStage state={state} />
        </section>

        {/* Control panel — scrolls internally */}
        <aside
          aria-label="Editor controls"
          className="bg-white border-l border-border overflow-y-auto"
          style={{ scrollbarWidth: "thin" }}
        >
          <div className="p-5 space-y-5">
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
