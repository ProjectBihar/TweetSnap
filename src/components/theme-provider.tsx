"use client";

import { useEffect } from "react";

/**
 * Minimal theme provider — syncs the editor's appearance.theme with the
 * `dark` class on <html>, which shadcn/ui (and our globals.css) reads.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Nothing to do here on first mount; the page already toggles .dark.
    // This component exists as a stable place to hang future theme logic
    // (e.g. listening to system theme changes).
  }, []);
  return <>{children}</>;
}
