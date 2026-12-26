export default function RaagsDirectoryLoading() {
  return (
    <main className="min-h-screen bg-transparent relative">
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="max-w-6xl mx-auto dir-safe-x pt-3 dir-safe-bottom relative z-10 space-y-6"
      >
        <span className="sr-only">Loading raag directory...</span>

        <div className="h-9 w-56 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark animate-pulse" />

        <div className="space-y-3">
          <div className="flex items-center gap-2 md:gap-3">
            <div className="w-[3rem] h-[3rem] md:w-[3.25rem] md:h-[3.25rem] rounded-full bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark animate-pulse shrink-0" />
            <div className="h-[3rem] md:h-[3.25rem] flex-1 rounded-full bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark animate-pulse" />
            <div className="w-[3rem] h-[3rem] md:w-[3.25rem] md:h-[3.25rem] rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/10 animate-pulse shrink-0" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <div className="h-7 w-40 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark animate-pulse" />
              <div className="h-8 w-36 rounded-full bg-white dark:bg-m3-surface-container-dark animate-pulse" />
              <div className="h-8 w-32 rounded-full bg-white dark:bg-m3-surface-container-dark animate-pulse" />
            </div>
            <div className="h-9 w-56 rounded-full bg-white dark:bg-m3-surface-container-dark animate-pulse" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div
              key={idx}
              className="p-4 sm:p-6 rounded-[1.5rem] bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high/80 dark:border-m3-surface-high-dark space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="h-7 w-40 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark animate-pulse" />
                <div className="h-5 w-16 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark animate-pulse" />
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="h-7 w-20 rounded-2xl bg-m3-secondary/10 dark:bg-m3-secondary-dark/10 animate-pulse" />
                <div className="h-7 w-32 rounded-2xl bg-m3-secondary/10 dark:bg-m3-secondary-dark/10 animate-pulse" />
                <div className="h-7 w-28 rounded-2xl bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/10 animate-pulse" />
              </div>
              <div className="h-4 w-28 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
