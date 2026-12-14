export default function RaagLoading() {
  return (
    <main className="min-h-screen bg-transparent relative overflow-x-clip">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 md:px-12 pt-3 sm:pt-6 pb-6 sm:pb-8 min-h-[calc(100svh-4.25rem)] sm:min-h-[calc(100vh-4.5rem)] flex flex-col justify-between animate-pulse motion-reduce:animate-none">
        {/* Top Breadcrumb + Action Skeleton */}
        <div className="flex items-center justify-between gap-4">
          <div className="h-6 w-48 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
          <div className="h-9 w-24 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
        </div>

        {/* Open Hero Skeleton */}
        <div className="my-auto py-8 sm:py-10 space-y-8">
          <div className="space-y-5">
            <div className="h-12 sm:h-14 w-72 sm:w-96 rounded-2xl bg-m3-surface-container dark:bg-m3-surface-container-dark" />
            <div className="flex flex-wrap items-center gap-3">
              <div className="h-11 w-64 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
              <div className="h-11 w-40 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
            </div>
          </div>

          <div className="pt-6 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark grid grid-cols-2 md:grid-cols-4 gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="h-3.5 w-24 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
                <div className="h-5 w-32 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
              </div>
            ))}
          </div>

          <div className="pt-6 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div className="h-3.5 w-40 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
              <div className="h-7 w-44 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
            </div>
            <div className="grid md:grid-cols-2 gap-8">
              <div className="space-y-2">
                <div className="h-3 w-24 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
                <div className="h-7 w-3/4 rounded-xl bg-m3-surface-container dark:bg-m3-surface-container-dark" />
              </div>
              <div className="space-y-2">
                <div className="h-3 w-24 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
                <div className="h-7 w-4/5 rounded-xl bg-m3-surface-container dark:bg-m3-surface-container-dark" />
              </div>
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
