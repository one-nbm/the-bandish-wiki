import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import HeroSamayBackdrop from "@/components/HeroSamayBackdrop";
import { WikiPageHeader } from "@/components/WikiPageHeader";
import { AboutFooterBand } from "@/components/AboutFooterBand";

export const metadata: Metadata = {
  title: "Raag Terms — About This Wiki | The Bandish Wiki",
  description:
    "Glossary of core Hindustani classical terms used across The Bandish Wiki: Thaat, Samay & Ritu, Vadi & Samvadi, Ang, and Taal & Lay.",
  alternates: {
    canonical: "https://bandish-wiki.vercel.app/about/raag-terms",
  },
  openGraph: {
    title: "Raag Terms Glossary | The Bandish Wiki",
    description:
      "Understand Thaat, Samay & Ritu, Vadi & Samvadi, Ang, and Taal & Lay across The Bandish Wiki.",
    url: "https://bandish-wiki.vercel.app/about/raag-terms",
    type: "article",
  },
  robots: { index: true, follow: true },
};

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
] as const;

export default function RaagTermsPage() {
  return (
    <main className="min-h-screen bg-transparent relative overflow-x-clip flex flex-col justify-between">
      <HeroSamayBackdrop samay="Evening" />

      <div className="w-full max-w-6xl mx-auto page-safe-x pb-14 sm:pb-20 relative z-10">
        <WikiPageHeader
          breadcrumbs={[
            { label: "Wiki", href: "/", icon: "arrow_back" },
            { label: "About This Wiki", href: "/about" },
            { label: "Raag Terms" },
          ]}
          title="Raag Terms"
          subtitle="Core Hindustani classical terminology used across the Raag Directory and Bandish archive."
        />

        <div className="mt-8 sm:mt-10 pt-8 sm:pt-10 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark animate-page-enter animate-page-delay-1">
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

          {/* Sibling Guide Cross-Links */}
          <nav
            aria-label="More guides in About This Wiki"
            className="mt-12 pt-8 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark flex flex-wrap items-center gap-3"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mr-1">
              More guides:
            </span>
            <Link
              href="/about/sur-notation"
              className={`group inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-m3-primary/10 hover:bg-m3-primary/18 dark:bg-m3-primary-dark/14 dark:hover:bg-m3-primary-dark/24 text-m3-primary dark:text-m3-primary-dark text-xs sm:text-sm font-bold transition-colors ${FOCUS_RING}`}
            >
              <span>Sur Notation</span>
              <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">
                →
              </span>
            </Link>
            <Link
              href="/about/using-the-wiki"
              className={`group inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-m3-surface-container hover:bg-m3-surface-high/70 dark:bg-m3-surface-container-dark dark:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 text-xs sm:text-sm font-bold transition-colors ${FOCUS_RING}`}
            >
              <span>Using the Wiki</span>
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
