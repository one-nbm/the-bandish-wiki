import React from "react";
import Link from "next/link";
import type { Metadata } from "next";
import HeroSamayBackdrop from "@/components/HeroSamayBackdrop";
import { WikiPageHeader } from "@/components/WikiPageHeader";
import { AboutFooterBand } from "@/components/AboutFooterBand";
import { BandishSymbol } from "@/components/WikiIcon";
import { ABOUT_GUIDE_LINKS, UPCOMING_FOOTER_PAGE_LIST } from "@/data/aboutPages";

export const metadata: Metadata = {
  title: "About This Wiki | The Bandish Wiki",
  description:
    "Guides for using The Bandish Wiki, understanding Hindustani classical Raag terminology, reading Romanized Sur notation, and exploring project information.",
  alternates: {
    canonical: "https://bandish-wiki.vercel.app/about",
  },
  openGraph: {
    title: "About This Wiki | The Bandish Wiki",
    description:
      "Everything you need to navigate The Bandish Wiki, read swara notation, and learn about the archive.",
    url: "https://bandish-wiki.vercel.app/about",
    type: "website",
  },
  robots: { index: true, follow: true },
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

export default function AboutWikiPage() {
  return (
    <main className="min-h-screen bg-transparent relative overflow-x-clip flex flex-col justify-between">
      <HeroSamayBackdrop samay="Evening" />

      <div className="w-full max-w-6xl mx-auto page-safe-x pb-14 sm:pb-20 relative z-10">
        <WikiPageHeader
          breadcrumbs={[
            { label: "Wiki", href: "/", icon: "arrow_back" },
            { label: "About This Wiki" },
          ]}
          title="About This Wiki"
          subtitle="Guides for navigating the archive, understanding classical raag terminology, and reading Romanized swara notation — plus upcoming project and policy pages."
        />

        {/* Section 1 — Live Wiki Guides */}
        <section aria-labelledby="wiki-guides-heading" className="mt-8 sm:mt-11 space-y-4 animate-page-enter animate-page-delay-1">
          <div className="space-y-1">
            <h2
              id="wiki-guides-heading"
              className="text-xs font-bold uppercase tracking-widest text-m3-primary dark:text-m3-primary-dark"
            >
              Reference Guides
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 max-w-[65ch]">
              Choose a topic below to open its dedicated guide page.
            </p>
          </div>

          <div className="rounded-[2rem] bg-white dark:bg-m3-surface-container-dark divide-y divide-m3-surface-high/65 dark:divide-m3-surface-high-dark/70 overflow-hidden">
            {ABOUT_GUIDE_LINKS.map((item) => (
              <Link
                key={item.slug}
                href={item.href}
                className={`group flex items-start sm:items-center justify-between gap-4 p-5 sm:p-6 hover:bg-m3-surface-container/65 dark:hover:bg-m3-surface-high-dark/45 transition-colors ${FOCUS_RING}`}
              >
                <div className="flex items-start gap-4 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-11 h-11 rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 transition-transform duration-200 [@media(hover:hover)]:group-hover:scale-105"
                  >
                    <BandishSymbol icon={item.icon} className="text-xl" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors">
                      <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">
                        {item.title}
                      </span>
                    </h3>
                    <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed max-w-[65ch] text-pretty">
                      {item.description}
                    </p>
                  </div>
                </div>

                <span
                  aria-hidden="true"
                  className="text-lg font-bold text-gray-500 dark:text-gray-400 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-1 shrink-0 pt-1 sm:pt-0"
                >
                  →
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* Section 2 — Upcoming Footer & Policy Pages (Non-indexed Coming Soon pages) */}
        <section
          aria-labelledby="project-policies-heading"
          className="mt-12 sm:mt-14 pt-10 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark space-y-4 animate-page-enter animate-page-delay-2"
        >
          <div className="space-y-1">
            <h2
              id="project-policies-heading"
              className="text-xs font-bold uppercase tracking-widest text-gray-600 dark:text-gray-400"
            >
              Project &amp; Policies
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 max-w-[65ch]">
              Upcoming pages being prepared for the site footer. These sections are not yet public.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
            {UPCOMING_FOOTER_PAGE_LIST.map((item) => (
              <article
                key={item.key}
                className="rounded-[1.75rem] bg-white/80 dark:bg-m3-surface-container-dark/80 p-5 flex flex-col gap-3 cursor-default"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    aria-hidden="true"
                    className="w-10 h-10 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-m3-secondary dark:text-m3-secondary-dark flex items-center justify-center shrink-0"
                  >
                    <span className="material-symbols-rounded text-lg">{item.icon}</span>
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-[11px] font-bold text-gray-600 dark:text-gray-300 whitespace-nowrap">
                    Coming soon
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="text-base font-bold text-gray-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 leading-relaxed text-pretty">
                    {item.shortDescription}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>

      <AboutFooterBand />
    </main>
  );
}
