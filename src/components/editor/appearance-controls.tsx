"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Sun, Moon } from "lucide-react";
import { useEditorStore } from "@/store/editor-store";
import { CORNER_RADIUS_RANGE } from "@/config/themes";

export function AppearanceControls() {
  const appearance = useEditorStore((s) => s.state.appearance);
  const setTheme = useEditorStore((s) => s.setTheme);
  const setCurve = useEditorStore((s) => s.setCurve);
  const setLogoStyle = useEditorStore((s) => s.setLogoStyle);

  return (
    <section className="space-y-3" aria-label="Appearance">
      <h3 className="sr-only">Appearance</h3>

      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Theme</Label>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setTheme("light")}
            aria-pressed={appearance.theme === "light"}
            className={`h-9 rounded-md text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors ${
              appearance.theme === "light"
                ? "bg-foreground text-background border-foreground"
                : "bg-background text-foreground/70 border-border hover:bg-muted"
            }`}
          >
            <Sun size={14} /> Light
          </button>
          <button
            type="button"
            onClick={() => setTheme("dark")}
            aria-pressed={appearance.theme === "dark"}
            className={`h-9 rounded-md text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors ${
              appearance.theme === "dark"
                ? "bg-foreground text-background border-foreground"
                : "bg-background text-foreground/70 border-border hover:bg-muted"
            }`}
          >
            <Moon size={14} /> Dark
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="curve-slider" className="text-xs text-muted-foreground">Corner curve</Label>
          <span className="text-xs font-mono tabular-nums text-foreground">{appearance.curve}px</span>
        </div>
        <Slider
          id="curve-slider"
          value={[appearance.curve]}
          min={CORNER_RADIUS_RANGE.min}
          max={CORNER_RADIUS_RANGE.max}
          step={CORNER_RADIUS_RANGE.step}
          onValueChange={(v) => setCurve(v[0] ?? 0)}
          aria-label="Corner curve"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Logo style</Label>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setLogoStyle("current")}
            aria-pressed={appearance.logoStyle === "current"}
            className={`h-9 rounded-md text-xs font-medium border transition-colors ${
              appearance.logoStyle === "current"
                ? "bg-foreground text-background border-foreground"
                : "bg-background text-foreground/70 border-border hover:bg-muted"
            }`}
          >
            Current (X)
          </button>
          <button
            type="button"
            onClick={() => setLogoStyle("classic")}
            aria-pressed={appearance.logoStyle === "classic"}
            className={`h-9 rounded-md text-xs font-medium border transition-colors ${
              appearance.logoStyle === "classic"
                ? "bg-foreground text-background border-foreground"
                : "bg-background text-foreground/70 border-border hover:bg-muted"
            }`}
          >
            Classic (bird)
          </button>
        </div>
      </div>
    </section>
  );
}
