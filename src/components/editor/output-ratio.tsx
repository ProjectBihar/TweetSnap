"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useEditorStore } from "@/store/editor-store";
import { RATIO_ORDER, RATIOS } from "@/config/ratios";
import { cn } from "@/lib/utils";
import { BestFitButton } from "./edit-details";

export function OutputRatio() {
  const ratio = useEditorStore((s) => s.state.output.ratio);
  const setRatio = useEditorStore((s) => s.setRatio);

  return (
    <section className="space-y-3" aria-label="Output ratio">
      <div className="flex items-center justify-between">
        <h3 className="sr-only">Output ratio</h3>
        <span className="text-xs text-muted-foreground">
          {ratio === "best-fit" ? "auto" : `${RATIOS[ratio as keyof typeof RATIOS]?.width}×${RATIOS[ratio as keyof typeof RATIOS]?.height}`}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {RATIO_ORDER.map((id) => {
          const isActive = ratio === id;
          const label = id === "best-fit" ? "Auto" : RATIOS[id as keyof typeof RATIOS]?.name ?? id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setRatio(id)}
              aria-pressed={isActive}
              className={cn(
                "h-9 rounded-md text-xs font-medium border transition-colors",
                isActive
                  ? "bg-foreground text-background border-foreground"
                  : "bg-background text-foreground/70 border-border hover:bg-muted"
              )}
              title={id === "best-fit" ? "Auto: pick the best ratio for the content" : `${RATIOS[id as keyof typeof RATIOS]?.hint}`}
            >
              {label}
            </button>
          );
        })}
      </div>
      <BestFitButton />
    </section>
  );
}
