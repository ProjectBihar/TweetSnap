"use client";

import { Image as ImageIcon, FileText, Video } from "lucide-react";
import { useEditorStore } from "@/store/editor-store";
import type { ExportFormat } from "@/models/editor";
import { cn } from "@/lib/utils";

const FORMATS: { id: ExportFormat; label: string; icon: typeof ImageIcon; hint: string }[] = [
  { id: "png", label: "PNG", icon: ImageIcon, hint: "Raster image, 3x DPR" },
  { id: "pdf", label: "PDF", icon: FileText, hint: "Save as PDF — custom page size, turn off headers" },
  { id: "mp4", label: "MP4", icon: Video, hint: "Original video for video tweets · styled card animation (full length) otherwise" },
];

export function FormatTabs({ compact = false }: { compact?: boolean }) {
  const format = useEditorStore((s) => s.state.output.format);
  const setFormat = useEditorStore((s) => s.setFormat);

  if (compact) {
    return (
      <div className="flex items-center bg-muted rounded-md p-0.5 gap-0.5">
        {FORMATS.map((f) => {
          const isActive = format === f.id;
          const Icon = f.icon;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFormat(f.id)}
              aria-pressed={isActive}
              title={f.hint}
              className={cn(
                "h-8 px-2.5 rounded text-xs font-medium transition-colors flex items-center gap-1",
                isActive
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon size={12} />
              {f.label}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <section className="space-y-2" aria-label="Export format">
      <h3 className="sr-only">Export</h3>
      <div className="grid grid-cols-3 gap-1.5">
        {FORMATS.map((f) => {
          const isActive = format === f.id;
          const Icon = f.icon;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFormat(f.id)}
              aria-pressed={isActive}
              title={f.hint}
              className={cn(
                "h-14 rounded-md border flex flex-col items-center justify-center gap-1 transition-colors",
                isActive
                  ? "bg-foreground text-background border-foreground"
                  : "bg-background text-foreground/70 border-border hover:bg-muted"
              )}
            >
              <Icon size={16} />
              <span className="text-xs font-medium">{f.label}</span>
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-muted-foreground">
        {FORMATS.find((f) => f.id === format)?.hint}
      </p>
    </section>
  );
}
