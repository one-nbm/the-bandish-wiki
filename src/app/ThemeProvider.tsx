"use client";

import { createContext, useContext, useState, useEffect, useCallback } from "react";

export type ThemeMode = "light" | "dark" | "system";

type ThemeContextType = {
  isDarkMode: boolean;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleDarkMode: () => void;
};

const ThemeContext = createContext<ThemeContextType>({
  isDarkMode: false,
  themeMode: "system",
  setThemeMode: () => {},
  toggleDarkMode: () => {},
});

function resolveDark(mode: ThemeMode): boolean {
  if (mode === "dark") return true;
  if (mode === "light") return false;
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyDarkClass(isDark: boolean) {
  if (typeof document === "undefined") return;
  if (isDark) {
    document.documentElement.classList.add("dark");
    document.documentElement.style.colorScheme = "dark";
  } else {
    document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = "light";
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system");
  const [isDarkMode, setIsDarkMode] = useState<boolean>(false);

  // Hydrate saved theme (or default to OS preference) on mount
  useEffect(() => {
    let saved: ThemeMode = "system";
    try {
      const raw = localStorage.getItem("wiki-theme");
      if (raw === "light" || raw === "dark" || raw === "system") {
        saved = raw;
      }
    } catch {}

    setThemeModeState(saved);
    const dark = resolveDark(saved);
    setIsDarkMode(dark);
    applyDarkClass(dark);
  }, []);

  // React to OS theme changes when in "system" mode
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handleMediaChange = () => {
      if (themeMode === "system") {
        const dark = mq.matches;
        setIsDarkMode(dark);
        applyDarkClass(dark);
      }
    };
    mq.addEventListener("change", handleMediaChange);
    return () => mq.removeEventListener("change", handleMediaChange);
  }, [themeMode]);

  // Synchronize theme across open browser tabs
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key !== "wiki-theme") return;
      const next: ThemeMode =
        e.newValue === "light" || e.newValue === "dark" || e.newValue === "system"
          ? e.newValue
          : "system";
      setThemeModeState(next);
      const dark = resolveDark(next);
      setIsDarkMode(dark);
      applyDarkClass(dark);
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const setThemeMode = useCallback((next: ThemeMode) => {
    setThemeModeState(next);
    try {
      localStorage.setItem("wiki-theme", next);
    } catch {}
    const dark = resolveDark(next);
    setIsDarkMode(dark);
    applyDarkClass(dark);
  }, []);

  const toggleDarkMode = useCallback(() => {
    const next: ThemeMode = isDarkMode ? "light" : "dark";
    setThemeMode(next);
  }, [isDarkMode, setThemeMode]);

  return (
    <ThemeContext.Provider value={{ isDarkMode, themeMode, setThemeMode, toggleDarkMode }}>
      <div className="w-full min-h-screen bg-m3-surface-container dark:bg-m3-surface-dark text-gray-900 dark:text-white transition-colors duration-300">
        {children}
      </div>
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
