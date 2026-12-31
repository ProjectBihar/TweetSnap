"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { AlertCircle, ClipboardPaste, Link as LinkIcon, RefreshCw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useEditorStore } from "@/store/editor-store";
import { fetchPostFromUrl } from "@/lib/fetch/client";
import { extractTweetUrl, parseTweetUrl } from "@/lib/fetch/urls";

function resolveInputUrl(raw: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  if (parseTweetUrl(trimmed).ok) return trimmed;
  return extractTweetUrl(trimmed) ?? trimmed;
}

export function SourceInput() {
  const state = useEditorStore((s) => s.state);
  const setSourceUrl = useEditorStore((s) => s.setSourceUrl);
  const loadPostIntoEditor = useEditorStore((s) => s.loadPostIntoEditor);
  const setFetchStatus = useEditorStore((s) => s.setFetchStatus);

  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const doFetch = useCallback(
    async (url: string, signal: AbortSignal, bypassCache = false) => {
      setFetchStatus("loading");
      const result = await fetchPostFromUrl(url, signal, { bypassCache });
      if (signal.aborted || (!result.ok && result.reason === "aborted")) return;
      if (result.ok) {
        loadPostIntoEditor(result.post);
        setStatus("ok");
        setFetchStatus("ok");
        setErrorMsg("");
      } else {
        setStatus("error");
        setFetchStatus("error");
        setErrorMsg(result.error);
      }
    },
    [loadPostIntoEditor, setFetchStatus]
  );

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!state.sourceUrl) {
      setStatus("idle");
      setErrorMsg("");
      setFetchStatus("idle");
      return;
    }
    const candidate = resolveInputUrl(state.sourceUrl);
    const parsed = parseTweetUrl(candidate);
    if (!parsed.ok) {
      setStatus("error");
      setFetchStatus("error");
      setErrorMsg(parsed.error || "Invalid URL");
      return;
    }
    if (candidate !== state.sourceUrl) {
      setSourceUrl(candidate);
      return;
    }
    setStatus("loading");
    setFetchStatus("loading");
    setErrorMsg("");
    const ac = new AbortController();
    abortRef.current = ac;
    const timer = setTimeout(() => {
      void doFetch(candidate, ac.signal, false);
    }, 600);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [state.sourceUrl, doFetch, setFetchStatus, setSourceUrl]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const onPasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setSourceUrl(resolveInputUrl(text));
    } catch {
      // clipboard read denied — ignore silently
    }
  };

  const onRefresh = () => {
    const candidate = resolveInputUrl(state.sourceUrl);
    if (!parseTweetUrl(candidate).ok) return;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setStatus("loading");
    setErrorMsg("");
    void doFetch(candidate, ac.signal, true);
  };

  const canRefresh = parseTweetUrl(resolveInputUrl(state.sourceUrl)).ok && status !== "loading";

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
          onChange={(e) => setSourceUrl(resolveInputUrl(e.target.value))}
          aria-label="Tweet URL"
          className="h-9 pl-8 pr-24 text-sm"
        />
        <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {state.sourceUrl && (
            <button
              type="button"
              aria-label="Refresh post"
              title="Re-fetch post (bypass cache)"
              disabled={!canRefresh}
              onClick={onRefresh}
              className="p-1.5 rounded hover:bg-muted text-muted-foreground disabled:opacity-40"
            >
              <RefreshCw size={13} className={status === "loading" ? "animate-spin" : ""} />
            </button>
          )}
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
                abortRef.current?.abort();
                setSourceUrl("");
                setStatus("idle");
                setFetchStatus("idle");
                setErrorMsg("");
              }}
              className="px-1.5 py-1 text-xs text-muted-foreground hover:text-foreground"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {status === "ok" && (
        <div className={`text-xs ${state.post?.textMayBeTruncated ? "text-amber-700" : "text-emerald-600"}`}>
          {state.post?.textMayBeTruncated
            ? "Loaded, but this long post may be shortened by the fallback provider — check the editable text below."
            : "Loaded — fields below are editable."}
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
    </section>
  );
}
