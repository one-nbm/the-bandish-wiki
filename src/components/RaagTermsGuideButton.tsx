"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "framer-motion";
import { acquireScrollLock } from "@/utils/scrollLock";

const emptySubscribe = () => () => {};

const RAAG_GLOSSARY = [
  {
    term: "Thaat (Parent Scale)",
    icon: "piano",
    definition:
      "One of the ten 7-note parent scales codified by Pt. V. N. Bhatkhande (e.g., Kalyan, Bhairav, Kafi) used to classify raags by their core swara set.",
  },
  {
    term: "Samay (Time of Day)",
    icon: "schedule",
    definition:
      "The traditional period (Prahar) or season when a raag is performed — such as Dawn, Afternoon, Evening, Late Night, or Monsoon — aligned with its mood.",
  },
  {
    term: "Vadi & Samvadi (Primary & Secondary Notes)",
    icon: "music_note",
    definition:
      "Vadi is the dominant focal note of a raag (the 'king'); Samvadi is its harmonious counterpart a fourth or fifth away (the 'queen').",
  },
  {
    term: "Ang (Melodic Variant / Lineage)",
    icon: "account_tree",
    definition:
      "A distinct stylistic phrasing or gharana inflection within a raag family — for instance, Shuddha Yaman vs. Yaman Kalyan (which adds a touch of Shuddha Ma).",
  },
];

function GlossaryModalShell({
  headingId,
  onClose,
  children,
}: {
  headingId: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const isPresent = useIsPresent();
  const reduced = useReducedMotion();

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      data-lenis-prevent
      data-modal-closing={!isPresent ? "true" : undefined}
      initial={reduced ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0 }}
      transition={{ duration: reduced ? 0.05 : 0.18 }}
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6 bg-black/45 backdrop-blur-sm"
      onClick={onClose}
    >
      {children}
    </motion.div>
  );
}

export default function RaagTermsGuideButton() {
  const [isOpen, setIsOpen] = useState(false);
  const headingId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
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
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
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
        className="group inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-full text-xs font-semibold text-gray-700 dark:text-gray-300 border border-transparent hover:border-m3-surface-high dark:hover:border-m3-surface-high-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white transition-[transform,background-color,border-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
      >
        <span className="material-symbols-rounded text-[17px] transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
          help
        </span>
        <span>Raag Terms Guide</span>
      </button>

      {isClient &&
        createPortal(
          <AnimatePresence>
            {isOpen && (
              <GlossaryModalShell headingId={headingId} onClose={close}>
                <motion.div
                  ref={panelRef}
                  initial={reduced ? { opacity: 1 } : { opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 6 }}
                  transition={
                    reduced
                      ? { duration: 0.05 }
                      : { type: "spring", stiffness: 460, damping: 32, mass: 0.85 }
                  }
                  onClick={(e) => e.stopPropagation()}
                  className="relative z-10 w-full max-w-lg max-h-[85dvh] overflow-y-auto overscroll-contain m3-scrollbar rounded-[2rem] bg-m3-surface dark:bg-m3-surface-container-dark border-2 border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white p-5 sm:p-7 space-y-5"
                >
                  <div className="flex items-start justify-between gap-4 pb-4 border-b border-m3-surface-high dark:border-m3-surface-high-dark">
                    <div>
                      <h2
                        id={headingId}
                        className="text-xl font-bold tracking-tight text-gray-900 dark:text-white"
                      >
                        Raag Terms Guide
                      </h2>
                      <p className="text-sm text-gray-600 dark:text-gray-300 mt-1 leading-relaxed">
                        Core Hindustani classical terms used across the directory.
                      </p>
                    </div>
                    <button
                      ref={closeBtnRef}
                      type="button"
                      onClick={close}
                      aria-label="Close raag terms guide"
                      className="min-h-11 min-w-11 rounded-full inline-flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white hover:scale-105 active:scale-95 transition-[transform,background-color,color] duration-150 ease-out motion-reduce:transition-none motion-reduce:transform-none shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                    >
                      <span className="material-symbols-rounded text-xl" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </div>

                  <dl className="space-y-3.5">
                    {RAAG_GLOSSARY.map((entry) => (
                      <div
                        key={entry.term}
                        className="p-3.5 rounded-2xl bg-m3-surface-container/70 dark:bg-m3-surface-dark border border-m3-surface-high/80 dark:border-m3-surface-high-dark/80 space-y-1"
                      >
                        <dt className="flex items-center gap-2 text-sm font-bold text-gray-900 dark:text-white">
                          <span
                            className="material-symbols-rounded text-base text-m3-primary dark:text-m3-primary-dark"
                            aria-hidden="true"
                          >
                            {entry.icon}
                          </span>
                          <span>{entry.term}</span>
                        </dt>
                        <dd className="text-xs sm:text-sm text-gray-700 dark:text-gray-300 leading-relaxed pl-6">
                          {entry.definition}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </motion.div>
              </GlossaryModalShell>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
