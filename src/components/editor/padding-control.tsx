"use client";

import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useEditorStore } from "@/store/editor-store";
import { PADDING_RANGE } from "@/config/themes";

export function PaddingControl() {
  const padding = useEditorStore((s) => s.state.appearance.padding);
  const setPadding = useEditorStore((s) => s.setPadding);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label htmlFor="padding-slider" className="text-xs text-muted-foreground">Padding</Label>
        <span className="text-xs font-mono tabular-nums text-foreground">{padding}px</span>
      </div>
      <Slider
        id="padding-slider"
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
