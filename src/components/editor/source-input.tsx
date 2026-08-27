"use client";

import { useState, useEffect, useCallback } from "react";
import { Loader2, AlertCircle, ClipboardPaste, Link as LinkIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useEditorStore } from "@/store/editor-store";
import { fetchPostFromUrl } from "@/lib/fetch/client";
import { parseTweetUrl } from "@/lib/fetch/urls";
import { ALL_FIXTURES } from "@/lib/fixtures";

export function SourceInput() {
  const state = useEditorStore((s) => s.state);
  const setSourceUrl = useEditorStore((s) => s.setSourceUrl);
  const loadPostIntoEditor = useEditorStore((s) => s.loadPostIntoEditor);

  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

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
    return () => clearTimeout(timer);
  }, [state.sourceUrl, doFetch]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const onPasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setSourceUrl(text.trim());
    } catch {
      // clipboard read denied — ignore silently
    }
  };

  const loadFixtureByKey = (key: string) => {
    const post = ALL_FIXTURES[key];
    if (!post) return;
    setSourceUrl("");
    loadPostIntoEditor(post);
    setStatus("ok");
    setErrorMsg("");
  };

  return (
    <section className="space-y-2" aria-label="Source">
      <h2 className="text-sm font-semibold text-foreground">Source</h2>
      <div className="relative">
        <LinkIcon
          size={14}
          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
        />
        <Input
          type="url"
          inputMode="url"
          placeholder="Paste tweet URL"
          value={state.sourceUrl}
          onChange={(e) => setSourceUrl(e.target.value)}
          aria-label="Tweet URL"
          className="h-9 pl-8 pr-20 text-sm"
        />
        <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          <button
            type="button"
            aria-label="Paste from clipboard"
            onClick={onPasteFromClipboard}
            className="p-1.5 rounded hover:bg-muted text-muted-foreground"
          >
            <ClipboardPaste size={13} />
          </button>
          {state.sourceUrl && (
            <button
              type="button"
              aria-label="Clear"
              onClick={() => {
                setSourceUrl("");
                setStatus("idle");
                setErrorMsg("");
              }}
              className="px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {status === "loading" && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 size={12} className="animate-spin" />
          Fetching…
        </div>
      )}
      {status === "ok" && (
        <div className="text-xs text-emerald-600 dark:text-emerald-400">
          Loaded — fields below are editable.
        </div>
      )}
      {status === "error" && (
        <div
          role="alert"
          className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 rounded-md p-2"
        >
          <AlertCircle size={12} className="mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-medium">Couldn&apos;t auto-fetch — fill in manually below.</p>
            <p className="opacity-80 mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Fixture quick-loader — comprehensive test cases. */}
      <div className="space-y-1.5 pt-1">
        <span className="text-[11px] uppercase tracking-wide text-muted-foreground">Demo fixtures</span>
        <div className="flex flex-wrap gap-1">
          {Object.keys(ALL_FIXTURES).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => loadFixtureByKey(key)}
              className="h-6 px-2 rounded text-[11px] font-medium border bg-background text-foreground/70 border-border hover:bg-muted transition-colors"
            >
              {key}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
