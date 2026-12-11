import React from "react";

export default function VerifyQueueSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex-1 min-h-0 flex flex-col gap-3 lg:gap-4"
    >
      <span className="sr-only">Loading OCR verification queue...</span>

      {/* Top Indeterminate Linear Progress Bar (flat, zero shadow, GPU transform-only) */}
      <div className="shrink-0 space-y-2.5">
        <div
          aria-hidden="true"
          className="w-full h-1 rounded-full bg-m3-surface-high/70 dark:bg-m3-surface-high-dark/70 overflow-hidden"
        >
          <div className="h-full w-2/5 rounded-full bg-m3-primary dark:bg-m3-primary-dark verify-loading-bar" />
        </div>

        {/* Cockpit Bar Skeleton (mirrors exact height & spacing of VerifyQueueClient) */}
        <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[1.5rem] sm:rounded-[2rem] px-3 sm:px-4 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 xl:w-16 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
            <div className="h-5 w-36 sm:w-44 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
          </div>

          <div className="w-full lg:w-auto flex items-center gap-2 overflow-hidden">
            <div className="h-8 w-28 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse shrink-0" />
            <div className="h-8 w-72 sm:w-96 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse shrink-0" />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="h-8 w-24 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
            <div className="h-8 w-16 rounded-full bg-m3-primary/15 dark:bg-m3-primary-dark/15 animate-pulse" />
            <div className="h-8 w-8 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
          </div>
        </div>
      </div>

      {/* Main Split Workspace Skeleton (identical 12-col grid & 16px desktop gutter) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-stretch">
        {/* Left Pane: 300 DPI Book Scan Skeleton */}
        <section
          aria-hidden="true"
          className="lg:col-span-6 bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[1.5rem] sm:rounded-[2rem] overflow-hidden flex flex-col min-h-[360px] lg:min-h-0"
        >
          <div className="px-4 py-2.5 border-b border-m3-surface-high/70 dark:border-m3-surface-high-dark/70 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <div className="h-4 w-4 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
              <div className="h-4 w-44 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
            </div>
            <div className="flex items-center gap-1.5">
              <div className="h-8 w-40 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
              <div className="h-8 w-24 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse hidden sm:block" />
            </div>
          </div>

          <div className="flex-1 p-4 bg-m3-surface-container/60 dark:bg-m3-surface-dark flex flex-col items-center justify-center gap-3">
            <div className="w-full max-w-md flex-1 min-h-[240px] rounded-2xl bg-m3-surface-high/45 dark:bg-m3-surface-high-dark/45 animate-pulse" />
            <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Loading staged scans and bandishes…
            </p>
          </div>

          <div className="px-4 py-2.5 border-t border-m3-surface-high/70 dark:border-m3-surface-high-dark/70 flex items-center justify-between shrink-0">
            <div className="h-4 w-56 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
            <div className="h-4 w-14 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
          </div>
        </section>

        {/* Right Pane: Bandish Editor Skeleton */}
        <section
          aria-hidden="true"
          className="lg:col-span-6 bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[1.5rem] sm:rounded-[2rem] overflow-hidden flex flex-col lg:min-h-0"
        >
          <div className="flex-1 p-4 sm:p-5 space-y-5 overflow-hidden">
            {/* Raag & Taal */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <div className="h-3 w-12 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
                <div className="h-10 w-full rounded-2xl bg-m3-surface-container/80 dark:bg-m3-surface-dark animate-pulse" />
              </div>
              <div className="space-y-1.5">
                <div className="h-3 w-12 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
                <div className="h-10 w-full rounded-2xl bg-m3-surface-container/80 dark:bg-m3-surface-dark animate-pulse" />
              </div>
              {/* Title & Lay */}
              <div className="sm:col-span-2 grid grid-cols-1 md:grid-cols-12 gap-3.5">
                <div className="md:col-span-7 space-y-1.5">
                  <div className="h-3 w-12 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
                  <div className="h-10 w-full rounded-2xl bg-m3-surface-container/80 dark:bg-m3-surface-dark animate-pulse" />
                </div>
                <div className="md:col-span-5 space-y-1.5">
                  <div className="h-3 w-10 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
                  <div className="h-10 w-52 rounded-full bg-m3-surface-container/80 dark:bg-m3-surface-dark animate-pulse" />
                </div>
              </div>
            </div>

            {/* Devanagari Lyrics */}
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="h-3 w-32 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
                  <div className="h-6 w-48 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
                </div>
                <div className="h-36 w-full rounded-2xl bg-m3-surface-container/80 dark:bg-m3-surface-dark animate-pulse" />
              </div>

              {/* Transliteration */}
              <div className="space-y-2">
                <div className="h-3 w-28 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
                <div className="h-28 w-full rounded-2xl bg-m3-surface-container/80 dark:bg-m3-surface-dark animate-pulse" />
              </div>
            </div>

            {/* Attribution Disclosure */}
            <div className="pt-2.5 border-t border-m3-surface-high/70 dark:border-m3-surface-high-dark/70">
              <div className="h-4 w-60 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
            </div>
          </div>

          {/* Sticky Footer Skeleton */}
          <div className="px-4 sm:px-5 py-3 border-t border-m3-surface-high/70 dark:border-m3-surface-high-dark/70 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <div className="h-10 w-40 rounded-full bg-m3-primary/25 dark:bg-m3-primary-dark/25 animate-pulse" />
              <div className="h-10 w-24 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
            </div>
            <div className="h-9 w-16 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
          </div>
        </section>
      </div>
    </div>
  );
}
