"use client";

import { useState, useCallback, useRef } from "react";
import { Download, Loader2, AlertCircle, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEditorStore } from "@/store/editor-store";
import { exportPng } from "@/lib/rendering/to-png";
import { exportPdf } from "@/lib/rendering/to-pdf";
import { exportMp4 } from "@/lib/rendering/to-mp4";

type Status = "idle" | "exporting" | "done" | "error";

export function useCardRef() {
  // Card element ref — shared with PreviewStage via a data attribute selector.
  // We use document.querySelector to grab it because PreviewStage clones/scales
  // for display; exporters need to render at the *target* dimensions.
  return useCallback(() => {
    return document.querySelector<HTMLElement>("[data-tweetsnap-card]");
  }, []);
}

export function ExportButton() {
  const state = useEditorStore((s) => s.state);
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [downloadUrl, setDownloadUrl] = useState<{ url: string; filename: string } | null>(null);
  const getCard = useCardRef();
  const downloadLinkRef = useRef<HTMLAnchorElement | null>(null);

  const onExport = async () => {
    const cardEl = getCard();
    if (!cardEl) {
      setStatus("error");
      setErrorMsg("Couldn't find the card to export. Try moving the preview into view first.");
      return;
    }
    setStatus("exporting");
    setProgress(0);
    setErrorMsg("");

    try {
      if (state.output.format === "png") {
        const blob = await exportPng(cardEl, state, (p) => setProgress(Math.round(p * 100)));
        triggerDownload(blob, `tweetsnap-${Date.now()}.png`);
      } else if (state.output.format === "pdf") {
        await exportPdf(cardEl, state);
      } else {
        const { blob, ext } = await exportMp4(cardEl, state, (frame, total) => {
          setProgress(Math.round((frame / total) * 100));
        });
        triggerDownload(blob, `tweetsnap-${Date.now()}.${ext}`);
      }
      setStatus("done");
      setProgress(100);
      setTimeout(() => setStatus("idle"), 1500);
    } catch (e) {
      setStatus("error");
      setErrorMsg(e instanceof Error ? e.message : "Export failed");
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
    setDownloadUrl({ url, filename });
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };

  return (
    <div className="space-y-2">
      <Button
        type="button"
        onClick={onExport}
        disabled={status === "exporting"}
        className="w-full h-10"
        size="lg"
      >
        {status === "exporting" ? (
          <>
            <Loader2 size={16} className="mr-2 animate-spin" />
            Exporting… {progress > 0 ? `${progress}%` : ""}
          </>
        ) : status === "done" ? (
          <>
            <Check size={16} className="mr-2" />
            Done
          </>
        ) : (
          <>
            <Download size={16} className="mr-2" />
            Export {state.output.format.toUpperCase()}
          </>
        )}
      </Button>

      {status === "error" && (
        <div
          role="alert"
          className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 rounded-md p-2"
        >
          <AlertCircle size={14} className="mt-0.5 flex-shrink-0" />
          <div>{errorMsg}</div>
        </div>
      )}

      {status === "exporting" && progress > 0 && (
        <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-foreground transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {downloadUrl && status === "done" && (
        <a
          ref={downloadLinkRef}
          href={downloadUrl.url}
          download={downloadUrl.filename}
          className="text-[11px] text-muted-foreground underline"
        >
          Download again
        </a>
      )}
    </div>
  );
}
