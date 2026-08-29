"use client";

import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Sun, Moon, Twitter, X, Ban } from "lucide-react";
import { useEditorStore } from "@/store/editor-store";
import { CORNER_RADIUS_RANGE } from "@/config/themes";
import { BrandingMode } from "@/models/editor";
import { cn } from "@/lib/utils";

/**
 * Branding selector — a 3-state radio-group for choosing which platform
 * logo (if any) appears in the PostCard's top-right corner.
 *
 * Modes:
 *   TWITTER_BIRD — Classic Twitter bird (18×18, Twitter blue)
 *   X_LOGO       — Official X logo (27×27, near-black)
 *   NONE         — No platform icon at all
 *
 * Interaction:
 *   - Radio-group semantics (only one active at a time)
 *   - Arrow-key navigation between options
 *   - Active state: filled background, high-contrast foreground
 *   - Inactive state: neutral border, neutral background
 *   - All buttons: same dimensions, border radius, hover/active/transition
 *
 * The Lucide Ban icon is used ONLY inside this selector UI (for the "None"
 * option) — it never appears in the rendered PostCard.
 */

type BrandingOption = {
  value: BrandingMode;
  label: string;
  ariaLabel: string;
  icon: React.ReactNode;
};

const BRANDING_OPTIONS: BrandingOption[] = [
  {
    value: BrandingMode.TWITTER_BIRD,
    label: "Bird",
    ariaLabel: "Classic Twitter Bird",
    icon: <Twitter size={14} />,
  },
  {
    value: BrandingMode.X_LOGO,
    label: "X",
    ariaLabel: "X Logo",
    icon: <X size={13} />,
  },
  {
    value: BrandingMode.NONE,
    label: "None",
    ariaLabel: "No Platform Icon",
    icon: <Ban size={14} />,
  },
];

function BrandingSelector() {
  const brandingMode = useEditorStore((s) => s.state.appearance.brandingMode);
  const setBrandingMode = useEditorStore((s) => s.setBrandingMode);

  const activeIndex = BRANDING_OPTIONS.findIndex((o) => o.value === brandingMode);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      const next = (activeIndex + 1) % BRANDING_OPTIONS.length;
      setBrandingMode(BRANDING_OPTIONS[next].value);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      const prev = (activeIndex - 1 + BRANDING_OPTIONS.length) % BRANDING_OPTIONS.length;
      setBrandingMode(BRANDING_OPTIONS[prev].value);
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label="Platform branding"
      className="grid grid-cols-3 gap-1.5"
      onKeyDown={handleKeyDown}
    >
      {BRANDING_OPTIONS.map((option) => {
        const isActive = option.value === brandingMode;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={option.ariaLabel}
            onClick={() => setBrandingMode(option.value)}
            className={cn(
              "h-9 rounded-md border flex items-center justify-center gap-1.5 text-xs font-medium transition-all duration-200",
              isActive
                ? "bg-foreground text-background border-foreground"
                : "bg-background text-foreground/70 border-border hover:border-foreground/40 hover:text-foreground"
            )}
          >
            {option.icon}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Appearance — theme flip pill + branding radio-group + corner-curve slider.
 */
export function AppearanceControls() {
  const appearance = useEditorStore((s) => s.state.appearance);
  const setTheme = useEditorStore((s) => s.setTheme);
  const setCurve = useEditorStore((s) => s.setCurve);

  const isDark = appearance.theme === "dark";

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

      {/* Branding radio-group (3-state: Bird / X / None) */}
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Branding</Label>
        <BrandingSelector />
      </div>

      {/* Corner curve slider */}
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
