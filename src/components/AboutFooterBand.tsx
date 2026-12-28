import React from "react";
import Link from "next/link";
import { BookEditorialBand, BookBackToTopButton } from "@/components/BookEditorialBand";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

interface AboutFooterBandProps {
  /** Whether to include a direct link back to the About This Wiki hub */
  showAboutHubLink?: boolean;
}

export function AboutFooterBand({ showAboutHubLink = false }: AboutFooterBandProps) {
  return (
    <BookEditorialBand ariaLabel="Explore the archive" glowColor="var(--color-m3-primary)">
      <div className="max-w-6xl mx-auto page-safe-x editorial-safe-bottom pt-10 sm:pt-14">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {showAboutHubLink && (
              <Link
                href="/about"
                className={`touch-hit-expand group inline-flex items-center gap-1.5 py-1.5 text-xs sm:text-sm font-bold text-m3-primary dark:text-m3-primary-dark transition-colors rounded-full ${FOCUS_RING}`}
              >
                <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:-translate-x-0.5">
                  ←
                </span>
                <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">
                  About This Wiki
                </span>
              </Link>
            )}
            <Link
              href="/?view=browse"
              className={`touch-hit-expand group inline-flex items-center gap-1.5 py-1.5 text-xs sm:text-sm font-bold text-m3-primary dark:text-m3-primary-dark transition-colors rounded-full ${FOCUS_RING}`}
            >
              <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">
                Browse full archive
              </span>
              <span
                aria-hidden="true"
                className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5"
              >
                →
              </span>
            </Link>
            <Link
              href="/raags"
              className={`touch-hit-expand group inline-flex items-center gap-1.5 py-1.5 text-xs sm:text-sm font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors rounded-full ${FOCUS_RING}`}
            >
              <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">
                Raag Directory
              </span>
              <span
                aria-hidden="true"
                className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5"
              >
                →
              </span>
            </Link>
            <Link
              href="/books"
              className={`touch-hit-expand group inline-flex items-center gap-1.5 py-1.5 text-xs sm:text-sm font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors rounded-full ${FOCUS_RING}`}
            >
              <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">
                Source Books
              </span>
              <span
                aria-hidden="true"
                className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5"
              >
                →
              </span>
            </Link>
          </div>
          <div className="self-start sm:self-auto">
            <BookBackToTopButton />
          </div>
        </div>
      </div>
    </BookEditorialBand>
  );
}
