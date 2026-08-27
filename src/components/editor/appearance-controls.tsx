"use client";

import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Sun, Moon, Twitter } from "lucide-react";
import { useEditorStore } from "@/store/editor-store";
import { CORNER_RADIUS_RANGE } from "@/config/themes";
import { cn } from "@/lib/utils";
import type { ThemeMode, LogoStyle } from "@/models/editor";

/**
 * Appearance — three mutually-exclusive presets matching the reference app:
 *
 *   1. Light mode   → light theme + modern X close button
 *   2. Curve        → dark theme + modern X close button
 *   3. Classic bird → light theme + classic Twitter bird logo as the close
 *                     button (instead of the X mark)
 *
 * Clicking any of the three buttons sets BOTH the theme and logo style
 * atomically, so they always feel like a single preset (not two orthogonal
 * toggles). The user can still pick a different combo if they want by
 * clicking multiple — the last click wins, and Corner curve slider is
 * always available as an independent control below.
 */
export function AppearanceControls() {
  const appearance = useEditorStore((s) => s.state.appearance);
  const setTheme = useEditorStore((s) => s.setTheme);
  const setLogoStyle = useEditorStore((s) => s.setLogoStyle);
  const setCurve = useEditorStore((s) => s.setCurve);

  // Compute which preset is currently active based on (theme, logoStyle) combo.
  const activePreset: "light" | "curve" | "bird" =
    appearance.logoStyle === "classic"
      ? "bird"
      : appearance.theme === "dark"
        ? "curve"
        : "light";

  const setPreset = (preset: "light" | "curve" | "bird") => {
    const themeMap: Record<typeof preset, ThemeMode> = {
      light: "light",
      curve: "dark",
      bird: "light",
    };
    const logoMap: Record<typeof preset, LogoStyle> = {
      light: "current",
      curve: "current",
      bird: "classic",
    };
    setTheme(themeMap[preset]);
    setLogoStyle(logoMap[preset]);
  };

  return (
    <section className="space-y-3" aria-label="Appearance">
      <h2 className="text-sm font-semibold text-foreground">Appearance</h2>

      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => setPreset("light")}
          aria-pressed={activePreset === "light"}
          className={cn(
            "h-9 rounded-md text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors",
            activePreset === "light"
              ? "bg-foreground text-background border-foreground"
              : "bg-background text-foreground/70 border-border hover:bg-muted"
          )}
        >
          <Sun size={14} /> Light
        </button>
        <button
          type="button"
          onClick={() => setPreset("curve")}
          aria-pressed={activePreset === "curve"}
          className={cn(
            "h-9 rounded-md text-xs font-medium border flex items-center justify-center gap-1.5 transition-colors",
            activePreset === "curve"
              ? "bg-foreground text-background border-foreground"
              : "bg-background text-foreground/70 border-border hover:bg-muted"
          )}
        >
          <Moon size={14} /> Dark
        </button>
        <button
          type="button"
          onClick={() => setPreset("bird")}
          aria-pressed={activePreset === "bird"}
          title="Use classic Twitter bird logo"
          className={cn(
            "h-9 rounded-md text-xs font-medium border flex items-center justify-center transition-colors",
            activePreset === "bird"
              ? "bg-foreground text-background border-foreground"
              : "bg-background text-foreground/70 border-border hover:bg-muted"
          )}
        >
          <Twitter size={16} />
        </button>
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
    </section>
  );
}
