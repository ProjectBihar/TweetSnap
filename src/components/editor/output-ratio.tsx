"use client";

import { useEditorStore } from "@/store/editor-store";
import { RATIO_ORDER, RATIOS } from "@/config/ratios";
import { cn } from "@/lib/utils";

export function OutputRatio() {
  const ratio = useEditorStore((s) => s.state.output.ratio);
  const setRatio = useEditorStore((s) => s.setRatio);

  const sizes = RATIO_ORDER.slice(0, 3); // Compact, Standard, Wide
  const aspects = RATIO_ORDER.slice(3); // 9:16, 1:1, 4:5, Auto

  return (
    <section className="space-y-2" aria-label="Output ratio">
      <h2 className="text-sm font-semibold text-foreground">Output ratio</h2>
      <div className="grid grid-cols-3 gap-1.5">
        {sizes.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setRatio(id)}
            aria-pressed={ratio === id}
            className={cn(
              "h-8 rounded-md text-xs font-medium border transition-colors",
              ratio === id
                ? "bg-foreground text-background border-foreground"
                : "bg-background text-foreground/70 border-border hover:bg-muted"
            )}
          >
            {RATIOS[id as keyof typeof RATIOS]?.name ?? id}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {aspects.map((id) => {
          const isActive = ratio === id;
          const label = id === "best-fit" ? "Auto" : RATIOS[id as keyof typeof RATIOS]?.name ?? id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setRatio(id)}
              aria-pressed={isActive}
              title={id === "best-fit" ? "Auto: pick the best ratio" : RATIOS[id as keyof typeof RATIOS]?.hint}
              className={cn(
                "h-8 rounded-md text-xs font-medium border transition-colors flex items-center justify-center gap-1",
                isActive
                  ? "bg-foreground text-background border-foreground"
                  : "bg-background text-foreground/70 border-border hover:bg-muted"
              )}
            >
              {id !== "best-fit" && (
                <span
                  className="inline-block border border-current rounded-sm"
                  style={{
                    width: 8,
                    height: id === "9-16" ? 12 : id === "4-5" ? 10 : 8,
                  }}
                />
              )}
              {label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
