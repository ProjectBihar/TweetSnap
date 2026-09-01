"use client";

import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { useEditorStore } from "@/store/editor-store";
import { TEXT_SIZE_RANGE, PADDING_RANGE, CORNER_RADIUS_RANGE } from "@/config/themes";

/**
 * Sizing & Spacing — groups all three slider controls together:
 *   1. Text size (12-44px)
 *   2. Corner curve (0-48px)
 *   3. Padding (50-180%)
 *
 * These are the "fine-tuning" controls that adjust the card's visual
 * proportions. They share the two-axis scaling model (text size affects
 * fonts/icons/spacing, padding affects spacing/border-radius).
 */
export function SizingSpacingControls() {
  const textSize = useEditorStore((s) => s.state.appearance.textSize);
  const setTextSize = useEditorStore((s) => s.setTextSize);
  const curve = useEditorStore((s) => s.state.appearance.curve);
  const setCurve = useEditorStore((s) => s.setCurve);
  const padding = useEditorStore((s) => s.state.appearance.padding);
  const setPadding = useEditorStore((s) => s.setPadding);

  return (
    <section className="space-y-3" aria-label="Sizing and spacing">
      <h2 className="text-sm font-semibold text-foreground">Sizing &amp; spacing</h2>

      {/* Text size slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label className="text-xs text-muted-foreground">Text size</Label>
          <span className="text-xs font-mono font-medium tabular-nums bg-muted px-2 py-0.5 rounded">
            {textSize}px
          </span>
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

      {/* Corner curve slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label className="text-xs text-muted-foreground">Corner curve</Label>
          <span className="text-xs font-mono font-medium tabular-nums bg-muted px-2 py-0.5 rounded">
            {curve}px
          </span>
        </div>
        <Slider
          value={[curve]}
          min={CORNER_RADIUS_RANGE.min}
          max={CORNER_RADIUS_RANGE.max}
          step={CORNER_RADIUS_RANGE.step}
          onValueChange={(v) => setCurve(v[0] ?? 0)}
          aria-label="Corner curve"
        />
      </div>

      {/* Padding slider */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label className="text-xs text-muted-foreground">Padding</Label>
          <span className="text-xs font-mono font-medium tabular-nums bg-muted px-2 py-0.5 rounded">
            {padding}%
          </span>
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
    </section>
  );
}
