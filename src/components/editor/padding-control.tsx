"use client";

import { Slider } from "@/components/ui/slider";
import { useEditorStore } from "@/store/editor-store";
import { PADDING_RANGE } from "@/config/themes";

export function PaddingControl() {
  const padding = useEditorStore((s) => s.state.appearance.padding);
  const setPadding = useEditorStore((s) => s.setPadding);

  // The padding value IS the percentage (50-180, default 100).
  // No conversion needed — display it directly.
  return (
    <div className="space-y-2">
      <h2 className="text-sm font-semibold text-foreground">Padding</h2>
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">Tighter</span>
        <span className="text-xs font-mono font-medium tabular-nums bg-muted px-2 py-0.5 rounded">
          {padding}%
        </span>
        <span className="text-[11px] text-muted-foreground">Looser</span>
      </div>
      <Slider
        value={[padding]}
        min={PADDING_RANGE.min}
        max={PADDING_RANGE.max}
        step={1}
        onValueChange={(v) => setPadding(v[0] ?? PADDING_RANGE.min)}
        aria-label="Card padding"
      />
    </div>
  );
}
