import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import HeroSamayBackdrop from "@/components/HeroSamayBackdrop";
import { WikiPageHeader } from "@/components/WikiPageHeader";
import { AboutFooterBand } from "@/components/AboutFooterBand";

export const metadata: Metadata = {
  title: "Using the Wiki — About This Wiki | The Bandish Wiki",
  description:
    "Learn how to search, filter, navigate with keyboard shortcuts, switch scripts, listen to renditions, and contribute to The Bandish Wiki.",
  alternates: {
    canonical: "https://bandish-wiki.vercel.app/about/using-the-wiki",
  },
  openGraph: {
    title: "Using the Wiki | The Bandish Wiki",
    description:
      "Search, keyboard navigation, tag filtering, dual-script lyrics, audio playback, and contributing on The Bandish Wiki.",
    url: "https://bandish-wiki.vercel.app/about/using-the-wiki",
    type: "article",
  },
  robots: { index: true, follow: true },
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

const KBD_CAP_CLASS =
  "inline-flex items-center justify-center min-w-[1.5rem] h-[1.45rem] px-2 rounded-full text-[0.7rem] font-mono font-bold leading-none bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 align-baseline";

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

export default function UsingTheWikiPage() {
  return (
    <main className="min-h-screen bg-transparent relative overflow-x-clip flex flex-col justify-between">
      <HeroSamayBackdrop samay="Evening" />

      <div className="w-full max-w-6xl mx-auto page-safe-x pb-14 sm:pb-20 relative z-10">
        <WikiPageHeader
          breadcrumbs={[
            { label: "Wiki", href: "/", icon: "arrow_back" },
            { label: "About This Wiki", href: "/about" },
            { label: "Using the Wiki" },
          ]}
          title="Using the Wiki"
          subtitle="Search tips, keyboard navigation, dual-script preferences, persistent audio playback, and how to contribute."
        />

        <div className="mt-8 sm:mt-10 pt-8 sm:pt-10 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark animate-page-enter animate-page-delay-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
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
          </div>

          {/* Sibling Guide Cross-Links */}
          <nav
            aria-label="More guides in About This Wiki"
            className="mt-12 pt-8 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark flex flex-wrap items-center gap-3"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mr-1">
              Next guides:
            </span>
            <Link
              href="/about/raag-terms"
              className={`group inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-m3-primary/10 hover:bg-m3-primary/18 dark:bg-m3-primary-dark/14 dark:hover:bg-m3-primary-dark/24 text-m3-primary dark:text-m3-primary-dark text-xs sm:text-sm font-bold transition-colors ${FOCUS_RING}`}
            >
              <span>Raag Terms</span>
              <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">
                →
              </span>
            </Link>
            <Link
              href="/about/sur-notation"
              className={`group inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-m3-surface-container hover:bg-m3-surface-high/70 dark:bg-m3-surface-container-dark dark:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 text-xs sm:text-sm font-bold transition-colors ${FOCUS_RING}`}
            >
              <span>Sur Notation</span>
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
