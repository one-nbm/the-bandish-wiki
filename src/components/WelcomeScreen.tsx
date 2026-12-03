"use client";

import { useState, useEffect, useCallback, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { createClient } from "@/utils/supabase/client";
import { fetchAllBandishes } from "@/utils/supabase/fetchAll";
import { motion } from "framer-motion";

interface FeaturedRaag {
  name: string;
  slug: string;
  thaat?: string | null;
  samay?: string | null;
  bandishCount?: number;
}

export interface TopRaagCount {
  name: string;
  count: number;
}

const emptySubscribe = () => () => {};

// Pure function — no closure deps, safe outside the component
function getSamayFromHour(hour: number) {
  if (hour >= 5 && hour < 12)
    return {
      greeting: "Good morning",
      samay: "Morning",
      themeClass:
        "from-amber-500/15 to-orange-500/15 dark:from-amber-500/10 dark:to-orange-500/10",
      icon: "wb_sunny",
    };
  if (hour >= 12 && hour < 17)
    return {
      greeting: "Good afternoon",
      samay: "Afternoon",
      themeClass:
        "from-orange-500/15 to-rose-500/15 dark:from-orange-500/10 dark:to-rose-500/10",
      icon: "light_mode",
    };
  if (hour >= 17 && hour < 21)
    return {
      greeting: "Good evening",
      samay: "Evening",
      themeClass:
        "from-indigo-500/15 to-purple-500/15 dark:from-indigo-500/10 dark:to-purple-500/10",
      icon: "clear_night",
    };
  return {
    greeting: "Good night",
    samay: "Night",
    themeClass:
      "from-blue-600/15 to-indigo-900/15 dark:from-blue-600/10 dark:to-indigo-900/10",
    icon: "bedtime",
  };
}

function pickDeterministicRaag(pool: FeaturedRaag[], samay: string): FeaturedRaag | null {
  if (pool.length === 0) return null;
  const sorted = [...pool].sort((a, b) => a.name.localeCompare(b.name));
  const today = new Date();
  const seedString = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}-${samay}`;
  let hash = 0;
  for (let i = 0; i < seedString.length; i++) {
    hash = (hash << 5) - hash + seedString.charCodeAt(i);
    hash = hash & hash;
  }
  return sorted[Math.abs(hash) % sorted.length] || null;
}

type WelcomeScreenProps = {
  query: string;
  setQuery: (q: string) => void;
  onStartBrowsing: () => void;
  totalBandishes: number;
  totalRaags: number;
  topRaags?: TopRaagCount[];
  searchInputRef: React.RefObject<HTMLInputElement | null>;
};

const FALLBACK_POPULAR_RAAGS: Array<{ name: string; slug: string; count?: number }> = [
  { name: "Yaman", slug: "yaman" },
  { name: "Bhairav", slug: "bhairav" },
  { name: "Bhimpalas", slug: "bhimpalas" },
  { name: "Bhoopali", slug: "bhoopali" },
  { name: "Bihag", slug: "bihag" },
  { name: "Des", slug: "des" },
  { name: "Malkauns", slug: "malkauns" },
  { name: "Miyan Ki Todi", slug: "miyan-ki-todi" },
  { name: "Jaunpuri", slug: "jaunpuri" },
  { name: "Kedar", slug: "kedar" },
  { name: "Shuddha Kalyaan", slug: "shuddha-kalyaan" },
  { name: "Hamsadhwani", slug: "hamsadhwani" },
];

function slugifyRaagFallback(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

export default function WelcomeScreen({
  query,
  setQuery,
  onStartBrowsing,
  totalBandishes,
  totalRaags,
  topRaags = [],
  searchInputRef,
}: WelcomeScreenProps) {
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [featuredRaag, setFeaturedRaag] = useState<FeaturedRaag | null>(null);
  const [raagSlugMap, setRaagSlugMap] = useState<Record<string, { name: string; slug: string }>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);

  const isMac =
    isMounted && typeof navigator !== "undefined" && /mac/i.test(navigator.platform);

  const [timeState, setTimeState] = useState(() =>
    getSamayFromHour(new Date().getHours())
  );

  useEffect(() => {
    const id = setInterval(() => {
      setTimeState(getSamayFromHour(new Date().getHours()));
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  // Fetch all indexed raags + public bandish raag counts in parallel so the Samay-matched
  // Featured Raag ONLY picks from raags that have >= 1 published bandish (zero N+1).
  const fetchFeaturedRaag = useCallback(async (samay: string): Promise<{
    featured: FeaturedRaag | null;
    slugMap: Record<string, { name: string; slug: string }>;
  }> => {
    const supabase = createClient();
    const [raagsRes, publicBandishes] = await Promise.all([
      supabase
        .from("raags")
        .select("name, slug, thaat, samay")
        .order("name"),
      fetchAllBandishes<{ raag?: string | null }>((from, to, countExact) =>
        supabase
          .from("bandishes")
          .select("raag", countExact ? { count: "exact" } : undefined)
          .neq("is_published", false)
          .range(from, to)
      ),
    ]);

    if (raagsRes.error) throw raagsRes.error;

    const allRaags: FeaturedRaag[] = (raagsRes.data as FeaturedRaag[]) || [];
    const slugMap: Record<string, { name: string; slug: string }> = {};
    for (const r of allRaags) {
      if (r.name && r.slug) {
        slugMap[r.name.trim().toLowerCase()] = { name: r.name, slug: r.slug };
      }
    }

    const publicCountsByRaag = new Map<string, number>();
    for (const b of publicBandishes) {
      const key = (b.raag || "").trim().toLowerCase();
      if (!key) continue;
      publicCountsByRaag.set(key, (publicCountsByRaag.get(key) || 0) + 1);
    }

    const raagsWithPublicBandishes = allRaags.filter(
      (r) => (publicCountsByRaag.get(r.name.trim().toLowerCase()) || 0) > 0
    );
    if (raagsWithPublicBandishes.length === 0) {
      return { featured: null, slugMap };
    }

    const samayLower = samay.toLowerCase();
    let pool = raagsWithPublicBandishes.filter((r) =>
      (r.samay || "").toLowerCase().includes(samayLower)
    );
    if (pool.length === 0) {
      pool = [...raagsWithPublicBandishes]
        .sort(
          (a, b) =>
            (publicCountsByRaag.get(b.name.trim().toLowerCase()) || 0) -
            (publicCountsByRaag.get(a.name.trim().toLowerCase()) || 0)
        )
        .slice(0, 10);
    }

    const picked = pickDeterministicRaag(pool, samay);
    if (!picked) return { featured: null, slugMap };

    const count = publicCountsByRaag.get(picked.name.trim().toLowerCase()) || 0;
    return { featured: { ...picked, bandishCount: count }, slugMap };
  }, []);

  const handleRetryFetch = useCallback(() => {
    setIsLoading(true);
    setFetchError(false);
    fetchFeaturedRaag(timeState.samay)
      .then((res) => {
        setFeaturedRaag(res.featured);
        setRaagSlugMap(res.slugMap);
      })
      .catch(() => setFetchError(true))
      .finally(() => setIsLoading(false));
  }, [fetchFeaturedRaag, timeState.samay]);

  useEffect(() => {
    let cancelled = false;
    fetchFeaturedRaag(timeState.samay)
      .then((res) => {
        if (!cancelled) {
          setFeaturedRaag(res.featured);
          setRaagSlugMap(res.slugMap);
          setFetchError(false);
        }
      })
      .catch(() => {
        if (!cancelled) setFetchError(true);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [timeState.samay, fetchFeaturedRaag]);

  const popularRaags = useMemo(() => {
    if (!topRaags || topRaags.length === 0) {
      return FALLBACK_POPULAR_RAAGS;
    }
    return topRaags.slice(0, 12).map((item) => {
      const matched = raagSlugMap[item.name.trim().toLowerCase()];
      return {
        name: matched?.name || item.name,
        slug: matched?.slug || slugifyRaagFallback(item.name),
        count: item.count,
      };
    });
  }, [topRaags, raagSlugMap]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStartBrowsing();
  };

  return (
    <div className="min-h-[85vh] flex flex-col items-center justify-center p-4 sm:p-6 md:p-8 animate-modal-enter relative">
      {/* Background Gradient Blob based on Samay */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 bg-gradient-to-br ${timeState.themeClass} opacity-50 dark:opacity-30 blur-3xl pointer-events-none transition-all duration-1000`}
      />

      <div className="relative z-10 w-full max-w-4xl mx-auto flex flex-col items-center text-center">
        {/* Greeting & Samay Indicator */}
        <div
          className="inline-flex items-center gap-1.5 sm:gap-2 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/15 border border-m3-primary/20 dark:border-m3-primary-dark/25 mb-6 sm:mb-8 animate-toast-slide-up cursor-default"
          title="Samay refers to the time of day a raag is traditionally performed in Hindustani classical music"
        >
          <span
            className="material-symbols-rounded text-[1.1rem] sm:text-[1.2rem] text-m3-primary dark:text-m3-primary-dark"
            aria-hidden="true"
          >
            {timeState.icon}
          </span>
          <span className="text-xs sm:text-sm font-bold text-m3-primary dark:text-m3-primary-dark tracking-wider uppercase">
            {timeState.samay} Samay
          </span>
        </div>

        <motion.h1
          layoutId="app-title"
          className="text-[2.2rem] sm:text-5xl md:text-7xl font-black text-gray-900 dark:text-white mb-4 sm:mb-6 tracking-tight text-balance"
          style={{ fontVariationSettings: '"wght" 900, "wdth" 141, "ROND" 50' }}
        >
          The Bandish Wiki
        </motion.h1>

        <p className="text-base sm:text-lg md:text-xl text-gray-700 dark:text-gray-300 mb-8 sm:mb-12 max-w-xl mx-auto font-medium px-2 leading-relaxed">
          A living archive of Hindustani bandishes; notated, translated, and growing.
        </p>

        {/* Big Search Bar */}
        <form
          onSubmit={handleSearchSubmit}
          role="search"
          aria-label="Search bandishes and raags"
          className="w-full relative group mb-8 sm:mb-12"
        >
          <div className="absolute inset-y-0 left-4 sm:left-6 flex items-center pointer-events-none">
            <span
              className="material-symbols-rounded text-[1.5rem] sm:text-[1.8rem] text-gray-500 dark:text-gray-400 group-focus-within:text-m3-primary dark:group-focus-within:text-m3-primary-dark transition-colors duration-200"
              aria-hidden="true"
            >
              search
            </span>
          </div>
          <input
            ref={searchInputRef}
            type="search"
            aria-label="Search bandishes, raags, composers, or taals"
            className="w-full bg-white dark:bg-m3-surface-container-dark text-gray-900 dark:text-white text-base sm:text-lg md:text-xl pl-12 pr-20 sm:pl-16 sm:pr-28 py-4 sm:py-6 rounded-[2rem] border-2 border-m3-surface-high dark:border-m3-surface-high-dark focus:border-m3-primary dark:focus:border-m3-primary-dark outline-none transition-colors duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] placeholder:text-gray-500 dark:placeholder:text-gray-400"
            placeholder="Search bandishes, raags..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="absolute inset-y-0 right-2 sm:right-4 flex items-center gap-2">
            <kbd className="hidden sm:flex items-center gap-1 px-2 py-1 text-xs font-bold text-gray-600 dark:text-gray-400 bg-m3-surface-container dark:bg-m3-surface-high-dark rounded-lg border border-m3-surface-high dark:border-gray-700 pointer-events-none group-focus-within:opacity-0 transition-opacity duration-200 select-none">
              {isMac ? <span className="font-sans">⌘</span> : <span>Ctrl</span>}K
            </kbd>
            <button
              type="submit"
              aria-label="Search archive"
              className="bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center rounded-full transition-transform duration-200 hover:scale-105 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
            >
              <span className="material-symbols-rounded" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </form>

        {/* Quick Links / Curator's Desk Elements */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
          {/* Featured Raag */}
          {isLoading ? (
            <div className="flex items-center justify-between p-5 sm:p-6 bg-white/80 dark:bg-m3-surface-container-dark/80 rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark backdrop-blur-xl animate-pulse">
              <div className="space-y-2 flex-1 mr-4">
                <div className="h-3 w-20 bg-gray-300/60 dark:bg-gray-600/60 rounded-full" />
                <div className="h-6 w-36 bg-gray-300/60 dark:bg-gray-600/60 rounded-full" />
                <div className="h-3 w-28 bg-gray-200/60 dark:bg-gray-700/60 rounded-full" />
              </div>
              <div className="w-10 h-10 rounded-full bg-gray-200/60 dark:bg-gray-700/60 shrink-0" />
            </div>
          ) : fetchError ? (
            <div className="flex items-center justify-between p-5 sm:p-6 bg-m3-error/5 dark:bg-m3-error-dark/10 rounded-3xl border border-m3-error/25 dark:border-m3-error-dark/30 text-left w-full">
              <div>
                <span className="block text-xs font-bold text-m3-error dark:text-m3-error-dark uppercase tracking-wider mb-1">
                  Featured Raag
                </span>
                <span className="text-base font-semibold text-gray-800 dark:text-gray-200">
                  Couldn&apos;t load right now
                </span>
                <div className="flex items-center gap-3 mt-2">
                  <button
                    type="button"
                    onClick={handleRetryFetch}
                    className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:underline cursor-pointer"
                  >
                    Try again
                  </button>
                  <span aria-hidden="true" className="text-xs text-gray-400">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={onStartBrowsing}
                    className="text-xs font-bold text-gray-700 dark:text-gray-300 hover:underline cursor-pointer"
                  >
                    Browse all instead
                  </button>
                </div>
              </div>
              <div className="w-10 h-10 rounded-full bg-m3-error/10 flex items-center justify-center text-m3-error dark:text-m3-error-dark shrink-0">
                <span className="material-symbols-rounded text-[1.2rem]" aria-hidden="true">
                  sync_problem
                </span>
              </div>
            </div>
          ) : featuredRaag ? (
            <Link
              href={
                featuredRaag.slug
                  ? `/raag/${featuredRaag.slug}`
                  : `/raag/${featuredRaag.name
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "-")
                      .replace(/(^-|-$)+/g, "")}`
              }
              className="group flex items-center justify-between p-5 sm:p-6 bg-white/95 dark:bg-m3-surface-container-dark/95 hover:bg-white dark:hover:bg-m3-surface-high-dark rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50 transition-all duration-200 hover:-translate-y-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
            >
              <div className="flex-1 mr-3 sm:mr-4">
                <span className="block text-xs font-bold text-m3-secondary dark:text-m3-secondary-dark uppercase tracking-wider mb-1">
                  {timeState.samay} Raag
                </span>
                <span className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white block mb-0.5 sm:mb-1">
                  {featuredRaag.name}
                </span>
                <span
                  className="text-xs text-gray-600 dark:text-gray-400 font-medium"
                  title="Thaat is the parent scale family a raag belongs to"
                >
                  {[
                    featuredRaag.thaat && `${featuredRaag.thaat} thaat`,
                    featuredRaag.bandishCount != null &&
                      `${featuredRaag.bandishCount} bandish${
                        featuredRaag.bandishCount !== 1 ? "es" : ""
                      }`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              <div className="w-10 h-10 rounded-full bg-m3-secondary/10 dark:bg-m3-secondary-dark/15 flex items-center justify-center text-m3-secondary dark:text-m3-secondary-dark transition-transform group-hover:scale-105 shrink-0">
                <span className="material-symbols-rounded text-[1.2rem]" aria-hidden="true">
                  menu_book
                </span>
              </div>
            </Link>
          ) : null}

          <button
            type="button"
            onClick={onStartBrowsing}
            className="group flex items-center justify-between p-5 sm:p-6 bg-white/95 dark:bg-m3-surface-container-dark/95 hover:bg-white dark:hover:bg-m3-surface-high-dark rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50 transition-all duration-200 hover:-translate-y-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
          >
            <div className="flex-1 mr-3 sm:mr-4">
              <span className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white block mb-0.5 sm:mb-1">
                Browse Full Archive
              </span>
              {totalBandishes > 0 && (
                <span className="text-xs text-gray-600 dark:text-gray-400 font-medium">
                  {totalBandishes} bandishes{totalRaags > 0 ? ` · ${totalRaags} raags` : ""}
                </span>
              )}
            </div>
            <div className="w-10 h-10 rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/15 flex items-center justify-center text-m3-primary dark:text-m3-primary-dark transition-transform group-hover:scale-105 shrink-0">
              <span className="material-symbols-rounded" aria-hidden="true">
                library_music
              </span>
            </div>
          </button>
        </div>

        {/* Explore Popular Raags Hub for search crawlers & instant discovery */}
        <section
          aria-label="Explore Popular Raags"
          className="w-full mt-10 pt-8 border-t border-m3-surface-high dark:border-m3-surface-high-dark text-left"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <span className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider">
              Explore Popular Raags
            </span>
            <div className="flex items-center gap-4">
              <Link
                href="/books"
                className="group/books text-xs font-bold text-m3-primary dark:text-m3-primary-dark inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary rounded"
              >
                <span className="group-hover/books:underline">Browse books</span>
                <span
                  aria-hidden="true"
                  className="inline-block transition-transform duration-200 group-hover/books:translate-x-1"
                >
                  →
                </span>
              </Link>
              <Link
                href="/raags"
                className="group/raags text-xs font-bold text-m3-primary dark:text-m3-primary-dark inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary rounded"
              >
                <span className="group-hover/raags:underline">
                  Browse all {totalRaags > 0 ? totalRaags : ""} raags
                </span>
                <span
                  aria-hidden="true"
                  className="inline-block transition-transform duration-200 group-hover/raags:translate-x-1"
                >
                  →
                </span>
              </Link>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {popularRaags.map((raag) => (
              <Link
                key={raag.slug}
                href={`/raag/${raag.slug}`}
                className="inline-flex items-center gap-1.5 min-h-[36px] bg-white dark:bg-m3-surface-container-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:text-m3-primary dark:hover:text-m3-primary-dark px-3.5 py-1.5 rounded-full text-xs font-bold tracking-wide transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
              >
                <span>Raag {raag.name}</span>
                {typeof raag.count === "number" && (
                  <span className="text-xs font-semibold text-gray-600 dark:text-gray-400">
                    {raag.count}
                  </span>
                )}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
