"use client";

import Link from "next/link";

export default function RaagsDirectoryError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-screen bg-transparent relative">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 md:px-8 py-16 text-center space-y-5">
        <div className="p-8 sm:p-10 rounded-[2rem] bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark space-y-4">
          <span
            className="material-symbols-rounded text-4xl text-m3-error dark:text-m3-error-dark"
            aria-hidden="true"
          >
            cloud_off
          </span>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Could not load the Raag Directory
          </h1>
          <p className="text-sm sm:text-base text-gray-600 dark:text-gray-300 max-w-md mx-auto leading-relaxed">
            There was a temporary issue connecting to the archive database. Please try again.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 text-sm font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
            >
              <span className="material-symbols-rounded text-lg" aria-hidden="true">
                refresh
              </span>
              <span>Try again</span>
            </button>
            <Link
              href="/"
              className="inline-flex items-center min-h-[44px] px-5 py-2.5 rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark text-sm font-bold text-gray-800 dark:text-gray-200 hover:border-m3-primary dark:hover:border-m3-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
            >
              Return to Wiki
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
