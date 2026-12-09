"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useIsPresent } from "framer-motion";
import { useTheme, type ThemeMode } from "@/app/ThemeProvider";
import { SegmentedControl } from "@/components/SegmentedControl";
import { acquireScrollLock } from "@/utils/scrollLock";

export type WikiLanguage = "english" | "devanagari";

interface PreferencesContextValue {
  language: WikiLanguage;
  setLanguage: (next: WikiLanguage) => void;
  enableGlur: boolean;
  showUnpublished: boolean;
  setShowUnpublished: (next: boolean) => void;
  isAdmin: boolean;
  setIsAdmin: (next: boolean) => void;
  isSettingsOpen: boolean;
  openSettings: () => void;
  closeSettings: () => void;
  toggleSettings: () => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

const emptySubscribe = () => () => {};
function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

const KBD_CLASS =
  "inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-md border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-dark font-sans text-[11px] font-bold leading-none text-gray-700 dark:text-gray-300";

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const { themeMode, setThemeMode } = useTheme();
  const isClient = useIsClient();
  const headingId = useId();

  const [language, setLanguageState] = useState<WikiLanguage>("english");
  const [enableGlur, setEnableGlur] = useState<boolean>(true);
  const [showUnpublished, setShowUnpublishedState] = useState<boolean>(true);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [morphOffset, setMorphOffset] = useState<{ x: number; y: number }>({ x: 0, y: 16 });

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Hydrate persisted preferences on mount without SSR mismatch
  useEffect(() => {
    try {
      const savedLang = localStorage.getItem("wiki-language");
      if (savedLang === "english" || savedLang === "devanagari") {
        setLanguageState(savedLang);
      }
      const savedUnpublished = localStorage.getItem("wiki-admin-show-unpublished");
      if (savedUnpublished !== null) {
        setShowUnpublishedState(savedUnpublished === "true");
      }
    } catch {}

    // Respect OS reduced transparency automatically for the home sticky header blur
    if (typeof window !== "undefined" && window.matchMedia) {
      const reducedTransparency = window.matchMedia("(prefers-reduced-transparency: reduce)");
      setEnableGlur(!reducedTransparency.matches);
      const onChange = (e: MediaQueryListEvent) => setEnableGlur(!e.matches);
      reducedTransparency.addEventListener("change", onChange);
      return () => reducedTransparency.removeEventListener("change", onChange);
    }
  }, []);

  // Synchronize language & admin drafts across open browser tabs
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === "wiki-language") {
        if (e.newValue === "english" || e.newValue === "devanagari") {
          setLanguageState(e.newValue);
        }
      } else if (e.key === "wiki-admin-show-unpublished" && e.newValue !== null) {
        setShowUnpublishedState(e.newValue === "true");
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const setLanguage = useCallback((next: WikiLanguage) => {
    setLanguageState(next);
    try {
      localStorage.setItem("wiki-language", next);
    } catch {}
  }, []);

  const setShowUnpublished = useCallback((next: boolean) => {
    setShowUnpublishedState(next);
    try {
      localStorage.setItem("wiki-admin-show-unpublished", String(next));
    } catch {}
  }, []);

  const measureMorphOrigin = useCallback(() => {
    if (typeof window === "undefined") return;
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      setMorphOffset({ x: 0, y: 16 });
      return;
    }
    const triggerCx = rect.left + rect.width / 2;
    const triggerCy = rect.top + rect.height / 2;
    const dx = Math.round((triggerCx - window.innerWidth / 2) * 0.55);
    const dy = Math.round((triggerCy - window.innerHeight / 2) * 0.55);
    setMorphOffset({ x: dx, y: dy });
  }, []);

  const openSettings = useCallback(() => {
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      previousFocusRef.current = document.activeElement;
    }
    measureMorphOrigin();
    setIsSettingsOpen(true);
  }, [measureMorphOrigin]);

  const closeSettings = useCallback(() => {
    setIsSettingsOpen(false);
    requestAnimationFrame(() => {
      const target = previousFocusRef.current ?? triggerRef.current;
      target?.focus({ preventScroll: true });
    });
  }, []);

  const toggleSettings = useCallback(() => {
    setIsSettingsOpen((prev) => {
      if (prev) {
        requestAnimationFrame(() => {
          const target = previousFocusRef.current ?? triggerRef.current;
          target?.focus({ preventScroll: true });
        });
        return false;
      }
      if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
        previousFocusRef.current = document.activeElement;
      }
      measureMorphOrigin();
      return true;
    });
  }, [measureMorphOrigin]);

  // Global keyboard shortcut: Cmd/Ctrl + , opens/closes Preferences
  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        const target = e.target instanceof HTMLElement ? e.target : null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        toggleSettings();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [toggleSettings]);

  // Focus move, focus trap, capture-phase Escape, scroll lock, and anchor tracking while open
  useEffect(() => {
    if (!isSettingsOpen) return;

    const releaseScrollLock = acquireScrollLock();

    // Move focus into the dialog once mounted
    const rafId = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const firstFocusable = panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      if (firstFocusable) {
        firstFocusable.focus();
      } else {
        panel.focus();
      }
    });

    const handleKeyDownCapture = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closeSettings();
        return;
      }

      if (e.key === "Tab") {
        const panel = panelRef.current;
        if (!panel) return;
        const focusables = Array.from(
          panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.tabIndex >= 0 && el.offsetParent !== null);

        if (focusables.length === 0) {
          e.preventDefault();
          panel.focus();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (!active || !panel.contains(active)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    const handleResize = () => measureMorphOrigin();
    const handleWheel = (e: WheelEvent) => {
      const panel = panelRef.current;
      if (panel && panel.contains(e.target as Node) && panel.scrollHeight > panel.clientHeight) {
        return;
      }
      e.preventDefault();
    };

    window.addEventListener("keydown", handleKeyDownCapture, true);
    window.addEventListener("resize", handleResize);
    window.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      cancelAnimationFrame(rafId);
      releaseScrollLock();
      window.removeEventListener("keydown", handleKeyDownCapture, true);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("wheel", handleWheel);
    };
  }, [isSettingsOpen, closeSettings, measureMorphOrigin]);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      language,
      setLanguage,
      enableGlur,
      showUnpublished,
      setShowUnpublished,
      isAdmin,
      setIsAdmin,
      isSettingsOpen,
      openSettings,
      closeSettings,
      toggleSettings,
      triggerRef,
    }),
    [
      language,
      setLanguage,
      enableGlur,
      showUnpublished,
      setShowUnpublished,
      isAdmin,
      isSettingsOpen,
      openSettings,
      closeSettings,
      toggleSettings,
    ]
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}

      {isClient &&
        createPortal(
          <AnimatePresence>
            {isSettingsOpen && (
              <PreferencesDialogRoot headingId={headingId} onClose={closeSettings}>
                {/* Scrim: ambient dimmer (flat, no transform on blurred layer) */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className="fixed inset-0 bg-black/40 dark:bg-black/65 backdrop-blur-sm"
                />

                {/* Flat M3 Tonal Panel: springs smoothly from trigger into screen center */}
                <motion.div
                  ref={panelRef}
                  tabIndex={-1}
                  initial={{ opacity: 0, x: morphOffset.x, y: morphOffset.y, scale: 0.78 }}
                  animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                  exit={{
                    opacity: 0,
                    x: Math.round(morphOffset.x * 0.8),
                    y: Math.round(morphOffset.y * 0.8),
                    scale: 0.82,
                    transition: { duration: 0.16, ease: [0.4, 0, 1, 1] },
                  }}
                  transition={{ type: "spring", stiffness: 500, damping: 34, mass: 0.85 }}
                  onClick={(e) => e.stopPropagation()}
                  className="relative z-10 w-full max-w-[23.5rem] max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain rounded-[1.75rem] bg-m3-surface dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white p-5 focus:outline-none"
                >
                  {/* Panel Header (high contrast on M3 tonal surface) */}
                  <div className="flex items-center justify-between gap-3 pb-4 border-b border-m3-surface-high dark:border-m3-surface-high-dark">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-9 h-9 rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark flex items-center justify-center shrink-0"
                      >
                        <span className="material-symbols-rounded text-lg">tune</span>
                      </span>
                      <h2
                        id={headingId}
                        className="text-base font-extrabold text-gray-900 dark:text-white tracking-tight truncate"
                      >
                        Preferences
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={closeSettings}
                      className="w-11 h-11 rounded-full flex items-center justify-center bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50 active:scale-95 transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                      title="Close preferences"
                      aria-label="Close preferences"
                    >
                      <span className="material-symbols-rounded text-lg" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </div>

                  {/* Controls Stack */}
                  <div className="py-4 space-y-5">
                    {/* 1. Reading Script */}
                    <div className="space-y-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <label className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                          <span
                            className="material-symbols-rounded text-base text-m3-primary dark:text-m3-primary-dark"
                            aria-hidden="true"
                          >
                            translate
                          </span>
                          <span>Reading Script</span>
                        </label>
                        <span
                          aria-live="polite"
                          className="text-xs font-semibold text-m3-primary dark:text-m3-primary-dark"
                        >
                          {language === "devanagari" ? (
                            <span lang="hi">यमन · स्थायी</span>
                          ) : (
                            "Yaman · Sthayi"
                          )}
                        </span>
                      </div>

                      <SegmentedControl<WikiLanguage>
                        role="radiogroup"
                        ariaLabel="Reading script preference"
                        fullWidth
                        size="md"
                        surface="container"
                        buttonClassName="min-h-[42px]"
                        value={language}
                        onChange={setLanguage}
                        options={[
                          { value: "english", label: "English" },
                          {
                            value: "devanagari",
                            label: <span lang="hi">देवनागरी</span>,
                          },
                        ]}
                      />
                    </div>

                    {/* 2. Appearance (Light / Dark / System) */}
                    <div className="space-y-2.5">
                      <span className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                        <span
                          className="material-symbols-rounded text-base text-m3-primary dark:text-m3-primary-dark"
                          aria-hidden="true"
                        >
                          contrast
                        </span>
                        <span>Appearance</span>
                      </span>

                      <SegmentedControl<ThemeMode>
                        role="radiogroup"
                        ariaLabel="Theme appearance"
                        fullWidth
                        size="md"
                        surface="container"
                        buttonClassName="min-h-[42px]"
                        value={themeMode}
                        onChange={setThemeMode}
                        options={[
                          { value: "light", label: "Light", icon: "light_mode" },
                          { value: "dark", label: "Dark", icon: "dark_mode" },
                          { value: "system", label: "System", icon: "devices" },
                        ]}
                      />
                    </div>

                    {/* 3. Admin Drafts Visibility (Admins Only) */}
                    {isAdmin && (
                      <div className="pt-4 border-t border-m3-surface-high dark:border-m3-surface-high-dark">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={showUnpublished}
                          onClick={() => setShowUnpublished(!showUnpublished)}
                          className="w-full min-h-[56px] p-3 rounded-2xl bg-m3-surface-container/70 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-tertiary/50 dark:hover:border-m3-tertiary-dark/50 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              aria-hidden="true"
                              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors duration-150 ${
                                showUnpublished
                                  ? "bg-m3-tertiary/15 dark:bg-m3-tertiary-dark/20 text-m3-tertiary dark:text-m3-tertiary-dark"
                                  : "bg-m3-surface-high/70 dark:bg-m3-surface-high-dark text-gray-700 dark:text-gray-300"
                              }`}
                            >
                              <span className="material-symbols-rounded text-lg">
                                {showUnpublished ? "lock_open" : "lock"}
                              </span>
                            </span>
                            <div className="min-w-0">
                              <span className="block text-sm font-bold text-gray-900 dark:text-white leading-tight">
                                Show unpublished drafts
                              </span>
                              <span className="block text-xs text-gray-600 dark:text-gray-300 leading-snug mt-0.5">
                                Include private drafts &amp; archival entries
                              </span>
                            </div>
                          </div>

                          <span
                            aria-hidden="true"
                            className={`w-10 h-6 rounded-full border transition-colors duration-150 relative flex items-center px-0.5 shrink-0 ${
                              showUnpublished
                                ? "bg-m3-tertiary dark:bg-m3-tertiary-dark border-transparent"
                                : "bg-m3-surface dark:bg-m3-surface-container-dark border-gray-500 dark:border-gray-400"
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded-full transition-transform duration-150 ${
                                showUnpublished
                                  ? "translate-x-4 bg-white dark:bg-gray-950"
                                  : "translate-x-0 bg-gray-700 dark:bg-gray-200"
                              }`}
                            />
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Panel Footer */}
                  <div className="pt-3 border-t border-m3-surface-high dark:border-m3-surface-high-dark flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-400">
                    <span>Saved automatically on this device</span>
                    <span className="hidden sm:inline-flex items-center gap-1 shrink-0" aria-hidden="true">
                      <kbd className={KBD_CLASS}>Ctrl</kbd>
                      <kbd className={KBD_CLASS}>,</kbd>
                    </span>
                  </div>
                </motion.div>
              </PreferencesDialogRoot>
            )}
          </AnimatePresence>,
          document.body
        )}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error("usePreferences must be used inside a <PreferencesProvider>");
  }
  return ctx;
}

function PreferencesDialogRoot({
  headingId,
  onClose,
  children,
}: {
  headingId: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const isPresent = useIsPresent();
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      data-lenis-prevent
      data-modal-closing={!isPresent ? "true" : undefined}
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6"
      onClick={onClose}
    >
      {children}
    </div>
  );
}

/**
 * Circular/pill M3 Navbar button placed right beside Account / Sign In on every screen.
 * Meets 44x44px touch target minimum and avoids distorting horizontal slider icons via rotation.
 */
export function GlobalSettingsButton() {
  const { isSettingsOpen, toggleSettings, triggerRef } = usePreferences();

  return (
    <button
      ref={triggerRef}
      type="button"
      onClick={toggleSettings}
      aria-label="Preferences"
      aria-haspopup="dialog"
      aria-expanded={isSettingsOpen}
      title="Preferences (Ctrl+,)"
      className={`min-w-[44px] min-h-[44px] sm:px-3.5 rounded-full inline-flex items-center justify-center gap-1.5 border transition-all duration-200 active:scale-95 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark ${
        isSettingsOpen
          ? "opacity-0 scale-90 pointer-events-none bg-m3-primary/15 dark:bg-m3-primary-dark/20 border-m3-primary/45 dark:border-m3-primary-dark/45 text-m3-primary dark:text-m3-primary-dark"
          : "opacity-100 scale-100 bg-m3-primary/5 dark:bg-m3-primary-dark/10 border-m3-primary/20 dark:border-m3-primary-dark/20 text-gray-800 dark:text-gray-100 hover:bg-m3-primary/10 dark:hover:bg-m3-primary-dark/20 hover:text-m3-primary dark:hover:text-m3-primary-dark"
      }`}
    >
      <span aria-hidden="true" className="material-symbols-rounded text-lg">
        tune
      </span>
      <span className="hidden md:inline text-xs font-bold">Preferences</span>
    </button>
  );
}

/**
 * Zero-UI server-to-client bridge rendered by AuthButton so PreferencesProvider
 * knows admin status on every page with zero extra client network calls.
 */
export function PreferencesRoleSync({ isAdmin }: { isAdmin: boolean }) {
  const { setIsAdmin } = usePreferences();
  useEffect(() => {
    setIsAdmin(isAdmin);
  }, [isAdmin, setIsAdmin]);
  return null;
}
