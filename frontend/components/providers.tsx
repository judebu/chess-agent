"use client";

import { MotionConfig } from "framer-motion";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { readPreferences, savePreferences, type ThemePreference } from "@/lib/preferences";

type ThemeContextValue = {
  theme: ThemePreference;
  toggleTheme: () => void;
  setTheme: (theme: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  toggleTheme: () => {},
  setTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

export function Providers({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePreference>("light");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const stored = readPreferences();
      const initial: ThemePreference = stored.theme === "dark" ? "dark" : "light";
      setThemeState(initial);
      document.documentElement.dataset.theme = initial;
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function setTheme(next: ThemePreference) {
    setThemeState(next);
    document.documentElement.dataset.theme = next;
    const current = readPreferences();
    savePreferences({ ...current, theme: next });
  }

  function toggleTheme() {
    setTheme(theme === "light" ? "dark" : "light");
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </ThemeContext.Provider>
  );
}
