export default function RaagLoading() {
  return (
    <main className="min-h-screen bg-transparent relative">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-6 md:py-10 space-y-10 animate-pulse motion-reduce:animate-none">
        {/* Top Breadcrumb + Action Skeleton */}
        <div className="flex items-center justify-between gap-4">
          <div className="h-9 w-48 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
          <div className="h-10 w-28 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
        </div>

        {/* Title + Hairline Grammar Strip Skeleton */}
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="h-12 w-64 sm:w-80 rounded-2xl bg-m3-surface-container dark:bg-m3-surface-container-dark" />
            <div className="h-8 w-36 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
          </div>
          <div className="border-y border-m3-surface-high dark:border-m3-surface-high-dark py-5 grid grid-cols-2 md:grid-cols-4 gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="h-3.5 w-24 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
                <div className="h-5 w-32 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
              </div>
            ))}
          </div>
        </div>

        {/* Scale (Aaroh & Avaroh) Skeleton */}
        <div className="p-6 md:p-8 rounded-3xl bg-m3-surface-container/60 dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="h-4 w-44 rounded-full bg-m3-surface-high/70 dark:bg-m3-surface-high-dark" />
            <div className="h-8 w-44 rounded-full bg-m3-surface-high/70 dark:bg-m3-surface-high-dark" />
          </div>
          <div className="grid md:grid-cols-2 gap-8">
            <div className="space-y-2.5">
              <div className="h-3.5 w-28 rounded-full bg-m3-surface-high/70 dark:bg-m3-surface-high-dark" />
              <div className="h-7 w-3/4 rounded-xl bg-m3-surface-high/70 dark:bg-m3-surface-high-dark" />
            </div>
            <div className="space-y-2.5">
              <div className="h-3.5 w-28 rounded-full bg-m3-surface-high/70 dark:bg-m3-surface-high-dark" />
              <div className="h-7 w-4/5 rounded-xl bg-m3-surface-high/70 dark:bg-m3-surface-high-dark" />
            </div>
          </div>
        </div>

        {/* Bandishes Section Skeleton */}
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div className="h-7 w-52 rounded-xl bg-m3-surface-container dark:bg-m3-surface-container-dark" />
            <div className="h-4 w-32 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-24 rounded-2xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark p-5 space-y-2.5"
              >
                <div className="h-5 w-2/3 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark" />
                <div className="h-3.5 w-1/2 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
