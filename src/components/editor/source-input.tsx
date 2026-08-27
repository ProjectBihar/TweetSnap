"use client";

import { useState, useEffect, useCallback } from "react";
import { Loader2, Link as LinkIcon, AlertCircle, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useEditorStore } from "@/store/editor-store";
import { fetchPostFromUrl } from "@/lib/fetch/client";
import { parseTweetUrl } from "@/lib/fetch/urls";
import { FIXTURE_POST, FIXTURE_THREAD, FIXTURE_QUOTE } from "@/lib/fixtures";
import { cn } from "@/lib/utils";

export function SourceInput() {
  const state = useEditorStore((s) => s.state);
  const setSourceUrl = useEditorStore((s) => s.setSourceUrl);
  const loadPostIntoEditor = useEditorStore((s) => s.loadPostIntoEditor);

  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [debouncedUrl, setDebouncedUrl] = useState("");

  const doFetch = useCallback(async (url: string) => {
    const result = await fetchPostFromUrl(url);
    if (result.ok) {
      loadPostIntoEditor(result.post);
      setStatus("ok");
      setErrorMsg("");
    } else {
      setStatus("error");
      setErrorMsg(result.error);
    }
  }, [loadPostIntoEditor]);

  // Debounce URL fetch on paste.
  // The synchronous setState calls here are intentional — they reflect URL
  // validation status immediately rather than after the debounce window.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!state.sourceUrl) {
      setStatus("idle");
      setErrorMsg("");
      return;
    }
    const parsed = parseTweetUrl(state.sourceUrl);
    if (!parsed.ok) {
      setStatus("error");
      setErrorMsg(parsed.error || "Invalid URL");
      return;
    }
    setStatus("loading");
    setErrorMsg("");
    const timer = setTimeout(() => {
      void doFetch(state.sourceUrl);
    }, 600);
    setDebouncedUrl(state.sourceUrl);
    return () => clearTimeout(timer);
  }, [state.sourceUrl, doFetch]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const loadFixture = (kind: "single" | "thread" | "quote") => {
    const post = kind === "single" ? FIXTURE_POST : kind === "thread" ? FIXTURE_THREAD : FIXTURE_QUOTE;
    setSourceUrl("");
    loadPostIntoEditor(post);
    setStatus("ok");
    setErrorMsg("");
  };

  return (
    <section className="space-y-3" aria-label="Source">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Source</h3>
        <span className="text-xs text-muted-foreground">Paste a tweet URL</span>
      </div>
      <div className="relative">
        <LinkIcon
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
        />
        <Input
          type="url"
          inputMode="url"
          placeholder="https://x.com/user/status/123..."
          value={state.sourceUrl}
          onChange={(e) => setSourceUrl(e.target.value)}
          aria-label="Tweet URL"
          className="pl-9 pr-9"
        />
        {state.sourceUrl && (
          <button
            type="button"
            aria-label="Clear URL"
            onClick={() => {
              setSourceUrl("");
              setStatus("idle");
              setErrorMsg("");
            }}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md hover:bg-muted text-muted-foreground"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Status line */}
      {status === "loading" && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 size={14} className="animate-spin" />
          Fetching post…
        </div>
      )}
      {status === "ok" && debouncedUrl && (
        <div className="text-xs text-emerald-600 dark:text-emerald-400">
          Loaded — every field below is editable.
        </div>
      )}
      {status === "error" && (
        <div
          role="alert"
          className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 rounded-md p-2"
        >
          <AlertCircle size={14} className="mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-medium">Couldn&apos;t auto-fetch — fill in manually below.</p>
            <p className="opacity-80 mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Fixture quick-loaders — useful for demo + offline */}
      <div className="flex flex-wrap gap-1.5 pt-1">
        <span className="text-[11px] uppercase tracking-wide text-muted-foreground mr-1 self-center">Demo:</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => loadFixture("single")}
          className={cn("h-7 text-xs px-2.5")}
        >
          Single
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => loadFixture("thread")}
          className="h-7 text-xs px-2.5"
        >
          Thread
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => loadFixture("quote")}
          className="h-7 text-xs px-2.5"
        >
          Quote
        </Button>
      </div>
    </section>
  );
}
