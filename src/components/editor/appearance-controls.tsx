"use client";

import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Sun, Moon, Twitter, X } from "lucide-react";
import { useEditorStore } from "@/store/editor-store";
import { CORNER_RADIUS_RANGE } from "@/config/themes";
import { cn } from "@/lib/utils";

/**
 * Appearance — two single-pill flip buttons + a corner-curve slider.
 *
 * 1. Theme flip pill: shows the CURRENT state ("☀ Light" / "🌙 Dark"),
 *    clicking flips it. Affects ONLY the tweet card — the page chrome
 *    (header, sidebar, preview background) stays on its current theme.
 *
 * 2. Logo flip pill: shows the CURRENT state ("𝕏 Current" / "🐦 Classic"),
 *    clicking flips the close-button logo on the tweet card.
 *
 * The pill displays both states stacked horizontally with a sliding highlight;
 * clicking anywhere on the pill flips to the opposite state.
 */
export function AppearanceControls() {
  const appearance = useEditorStore((s) => s.state.appearance);
  const setTheme = useEditorStore((s) => s.setTheme);
  const setLogoStyle = useEditorStore((s) => s.setLogoStyle);
  const setCurve = useEditorStore((s) => s.setCurve);

  const isDark = appearance.theme === "dark";
  const isClassic = appearance.logoStyle === "classic";

  return (
    <section className="space-y-3" aria-label="Appearance">
      <h2 className="text-sm font-semibold text-foreground">Appearance</h2>

      {/* Theme flip pill — affects only the card, not the page chrome */}
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Card theme</Label>
        <button
          type="button"
          onClick={() => setTheme(isDark ? "light" : "dark")}
          aria-label={`Card theme: ${isDark ? "Dark" : "Light"} (click to flip)`}
          aria-pressed={isDark}
          className={cn(
            "relative w-full h-9 rounded-md border flex items-center text-xs font-medium overflow-hidden transition-colors",
            "bg-background border-border"
          )}
        >
          {/* Sliding highlight */}
          <div
            className={cn(
              "absolute inset-y-0.5 w-[calc(50%-2px)] rounded-[5px] bg-foreground transition-transform duration-200 ease-out",
              isDark ? "translate-x-[calc(100%+4px)]" : "translate-x-0.5"
            )}
          />
          {/* Light label */}
          <span
            className={cn(
              "relative z-10 flex-1 flex items-center justify-center gap-1.5 transition-colors",
              !isDark ? "text-background" : "text-foreground/70"
            )}
          >
            <Sun size={13} /> Light
          </span>
          {/* Dark label */}
          <span
            className={cn(
              "relative z-10 flex-1 flex items-center justify-center gap-1.5 transition-colors",
              isDark ? "text-background" : "text-foreground/70"
            )}
          >
            <Moon size={13} /> Dark
          </span>
        </button>
        <p className="text-[11px] text-muted-foreground">
          Only affects the tweet card, not the rest of the screen.
        </p>
      </div>

      {/* Logo flip pill */}
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Logo</Label>
        <button
          type="button"
          onClick={() => setLogoStyle(isClassic ? "current" : "classic")}
          aria-label={`Logo: ${isClassic ? "Classic bird" : "Current X"} (click to flip)`}
          aria-pressed={isClassic}
          className={cn(
            "relative w-full h-9 rounded-md border flex items-center text-xs font-medium overflow-hidden transition-colors",
            "bg-background border-border"
          )}
        >
          <div
            className={cn(
              "absolute inset-y-0.5 w-[calc(50%-2px)] rounded-[5px] bg-foreground transition-transform duration-200 ease-out",
              isClassic ? "translate-x-[calc(100%+4px)]" : "translate-x-0.5"
            )}
          />
          {/* X (Current) */}
          <span
            className={cn(
              "relative z-10 flex-1 flex items-center justify-center gap-1.5 transition-colors",
              !isClassic ? "text-background" : "text-foreground/70"
            )}
          >
            <X size={13} /> Current
          </span>
          {/* Bird (Classic) */}
          <span
            className={cn(
              "relative z-10 flex-1 flex items-center justify-center gap-1.5 transition-colors",
              isClassic ? "text-background" : "text-foreground/70"
            )}
          >
            <Twitter size={14} /> Classic
          </span>
        </button>
      </div>

      {/* Corner curve slider (unchanged) */}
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
