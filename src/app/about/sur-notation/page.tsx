import React, { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import HeroSamayBackdrop from "@/components/HeroSamayBackdrop";
import { WikiPageHeader } from "@/components/WikiPageHeader";
import { AboutFooterBand } from "@/components/AboutFooterBand";
import { SurNotationContextHeader } from "./SurNotationDecodedExample";

export const metadata: Metadata = {
  title: "Sur Notation — About This Wiki | The Bandish Wiki",
  description:
    "Read Hindustani classical swara notation in The Bandish Wiki: the 12 swaras, Mandra/Madhya/Taar octaves (saptak), phrasing commas, and kan swars.",
  alternates: {
    canonical: "https://bandish-wiki.vercel.app/about/sur-notation",
  },
  openGraph: {
    title: "Sur Notation Guide | The Bandish Wiki",
    description:
      "How to read Romanized Hindustani classical swara notation, octaves, and touch notes in The Bandish Wiki.",
    url: "https://bandish-wiki.vercel.app/about/sur-notation",
    type: "article",
  },
  robots: { index: true, follow: true },
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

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

export default function SurNotationPage() {
  return (
    <main className="min-h-screen bg-transparent relative overflow-x-clip flex flex-col justify-between">
      <HeroSamayBackdrop samay="Evening" />

      <div className="w-full max-w-6xl mx-auto page-safe-x pb-14 sm:pb-20 relative z-10">
        <Suspense
          fallback={
            <WikiPageHeader
              breadcrumbs={[
                { label: "Wiki", href: "/", icon: "arrow_back" },
                { label: "About This Wiki", href: "/about" },
                { label: "Sur Notation" },
              ]}
              title="Sur Notation"
              subtitle="A simple, keyboard-friendly Romanized swara notation inspired by Bhatkhande's system."
            />
          }
        >
          <SurNotationContextHeader />
        </Suspense>

        <div className="mt-8 sm:mt-10 pt-8 sm:pt-10 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark space-y-10 animate-page-enter animate-page-delay-1">
          {/* 1. The 12 Swaras */}
          <section className="space-y-3">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                1. The 12 Swaras: Lowercase = Lower Pitch, UPPERCASE = Higher Pitch
              </h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1.5 leading-relaxed max-w-[65ch]">
                Fixed (achal) notes (<strong className="font-mono text-gray-900 dark:text-white">S</strong> and{" "}
                <strong className="font-mono text-gray-900 dark:text-white">P</strong>) are always uppercase. For every movable (chal) note, lowercase is the lower-pitched form and uppercase is the higher-pitched form.
              </p>
            </div>

            <div className="rounded-[1.75rem] bg-white dark:bg-m3-surface-container-dark divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/70 px-5 sm:px-6 overflow-hidden">
              {MOVABLE_SWARAS.map((row) => (
                <div
                  key={row.symbol}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm"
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
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1.5 leading-relaxed max-w-[65ch]">
                Trailing <strong className="font-mono text-gray-900 dark:text-white">.</strong> lowers the octave and trailing{" "}
                <strong className="font-mono text-gray-900 dark:text-white">&apos;</strong> raises it.
              </p>
            </div>

            <div className="rounded-[1.75rem] bg-white dark:bg-m3-surface-container-dark divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/70 px-5 sm:px-6 overflow-hidden">
              {OCTAVE_ROWS.map((row) => (
                <div
                  key={row.label}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4"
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-5 rounded-[1.75rem] bg-white dark:bg-m3-surface-container-dark space-y-1.5">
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
              <div className="p-5 rounded-[1.75rem] bg-white dark:bg-m3-surface-container-dark space-y-1.5">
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

          {/* Sibling Guide Cross-Links */}
          <nav
            aria-label="More guides in About This Wiki"
            className="pt-8 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark flex flex-wrap items-center gap-3"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mr-1">
              More guides:
            </span>
            <Link
              href="/about/using-the-wiki"
              className={`group inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-m3-primary/10 hover:bg-m3-primary/18 dark:bg-m3-primary-dark/14 dark:hover:bg-m3-primary-dark/24 text-m3-primary dark:text-m3-primary-dark text-xs sm:text-sm font-bold transition-colors ${FOCUS_RING}`}
            >
              <span>Using the Wiki</span>
              <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">
                →
              </span>
            </Link>
            <Link
              href="/about/raag-terms"
              className={`group inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-m3-surface-container hover:bg-m3-surface-high/70 dark:bg-m3-surface-container-dark dark:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 text-xs sm:text-sm font-bold transition-colors ${FOCUS_RING}`}
            >
              <span>Raag Terms</span>
              <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">
                →
              </span>
            </Link>
          </nav>
        </div>
      </div>

      <AboutFooterBand showAboutHubLink />
    </main>
  );
}
