"use client";

import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useEditorStore } from "@/store/editor-store";
import { TEXT_SIZE_RANGE } from "@/config/themes";

export function TextSizeControl() {
  const textSize = useEditorStore((s) => s.state.appearance.textSize);
  const setTextSize = useEditorStore((s) => s.setTextSize);

  return (
    <div className="space-y-2">
      <h2 className="text-sm font-semibold text-foreground">Text size</h2>
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">Smaller</span>
        <span className="text-xs font-mono font-medium tabular-nums bg-muted px-2 py-0.5 rounded">
          {textSize}px
        </span>
        <span className="text-[11px] text-muted-foreground">Larger</span>
      </div>
      <Slider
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
