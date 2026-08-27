"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useEditorStore } from "@/store/editor-store";
import { FIXTURE_POST } from "@/lib/fixtures";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { SourceInput } from "@/components/editor/source-input";
import { EditDetails } from "@/components/editor/edit-details";
import { OutputRatio } from "@/components/editor/output-ratio";
import { AppearanceControls } from "@/components/editor/appearance-controls";
import { StyleControls } from "@/components/editor/style-controls";
import { TextSizeControl } from "@/components/editor/text-size-control";
import { PaddingControl } from "@/components/editor/padding-control";
import { ThreadControls } from "@/components/editor/thread-controls";
import { FormatTabs } from "@/components/export/format-tabs";
import { ExportButton } from "@/components/export/export-button";
import { ThemeProvider } from "@/components/theme-provider";

// PreviewStage uses ResizeObserver + browser APIs — render client-only.
const PreviewStage = dynamic(
  () => import("@/components/preview/preview-stage").then((m) => m.PreviewStage),
  { ssr: false }
);

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const state = useEditorStore((s) => s.state);
  const loadPostIntoEditor = useEditorStore((s) => s.loadPostIntoEditor);

  // Hydrate persisted store on mount (we set skipHydration: true).
  useEffect(() => {
    useEditorStore.persist.rehydrate();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  // Seed with fixture on first mount if no post loaded yet — ensures the
  // canvas is never empty.
  useEffect(() => {
    if (mounted && !state.post && !state.content.text) {
      loadPostIntoEditor(FIXTURE_POST);
    }
  }, [mounted, state.post, state.content.text, loadPostIntoEditor]);

  // Apply theme class to <html> for shadcn dark variant.
  useEffect(() => {
    if (!mounted) return;
    const root = document.documentElement;
    if (state.appearance.theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
  }, [mounted, state.appearance.theme]);

  if (!mounted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-sm text-muted-foreground">Loading TweetSnap…</div>
      </div>
    );
  }

  return (
    <ThemeProvider>
      <div className="min-h-screen flex flex-col bg-background">
        {/* Header */}
        <header className="border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-30">
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-md bg-foreground flex items-center justify-center">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <path d="M3 3L21 21M21 3L3 21" stroke="white" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </div>
              <h1 className="text-base font-semibold tracking-tight">TweetSnap</h1>
              <span className="ml-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                Beta
              </span>
            </div>
            <div className="text-xs text-muted-foreground hidden sm:block">
              $0 forever · single user
            </div>
          </div>
        </header>

        {/* Main content — two-column responsive */}
        <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-6 h-[calc(100vh-7rem)]">
            {/* Preview */}
            <div className="min-h-[400px] lg:min-h-0">
              <PreviewStage state={state} />
            </div>

            {/* Settings panel */}
            <aside
              aria-label="Editor controls"
              className="overflow-y-auto pr-1 -mr-1 max-h-[calc(100vh-7rem)]"
              style={{ scrollbarWidth: "thin" }}
            >
              <div className="space-y-5">
                <SourceInput />

                <Accordion type="multiple" defaultValue={["details", "ratio", "appearance", "thread", "export"]} className="space-y-2">
                  <AccordionItem value="details" className="border rounded-lg px-3">
                    <AccordionTrigger className="text-sm font-semibold py-3">Edit details</AccordionTrigger>
                    <AccordionContent className="pt-2">
                      <EditDetails />
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="ratio" className="border rounded-lg px-3">
                    <AccordionTrigger className="text-sm font-semibold py-3">Output ratio</AccordionTrigger>
                    <AccordionContent className="pt-2">
                      <OutputRatio />
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="appearance" className="border rounded-lg px-3">
                    <AccordionTrigger className="text-sm font-semibold py-3">Appearance</AccordionTrigger>
                    <AccordionContent className="pt-2 space-y-4">
                      <AppearanceControls />
                      <StyleControls />
                      <TextSizeControl />
                      <PaddingControl />
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="thread" className="border rounded-lg px-3">
                    <AccordionTrigger className="text-sm font-semibold py-3">Thread &amp; quote</AccordionTrigger>
                    <AccordionContent className="pt-2">
                      <ThreadControls />
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="export" className="border rounded-lg px-3">
                    <AccordionTrigger className="text-sm font-semibold py-3">Export</AccordionTrigger>
                    <AccordionContent className="pt-2 space-y-3">
                      <FormatTabs />
                      <ExportButton />
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </div>
            </aside>
          </div>
        </main>
      </div>
    </ThemeProvider>
  );
}
