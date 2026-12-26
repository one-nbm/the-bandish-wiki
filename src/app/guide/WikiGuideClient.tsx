"use client";

import React, { useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { PageBreadcrumbs } from "@/components/PageBreadcrumbs";
import { SegmentedControl } from "@/components/SegmentedControl";
import { BookEditorialBand, BookBackToTopButton } from "@/components/BookEditorialBand";
import { decodeSurExamples } from "@/utils/raagHelpers";

export type WikiGuideTab = "wiki" | "terms" | "notation";

const VALID_TABS: readonly WikiGuideTab[] = ["wiki", "terms", "notation"] as const;

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

const KBD_CAP_CLASS =
  "inline-flex items-center justify-center min-w-[1.35rem] h-[1.35rem] px-1.5 rounded-md text-[0.7rem] font-mono font-semibold leading-none bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 border border-m3-surface-high dark:border-m3-surface-high-dark align-baseline";

const WIKI_FEATURES = [
  {
    icon: "search",
    title: "Smart Search & Suggestions",
    body: "Type anything in the search bar to search titles, raags, taals, lyrics, and composers simultaneously.",
  },
  {
    icon: "keyboard",
    title: "Keyboard Navigation",
    body: "keyboard",
  },
  {
    icon: "filter_list",
    title: "Tag Filtering & Raag Pages",
    body: "Tap any Raag, Taal, Lay, or Composer pill on a card to filter bandishes by that criteria. Open any Raag page for full info and bandishes belonging to that raag.",
  },
  {
    icon: "translate",
    title: "Dual-Script Lyrics & Audio",
    body: "Switch card previews between English transliteration and Devanagari in Preferences. Inside any bandish, both scripts appear and full bandish pages have a persistent audio player that stays playing as you browse the wiki.",
  },
  {
    icon: "favorite",
    title: "Favorites & Cloud Sync",
    body: "Heart any bandish to bookmark it, use the Favorites filter to view your list, and sign in to sync favorites across devices.",
  },
  {
    icon: "edit_note",
    title: "Contributing & Editor Access",
    body: "Signed-in members can submit new bandishes and suggest audio/video renditions. To suggest corrections or request Editor access, open your account menu.",
  },
] as const;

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
] as const;

const MOVABLE_SWARAS = [
  { symbol: "S, P", name: "Shadja (Sa) & Pancham (Pa)", pitch: "achal (fixed)" },
  { symbol: "r / R", name: "Rishabh (Re)", pitch: "komal / shuddha" },
  { symbol: "g / G", name: "Gandhar (Ga)", pitch: "komal / shuddha" },
  { symbol: "m / M", name: "Madhyam (Ma)", pitch: "shuddha / teevra" },
  { symbol: "d / D", name: "Dhaivat (Dha)", pitch: "komal / shuddha" },
  { symbol: "n / N", name: "Nishad (Ni)", pitch: "komal / shuddha" },
] as const;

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
] as const;

function parseTab(raw: string | null): WikiGuideTab {
  if (raw && (VALID_TABS as readonly string[]).includes(raw)) {
    return raw as WikiGuideTab;
  }
  return "wiki";
}

export default function WikiGuideClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefersReducedMotion = Boolean(useReducedMotion());

  const activeTab = parseTab(searchParams.get("tab"));
  const raagName = searchParams.get("raag")?.trim() || null;
  const raagSlug = searchParams.get("slug")?.trim() || null;
  const sampleAaroh = searchParams.get("aaroh")?.trim() || null;
  const sampleAvaroh = searchParams.get("avaroh")?.trim() || null;

  const decodedExamples = useMemo(
    () => decodeSurExamples(sampleAaroh, sampleAvaroh),
    [sampleAaroh, sampleAvaroh]
  );

  const handleTabChange = useCallback(
    (nextTab: WikiGuideTab) => {
      const nextParams = new URLSearchParams(searchParams.toString());
      if (nextTab === "wiki") {
        nextParams.delete("tab");
      } else {
        nextParams.set("tab", nextTab);
      }
      const qs = nextParams.toString();
      router.replace(qs ? `/guide?${qs}` : "/guide", { scroll: false });
    },
    [router, searchParams]
  );

  const breadcrumbItems = useMemo(() => {
    if (raagName && raagSlug) {
      return [
        { label: "Wiki", href: "/", icon: "arrow_back" },
        { label: `Raag ${raagName}`, href: `/raag/${raagSlug}` },
        { label: "Guide" },
      ];
    }
    return [
      { label: "Wiki", href: "/", icon: "arrow_back" },
      { label: "Guide" },
    ];
  }, [raagName, raagSlug]);

  return (
    <>
      {/* ================= SECTION 1 — EDITORIAL HEADER & SECTION TABS ================= */}
      <div className="max-w-6xl mx-auto page-safe-x pt-3 sm:pt-6 pb-10 sm:pb-14 relative z-10">
        <PageBreadcrumbs items={breadcrumbItems} />

        <header className="mt-2 sm:mt-4 space-y-5 sm:space-y-7 animate-page-enter">
          <div className="space-y-2.5 max-w-2xl">
            <h1 className="display-page-title text-[1.9rem] sm:text-5xl font-extrabold text-gray-900 dark:text-white tracking-tight leading-[1.08] text-balance">
              Wiki Guide
            </h1>
            <p className="text-sm sm:text-base md:text-lg text-gray-700 dark:text-gray-300 leading-relaxed text-pretty">
              Everything you need to navigate the archive, understand classical raag terminology, and read Romanized swara notation.
            </p>
          </div>

          <div className="w-full max-w-xl">
            <SegmentedControl<WikiGuideTab>
              role="tablist"
              ariaLabel="Wiki guide sections"
              fullWidth
              size="md"
              surface="container"
              value={activeTab}
              onChange={handleTabChange}
              buttonClassName="px-2.5 sm:px-4"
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

        {/* Active Section Body */}
        <div className="mt-10 sm:mt-12 pt-8 sm:pt-10 border-t border-m3-surface-high dark:border-m3-surface-high-dark">
          <AnimatePresence mode="wait" initial={false}>
            {activeTab === "wiki" && (
              <motion.div
                key="wiki"
                role="tabpanel"
                aria-label="Using the Wiki"
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: prefersReducedMotion ? 0.05 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8"
              >
                {WIKI_FEATURES.map((item) => (
                  <section
                    key={item.title}
                    className="space-y-2 pb-6 md:pb-0 border-b md:border-b-0 border-m3-surface-high/60 dark:border-m3-surface-high-dark/70 last:border-b-0 last:pb-0"
                  >
                    <h2 className="font-bold text-base sm:text-lg text-m3-primary dark:text-m3-primary-dark flex items-center gap-2.5">
                      <span className="material-symbols-rounded text-xl shrink-0" aria-hidden="true">
                        {item.icon}
                      </span>
                      <span>{item.title}</span>
                    </h2>
                    {item.body === "keyboard" ? (
                      <p className="text-sm sm:text-[0.96rem] text-gray-700 dark:text-gray-300 leading-relaxed pl-[1.85rem] max-w-[54ch]">
                        While browsing cards, press <kbd className={KBD_CAP_CLASS}>↓</kbd> to enter the grid, use{" "}
                        <kbd className={KBD_CAP_CLASS}>↑</kbd> <kbd className={KBD_CAP_CLASS}>↓</kbd>{" "}
                        <kbd className={KBD_CAP_CLASS}>←</kbd> <kbd className={KBD_CAP_CLASS}>→</kbd> to move across cards, and{" "}
                        <kbd className={KBD_CAP_CLASS}>Enter</kbd> to open them. Press{" "}
                        <kbd className={KBD_CAP_CLASS}>Ctrl</kbd>+<kbd className={KBD_CAP_CLASS}>K</kbd> to search,{" "}
                        <kbd className={KBD_CAP_CLASS}>Ctrl</kbd>+<kbd className={KBD_CAP_CLASS}>,</kbd> for preferences, and{" "}
                        <kbd className={KBD_CAP_CLASS}>Esc</kbd> to clear or close.
                      </p>
                    ) : (
                      <p className="text-sm sm:text-[0.96rem] text-gray-700 dark:text-gray-300 leading-relaxed pl-[1.85rem] max-w-[54ch]">
                        {item.body}
                      </p>
                    )}
                  </section>
                ))}
              </motion.div>
            )}

            {activeTab === "terms" && (
              <motion.div
                key="terms"
                role="tabpanel"
                aria-label="Raag Terms"
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: prefersReducedMotion ? 0.05 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-8"
              >
                <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400 leading-relaxed max-w-2xl">
                  Core Hindustani classical terms used across the Raag Directory and Bandish archive.
                </p>

                <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
                  {RAAG_GLOSSARY.map((entry) => (
                    <div
                      key={entry.term}
                      className="space-y-2 pb-6 md:pb-0 border-b md:border-b-0 border-m3-surface-high/60 dark:border-m3-surface-high-dark/70 last:border-b-0 last:pb-0"
                    >
                      <dt className="flex items-center gap-2.5 text-base sm:text-lg font-bold text-gray-900 dark:text-white">
                        <span
                          className="material-symbols-rounded text-xl text-m3-primary dark:text-m3-primary-dark shrink-0"
                          aria-hidden="true"
                        >
                          {entry.icon}
                        </span>
                        <span>{entry.term}</span>
                      </dt>
                      <dd className="text-sm sm:text-[0.96rem] text-gray-700 dark:text-gray-300 leading-relaxed pl-[1.85rem] max-w-[54ch]">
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
                aria-label="Sur Notation"
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: prefersReducedMotion ? 0.05 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="w-full space-y-10"
              >
                <p className="text-sm sm:text-base text-gray-700 dark:text-gray-300 leading-relaxed max-w-2xl">
                  A simple notation used in The Bandish Wiki inspired by Bhatkhande&apos;s system and other Romanized notations. It is designed to be typed easily on any standard keyboard.
                </p>

                {/* Contextual Raag Example (when linked from a Raag detail page) */}
                {(sampleAaroh || sampleAvaroh) && (
                  <div className="p-5 sm:p-6 rounded-[1.75rem] bg-m3-secondary/10 dark:bg-m3-secondary-dark/12 border border-m3-secondary/20 dark:border-m3-secondary-dark/25 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-m3-secondary dark:text-m3-secondary-dark">
                        Decoded Example{raagName ? ` — Raag ${raagName}` : ""}
                      </p>
                      {raagSlug && raagName && (
                        <Link
                          href={`/raag/${raagSlug}`}
                          className={`touch-hit-expand inline-flex items-center gap-1 text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:underline underline-offset-4 rounded ${FOCUS_RING}`}
                        >
                          <span aria-hidden="true">←</span>
                          <span>Back to Raag {raagName}</span>
                        </Link>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {sampleAaroh && (
                        <p className="text-sm sm:text-base font-medium text-gray-900 dark:text-white">
                          <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mr-2">
                            Aaroh:
                          </span>
                          <span className="font-mono tracking-wider leading-relaxed break-words [overflow-wrap:anywhere]">
                            {sampleAaroh}
                          </span>
                        </p>
                      )}
                      {sampleAvaroh && (
                        <p className="text-sm sm:text-base font-medium text-gray-900 dark:text-white">
                          <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mr-2">
                            Avaroh:
                          </span>
                          <span className="font-mono tracking-wider leading-relaxed break-words [overflow-wrap:anywhere]">
                            {sampleAvaroh}
                          </span>
                        </p>
                      )}
                    </div>

                    {decodedExamples.length > 0 && (
                      <div className="pt-3 border-t border-m3-secondary/15 dark:border-m3-secondary-dark/20 flex flex-wrap gap-2">
                        {decodedExamples.map((item) => (
                          <span
                            key={item.token}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 dark:bg-m3-surface-dark/80 border border-m3-secondary/15 dark:border-m3-secondary-dark/20 text-xs"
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

                {/* 1. The 12 Swaras */}
                <section className="space-y-3">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                      1. The 12 Swaras: Lowercase = Lower Pitch, UPPERCASE = Higher Pitch
                    </h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1.5 leading-relaxed">
                      Fixed (achal) notes (<strong className="font-mono text-gray-900 dark:text-white">S</strong> and{" "}
                      <strong className="font-mono text-gray-900 dark:text-white">P</strong>) are always uppercase. For every movable (chal) note, lowercase is the lower-pitched form and uppercase is the higher-pitched form.
                    </p>
                  </div>

                  <div className="divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/70 border-y border-m3-surface-high/60 dark:border-m3-surface-high-dark/70">
                    {MOVABLE_SWARAS.map((row) => (
                      <div
                        key={row.symbol}
                        className="py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <span className="font-mono font-bold text-m3-primary dark:text-m3-primary-dark w-14 shrink-0">
                            {row.symbol}
                          </span>
                          <span className="font-semibold text-gray-900 dark:text-white">
                            {row.name}
                          </span>
                        </div>
                        <span className="text-xs font-medium text-gray-600 dark:text-gray-400 shrink-0">
                          {row.pitch}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 2. Octaves */}
                <section className="space-y-3">
                  <div>
                    <h2 className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                      2. Octaves (Saptak): Dots or Apostrophes
                    </h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1.5 leading-relaxed">
                      Trailing <strong className="font-mono text-gray-900 dark:text-white">.</strong> lowers the octave and trailing{" "}
                      <strong className="font-mono text-gray-900 dark:text-white">&apos;</strong> raises it.
                    </p>
                  </div>

                  <div className="divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/70 border-y border-m3-surface-high/60 dark:border-m3-surface-high-dark/70">
                    {OCTAVE_ROWS.map((row) => (
                      <div
                        key={row.label}
                        className="py-3 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4"
                      >
                        <span className="font-mono text-sm font-bold text-m3-secondary dark:text-m3-secondary-dark sm:w-32 shrink-0">
                          {row.symbol}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-gray-900 dark:text-white">
                            {row.label}
                          </p>
                          <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400">
                            {row.detail}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 3. Phrasing & Touch Notes */}
                <section className="space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                    3. Phrasing &amp; Touch Notes
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-1 text-sm">
                    <div className="space-y-1">
                      <div>
                        <span className="font-mono font-bold text-m3-primary dark:text-m3-primary-dark">
                          ,
                        </span>
                        <span className="font-semibold text-gray-900 dark:text-white ml-2">
                          Comma
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                        Indicates a pause, break, or end of phrase.
                      </p>
                    </div>
                    <div className="space-y-1">
                      <div>
                        <span className="font-mono font-bold text-m3-primary dark:text-m3-primary-dark">
                          (G)
                        </span>
                        <span className="font-semibold text-gray-900 dark:text-white ml-2">
                          Parenthesized swara
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                        Indicates a subtle grace note (kan swar).
                      </p>
                    </div>
                  </div>
                </section>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ================= SECTION 2 — EDITORIAL QUICK LINKS FOOTER BAND ================= */}
      <BookEditorialBand ariaLabel="Explore the archive" glowColor="var(--color-m3-primary)">
        <div className="max-w-6xl mx-auto page-safe-x editorial-safe-bottom pt-10 sm:pt-14">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <Link
                href="/?view=browse"
                className={`touch-hit-expand group inline-flex items-center gap-1.5 py-1.5 text-xs sm:text-sm font-bold text-m3-primary dark:text-m3-primary-dark hover:underline underline-offset-4 transition-colors rounded-full ${FOCUS_RING}`}
              >
                <span>Browse full archive</span>
                <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">→</span>
              </Link>
              <Link
                href="/raags"
                className={`touch-hit-expand inline-flex items-center gap-1.5 py-1.5 text-xs sm:text-sm font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors rounded-full ${FOCUS_RING}`}
              >
                <span>Raag Directory</span>
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                href="/books"
                className={`touch-hit-expand inline-flex items-center gap-1.5 py-1.5 text-xs sm:text-sm font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors rounded-full ${FOCUS_RING}`}
              >
                <span>Source Books</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
            <div className="self-start sm:self-auto">
              <BookBackToTopButton />
            </div>
          </div>
        </div>
      </BookEditorialBand>
    </>
  );
}
