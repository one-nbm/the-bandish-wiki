export default function RaagsDirectoryLoading() {
  return (
    <main className="min-h-screen bg-transparent relative">
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-8 md:py-12 relative z-10 space-y-8"
      >
        <span className="sr-only">Loading raag directory...</span>

        <div className="flex items-center justify-between gap-4">
          <div className="h-9 w-28 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark animate-pulse" />
          <div className="h-9 w-36 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark animate-pulse" />
        </div>

        <div className="space-y-3">
          <div className="h-11 w-64 rounded-2xl bg-m3-surface-container dark:bg-m3-surface-container-dark animate-pulse" />
          <div className="h-5 w-full max-w-xl rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark animate-pulse" />
        </div>

        <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-3xl p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="h-11 flex-1 rounded-2xl bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
            <div className="h-11 w-full sm:w-64 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="h-10 w-72 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
            <div className="h-10 w-40 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
            <div className="h-10 w-36 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div
              key={idx}
              className="p-5 rounded-3xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="h-6 w-36 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
                <div className="h-6 w-20 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
              </div>
              <div className="h-4 w-52 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
              <div className="pt-3 border-t border-m3-surface-high/60 dark:border-m3-surface-high-dark flex justify-between">
                <div className="h-3.5 w-32 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
                <div className="h-3.5 w-4 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
