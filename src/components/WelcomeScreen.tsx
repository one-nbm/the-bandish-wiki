"use client";

import { useState, useEffect, useCallback, useMemo, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { createClient } from "@/utils/supabase/client";
import { usePreferences } from "./PreferencesProvider";

interface RaagRecord {
  name: string;
  slug: string;
  thaat?: string | null;
  samay?: string | null;
}

interface FeaturedRaag extends RaagRecord {
  bandishCount?: number;
}

export interface TopRaagCount {
  name: string;
  count: number;
}

export interface SampleBandishExcerpt {
  id: string;
  title: string;
  raag: string;
  taal?: string | null;
  composer?: string | null;
  book?: string | null;
  hasAudio: boolean;
  renditionCount?: number;
  renditionArtists?: string[];
  devanagariLines: string[];
  englishLines: string[];
}

export interface HeroSearchMatch {
  id: string;
  title: string;
  raag: string;
  taal?: string | null;
  composer?: string | null;
  hasAudio: boolean;
}

const emptySubscribe = () => () => { };

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark";

const SPRING_TRANSITION =
  "transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]";

const STARTER_QUERIES = ["Yaman", "Tintaal", "Sadarang"] as const;

function getSamayFromHour(hour: number) {
  if (hour >= 5 && hour < 12) {
    return { samay: "Morning", label: "Morning Samay", icon: "wb_sunny" };
  }
  if (hour >= 12 && hour < 17) {
    return { samay: "Afternoon", label: "Afternoon Samay", icon: "light_mode" };
  }
  if (hour >= 17 && hour < 21) {
    return { samay: "Evening", label: "Evening Samay", icon: "clear_night" };
  }
  return { samay: "Night", label: "Night Samay", icon: "bedtime" };
}

function pickDeterministicItem<T>(pool: T[], seedKey: string, now: Date): T | null {
  if (pool.length === 0) return null;
  const seedString = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${seedKey}`;
  let hash = 0;
  for (let i = 0; i < seedString.length; i++) {
    hash = (hash << 5) - hash + seedString.charCodeAt(i);
    hash = hash & hash;
  }
  return pool[Math.abs(hash) % pool.length] || null;
}

function slugifyRaagFallback(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

type WelcomeScreenProps = {
  query: string;
  setQuery: (q: string) => void;
  onStartBrowsing: () => void;
  onOpenSubmit?: () => void;
  onOpenInfo?: () => void;
  onOpenFavorites?: () => void;
  onFilterByTaal?: (taal: string) => void;
  onQuickSearch?: (term: string) => void;
  favoritesCount?: number;
  totalBandishes: number;
  totalRaags: number;
  audioCount?: number;
  bookCount?: number;
  isArchiveLoading?: boolean;
  archiveError?: boolean;
  onRetryArchive?: () => void;
  raagCounts?: Record<string, number>;
  sampleBandishes?: SampleBandishExcerpt[];
  topRaags?: TopRaagCount[];
  liveMatches?: HeroSearchMatch[];
  liveMatchTotal?: number;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
};

const FALLBACK_POPULAR_RAAGS: Array<{ name: string; slug: string; count?: number }> = [
  { name: "Yaman", slug: "yaman" },
  { name: "Bhairav", slug: "bhairav" },
  { name: "Bhimpalas", slug: "bhimpalas" },
  { name: "Bhoopali", slug: "bhoopali" },
  { name: "Bihag", slug: "bihag" },
  { name: "Malkauns", slug: "malkauns" },
];

export default function WelcomeScreen({
  query,
  setQuery,
  onStartBrowsing,
  onOpenSubmit,
  onOpenInfo,
  onOpenFavorites,
  onFilterByTaal,
  onQuickSearch,
  favoritesCount = 0,
  totalBandishes,
  totalRaags,
  audioCount = 0,
  bookCount = 0,
  isArchiveLoading = false,
  archiveError = false,
  onRetryArchive,
  raagCounts = {},
  sampleBandishes = [],
  topRaags = [],
  liveMatches = [],
  liveMatchTotal = 0,
  searchInputRef,
}: WelcomeScreenProps) {
  const { language } = usePreferences();

  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [allRaags, setAllRaags] = useState<RaagRecord[]>([]);
  const [raagsLoading, setRaagsLoading] = useState(true);
  const [raagsError, setRaagsError] = useState(false);

  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState(-1);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const isMac =
    isMounted && typeof navigator !== "undefined" && /mac/i.test(navigator.platform);

  // Guard timezone-sensitive clock reads behind client mount to prevent SSR/client hydration drift
  const [clientNow, setClientNow] = useState<Date | null>(null);

  useEffect(() => {
    const syncClock = () => setClientNow(new Date());
    syncClock();
    const id = setInterval(syncClock, 60_000);
    return () => clearInterval(id);
  }, []);

  const timeState = useMemo(
    () => (clientNow ? getSamayFromHour(clientNow.getHours()) : null),
    [clientNow]
  );

  // Query ONLY the lightweight raags table — bandish counts come directly from page.tsx's baseData
  const loadRaagsIndex = useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("raags")
      .select("name, slug, thaat, samay")
      .order("name");
    if (error) throw error;
    return (data as RaagRecord[]) || [];
  }, []);

  const handleRetryRaags = useCallback(() => {
    setRaagsLoading(true);
    setRaagsError(false);
    loadRaagsIndex()
      .then((rows) => setAllRaags(rows))
      .catch(() => setRaagsError(true))
      .finally(() => setRaagsLoading(false));
  }, [loadRaagsIndex]);

  useEffect(() => {
    let cancelled = false;
    loadRaagsIndex()
      .then((rows) => {
        if (!cancelled) {
          setAllRaags(rows);
          setRaagsError(false);
        }
      })
      .catch(() => {
        if (!cancelled) setRaagsError(true);
      })
      .finally(() => {
        if (!cancelled) setRaagsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadRaagsIndex]);

  // Close live search popover when clicking outside
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
        setActiveMatchIdx(-1);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  const raagSlugMap = useMemo(() => {
    const map: Record<string, { name: string; slug: string }> = {};
    for (const r of allRaags) {
      if (r.name && r.slug) {
        map[r.name.trim().toLowerCase()] = { name: r.name, slug: r.slug };
      }
    }
    return map;
  }, [allRaags]);

  const isSamayReady = Boolean(isMounted && clientNow && !raagsLoading && !isArchiveLoading);

  const featuredRaag: FeaturedRaag | null = useMemo(() => {
    if (!isSamayReady || !clientNow || !timeState || allRaags.length === 0) return null;

    const raagsWithPublicBandishes = allRaags.filter(
      (r) => (raagCounts[r.name.trim().toLowerCase()] || 0) > 0
    );
    if (raagsWithPublicBandishes.length === 0) return null;

    const samayLower = timeState.samay.toLowerCase();
    let pool = raagsWithPublicBandishes.filter((r) =>
      (r.samay || "").toLowerCase().includes(samayLower)
    );
    if (pool.length === 0) {
      pool = [...raagsWithPublicBandishes]
        .sort(
          (a, b) =>
            (raagCounts[b.name.trim().toLowerCase()] || 0) -
            (raagCounts[a.name.trim().toLowerCase()] || 0)
        )
        .slice(0, 10);
    }

    const sortedPool = [...pool].sort((a, b) => a.name.localeCompare(b.name));
    const picked = pickDeterministicItem(sortedPool, timeState.samay, clientNow);
    if (!picked) return null;

    return {
      ...picked,
      bandishCount: raagCounts[picked.name.trim().toLowerCase()] || 0,
    };
  }, [isSamayReady, clientNow, timeState, allRaags, raagCounts]);

  // Gate featured sample behind full readiness and restrict to well-documented (>=3 renditions) entries when available
  const { featuredSample, isSamayPaired } = useMemo(() => {
    if (!clientNow || !timeState || isArchiveLoading || (raagsLoading && !raagsError)) {
      return { featuredSample: null as SampleBandishExcerpt | null, isSamayPaired: false };
    }
    if (!sampleBandishes || sampleBandishes.length === 0) {
      return { featuredSample: null as SampleBandishExcerpt | null, isSamayPaired: false };
    }
    const multiRenditionPool = sampleBandishes.filter(
      (b) => (b.renditionCount ?? 0) >= 3
    );
    const eligiblePool =
      multiRenditionPool.length > 0 ? multiRenditionPool : sampleBandishes;

    const raagTarget = featuredRaag?.name?.trim().toLowerCase();
    const samayMatches = raagTarget
      ? eligiblePool.filter((b) => b.raag.trim().toLowerCase() === raagTarget)
      : [];
    const paired = samayMatches.length > 0;
    const pool = paired ? samayMatches : eligiblePool;
    const sorted = [...pool].sort((a, b) => a.id.localeCompare(b.id));
    return {
      featuredSample: pickDeterministicItem(sorted, `${timeState.samay}-sample`, clientNow),
      isSamayPaired: paired,
    };
  }, [clientNow, timeState, isArchiveLoading, raagsLoading, raagsError, sampleBandishes, featuredRaag]);

  const featuredRenditionCount = featuredSample?.renditionCount ?? (featuredSample?.hasAudio ? 1 : 0);
  const featuredArtists = useMemo(
    () => featuredSample?.renditionArtists ?? [],
    [featuredSample]
  );
  const listenButtonDetail = useMemo(() => {
    if (featuredArtists.length === 0) {
      return "Reference audio & video recordings";
    }
    if (featuredArtists.length <= 2) {
      return featuredArtists.join(" · ");
    }
    return `${featuredArtists.slice(0, 2).join(", ")} & ${featuredArtists.length - 2} more`;
  }, [featuredArtists]);

  const featuredSampleRaagSlug = featuredSample
    ? raagSlugMap[featuredSample.raag.trim().toLowerCase()]?.slug ||
    slugifyRaagFallback(featuredSample.raag)
    : "";

  const popularRaags = useMemo(() => {
    if (!topRaags || topRaags.length === 0) {
      return FALLBACK_POPULAR_RAAGS;
    }
    return topRaags.slice(0, 6).map((item) => {
      const matched = raagSlugMap[item.name.trim().toLowerCase()];
      return {
        name: matched?.name || item.name,
        slug: matched?.slug || slugifyRaagFallback(item.name),
        count: item.count,
      };
    });
  }, [topRaags, raagSlugMap]);

  const trimmedQuery = query.trim();
  const showLivePopover = isSearchFocused && trimmedQuery.length > 0;
  const clampedActiveIdx =
    activeMatchIdx >= liveMatches.length ? -1 : activeMatchIdx;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSearchFocused(false);
    setActiveMatchIdx(-1);
    onStartBrowsing();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      if (trimmedQuery.length > 0) {
        e.preventDefault();
        setQuery("");
        setActiveMatchIdx(-1);
      } else {
        setIsSearchFocused(false);
      }
      return;
    }

    if (!showLivePopover || liveMatches.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveMatchIdx((prev) => (prev + 1) % liveMatches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveMatchIdx((prev) => (prev <= 0 ? liveMatches.length - 1 : prev - 1));
    } else if (e.key === "Enter" && clampedActiveIdx >= 0 && liveMatches[clampedActiveIdx]) {
      e.preventDefault();
      const chosen = liveMatches[clampedActiveIdx];
      window.location.assign(`/bandish/${chosen.id}`);
    }
  };

  const attributionText = featuredSample
    ? [
      featuredSample.composer && featuredSample.composer.toLowerCase() !== "unknown"
        ? featuredSample.composer
        : null,
      featuredSample.book && featuredSample.book.toLowerCase() !== "n/a"
        ? featuredSample.book
        : null,
    ]
      .filter(Boolean)
      .join(" · ")
    : "";

  const isEnglishPrimary = language === "english";

  return (
    <div className="pt-4 sm:pt-8 md:pt-10 pb-12 sm:pb-16 relative">
      <div className="w-full max-w-5xl mx-auto flex flex-col items-center text-center">
        {/* Hero Title & Grounded Editorial Explanation */}
        <motion.h1
          layoutId="app-title"
          transition={{ type: "spring", stiffness: 320, damping: 32 }}
          className="text-[2.25rem] sm:text-5xl md:text-6xl font-black text-gray-900 dark:text-white mb-3.5 tracking-tight text-balance"
          style={{ fontVariationSettings: '"wght" 900, "wdth" 141, "ROND" 50' }}
        >
          The Bandish Wiki
        </motion.h1>

        <p className="text-sm sm:text-base md:text-lg text-gray-700 dark:text-gray-300 mb-6 sm:mb-8 max-w-2xl mx-auto font-normal leading-relaxed text-pretty">
          An open archive of Hindustani classical{" "}
          <span className="font-semibold text-gray-900 dark:text-white">bandishes:</span>
          traditional compositions with Devanagari lyrics, phonetic transliteration,
          and reference recordings.
        </p>

        {/* Primary Unified Search Bar + Live Results Popover */}
        <div ref={searchBoxRef} className="w-full max-w-3xl relative z-30 mb-4">
          <form
            onSubmit={handleSearchSubmit}
            role="search"
            aria-label="Search bandishes, raags, taals, or composers"
            className="w-full relative group"
          >
            <div className="relative flex items-center rounded-full bg-white dark:bg-m3-surface-container-dark border-2 border-m3-surface-high dark:border-m3-surface-high-dark focus-within:border-m3-primary dark:focus-within:border-m3-primary-dark focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-m3-primary dark:focus-within:outline-m3-primary-dark transition-colors duration-200">
              <div className="pl-4 sm:pl-6 flex items-center pointer-events-none shrink-0">
                <span
                  className="material-symbols-rounded text-2xl text-gray-500 dark:text-gray-400 group-focus-within:text-m3-primary dark:group-focus-within:text-m3-primary-dark transition-colors duration-200"
                  aria-hidden="true"
                >
                  search
                </span>
              </div>
              <input
                ref={searchInputRef}
                type="text"
                enterKeyHint="search"
                autoComplete="off"
                role="combobox"
                aria-expanded={showLivePopover}
                aria-controls="welcome-live-results"
                aria-autocomplete="list"
                aria-label="Search by bandish, raag, taal, or composer"
                className="w-full bg-transparent text-gray-900 dark:text-white text-base sm:text-lg pl-3 pr-2 py-3.5 sm:py-4 outline-none placeholder:text-gray-500 dark:placeholder:text-gray-400"
                placeholder="Search bandish, raag, taal, composer..."
                value={query}
                onFocus={() => setIsSearchFocused(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setIsSearchFocused(true);
                  setActiveMatchIdx(-1);
                }}
                onKeyDown={handleInputKeyDown}
              />
              <div className="pr-2 sm:pr-2.5 flex items-center gap-1.5 shrink-0">
                {trimmedQuery.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setActiveMatchIdx(-1);
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search query"
                    className={`w-11 h-11 flex items-center justify-center rounded-full text-gray-600 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark transition-colors cursor-pointer ${FOCUS_RING}`}
                  >
                    <span className="material-symbols-rounded text-xl" aria-hidden="true">
                      close
                    </span>
                  </button>
                ) : (
                  <kbd className="hidden sm:flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-gray-600 dark:text-gray-400 bg-m3-surface-container dark:bg-m3-surface-high-dark rounded-full pointer-events-none select-none mr-0.5">
                    {isMac ? <span className="font-sans">⌘</span> : <span>Ctrl</span>}K
                  </kbd>
                )}
                <button
                  type="submit"
                  aria-label="Search archive"
                  className={`bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center rounded-full ${SPRING_TRANSITION} hover:scale-105 active:scale-95 cursor-pointer ${FOCUS_RING}`}
                >
                  <span className="material-symbols-rounded" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              </div>
            </div>
          </form>

          {/* Instant Live Search Popover */}
          {showLivePopover && (
            <div
              id="welcome-live-results"
              role="listbox"
              aria-label="Instant bandish search suggestions"
              className="absolute left-0 right-0 mt-2 rounded-3xl bg-white dark:bg-m3-surface-container-dark border-2 border-m3-surface-high dark:border-m3-surface-high-dark overflow-hidden text-left z-30"
            >
              <div
                role="status"
                aria-live="polite"
                className="px-4 py-2.5 border-b border-m3-surface-high dark:border-m3-surface-high-dark flex items-center justify-between text-xs font-semibold text-gray-600 dark:text-gray-400 tabular-nums"
              >
                <span>
                  {liveMatchTotal > 0
                    ? `${liveMatchTotal} match${liveMatchTotal === 1 ? "" : "es"} found`
                    : `No matches for "${trimmedQuery}"`}
                </span>
                {liveMatchTotal > 0 && (
                  <span className="hidden sm:inline">Press Enter to view all</span>
                )}
              </div>

              {liveMatches.length > 0 ? (
                <>
                  <ul className="divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/60">
                    {liveMatches.map((item, idx) => {
                      const isActive = idx === clampedActiveIdx;
                      return (
                        <li key={item.id} role="option" aria-selected={isActive}>
                          <Link
                            href={`/bandish/${item.id}`}
                            onClick={() => setIsSearchFocused(false)}
                            className={`flex items-center justify-between gap-3 px-4 py-3 min-h-[48px] transition-colors ${isActive
                              ? "bg-m3-surface-container dark:bg-m3-surface-high-dark"
                              : "hover:bg-m3-surface-container/70 dark:hover:bg-m3-surface-high-dark/70"
                              } ${FOCUS_RING}`}
                          >
                            <div className="min-w-0">
                              <span className="block text-sm font-bold text-gray-900 dark:text-white truncate">
                                {item.title}
                              </span>
                              <span className="block text-xs text-gray-600 dark:text-gray-400 truncate mt-0.5">
                                {[
                                  `Raag ${item.raag}`,
                                  item.taal || null,
                                  item.composer && item.composer.toLowerCase() !== "unknown"
                                    ? item.composer
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {item.hasAudio && (
                                <span
                                  className="material-symbols-rounded text-base text-m3-secondary dark:text-m3-secondary-dark"
                                  aria-label="Has audio recording"
                                >
                                  play_circle
                                </span>
                              )}
                              <span
                                className="material-symbols-rounded text-lg text-gray-500 dark:text-gray-400"
                                aria-hidden="true"
                              >
                                arrow_forward
                              </span>
                            </div>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSearchFocused(false);
                      onStartBrowsing();
                    }}
                    className={`w-full min-h-[44px] px-4 py-2.5 bg-m3-surface-container/60 dark:bg-m3-surface-high-dark/50 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark border-t border-m3-surface-high dark:border-m3-surface-high-dark text-xs font-bold text-m3-primary dark:text-m3-primary-dark flex items-center justify-between cursor-pointer transition-colors ${FOCUS_RING}`}
                  >
                    <span>
                      View all {liveMatchTotal} result{liveMatchTotal === 1 ? "" : "s"} in Archive
                    </span>
                    <span aria-hidden="true">→</span>
                  </button>
                </>
              ) : (
                <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    Try searching a raag like Yaman, a taal like Tintaal, or a composer name.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setIsSearchFocused(false);
                      onStartBrowsing();
                    }}
                    className={`min-h-[44px] px-4 py-2 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-xs font-bold text-gray-900 dark:text-white hover:bg-m3-primary/12 dark:hover:bg-m3-primary-dark/20 hover:text-m3-primary dark:hover:text-m3-primary-dark cursor-pointer transition-colors ${FOCUS_RING}`}
                  >
                    Browse full archive
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Above-the-Fold Quiet Primary Actions, Favorites Recall & Starter Queries */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-4">
          <button
            type="button"
            onClick={onStartBrowsing}
            className={`group inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-full bg-m3-primary/12 hover:bg-m3-primary dark:bg-m3-primary-dark/18 dark:hover:bg-m3-primary-dark text-m3-primary hover:text-white dark:text-m3-primary-dark dark:hover:text-gray-900 text-sm font-bold ${SPRING_TRANSITION} hover:-translate-y-0.5 cursor-pointer ${FOCUS_RING}`}
          >
            <span className="material-symbols-rounded text-lg" aria-hidden="true">
              library_music
            </span>
            <span>
              {totalBandishes > 0
                ? `Browse all ${totalBandishes.toLocaleString()} bandishes`
                : "Browse full archive"}
            </span>
            <span
              aria-hidden="true"
              className="transition-transform duration-200 group-hover:translate-x-0.5"
            >
              →
            </span>
          </button>

          {favoritesCount > 0 && onOpenFavorites && (
            <button
              type="button"
              onClick={onOpenFavorites}
              className={`inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark hover:bg-m3-primary/12 dark:hover:bg-m3-surface-high-dark text-gray-900 dark:text-white text-xs sm:text-sm font-bold ${SPRING_TRANSITION} hover:-translate-y-0.5 cursor-pointer ${FOCUS_RING}`}
            >
              <span
                className="material-symbols-rounded text-base text-m3-secondary dark:text-m3-secondary-dark"
                style={{ fontVariationSettings: '"FILL" 1' }}
                aria-hidden="true"
              >
                favorite
              </span>
              <span className="tabular-nums">Saved Favorites ({favoritesCount})</span>
            </button>
          )}

          {onOpenInfo && (
            <button
              type="button"
              onClick={onOpenInfo}
              className={`inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark hover:bg-m3-primary/12 dark:hover:bg-m3-surface-high-dark text-gray-700 dark:text-gray-200 text-xs sm:text-sm font-bold ${SPRING_TRANSITION} hover:-translate-y-0.5 cursor-pointer ${FOCUS_RING}`}
            >
              <span className="material-symbols-rounded text-base text-m3-primary dark:text-m3-primary-dark" aria-hidden="true">
                help
              </span>
              <span>How it works</span>
            </button>
          )}
        </div>

        {/* Starter Query Chips for First-Timers */}
        {trimmedQuery.length === 0 && onQuickSearch && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 mb-3">
            <span className="text-xs font-medium text-gray-600 dark:text-gray-400 mr-0.5">
              Try:
            </span>
            {STARTER_QUERIES.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => onQuickSearch(term)}
                className={`inline-flex items-center min-h-[44px] px-4 py-1.5 rounded-full bg-m3-surface-container/80 dark:bg-m3-surface-container-dark hover:bg-m3-primary/12 dark:hover:bg-m3-surface-high-dark text-xs font-semibold text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors cursor-pointer ${FOCUS_RING}`}
              >
                {term}
              </button>
            ))}
          </div>
        )}

        {/* Uniform Live Archive Ledger Strip */}
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs sm:text-sm text-gray-600 dark:text-gray-400 mb-6 sm:mb-8 tabular-nums"
        >
          {archiveError ? (
            <span className="text-m3-error dark:text-m3-error-dark font-medium">
              Could not load the archive summary right now.
            </span>
          ) : isArchiveLoading ? (
            <span className="text-gray-600 dark:text-gray-400">
              Loading archive index...
            </span>
          ) : totalBandishes > 0 ? (
            <>
              <span>
                <strong className="font-bold text-gray-900 dark:text-white">
                  {totalBandishes.toLocaleString()}
                </strong>{" "}
                bandishes
              </span>
              <span>
                <strong className="font-bold text-gray-900 dark:text-white">
                  {totalRaags.toLocaleString()}
                </strong>{" "}
                raags
              </span>
              {audioCount > 0 && (
                <span>
                  <strong className="font-bold text-gray-900 dark:text-white">
                    {audioCount.toLocaleString()}
                  </strong>{" "}
                  with recordings
                </span>
              )}
              {bookCount > 0 && (
                <span>
                  <strong className="font-bold text-gray-900 dark:text-white">
                    {bookCount}
                  </strong>{" "}
                  source books
                </span>
              )}
            </>
          ) : (
            <span className="text-gray-600 dark:text-gray-400">
              Archive ready to browse.
            </span>
          )}
        </div>

        {/* Two-Tier Editorial Showcase (Mobile-First Single Flow + Balanced Utility Row) */}
        <div className="flex flex-col gap-3 w-full text-left">
          {/* Tier 1: Full-Width Featured Bandish Excerpt */}
          <article className="w-full p-5 sm:p-7 bg-m3-surface-container/75 dark:bg-m3-surface-container-dark rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark">
            {archiveError ? (
              <div role="alert" className="py-2 space-y-3">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  Featured bandish unavailable
                </h2>
                <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed max-w-xl">
                  We could not load today&apos;s featured bandish excerpt right now. You can retry or explore the raag directory directly.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {onRetryArchive && (
                    <button
                      type="button"
                      onClick={onRetryArchive}
                      className={`inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 text-xs font-bold cursor-pointer transition-opacity hover:opacity-90 ${FOCUS_RING}`}
                    >
                      Try again
                    </button>
                  )}
                  <Link
                    href="/raags"
                    className={`inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-white dark:bg-m3-surface-high-dark hover:bg-m3-primary/12 dark:hover:bg-m3-primary-dark/20 text-xs font-bold text-gray-900 dark:text-white hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors ${FOCUS_RING}`}
                  >
                    Browse Raags
                  </Link>
                </div>
              </div>
            ) : featuredSample ? (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 items-start">
                {/* Primary Composition Header, Metadata & Verse */}
                <div className="md:col-span-7 lg:col-span-8 min-w-0">
                  <div className="mb-3.5">
                    <h2
                      className="text-xl sm:text-2xl md:text-[1.75rem] font-bold text-gray-900 dark:text-white tracking-tight leading-snug"
                      style={{ fontVariationSettings: '"wght" 800, "wdth" 115, "ROND" 50' }}
                    >
                      {featuredSample.title || `Bandish in Raag ${featuredSample.raag}`}
                    </h2>
                    {!isSamayPaired && (
                      <p className="text-xs text-gray-600 dark:text-gray-400 font-medium mt-0.5">
                        Featured from the archive
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mb-5">
                    <Link
                      href={`/raag/${featuredSampleRaagSlug}`}
                      className={`inline-flex items-center gap-1 min-h-[44px] px-4 py-2 rounded-full text-xs font-bold bg-m3-primary/12 dark:bg-m3-primary-dark/18 text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary hover:text-white dark:hover:bg-m3-primary-dark dark:hover:text-gray-900 transition-colors ${FOCUS_RING}`}
                    >
                      <span>Raag {featuredSample.raag}</span>
                      <span aria-hidden="true" className="opacity-70">
                        →
                      </span>
                    </Link>
                    {featuredSample.taal &&
                      (onFilterByTaal ? (
                        <button
                          type="button"
                          onClick={() => onFilterByTaal(featuredSample.taal!)}
                          className={`inline-flex items-center gap-1 min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold bg-white dark:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:bg-m3-primary/12 dark:hover:bg-m3-primary-dark/20 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors cursor-pointer ${FOCUS_RING}`}
                        >
                          <span>{featuredSample.taal}</span>
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 px-1">
                          {featuredSample.taal}
                        </span>
                      ))}
                  </div>

                  {/* Dual-Script Verse Lines Respecting Global Reading Script Preference */}
                  <div className="space-y-3 py-1">
                    {isEnglishPrimary ? (
                      <>
                        <div className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white leading-relaxed space-y-1">
                          {featuredSample.englishLines.map((line, i) => (
                            <p key={`eng-${i}`}>{line}</p>
                          ))}
                        </div>
                        <div
                          lang="hi"
                          className="text-base sm:text-lg text-gray-700 dark:text-gray-300 leading-loose space-y-0.5"
                        >
                          {featuredSample.devanagariLines.map((line, i) => (
                            <p key={`dev-${i}`}>{line}</p>
                          ))}
                        </div>
                      </>
                    ) : (
                      <>
                        <div
                          lang="hi"
                          className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white leading-loose space-y-1"
                        >
                          {featuredSample.devanagariLines.map((line, i) => (
                            <p key={`dev-${i}`}>{line}</p>
                          ))}
                        </div>
                        <div className="text-sm sm:text-base text-gray-700 dark:text-gray-300 leading-relaxed italic space-y-0.5">
                          {featuredSample.englishLines.map((line, i) => (
                            <p key={`eng-${i}`}>{line}</p>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Companion Attribution & Playback Actions Column */}
                <div className="md:col-span-5 lg:col-span-4 flex flex-col justify-between gap-4 pt-4 border-t md:pt-0 md:border-t-0 md:border-l md:pl-7 border-m3-surface-high dark:border-m3-surface-high-dark self-stretch">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-gray-600 dark:text-gray-400">
                      Attribution
                    </p>
                    <p className="text-sm text-gray-800 dark:text-gray-200 font-medium leading-snug">
                      {attributionText || "Traditional composition"}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {featuredRenditionCount > 0 && (
                      <Link
                        href={`/bandish/${featuredSample.id}#renditions`}
                        aria-label={`Listen to ${featuredRenditionCount} recorded ${
                          featuredRenditionCount === 1 ? "rendition" : "renditions"
                        }${
                          featuredArtists.length > 0
                            ? ` featuring ${featuredArtists.slice(0, 4).join(", ")}`
                            : ""
                        }`}
                        className={`group/listen flex items-center gap-3 min-h-[52px] px-5 py-2.5 rounded-full bg-m3-secondary/14 dark:bg-m3-secondary-dark/20 text-m3-secondary dark:text-m3-secondary-dark hover:bg-m3-secondary hover:text-white dark:hover:bg-m3-secondary-dark dark:hover:text-gray-900 ${SPRING_TRANSITION} hover:-translate-y-0.5 ${FOCUS_RING}`}
                      >
                        <span
                          className="material-symbols-rounded text-2xl shrink-0"
                          style={{ fontVariationSettings: '"FILL" 1' }}
                          aria-hidden="true"
                        >
                          play_circle
                        </span>
                        <span className="min-w-0 flex-1 flex flex-col text-left">
                          <span className="text-xs sm:text-sm font-bold leading-tight tabular-nums">
                            Listen to {featuredRenditionCount}{" "}
                            {featuredRenditionCount === 1 ? "rendition" : "renditions"}
                          </span>
                          <span className="text-[11px] font-medium opacity-85 truncate leading-snug mt-0.5">
                            {listenButtonDetail}
                          </span>
                        </span>
                        <span
                          aria-hidden="true"
                          className="text-xs font-bold shrink-0 opacity-75 transition-transform duration-200 group-hover/listen:translate-x-0.5"
                        >
                          →
                        </span>
                      </Link>
                    )}

                    <Link
                      href={`/bandish/${featuredSample.id}`}
                      className={`group/sample inline-flex items-center justify-between gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-white dark:bg-m3-surface-high-dark text-m3-primary dark:text-m3-primary-dark text-xs sm:text-sm font-bold hover:bg-m3-primary hover:text-white dark:hover:bg-m3-primary-dark dark:hover:text-gray-900 ${SPRING_TRANSITION} hover:-translate-y-0.5 ${FOCUS_RING}`}
                    >
                      <span>Open full bandish</span>
                      <span
                        aria-hidden="true"
                        className="transition-transform duration-200 group-hover/sample:translate-x-0.5"
                      >
                        →
                      </span>
                    </Link>
                  </div>
                </div>
              </div>
            ) : !isArchiveLoading && !raagsLoading ? (
              <div className="py-2 space-y-3">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  Explore the archive
                </h2>
                <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed max-w-xl">
                  Browse compositions by raag, taal, composer, or source book to read Devanagari lyrics and listen to reference recordings.
                </p>
                <button
                  type="button"
                  onClick={onStartBrowsing}
                  className={`inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 text-xs font-bold cursor-pointer ${FOCUS_RING}`}
                >
                  Open Archive
                </button>
              </div>
            ) : (
              <div
                aria-busy="true"
                aria-live="polite"
                className="animate-pulse grid grid-cols-1 md:grid-cols-12 gap-6 py-1"
              >
                <span className="sr-only">Loading featured bandish excerpt...</span>
                <div className="md:col-span-8 space-y-4">
                  <div className="h-7 w-2/3 rounded-full bg-m3-surface-high/80 dark:bg-m3-surface-high-dark" />
                  <div className="flex items-center gap-2">
                    <div className="h-9 w-28 rounded-full bg-m3-surface-high/70 dark:bg-m3-surface-high-dark" />
                    <div className="h-9 w-20 rounded-full bg-m3-surface-high/50 dark:bg-m3-surface-high-dark/70" />
                  </div>
                  <div className="space-y-2.5 pt-2">
                    <div className="h-6 w-4/5 rounded-full bg-m3-surface-high/70 dark:bg-m3-surface-high-dark" />
                    <div className="h-6 w-3/5 rounded-full bg-m3-surface-high/60 dark:bg-m3-surface-high-dark/80" />
                  </div>
                </div>
                <div className="md:col-span-4 space-y-3 pt-2">
                  <div className="h-12 w-full rounded-full bg-m3-surface-high/60 dark:bg-m3-surface-high-dark" />
                  <div className="h-11 w-full rounded-full bg-m3-surface-high/45 dark:bg-m3-surface-high-dark/60" />
                </div>
              </div>
            )}
          </article>

          {/* Tier 2: Balanced 3-Column Utility Discovery Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 w-full">
            {/* Samay-Matched Time-of-Day Raag */}
            {!isMounted || !timeState || raagsLoading || isArchiveLoading ? (
              <div
                aria-busy="true"
                aria-live="polite"
                className="flex items-center gap-3.5 px-5 py-4 bg-white dark:bg-m3-surface-container-dark rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark animate-pulse"
              >
                <span className="sr-only">Loading time-of-day raag...</span>
                <div className="w-10 h-10 rounded-full bg-m3-surface-high/60 dark:bg-m3-surface-high-dark shrink-0" />
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="h-4 w-32 bg-m3-surface-high/70 dark:bg-m3-surface-high-dark rounded-full" />
                  <div className="h-3 w-40 bg-m3-surface-high/50 dark:bg-m3-surface-high-dark/70 rounded-full" />
                </div>
              </div>
            ) : raagsError ? (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 px-5 py-4 bg-m3-error/5 dark:bg-m3-error-dark/10 rounded-3xl border border-m3-error/25 dark:border-m3-error-dark/30"
              >
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-gray-900 dark:text-white truncate">
                    {timeState.label} unavailable
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <button
                      type="button"
                      onClick={handleRetryRaags}
                      className={`inline-flex items-center min-h-[36px] px-3.5 py-1 rounded-full bg-white dark:bg-m3-surface-high-dark text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/12 dark:hover:bg-m3-primary-dark/20 cursor-pointer ${FOCUS_RING}`}
                    >
                      Try again
                    </button>
                  </div>
                </div>
                <span
                  className="material-symbols-rounded text-lg text-m3-error dark:text-m3-error-dark shrink-0"
                  aria-hidden="true"
                >
                  sync_problem
                </span>
              </div>
            ) : featuredRaag ? (
              <Link
                href={
                  featuredRaag.slug
                    ? `/raag/${featuredRaag.slug}`
                    : `/raag/${slugifyRaagFallback(featuredRaag.name)}`
                }
                className={`group flex items-center gap-3.5 px-5 py-4 min-h-[76px] bg-white dark:bg-m3-surface-container-dark hover:bg-m3-surface-container/70 dark:hover:bg-m3-surface-high-dark rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50 ${SPRING_TRANSITION} hover:-translate-y-0.5 ${FOCUS_RING}`}
              >
                <div className="w-10 h-10 rounded-full bg-m3-secondary/10 dark:bg-m3-secondary-dark/15 flex items-center justify-center text-m3-secondary dark:text-m3-secondary-dark shrink-0">
                  <span className="material-symbols-rounded text-lg" aria-hidden="true">
                    {timeState.icon}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white truncate">
                    Raag {featuredRaag.name}
                  </h2>
                  <p className="text-xs text-gray-600 dark:text-gray-400 font-medium mt-0.5 truncate tabular-nums">
                    {[
                      timeState.label,
                      featuredRaag.thaat && `${featuredRaag.thaat} thaat`,
                      featuredRaag.bandishCount != null &&
                        `${featuredRaag.bandishCount} bandish${
                          featuredRaag.bandishCount !== 1 ? "es" : ""
                        }`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="text-sm font-bold text-gray-500 dark:text-gray-400 group-hover:text-m3-secondary dark:group-hover:text-m3-secondary-dark transition-transform duration-200 group-hover:translate-x-0.5 shrink-0"
                >
                  →
                </span>
              </Link>
            ) : (
              <Link
                href="/raags"
                className={`group flex items-center gap-3.5 px-5 py-4 min-h-[76px] bg-white dark:bg-m3-surface-container-dark hover:bg-m3-surface-container/70 dark:hover:bg-m3-surface-high-dark rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50 ${SPRING_TRANSITION} hover:-translate-y-0.5 ${FOCUS_RING}`}
              >
                <div className="w-10 h-10 rounded-full bg-m3-secondary/10 dark:bg-m3-secondary-dark/15 flex items-center justify-center text-m3-secondary dark:text-m3-secondary-dark shrink-0">
                  <span className="material-symbols-rounded text-lg" aria-hidden="true">
                    queue_music
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white truncate">
                    Raag Directory
                  </h2>
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5 truncate">
                    Explore by scale &amp; thaat
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="text-sm font-bold text-gray-500 dark:text-gray-400 group-hover:text-m3-secondary dark:group-hover:text-m3-secondary-dark transition-transform duration-200 group-hover:translate-x-0.5 shrink-0"
                >
                  →
                </span>
              </Link>
            )}

            {/* Canonical Source Books */}
            <Link
              href="/books"
              className={`group flex items-center gap-3.5 px-5 py-4 min-h-[76px] bg-white dark:bg-m3-surface-container-dark hover:bg-m3-surface-container/70 dark:hover:bg-m3-surface-high-dark rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50 ${SPRING_TRANSITION} hover:-translate-y-0.5 ${FOCUS_RING}`}
            >
              <div className="w-10 h-10 rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/15 flex items-center justify-center text-m3-primary dark:text-m3-primary-dark shrink-0">
                <span className="material-symbols-rounded text-lg" aria-hidden="true">
                  auto_stories
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white truncate">
                  Source Books
                </h2>
                <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5 truncate tabular-nums">
                  {bookCount > 0
                    ? `${bookCount} classical reference books`
                    : "Classical reference books"}
                </p>
              </div>
              <span
                aria-hidden="true"
                className="text-sm font-bold text-gray-500 dark:text-gray-400 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-transform duration-200 group-hover:translate-x-0.5 shrink-0"
              >
                →
              </span>
            </Link>

            {/* Open Wiki Contribution */}
            {onOpenSubmit ? (
              <button
                type="button"
                onClick={onOpenSubmit}
                className={`group flex items-center gap-3.5 px-5 py-4 min-h-[76px] bg-white dark:bg-m3-surface-container-dark hover:bg-m3-surface-container/70 dark:hover:bg-m3-surface-high-dark rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-tertiary/50 dark:hover:border-m3-tertiary-dark/50 ${SPRING_TRANSITION} hover:-translate-y-0.5 text-left cursor-pointer ${FOCUS_RING}`}
              >
                <div className="w-10 h-10 rounded-full bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 flex items-center justify-center text-m3-tertiary dark:text-m3-tertiary-dark shrink-0">
                  <span className="material-symbols-rounded text-lg" aria-hidden="true">
                    edit_note
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white truncate">
                    Contribute
                  </h2>
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5 truncate">
                    Submit a bandish to the archive
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="text-sm font-bold text-gray-500 dark:text-gray-400 group-hover:text-m3-tertiary dark:group-hover:text-m3-tertiary-dark transition-transform duration-200 group-hover:translate-x-0.5 shrink-0"
                >
                  →
                </span>
              </button>
            ) : (
              <Link
                href="/raags"
                className={`group flex items-center gap-3.5 px-5 py-4 min-h-[76px] bg-white dark:bg-m3-surface-container-dark hover:bg-m3-surface-container/70 dark:hover:bg-m3-surface-high-dark rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50 ${SPRING_TRANSITION} hover:-translate-y-0.5 ${FOCUS_RING}`}
              >
                <div className="w-10 h-10 rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/15 flex items-center justify-center text-m3-primary dark:text-m3-primary-dark shrink-0">
                  <span className="material-symbols-rounded text-lg" aria-hidden="true">
                    queue_music
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white truncate">
                    Raag Directory
                  </h2>
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5 truncate">
                    Explore by scale &amp; thaat
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="text-sm font-bold text-gray-500 dark:text-gray-400 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-transform duration-200 group-hover:translate-x-0.5 shrink-0"
                >
                  →
                </span>
              </Link>
            )}
          </div>
        </div>

        {/* Distilled Popular Raags Hub (Top 6 + Progressive Disclosure) */}
        <section
          aria-labelledby="popular-raags-heading"
          className="w-full mt-10 pt-8 border-t border-m3-surface-high dark:border-m3-surface-high-dark text-left"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2
              id="popular-raags-heading"
              className="text-sm font-bold text-gray-900 dark:text-white tracking-tight"
            >
              Explore Popular Raags
            </h2>
            <Link
              href="/raags"
              className={`group/raags inline-flex items-center gap-1 min-h-[44px] px-3.5 py-2 rounded-full text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/10 dark:hover:bg-m3-primary-dark/15 transition-colors ${FOCUS_RING}`}
            >
              <span>
                {totalRaags > 0
                  ? `Browse all ${totalRaags.toLocaleString()} raags`
                  : "Browse all raags"}
              </span>
              <span
                aria-hidden="true"
                className="inline-block transition-transform duration-200 group-hover/raags:translate-x-0.5"
              >
                →
              </span>
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {popularRaags.map((raag) => (
              <Link
                key={raag.slug}
                href={`/raag/${raag.slug}`}
                className={`inline-flex items-center gap-2 min-h-[44px] bg-m3-surface-container dark:bg-m3-surface-container-dark hover:bg-m3-primary/12 dark:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:text-m3-primary dark:hover:text-m3-primary-dark px-4 py-2 rounded-full text-xs sm:text-sm font-bold tracking-wide ${SPRING_TRANSITION} hover:-translate-y-0.5 ${FOCUS_RING}`}
              >
                <span>Raag {raag.name}</span>
                {typeof raag.count === "number" && (
                  <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 tabular-nums">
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
