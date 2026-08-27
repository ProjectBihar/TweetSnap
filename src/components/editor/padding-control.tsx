"use client";

import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useEditorStore } from "@/store/editor-store";
import { PADDING_RANGE } from "@/config/themes";

export function PaddingControl() {
  const padding = useEditorStore((s) => s.state.appearance.padding);
  const setPadding = useEditorStore((s) => s.setPadding);

  // Map padding 16-96 to 0-100% for display.
  const pct = Math.round(
    ((padding - PADDING_RANGE.min) / (PADDING_RANGE.max - PADDING_RANGE.min)) * 100
  );

  return (
    <div className="space-y-2">
      <h2 className="text-sm font-semibold text-foreground">Padding</h2>
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">Tighter</span>
        <span className="text-xs font-mono font-medium tabular-nums bg-muted px-2 py-0.5 rounded">
          {pct}%
        </span>
        <span className="text-[11px] text-muted-foreground">Looser</span>
      </div>
      <Slider
        value={[padding]}
        min={PADDING_RANGE.min}
        max={PADDING_RANGE.max}
        step={PADDING_RANGE.step}
        onValueChange={(v) => setPadding(v[0] ?? 0)}
        aria-label="Card padding"
      />
    </div>
  );
}
