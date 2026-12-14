export default function BookDetailLoading() {
  return (
    <main className="min-h-screen bg-transparent relative overflow-x-clip">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 md:px-12 pt-3 sm:pt-6 pb-6 sm:pb-8 min-h-[calc(100svh-4.25rem)] sm:min-h-[calc(100vh-4.5rem)] flex flex-col justify-between animate-pulse">
        {/* Breadcrumb Skeleton */}
        <div className="flex items-center gap-2">
          <div className="h-5 w-16 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
          <div className="h-4 w-3 rounded bg-m3-surface-container dark:bg-m3-surface-container-dark" />
          <div className="h-5 w-14 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
          <div className="h-4 w-3 rounded bg-m3-surface-container dark:bg-m3-surface-container-dark" />
          <div className="h-5 w-40 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
        </div>

        {/* Hero Skeleton */}
        <div className="my-auto py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-5 flex items-center justify-center">
            <div className="w-[210px] h-[310px] sm:w-[230px] sm:h-[340px] rounded-2xl bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high/60 dark:border-m3-surface-high-dark" />
          </div>

          <div className="lg:col-span-7 flex flex-col gap-6">
            <div className="space-y-3">
              <div className="h-10 sm:h-12 w-3/4 rounded-2xl bg-m3-surface-container dark:bg-m3-surface-container-dark" />
              <div className="h-5 w-1/3 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
              <div className="h-4 w-2/3 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
            </div>

            <div className="space-y-2 max-w-[60ch]">
              <div className="h-4 w-full rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
              <div className="h-4 w-5/6 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
              <div className="h-4 w-2/3 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
            </div>

            <div className="h-11 w-64 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-5 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="h-3 w-16 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
                  <div className="h-7 w-14 rounded-lg bg-m3-surface-container dark:bg-m3-surface-container-dark" />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Cue Skeleton */}
        <div className="pt-4 border-t border-m3-surface-high/60 dark:border-m3-surface-high-dark/60 flex items-center justify-between">
          <div className="h-4 w-20 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
          <div className="h-4 w-44 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
        </div>
      </div>
    </main>
  );
}
