import type { ThemeMode } from "@/models/editor";

/**
 * Theme tokens for the PostCard itself. The page chrome uses Tailwind's
 * bg-background/text-foreground variables (see globals.css).
 *
 * Twitter color palette:
 *   - Light: pure white card, #0F1419 text, #536471 muted, #1D9BF0 verified blue
 *   - Dark:  #15161A card, #F5F5F5 text, #71767B muted, #1D9BF0 verified blue
 */
export type ThemeTokens = {
  bg: string;
  cardBg: string;
  cardBorder: string;
  text: string;
  textMuted: string;
  accent: string;
};

export const THEME_TOKENS: Record<ThemeMode, ThemeTokens> = {
  light: {
    bg: "#EAE6E0", // warm beige stage background (matches competitor)
    cardBg: "#FFFFFF",
    cardBorder: "#EFF3F4",
    text: "#0F1419",
    textMuted: "#536471",
    accent: "#1D9BF0",
  },
  dark: {
    bg: "#EAE6E0", // canvas always stays light/warm (card theme only affects the card)
    cardBg: "#15161A",
    cardBorder: "#2F3336",
    text: "#F5F5F5",
    textMuted: "#71767B",
    accent: "#1D9BF0",
  },
};

export const CORNER_RADIUS_RANGE = { min: 0, max: 48, step: 1 } as const;
export const TEXT_SIZE_RANGE = { min: 12, max: 44, step: 1 } as const;
export const PADDING_RANGE = { min: 50, max: 180, step: 2 } as const;
export const DEFAULT_PADDING = 100;
