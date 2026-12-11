"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "framer-motion";
import { acquireScrollLock } from "@/utils/scrollLock";
import { decodeSurExamples } from "@/utils/raagHelpers";

const emptySubscribe = () => () => {};

interface SwaraRow {
  symbol: string;
  name: string;
  pitch: string;
}

const MOVABLE_SWARAS: SwaraRow[] = [
  { symbol: "r / R", name: "Rishabh (Re)", pitch: "komal / shuddha" },
  { symbol: "g / G", name: "Gandhar (Ga)", pitch: "komal / shuddha" },
  { symbol: "m / M", name: "Madhyam (Ma)", pitch: "shuddha / teevra" },
  { symbol: "d / D", name: "Dhaivat (Dha)", pitch: "komal / shuddha" },
  { symbol: "n / N", name: "Nishad (Ni)", pitch: "komal / shuddha" },
];

const OCTAVE_ROWS = [
  {
    symbol: "N..  P..",
    label: "Ati-Mandra (Double Lower)",
    detail: "Two octaves below — just stack two dots after the swara.",
  },
  {
    symbol: "N.  D.  n.",
    label: "Mandra (Lower Octave)",
    detail: "One octave below middle Sa — single trailing dot.",
  },
  {
    symbol: "S  R  G  m  P",
    label: "Madhya (Middle Octave)",
    detail: "No octave mark needed.",
  },
  {
    symbol: "S'  R'  r'",
    label: "Taar (Upper Octave)",
    detail: "One octave above — single trailing apostrophe.",
  },
  {
    symbol: "S''  G''",
    label: "Ati-Taar (Double Upper)",
    detail: "Two octaves above — just stack two apostrophes.",
  },
];

function ModalShell({
  headingId,
  onClose,
  reducedMotion,
  children,
}: {
  headingId: string;
  onClose: () => void;
  reducedMotion: boolean;
  children: React.ReactNode;
}) {
  const isPresent = useIsPresent();

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      data-lenis-prevent
      data-modal-closing={!isPresent ? "true" : undefined}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.18 }}
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6 bg-black/45 backdrop-blur-sm"
      onClick={onClose}
    >
      {children}
    </motion.div>
  );
}

export default function SurNotationGuideButton({
  sampleAaroh,
  sampleAvaroh,
  raagName,
}: {
  sampleAaroh?: string | null;
  sampleAvaroh?: string | null;
  raagName?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const headingId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const decodedExamples = useMemo(
    () => decodeSurExamples(sampleAaroh, sampleAvaroh),
    [sampleAaroh, sampleAvaroh]
  );

  const close = useCallback(() => {
    setIsOpen(false);
    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const releaseScrollLock = acquireScrollLock();
    const rafId = requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }

      if (e.key === "Tab" && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !panelRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !panelRef.current.contains(document.activeElement)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    const handleWheel = (e: WheelEvent) => {
      const panel = panelRef.current;
      if (
        panel &&
        panel.contains(e.target as Node) &&
        panel.scrollHeight > panel.clientHeight
      ) {
        return;
      }
      e.preventDefault();
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      cancelAnimationFrame(rafId);
      releaseScrollLock();
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("wheel", handleWheel);
    };
  }, [isOpen, close]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className="group inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] -ml-2.5 sm:ml-0 px-2.5 py-1.5 rounded-full text-xs font-semibold text-m3-secondary dark:text-m3-secondary-dark hover:bg-m3-secondary/15 dark:hover:bg-m3-secondary-dark/20 transition-[transform,background-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
      >
        <span className="material-symbols-rounded text-[16px] transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
          help
        </span>
        <span>How to read this notation</span>
      </button>

      {isClient &&
        createPortal(
          <AnimatePresence>
            {isOpen && (
              <ModalShell
                headingId={headingId}
                onClose={close}
                reducedMotion={prefersReducedMotion}
              >
                <motion.div
                  ref={panelRef}
                  initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 10 }}
                  animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 6 }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 460, damping: 32, mass: 0.85 }
                  }
                  onClick={(e) => e.stopPropagation()}
                  className="relative z-10 w-full max-w-xl max-h-[85dvh] overflow-y-auto overscroll-contain m3-scrollbar rounded-[2rem] bg-m3-surface dark:bg-m3-surface-container-dark border-2 border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white p-5 sm:p-7 space-y-6"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-4 pb-4 border-b border-m3-surface-high dark:border-m3-surface-high-dark">
                    <div className="space-y-1">
                      <h2
                        id={headingId}
                        className="text-xl font-bold tracking-tight text-gray-900 dark:text-white"
                      >
                        Keyboard Sur Notation
                      </h2>
                      <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                        A custom plain-ASCII notation built for The Bandish Wiki—inspired by
                        Bhatkhande and Romanized systems, designed to type effortlessly on any
                        standard keyboard without diacritics.
                      </p>
                    </div>
                    <button
                      ref={closeBtnRef}
                      type="button"
                      onClick={close}
                      aria-label="Close notation guide"
                      className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white hover:scale-105 active:scale-95 transition-[transform,background-color,color] duration-150 ease-out motion-reduce:transition-none motion-reduce:transform-none shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
                    >
                      <span className="material-symbols-rounded text-xl" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </div>

                  {/* Section 1: Lowercase vs Uppercase Pitch Rule */}
                  <div className="space-y-3">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                        1. The 12 Swaras — Lowercase = Lower Pitch, UPPERCASE = Higher Pitch
                      </h3>
                      <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 mt-1 leading-relaxed">
                        Fixed notes (<strong className="font-mono text-gray-900 dark:text-white">S</strong> and{" "}
                        <strong className="font-mono text-gray-900 dark:text-white">P</strong>) are always uppercase.
                        For every movable note, the lower-pitched form is lowercase and the higher-pitched form is uppercase:
                      </p>
                    </div>

                    <div className="rounded-2xl bg-m3-surface-container/70 dark:bg-m3-surface-dark border border-m3-surface-high/80 dark:border-m3-surface-high-dark/80 divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/60">
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
                        <span className="font-mono font-bold text-m3-primary dark:text-m3-primary-dark w-16 shrink-0">
                          S, P
                        </span>
                        <span className="font-semibold text-gray-900 dark:text-white flex-1">
                          Shadja (Sa) &amp; Pancham (Pa)
                        </span>
                        <span className="text-xs text-gray-600 dark:text-gray-400 shrink-0">
                          achal (fixed)
                        </span>
                      </div>
                      {MOVABLE_SWARAS.map((row) => (
                        <div
                          key={row.symbol}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                        >
                          <span className="font-mono font-bold text-m3-primary dark:text-m3-primary-dark w-16 shrink-0">
                            {row.symbol}
                          </span>
                          <span className="font-semibold text-gray-900 dark:text-white flex-1">
                            {row.name}
                          </span>
                          <span className="text-xs text-gray-600 dark:text-gray-400 shrink-0">
                            {row.pitch}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Section 2: Octaves (Mandra / Taar / Double Octaves) */}
                  <div className="space-y-3">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                        2. Octaves (Saptak) — Stack Dots or Apostrophes
                      </h3>
                      <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 mt-1 leading-relaxed">
                        Trailing <strong className="font-mono text-gray-900 dark:text-white">.</strong> lowers the octave and trailing{" "}
                        <strong className="font-mono text-gray-900 dark:text-white">&apos;</strong> raises it. A key advantage of this
                        keyboard notation is writing double-octave notes naturally by doubling the mark (<strong className="font-mono text-gray-900 dark:text-white">N..</strong> or{" "}
                        <strong className="font-mono text-gray-900 dark:text-white">S&apos;&apos;</strong>):
                      </p>
                    </div>

                    <div className="rounded-2xl bg-m3-surface-container/70 dark:bg-m3-surface-dark border border-m3-surface-high/80 dark:border-m3-surface-high-dark/80 divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/60">
                      {OCTAVE_ROWS.map((row) => (
                        <div
                          key={row.label}
                          className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3"
                        >
                          <span className="font-mono text-xs sm:text-sm font-bold text-m3-secondary dark:text-m3-secondary-dark sm:w-28 shrink-0">
                            {row.symbol}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white">
                              {row.label}
                            </p>
                            <p className="text-xs text-gray-600 dark:text-gray-400">
                              {row.detail}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Section 3: Phrasing Marks */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                      3. Phrasing &amp; Touch Notes
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm">
                      <div className="p-3 rounded-2xl bg-m3-surface-container/70 dark:bg-m3-surface-dark border border-m3-surface-high/80 dark:border-m3-surface-high-dark/80">
                        <span className="font-mono font-bold text-m3-primary dark:text-m3-primary-dark">
                          ,
                        </span>
                        <span className="font-semibold text-gray-900 dark:text-white ml-2">
                          Phrase break
                        </span>
                        <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                          Separates characteristic vakra turns or breath pauses.
                        </p>
                      </div>
                      <div className="p-3 rounded-2xl bg-m3-surface-container/70 dark:bg-m3-surface-dark border border-m3-surface-high/80 dark:border-m3-surface-high-dark/80">
                        <span className="font-mono font-bold text-m3-primary dark:text-m3-primary-dark">
                          (G)
                        </span>
                        <span className="font-semibold text-gray-900 dark:text-white ml-2">
                          Kan / subtle touch
                        </span>
                        <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                          A delicate grace note or optional passing swara.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Current Raag Example + Decoded Swara Key */}
                  {(sampleAaroh || sampleAvaroh) && (
                    <div className="p-4 rounded-2xl bg-m3-secondary/10 dark:bg-m3-secondary-dark/10 border border-m3-secondary/20 dark:border-m3-secondary-dark/20 space-y-3">
                      <p className="text-xs font-bold uppercase tracking-wider text-m3-secondary dark:text-m3-secondary-dark">
                        Example{raagName ? ` — Raag ${raagName}` : ""}
                      </p>
                      <div className="space-y-1.5">
                        {sampleAaroh && (
                          <p className="text-sm font-medium text-gray-900 dark:text-white">
                            <span className="text-xs font-bold text-gray-600 dark:text-gray-400 mr-2">
                              Aaroh:
                            </span>
                            <span className="font-mono tracking-wider leading-relaxed">
                              {sampleAaroh}
                            </span>
                          </p>
                        )}
                        {sampleAvaroh && (
                          <p className="text-sm font-medium text-gray-900 dark:text-white">
                            <span className="text-xs font-bold text-gray-600 dark:text-gray-400 mr-2">
                              Avaroh:
                            </span>
                            <span className="font-mono tracking-wider leading-relaxed">
                              {sampleAvaroh}
                            </span>
                          </p>
                        )}
                      </div>

                      {decodedExamples.length > 0 && (
                        <div className="pt-2.5 border-t border-m3-secondary/15 dark:border-m3-secondary-dark/20 flex flex-wrap gap-2">
                          {decodedExamples.map((item) => (
                            <span
                              key={item.token}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/80 dark:bg-m3-surface-dark/80 border border-m3-secondary/20 text-xs"
                            >
                              <strong className="font-mono font-bold text-m3-secondary dark:text-m3-secondary-dark">
                                {item.token}
                              </strong>
                              <span className="text-gray-700 dark:text-gray-300">
                                = {item.meaning}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              </ModalShell>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
