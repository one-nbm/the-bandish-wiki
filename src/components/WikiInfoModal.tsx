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
import {
  AnimatePresence,
  motion,
  useIsPresent,
  useReducedMotion,
} from "framer-motion";
import { SegmentedControl } from "@/components/SegmentedControl";
import { usePreferences } from "@/components/PreferencesProvider";
import { acquireScrollLock } from "@/utils/scrollLock";
import { decodeSurExamples } from "@/utils/raagHelpers";

export type WikiInfoTab = "wiki" | "terms" | "notation";

export interface WikiInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: WikiInfoTab;
  sampleAaroh?: string | null;
  sampleAvaroh?: string | null;
  raagName?: string;
}

const emptySubscribe = () => () => { };

const TAB_ORDER: readonly WikiInfoTab[] = ["wiki", "terms", "notation"] as const;

const KBD_CAP_CLASS =
  "inline-flex items-center justify-center min-w-[1.35rem] h-[1.35rem] px-1.5 rounded-md text-[0.7rem] font-mono font-semibold leading-none bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 border border-m3-surface-high dark:border-m3-surface-high-dark align-baseline";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

const RAAG_GLOSSARY = [
  {
    term: "Thaat (Parent Scale)",
    icon: "piano",
    definition:
      "One of the ten 7-note parent scales codified by Pt. V. N. Bhatkhande (e.g., Kalyan, Bhairav, Kafi) used to classify raags by their core swara set.",
  },
  {
    term: "Samay & Ritu (Time & Season)",
    icon: "schedule",
    definition:
      "The traditional period of the day (Prahar: Morning, Afternoon, Evening, Night) or season (Ritu: Spring/Vasanta, Summer/Grishma, Monsoon/Varsha, Autumn/Sharad, Pre-Winter/Hemant, Winter/Shishir) aligned with a raag's mood.",
  },
  {
    term: "Vadi & Samvadi (Focal Notes)",
    icon: "music_note",
    definition:
      "Vadi is the most important note of a raag; Samvadi is its second most important note, typically fourth or fifth away (with exceptions).",
  },
  {
    term: "Ang (Melodic Variant / Lineage)",
    icon: "account_tree",
    definition:
      "A distinct stylistic phrasing or gharana inflection within a raag family, e.g., Yaman vs. Yaman Kalyan (which adds a tasteful hint of Shuddha Ma).",
  },
  {
    term: "Taal & Lay (Rhythm & Tempo)",
    icon: "timer",
    definition:
      "Taal is the repeating rhythmic cycle (e.g., Tintaal, Ektaal, Jhaptaal); a bandish may be sung in multiple taals depending on lineage or gayki. Lay describes tempo from slowest to fastest: Vilambit, Madhyalay, and Drut.",
  },
];

const MOVABLE_SWARAS = [
  { symbol: "S, P", name: "Shadja (Sa) & Pancham (Pa)", pitch: "achal (fixed)" },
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
    detail: "Two octaves below: two dots after the swara.",
  },
  {
    symbol: "N.  D.  n.",
    label: "Mandra (Lower Octave)",
    detail: "One octave below middle Sa: single dot.",
  },
  {
    symbol: "S  R  G  m  P",
    label: "Madhya (Middle Octave)",
    detail: "No octave mark needed.",
  },
  {
    symbol: "S'  R'  r'",
    label: "Taar (Upper Octave)",
    detail: "One octave above: single apostrophe.",
  },
  {
    symbol: "S''  G''",
    label: "Ati-Taar (Double Upper)",
    detail: "Two octaves above: two apostrophes.",
  },
];

function DialogOverlay({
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
      data-lenis-prevent="true"
      data-modal-closing={!isPresent ? "true" : undefined}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion ? 0.05 : 0.18 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-gray-900/35 dark:bg-black/65 backdrop-blur-sm"
      onClick={onClose}
    >
      {children}
    </motion.div>
  );
}

export default function WikiInfoModal({
  isOpen,
  onClose,
  initialTab = "wiki",
  sampleAaroh,
  sampleAvaroh,
  raagName,
}: WikiInfoModalProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const { enableGlur } = usePreferences();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const headingId = useId();
  const panelBaseId = useId();

  const [activeTab, setActiveTab] = useState<WikiInfoTab>(initialTab);
  const [direction, setDirection] = useState<number>(1);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  const decodedExamples = useMemo(
    () => decodeSurExamples(sampleAaroh, sampleAvaroh),
    [sampleAaroh, sampleAvaroh]
  );

  // Sync activeTab whenever opening or switching initialTab
  useEffect(() => {
    if (!isOpen) return;
    const raf = requestAnimationFrame(() => {
      setActiveTab(initialTab);
      if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
    });
    return () => cancelAnimationFrame(raf);
  }, [isOpen, initialTab]);

  const handleTabChange = useCallback(
    (nextTab: WikiInfoTab) => {
      const prevIdx = TAB_ORDER.indexOf(activeTab);
      const nextIdx = TAB_ORDER.indexOf(nextTab);
      setDirection(nextIdx >= prevIdx ? 1 : -1);
      setActiveTab(nextTab);
      if (scrollerRef.current) {
        scrollerRef.current.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [activeTab]
  );

  useEffect(() => {
    if (!isOpen) return;

    const releaseScrollLock = acquireScrollLock();
    const raf = requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === "Tab" && cardRef.current) {
        const focusables = Array.from(
          cardRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !cardRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !cardRef.current.contains(document.activeElement)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      releaseScrollLock();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isClient) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <DialogOverlay
          headingId={headingId}
          onClose={onClose}
          reducedMotion={prefersReducedMotion}
        >
          <motion.div
            ref={cardRef}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 10 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 6 }}
            transition={
              prefersReducedMotion
                ? { duration: 0.05 }
                : { type: "spring", stiffness: 460, damping: 32, mass: 0.85 }
            }
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full max-w-2xl max-h-[88dvh] bg-white dark:bg-m3-surface-container-dark rounded-[2.5rem] border border-m3-surface-high dark:border-m3-surface-high-dark flex flex-col outline-none"
          >
            {/* Inner clip-path stage clips AFTER backdrop-filter runs so rounded corners stay crisp */}
            <div
              style={{ clipPath: "inset(0 round calc(2.5rem - 1px))" }}
              className="flex-1 min-h-0 flex flex-col bg-white dark:bg-m3-surface-container-dark"
            >
              <div
                ref={scrollerRef}
                data-lenis-prevent="true"
                onWheel={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain m3-scrollbar relative isolate bg-white dark:bg-m3-surface-container-dark"
              >
                {/* Sticky Header with Compressed 6-Octave Progressive Glur + Sliding Tab Bar */}
                <header className="sticky top-0 z-20 px-5 sm:px-8 pt-5 sm:pt-6 pb-2 sm:pb-2.5">
                  {enableGlur ? (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-[calc(100%+2.25rem)] sm:h-[calc(100%+2.5rem)] z-0"
                    >
                      <div className="absolute inset-0 bg-gradient-to-b from-white/44 from-62% via-white/16 via-82% to-transparent dark:from-m3-surface-container-dark/48 dark:from-62% dark:via-m3-surface-container-dark/18 dark:via-82% dark:to-transparent" />
                      <div
                        className="absolute inset-0"
                        style={{
                          backdropFilter: "blur(1.5px)",
                          WebkitBackdropFilter: "blur(1.5px)",
                          maskImage: "linear-gradient(to bottom, black 93%, transparent 100%)",
                          WebkitMaskImage: "linear-gradient(to bottom, black 93%, transparent 100%)",
                        }}
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          backdropFilter: "blur(3px)",
                          WebkitBackdropFilter: "blur(3px)",
                          maskImage: "linear-gradient(to bottom, black 87%, transparent 94%)",
                          WebkitMaskImage: "linear-gradient(to bottom, black 87%, transparent 94%)",
                        }}
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          backdropFilter: "blur(6px)",
                          WebkitBackdropFilter: "blur(6px)",
                          maskImage: "linear-gradient(to bottom, black 81%, transparent 89%)",
                          WebkitMaskImage: "linear-gradient(to bottom, black 81%, transparent 89%)",
                        }}
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          backdropFilter: "blur(12px)",
                          WebkitBackdropFilter: "blur(12px)",
                          maskImage: "linear-gradient(to bottom, black 75%, transparent 83%)",
                          WebkitMaskImage: "linear-gradient(to bottom, black 75%, transparent 83%)",
                        }}
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          backdropFilter: "blur(22px)",
                          WebkitBackdropFilter: "blur(22px)",
                          maskImage: "linear-gradient(to bottom, black 68%, transparent 77%)",
                          WebkitMaskImage: "linear-gradient(to bottom, black 68%, transparent 77%)",
                        }}
                      />
                      <div
                        className="absolute inset-0"
                        style={{
                          backdropFilter: "blur(36px)",
                          WebkitBackdropFilter: "blur(36px)",
                          maskImage: "linear-gradient(to bottom, black 60%, transparent 70%)",
                          WebkitMaskImage: "linear-gradient(to bottom, black 60%, transparent 70%)",
                        }}
                      />
                    </div>
                  ) : (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-0 bg-white dark:bg-m3-surface-container-dark border-b border-m3-surface-high/60 dark:border-m3-surface-high-dark"
                    />
                  )}

                  <div className="relative z-10 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="material-symbols-rounded text-[1.75rem] text-m3-primary dark:text-m3-primary-dark shrink-0"
                          aria-hidden="true"
                        >
                          info
                        </span>
                        <h2
                          id={headingId}
                          className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white tracking-tight truncate"
                          style={{ fontVariationSettings: '"wght" 900, "wdth" 132, "ROND" 50' }}
                        >
                          Wiki Guide
                        </h2>
                      </div>
                      <button
                        ref={closeBtnRef}
                        type="button"
                        onClick={onClose}
                        aria-label="Close wiki guide"
                        className={`w-11 h-11 sm:w-10 sm:h-10 rounded-full inline-flex items-center justify-center bg-m3-surface-container dark:bg-m3-surface-high-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-high-dark/80 text-gray-800 dark:text-white transition-transform duration-150 [@media(hover:hover)]:hover:scale-105 active:scale-95 shrink-0 cursor-pointer ${FOCUS_RING}`}
                      >
                        <span className="material-symbols-rounded text-xl" aria-hidden="true">
                          close
                        </span>
                      </button>
                    </div>

                    {/* Spring-Sliding Tab Switcher */}
                    <SegmentedControl<WikiInfoTab>
                      role="tablist"
                      ariaLabel="Wiki guide sections"
                      fullWidth
                      size="sm"
                      surface="surface"
                      value={activeTab}
                      onChange={handleTabChange}
                      buttonClassName="px-2 sm:px-4 sm:py-2 sm:min-h-[38px] sm:text-sm"
                      options={[
                        {
                          value: "wiki",
                          icon: "menu_book",
                          label: (
                            <>
                              <span className="sm:hidden">Wiki</span>
                              <span className="hidden sm:inline">Using the Wiki</span>
                            </>
                          ),
                        },
                        {
                          value: "terms",
                          icon: "music_note",
                          label: (
                            <>
                              <span className="sm:hidden">Terms</span>
                              <span className="hidden sm:inline">Raag Terms</span>
                            </>
                          ),
                        },
                        {
                          value: "notation",
                          icon: "piano",
                          label: (
                            <>
                              <span className="sm:hidden">Notation</span>
                              <span className="hidden sm:inline">Sur Notation</span>
                            </>
                          ),
                        },
                      ]}
                    />
                  </div>
                </header>

                {/* Open, Box-Free Editorial Content Area */}
                <div className="px-5 sm:px-8 pt-9 sm:pt-10 pb-8 overflow-x-clip">
                  <AnimatePresence mode="wait" initial={false}>
                    {activeTab === "wiki" && (
                      <motion.div
                        key="wiki"
                        role="tabpanel"
                        id={`${panelBaseId}-wiki`}
                        aria-label="Using the Wiki"
                        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: direction * 18 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: direction * -18 }}
                        transition={{ duration: prefersReducedMotion ? 0.05 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/70"
                      >
                        <section className="pb-5 space-y-1.5">
                          <h3 className="font-bold text-base sm:text-lg text-m3-primary dark:text-m3-primary-dark flex items-center gap-2">
                            <span className="material-symbols-rounded text-xl" aria-hidden="true">
                              search
                            </span>
                            <span>Smart Search &amp; Suggestions</span>
                          </h3>
                          <p className="text-sm sm:text-[0.95rem] text-gray-700 dark:text-gray-300 leading-relaxed pl-7">
                            Type anything in the search bar to search titles, raags, taals, lyrics, and composers simultaneously.
                          </p>
                        </section>

                        <section className="py-5 space-y-1.5">
                          <h3 className="font-bold text-base sm:text-lg text-m3-primary dark:text-m3-primary-dark flex items-center gap-2">
                            <span className="material-symbols-rounded text-xl" aria-hidden="true">
                              keyboard
                            </span>
                            <span>Keyboard Navigation</span>
                          </h3>
                          <p className="text-sm sm:text-[0.95rem] text-gray-700 dark:text-gray-300 leading-relaxed pl-7">
                            While browsing cards, you can press <kbd className={KBD_CAP_CLASS}>↓</kbd> to enter the grid, use <kbd className={KBD_CAP_CLASS}>↑</kbd> <kbd className={KBD_CAP_CLASS}>↓</kbd> <kbd className={KBD_CAP_CLASS}>←</kbd> <kbd className={KBD_CAP_CLASS}>→</kbd> to move across cards, and <kbd className={KBD_CAP_CLASS}>Enter</kbd> to open them. Press <kbd className={KBD_CAP_CLASS}>Ctrl</kbd>+<kbd className={KBD_CAP_CLASS}>K</kbd> to search, <kbd className={KBD_CAP_CLASS}>Ctrl</kbd>+<kbd className={KBD_CAP_CLASS}>,</kbd> for preferences/settings, and <kbd className={KBD_CAP_CLASS}>Esc</kbd> to clear or close.
                          </p>
                        </section>

                        <section className="py-5 space-y-1.5">
                          <h3 className="font-bold text-base sm:text-lg text-m3-primary dark:text-m3-primary-dark flex items-center gap-2">
                            <span className="material-symbols-rounded text-xl" aria-hidden="true">
                              filter_list
                            </span>
                            <span>Tag Filtering &amp; Raag Pages</span>
                          </h3>
                          <p className="text-sm sm:text-[0.95rem] text-gray-700 dark:text-gray-300 leading-relaxed pl-7">
                            Tap any Raag, Taal, Lay, or Composer pill on a card to filter bandishes by that criteria. Open any Raag page for full info and bandishes belonging to that raag.
                          </p>
                        </section>

                        <section className="py-5 space-y-1.5">
                          <h3 className="font-bold text-base sm:text-lg text-m3-primary dark:text-m3-primary-dark flex items-center gap-2">
                            <span className="material-symbols-rounded text-xl" aria-hidden="true">
                              translate
                            </span>
                            <span>Dual-Script Lyrics &amp; Audio</span>
                          </h3>
                          <p className="text-sm sm:text-[0.95rem] text-gray-700 dark:text-gray-300 leading-relaxed pl-7">
                            Switch card previews between English transliteration and Devanagari in Preferences. Inside any bandish, both scripts appear and full bandish pages have a persistent audio player that stays playing as you browse the wiki.
                          </p>
                        </section>

                        <section className="py-5 space-y-1.5">
                          <h3 className="font-bold text-base sm:text-lg text-m3-primary dark:text-m3-primary-dark flex items-center gap-2">
                            <span className="material-symbols-rounded text-xl" aria-hidden="true">
                              favorite
                            </span>
                            <span>Favorites &amp; Cloud Sync</span>
                          </h3>
                          <p className="text-sm sm:text-[0.95rem] text-gray-700 dark:text-gray-300 leading-relaxed pl-7">
                            Heart any bandish to bookmark it, and use the Favorites filter to view your list, and sign in to sync favorites across devices.
                          </p>
                        </section>

                        <section className="pt-5 space-y-1.5">
                          <h3 className="font-bold text-base sm:text-lg text-m3-primary dark:text-m3-primary-dark flex items-center gap-2">
                            <span className="material-symbols-rounded text-xl" aria-hidden="true">
                              edit_note
                            </span>
                            <span>Contributing &amp; Editor Access</span>
                          </h3>
                          <p className="text-sm sm:text-[0.95rem] text-gray-700 dark:text-gray-300 leading-relaxed pl-7">
                            Signed-in members can submit new bandishes and suggest audio/video renditions. To suggest corrections or request Editor access, open your account menu.
                          </p>
                        </section>
                      </motion.div>
                    )}

                    {activeTab === "terms" && (
                      <motion.div
                        key="terms"
                        role="tabpanel"
                        id={`${panelBaseId}-terms`}
                        aria-label="Raag Terms"
                        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: direction * 18 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: direction * -18 }}
                        transition={{ duration: prefersReducedMotion ? 0.05 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="space-y-4"
                      >
                        <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                          Core Hindustani classical terms used across the Raag Directory and Bandish archive.
                        </p>

                        <dl className="divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/70">
                          {RAAG_GLOSSARY.map((entry) => (
                            <div key={entry.term} className="py-4 first:pt-1 last:pb-0 space-y-1.5">
                              <dt className="flex items-center gap-2 text-base font-bold text-gray-900 dark:text-white">
                                <span
                                  className="material-symbols-rounded text-xl text-m3-primary dark:text-m3-primary-dark shrink-0"
                                  aria-hidden="true"
                                >
                                  {entry.icon}
                                </span>
                                <span>{entry.term}</span>
                              </dt>
                              <dd className="text-sm sm:text-[0.95rem] text-gray-700 dark:text-gray-300 leading-relaxed pl-7">
                                {entry.definition}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </motion.div>
                    )}

                    {activeTab === "notation" && (
                      <motion.div
                        key="notation"
                        role="tabpanel"
                        id={`${panelBaseId}-notation`}
                        aria-label="Sur Notation"
                        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: direction * 18 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: direction * -18 }}
                        transition={{ duration: prefersReducedMotion ? 0.05 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="space-y-7"
                      >
                        <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                          A simple notation used in The Bandish Wiki inspired by Bhatkhande's system and other Romanized notations. It is designed to be typed easily on any standard keyboard.
                        </p>

                        {/* 1. The 12 Swaras */}
                        <section className="space-y-2.5">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                              1. The 12 Swaras: Lowercase = Lower Pitch, UPPERCASE = Higher Pitch
                            </h3>
                            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1 leading-relaxed">
                              Fixed (achal) notes (<strong className="font-mono text-gray-900 dark:text-white">S</strong> and{" "}
                              <strong className="font-mono text-gray-900 dark:text-white">P</strong>) are always uppercase. For every movable (chal) note, lowercase is the lower-pitched form and uppercase is the higher-pitched form.
                            </p>
                          </div>

                          <div className="divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/70 border-y border-m3-surface-high/60 dark:border-m3-surface-high-dark/70">
                            {MOVABLE_SWARAS.map((row) => (
                              <div
                                key={row.symbol}
                                className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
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
                        </section>

                        {/* 2. Octaves */}
                        <section className="space-y-2.5">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                              2. Octaves (Saptak): Dots or Apostrophes
                            </h3>
                            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1 leading-relaxed">
                              Trailing <strong className="font-mono text-gray-900 dark:text-white">.</strong> lowers the octave and trailing{" "}
                              <strong className="font-mono text-gray-900 dark:text-white">&apos;</strong> raises it. Higher/lower octaves are as shown:
                            </p>
                          </div>

                          <div className="divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/70 border-y border-m3-surface-high/60 dark:border-m3-surface-high-dark/70">
                            {OCTAVE_ROWS.map((row) => (
                              <div
                                key={row.label}
                                className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-3"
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
                        </section>

                        {/* 3. Phrasing & Touch Notes (open 2-column, no boxes) */}
                        <section className="space-y-2.5">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                            3. Phrasing &amp; Touch Notes:
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-0.5 text-xs sm:text-sm">
                            <div>
                              <span className="font-mono font-bold text-m3-primary dark:text-m3-primary-dark">
                                ,
                              </span>
                              <span className="font-semibold text-gray-900 dark:text-white ml-2">
                                Comma
                              </span>
                              <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 leading-relaxed">
                                Indicates a pause, break, or end of phrase.
                              </p>
                            </div>
                            <div>
                              <span className="font-mono font-bold text-m3-primary dark:text-m3-primary-dark">
                                (G)
                              </span>
                              <span className="font-semibold text-gray-900 dark:text-white ml-2">
                                Parenthesized swara
                              </span>
                              <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 leading-relaxed">
                                Indicates a subtle grace note (kan swar).
                              </p>
                            </div>
                          </div>
                        </section>

                        {/* Contextual Raag Example (only one subtle callout when opened from a Raag page) */}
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
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/80 dark:bg-m3-surface-dark/80 text-xs"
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
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </motion.div>
        </DialogOverlay>
      )}
    </AnimatePresence>,
    document.body
  );
}
