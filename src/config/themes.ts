import type { ThemeMode } from "@/models/editor";

/**
 * Theme tokens. The actual CSS variable mapping happens in globals.css —
 * this file just exposes the JS-side identifiers used by the appearance panel.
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
    bg: "#F7F5F0", // warm off-white (paper-like)
    cardBg: "#FFFFFF",
    cardBorder: "#EAE6DD",
    text: "#0A0A0A",
    textMuted: "#5C5C5C",
    accent: "#0A0A0A",
  },
  dark: {
    bg: "#0B0B0C",
    cardBg: "#15161A",
    cardBorder: "#27282E",
    text: "#F5F5F5",
    textMuted: "#A1A1AA",
    accent: "#F5F5F5",
  },
};

export const CORNER_RADIUS_RANGE = { min: 0, max: 48, step: 1 } as const;
export const TEXT_SIZE_RANGE = { min: 16, max: 48, step: 1 } as const;
export const PADDING_RANGE = { min: 16, max: 96, step: 2 } as const;
