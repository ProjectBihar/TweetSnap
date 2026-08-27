"use client";

import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useEditorStore } from "@/store/editor-store";
import { TEXT_SIZE_RANGE } from "@/config/themes";

export function TextSizeControl() {
  const textSize = useEditorStore((s) => s.state.appearance.textSize);
  const setTextSize = useEditorStore((s) => s.setTextSize);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label htmlFor="text-size-slider" className="text-xs text-muted-foreground">Text size</Label>
        <span className="text-xs font-mono tabular-nums text-foreground">{textSize}px</span>
      </div>
      <Slider
        id="text-size-slider"
        value={[textSize]}
        min={TEXT_SIZE_RANGE.min}
        max={TEXT_SIZE_RANGE.max}
        step={TEXT_SIZE_RANGE.step}
        onValueChange={(v) => setTextSize(v[0] ?? 0)}
        aria-label="Text size"
      />
    </div>
  );
}
