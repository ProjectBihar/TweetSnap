"use client";

import { Label } from "@/components/ui/label";
import { useEditorStore } from "@/store/editor-store";
import { cn } from "@/lib/utils";

export function StyleControls() {
  const style = useEditorStore((s) => s.state.appearance.style);
  const setStylePreset = useEditorStore((s) => s.setStylePreset);

  return (
    <section className="space-y-2" aria-label="Style preset">
      <h2 className="text-sm font-semibold text-foreground">Style</h2>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => setStylePreset("standard")}
          aria-pressed={style === "standard"}
          className={cn(
            "h-9 rounded-md text-xs font-medium border transition-colors",
            style === "standard"
              ? "bg-foreground text-background border-foreground"
              : "bg-background text-foreground/70 border-border hover:bg-muted"
          )}
        >
          Standard
        </button>
        <button
          type="button"
          onClick={() => setStylePreset("minimalist")}
          aria-pressed={style === "minimalist"}
          className={cn(
            "h-9 rounded-md text-xs font-medium border transition-colors",
            style === "minimalist"
              ? "bg-foreground text-background border-foreground"
              : "bg-background text-foreground/70 border-border hover:bg-muted"
          )}
        >
          Minimalist
        </button>
      </div>
    </section>
  );
}
