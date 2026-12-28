import React from "react";
import Link from "next/link";
import HeroSamayBackdrop from "@/components/HeroSamayBackdrop";
import { WikiPageHeader } from "@/components/WikiPageHeader";
import { AboutFooterBand } from "@/components/AboutFooterBand";
import { AdminDraftPreviewToggle } from "@/components/AdminDraftPreviewToggle";
import { UPCOMING_FOOTER_PAGES, type UpcomingFooterPageKey } from "@/data/aboutPages";
import { getUserRole } from "@/app/actions";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

interface ComingSoonPageProps {
  pageKey: UpcomingFooterPageKey;
}

/**
 * Shared Coming Soon shell for non-indexed placeholder footer pages
 * (`/mission`, `/contributors`, `/privacy`, `/copyright`, `/terms`, `/contact`).
 *
 * - Public visitors ONLY receive the Coming Soon view (draft Lorem Ipsum is never sent to public clients).
 * - Administrators also land on Coming Soon by default and can optionally toggle the internal draft outline.
 */
export async function ComingSoonPage({ pageKey }: ComingSoonPageProps) {
  const page = UPCOMING_FOOTER_PAGES[pageKey];
  const role = await getUserRole();
  const isAdmin = role === "admin";

  return (
    <main className="min-h-screen bg-transparent relative overflow-x-clip flex flex-col justify-between">
      <HeroSamayBackdrop samay="Evening" />

      <div className="w-full max-w-6xl mx-auto page-safe-x pb-14 sm:pb-20 relative z-10">
        <WikiPageHeader
          breadcrumbs={[
            { label: "Wiki", href: "/", icon: "arrow_back" },
            { label: "About This Wiki", href: "/about" },
            { label: page.title },
          ]}
          badge={
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-m3-primary/12 dark:bg-m3-primary-dark/18 text-m3-primary dark:text-m3-primary-dark text-xs font-bold uppercase tracking-wider">
              <span className="material-symbols-rounded text-sm" aria-hidden="true">
                schedule
              </span>
              <span>Coming Soon</span>
            </span>
          }
          title={page.title}
          subtitle={page.shortDescription}
        />

        <section
          aria-label="Page status"
          className="mt-8 sm:mt-10 rounded-[2rem] bg-white dark:bg-m3-surface-container-dark p-6 sm:p-10 space-y-6 animate-page-enter animate-page-delay-1"
        >
          <div className="flex items-start gap-4">
            <span
              aria-hidden="true"
              className="w-12 h-12 rounded-full bg-m3-primary/12 dark:bg-m3-primary-dark/16 text-m3-primary dark:text-m3-primary-dark flex items-center justify-center shrink-0"
            >
              <span className="material-symbols-rounded text-2xl">{page.icon}</span>
            </span>
            <div className="space-y-2 min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white tracking-tight">
                This page is currently being prepared
              </h2>
              <p className="text-sm sm:text-base text-gray-700 dark:text-gray-300 leading-relaxed max-w-[65ch] text-pretty">
                We are writing and reviewing the {page.title.toLowerCase()} section ahead of our upcoming footer rollout. Check back soon, or explore our live wiki guides in the meantime.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/about"
              className={`group inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-950 text-sm font-bold transition-all [@media(hover:hover)]:hover:-translate-y-0.5 active:scale-95 ${FOCUS_RING}`}
            >
              <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:-translate-x-0.5">
                ←
              </span>
              <span>Back to About This Wiki</span>
            </Link>
            <Link
              href="/?view=browse"
              className={`group inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-high/70 dark:bg-m3-surface-high-dark/65 dark:hover:bg-m3-surface-high-dark text-gray-900 dark:text-white text-sm font-bold transition-all [@media(hover:hover)]:hover:-translate-y-0.5 active:scale-95 ${FOCUS_RING}`}
            >
              <span>Browse the Archive</span>
              <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">
                →
              </span>
            </Link>
          </div>
        </section>

        {isAdmin && <AdminDraftPreviewToggle sections={page.draftSections} />}
      </div>

      <AboutFooterBand showAboutHubLink />
    </main>
  );
}
