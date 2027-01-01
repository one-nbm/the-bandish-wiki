"use client";

import { useState, useEffect, useCallback, useMemo, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import { createClient } from "@/utils/supabase/client";
import { usePreferences } from "./PreferencesProvider";
import { slugifyBookTitle } from "@/data/books";
import { getSummaryComposer } from "@/utils/composerVisibility";
import HeroSamayBackdrop from "./HeroSamayBackdrop";
import { WikiIcon } from "./WikiIcon";

export interface WelcomeRaagRecord {
  name: string;
  slug: string;
  thaat?: string | null;
  samay?: string | null;
}

export interface InitialFeaturedRaag extends WelcomeRaagRecord {
  bandishCount?: number;
  samayKey: string;
  samayLabel: string;
  samayIcon: string;
}

interface FeaturedRaag extends WelcomeRaagRecord {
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
  notes?: string | null;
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

const STARTER_QUERIES: ReadonlyArray<{ label: string; term: string }> = [
  { label: "Raag Yaman", term: "Yaman" },
  { label: "Tintaal (taal)", term: "Tintaal" },
  { label: "Sadarang (composer)", term: "Sadarang" },
];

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
  onOpenFavorites?: () => void;
  onFilterByTaal?: (taal: string) => void;
  onQuickSearch?: (term: string) => void;
  favoritesCount?: number;
  totalBandishes: number;
  totalRaags: number;
  audioCount?: number;
  totalRenditions?: number;
  bookCount?: number;
  isArchiveLoading?: boolean;
  archiveError?: boolean;
  onRetryArchive?: () => void;
  raagCounts?: Record<string, number>;
  sampleBandishes?: SampleBandishExcerpt[];
  initialFeaturedSample?: SampleBandishExcerpt | null;
  initialRaags?: WelcomeRaagRecord[];
  initialFeaturedRaag?: InitialFeaturedRaag | null;
  topRaags?: TopRaagCount[];
  liveMatches?: HeroSearchMatch[];
  liveMatchTotal?: number;
  deferredQuery?: string;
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
  onOpenFavorites,
  onFilterByTaal,
  onQuickSearch,
  favoritesCount = 0,
  totalBandishes,
  totalRaags,
  audioCount = 0,
  totalRenditions = 0,
  bookCount = 0,
  isArchiveLoading = false,
  archiveError = false,
  onRetryArchive,
  raagCounts = {},
  sampleBandishes = [],
  initialFeaturedSample = null,
  initialRaags = [],
  initialFeaturedRaag = null,
  topRaags = [],
  liveMatches = [],
  liveMatchTotal = 0,
  deferredQuery,
  searchInputRef,
}: WelcomeScreenProps) {
  const router = useRouter();
  const { language, setLanguage } = usePreferences();

  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const hasInitialRaags = initialRaags.length > 0;
  const [allRaags, setAllRaags] = useState<WelcomeRaagRecord[]>(initialRaags);
  const [raagsLoading, setRaagsLoading] = useState(!hasInitialRaags);
  const [raagsError, setRaagsError] = useState(false);

  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState(-1);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const featuredSheenRef = useRef<HTMLDivElement>(null);
  const sheenRafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (sheenRafRef.current !== null) {
        cancelAnimationFrame(sheenRafRef.current);
      }
    };
  }, []);

  const handleFeaturedPointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    const card = e.currentTarget;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (sheenRafRef.current !== null) {
      cancelAnimationFrame(sheenRafRef.current);
    }
    sheenRafRef.current = requestAnimationFrame(() => {
      const sheen = featuredSheenRef.current;
      if (!sheen) return;
      const rect = card.getBoundingClientRect();
      sheen.style.setProperty("--sx", `${Math.round(clientX - rect.left)}px`);
      sheen.style.setProperty("--sy", `${Math.round(clientY - rect.top)}px`);
      sheen.style.opacity = "1";
      sheenRafRef.current = null;
    });
  }, []);

  const handleFeaturedPointerLeave = useCallback(() => {
    if (sheenRafRef.current !== null) {
      cancelAnimationFrame(sheenRafRef.current);
      sheenRafRef.current = null;
    }
    if (featuredSheenRef.current) {
      featuredSheenRef.current.style.opacity = "0";
    }
  }, []);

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

  // Query ONLY the lightweight raags table if SSR didn't already supply it
  const loadRaagsIndex = useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("raags")
      .select("name, slug, thaat, samay")
      .order("name");
    if (error) throw error;
    return (data as WelcomeRaagRecord[]) || [];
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
    if (hasInitialRaags) return;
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
  }, [hasInitialRaags, loadRaagsIndex]);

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

  const activeTimeState = useMemo(() => {
    if (timeState) return timeState;
    if (initialFeaturedRaag) {
      return {
        samay: initialFeaturedRaag.samayKey,
        label: initialFeaturedRaag.samayLabel,
        icon: initialFeaturedRaag.samayIcon,
      };
    }
    return null;
  }, [timeState, initialFeaturedRaag]);

  const isSamayReady = Boolean(isMounted && clientNow && !raagsLoading && !isArchiveLoading);

  const featuredRaag: FeaturedRaag | null = useMemo(() => {
    if (!isSamayReady || !clientNow || !timeState || allRaags.length === 0) {
      return initialFeaturedRaag;
    }

    const raagsWithPublicBandishes = allRaags.filter(
      (r) => (raagCounts[r.name.trim().toLowerCase()] || 0) > 0
    );
    if (raagsWithPublicBandishes.length === 0) return initialFeaturedRaag;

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
    if (!picked) return initialFeaturedRaag;

    return {
      ...picked,
      bandishCount: raagCounts[picked.name.trim().toLowerCase()] || 0,
    };
  }, [isSamayReady, clientNow, timeState, allRaags, raagCounts, initialFeaturedRaag]);

  const dayKey = clientNow
    ? `${clientNow.getFullYear()}-${clientNow.getMonth()}-${clientNow.getDate()}`
    : null;

  // Pick today's featured bandish deterministically once per calendar day (falls back cleanly to SSR value)
  const featuredSample = useMemo(() => {
    if (!dayKey || isArchiveLoading || !sampleBandishes || sampleBandishes.length === 0) {
      return initialFeaturedSample;
    }
    const multiRenditionPool = sampleBandishes.filter(
      (b) => (b.renditionCount ?? 0) >= 3
    );
    const eligiblePool =
      multiRenditionPool.length > 0 ? multiRenditionPool : sampleBandishes;

    const sorted = [...eligiblePool].sort((a, b) => a.id.localeCompare(b.id));
    const [year, month, day] = dayKey.split("-").map(Number);
    return (
      pickDeterministicItem(
        sorted,
        "daily-featured-bandish",
        new Date(year, month, day)
      ) ?? initialFeaturedSample
    );
  }, [dayKey, isArchiveLoading, sampleBandishes, initialFeaturedSample]);

  const featuredRenditionCount = featuredSample?.renditionCount ?? (featuredSample?.hasAudio ? 1 : 0);
  const featuredArtists = useMemo(
    () => featuredSample?.renditionArtists ?? [],
    [featuredSample]
  );
  const listenButtonDetail = useMemo(() => {
    if (featuredArtists.length === 0) {
      return "Reference audio & video recordings";
    }
    if (featuredArtists.length === 1) {
      return featuredArtists[0];
    }
    if (featuredArtists.length === 2) {
      return `${featuredArtists[0]} & ${featuredArtists[1]}`;
    }
    const otherCount = featuredArtists.length - 1;
    return `${featuredArtists[0]} & ${otherCount} other ${
      otherCount === 1 ? "artist" : "artists"
    }`;
  }, [featuredArtists]);

  const featuredSampleRaagSlug = featuredSample
    ? raagSlugMap[featuredSample.raag.trim().toLowerCase()]?.slug ||
      (raagsError ? "" : slugifyRaagFallback(featuredSample.raag))
    : "";

  const featuredSampleComposer = getSummaryComposer(featuredSample?.composer);

  const featuredSampleBook =
    featuredSample?.book && featuredSample.book.toLowerCase() !== "n/a"
      ? featuredSample.book.trim()
      : null;

  const featuredSampleNotes =
    featuredSample?.notes && featuredSample.notes.trim().length > 0
      ? featuredSample.notes.trim()
      : null;

  const featuredSampleBookSlug = featuredSampleBook
    ? slugifyBookTitle(featuredSampleBook.split(",")[0].trim())
    : null;

  const popularRaags = useMemo(() => {
    const activeSamayKey = featuredRaag?.name?.trim().toLowerCase();
    if (archiveError) {
      return [];
    }
    if (!topRaags || topRaags.length === 0) {
      return FALLBACK_POPULAR_RAAGS.filter(
        (item) => item.name.trim().toLowerCase() !== activeSamayKey
      ).slice(0, 3);
    }
    return topRaags
      .filter((item) => item.name.trim().toLowerCase() !== activeSamayKey)
      .slice(0, 3)
      .map((item) => {
        const matched = raagSlugMap[item.name.trim().toLowerCase()];
        return {
          name: matched?.name || item.name,
          slug: matched?.slug || slugifyRaagFallback(item.name),
          count: item.count,
        };
      });
  }, [archiveError, topRaags, raagSlugMap, featuredRaag]);

  const trimmedQuery = query.trim();
  const settledQuery = (deferredQuery ?? query).trim();
  const isSearchPending = trimmedQuery.length > 0 && trimmedQuery !== settledQuery;
  const showLivePopover = isSearchFocused && trimmedQuery.length > 0;
  const clampedActiveIdx =
    activeMatchIdx >= liveMatches.length ? -1 : activeMatchIdx;
  const activeOptionId =
    clampedActiveIdx >= 0 && liveMatches[clampedActiveIdx]
      ? `welcome-match-${liveMatches[clampedActiveIdx].id}`
      : undefined;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSearchPending && trimmedQuery.length > 0 && liveMatchTotal === 0) {
      setIsSearchFocused(true);
      return;
    }
    setIsSearchFocused(false);
    setActiveMatchIdx(-1);
    onStartBrowsing();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      if (showLivePopover) {
        setIsSearchFocused(false);
        setActiveMatchIdx(-1);
      } else if (trimmedQuery.length > 0) {
        setQuery("");
        setActiveMatchIdx(-1);
      }
      return;
    }

    if (!showLivePopover || isSearchPending || liveMatches.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveMatchIdx((prev) => (prev + 1) % liveMatches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveMatchIdx((prev) => (prev <= 0 ? liveMatches.length - 1 : prev - 1));
    } else if (e.key === "Enter" && clampedActiveIdx >= 0 && liveMatches[clampedActiveIdx]) {
      e.preventDefault();
      const chosen = liveMatches[clampedActiveIdx];
      setIsSearchFocused(false);
      router.push(`/bandish/${chosen.id}`);
    }
  };

  const handleStarterChipClick = (term: string) => {
    setQuery(term);
    setActiveMatchIdx(-1);
    setIsSearchFocused(true);
    searchInputRef.current?.focus();
  };

  const scrollToSpotlight = useCallback(() => {
    const target = document.getElementById("welcome-spotlight");
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const isEnglishPrimary = language === "english";

  return (
    <div className="w-full relative pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:pb-12">
      {/* =====================================================================
          SECTION 1 — OPEN EDITORIAL HERO CANVAS
          Generous vertical air, subtle Samay horizon light, minimal chrome
         ===================================================================== */}
      <div className="relative w-full">
        <HeroSamayBackdrop samay={activeTimeState?.samay} />
        <section
          aria-label="Search the archive"
          className="relative z-10 w-full max-w-6xl mx-auto page-safe-x pt-6 sm:pt-10 lg:pt-12 pb-6 sm:pb-8 lg:pb-10 min-h-[calc(100svh-4.5rem)] flex flex-col justify-between"
        >
        <div className="w-full max-w-3xl mx-auto my-auto flex flex-col items-center text-center py-2 sm:py-6">
          <motion.h1
            layoutId="app-title"
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="display-hero-title text-[clamp(1.42rem,6.3vw,2.05rem)] sm:text-5xl md:text-6xl lg:text-[4rem] leading-[1.08] font-black text-gray-900 dark:text-white mb-4 sm:mb-5 tracking-tight text-balance"
          >
            The Bandish Wiki
          </motion.h1>

          <p className="text-sm sm:text-base md:text-lg text-gray-700 dark:text-gray-300 mb-7 sm:mb-10 max-w-xl mx-auto font-normal leading-relaxed text-pretty">
            An open archive of Hindustani classical{" "}
            <span className="font-semibold text-gray-900 dark:text-white">bandishes</span>{" "}
            — traditional compositions with Devanagari lyrics, notation, phonetic transliteration,
            and reference recordings.
          </p>

          {/* Primary Unified Search Bar + Live Results Popover */}
          <div
            ref={searchBoxRef}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setIsSearchFocused(false);
                setActiveMatchIdx(-1);
              }
            }}
            className="w-full max-w-2xl relative z-30 mb-4"
          >
            <form
              onSubmit={handleSearchSubmit}
              role="search"
              aria-label="Search bandishes, raags, taals, or composers"
              className="w-full relative group"
            >
              <div className="relative flex items-center p-1.5 rounded-full bg-white dark:bg-m3-surface-container-dark border-2 border-m3-surface-high dark:border-m3-surface-high-dark focus-within:border-m3-primary dark:focus-within:border-m3-primary-dark transition-colors duration-200">
                <div className="pl-2.5 sm:pl-4 flex items-center pointer-events-none shrink-0">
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
                  aria-activedescendant={activeOptionId}
                  aria-label="Search by bandish, raag, taal, or composer"
                  className="w-full min-h-[44px] sm:min-h-[48px] bg-transparent text-gray-900 dark:text-white text-base sm:text-lg pl-3 pr-2 py-2 outline-none placeholder:text-gray-500 dark:placeholder:text-gray-400"
                  placeholder="Search bandish, raag..."
                  value={query}
                  onFocus={() => setIsSearchFocused(true)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setIsSearchFocused(true);
                    setActiveMatchIdx(-1);
                  }}
                  onKeyDown={handleInputKeyDown}
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  {trimmedQuery.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setActiveMatchIdx(-1);
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Clear search query"
                      className={`w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center rounded-full text-gray-600 dark:text-gray-300 hover:bg-m3-surface-high/60 dark:hover:bg-m3-surface-high-dark active:scale-95 transition-all cursor-pointer ${FOCUS_RING}`}
                    >
                      <span className="material-symbols-rounded text-xl" aria-hidden="true">
                        close
                      </span>
                    </button>
                  ) : (
                    <kbd className="hidden [@media(hover:hover)_and_(pointer:fine)]:sm:flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-gray-600 dark:text-gray-400 bg-m3-surface-high/60 dark:bg-m3-surface-high-dark rounded-full pointer-events-none select-none mr-1">
                      {isMac ? <span className="font-sans">⌘</span> : <span>Ctrl</span>}K
                    </kbd>
                  )}
                  <button
                    type="submit"
                    aria-label="Search archive"
                    className={`bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center rounded-full shrink-0 ${SPRING_TRANSITION} hover:scale-105 active:scale-95 cursor-pointer ${FOCUS_RING}`}
                  >
                    <span className="material-symbols-rounded leading-none" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>
                </div>
              </div>
            </form>

            {/* Instant Live Search Popover */}
            <AnimatePresence>
              {showLivePopover && (
                <motion.div
                  key="welcome-popover"
                  initial={{ opacity: 0, y: -6, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.99 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute left-0 right-0 mt-2 rounded-3xl bg-white dark:bg-m3-surface-container-dark border-2 border-m3-surface-high dark:border-m3-surface-high-dark overflow-hidden text-left z-30 origin-top"
                >
                  <div
                    role="status"
                    aria-live="polite"
                    className="px-4 py-2.5 border-b border-m3-surface-high dark:border-m3-surface-high-dark flex items-center justify-between text-xs font-semibold text-gray-600 dark:text-gray-400 tabular-nums"
                  >
                    <span>
                      {isSearchPending
                        ? `Searching "${trimmedQuery}"...`
                        : liveMatchTotal > 0
                          ? `${liveMatchTotal} match${liveMatchTotal === 1 ? "" : "es"} found`
                          : `No matches for "${trimmedQuery}"`}
                    </span>
                    {!isSearchPending && liveMatchTotal > 0 && (
                      <span className="hidden sm:inline">Press Enter to view all</span>
                    )}
                  </div>

                  {isSearchPending ? (
                    <div
                      id="welcome-live-results"
                      className="p-4 text-xs text-gray-600 dark:text-gray-400"
                    >
                      Updating archive matches...
                    </div>
                  ) : liveMatches.length > 0 ? (
                    <>
                      <ul
                        id="welcome-live-results"
                        role="listbox"
                        aria-label="Instant bandish search suggestions"
                        className="max-h-[min(46dvh,22rem)] overflow-y-auto overscroll-contain m3-scrollbar divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/60"
                      >
                        {liveMatches.map((item, idx) => {
                          const isActive = idx === clampedActiveIdx;
                          return (
                            <motion.li
                              key={item.id}
                              id={`welcome-match-${item.id}`}
                              role="option"
                              aria-selected={isActive}
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{
                                duration: 0.16,
                                delay: Math.min(idx * 0.022, 0.11),
                                ease: [0.22, 1, 0.36, 1],
                              }}
                            >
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
                                      getSummaryComposer(item.composer),
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {item.hasAudio && (
                                    <>
                                      <span
                                        aria-hidden="true"
                                        className="material-symbols-rounded text-base text-m3-secondary dark:text-m3-secondary-dark"
                                      >
                                        headphones
                                      </span>
                                      <span className="sr-only">Has audio recording</span>
                                    </>
                                  )}
                                  <span
                                    className="material-symbols-rounded text-lg text-gray-500 dark:text-gray-400"
                                    aria-hidden="true"
                                  >
                                    arrow_forward
                                  </span>
                                </div>
                              </Link>
                            </motion.li>
                          );
                        })}
                      </ul>
                      <button
                        type="button"
                        onClick={() => {
                          setIsSearchFocused(false);
                          onStartBrowsing();
                        }}
                        className={`w-full min-h-[44px] px-4 py-2.5 bg-m3-surface-container/60 dark:bg-m3-surface-high-dark/50 hover:bg-m3-surface-high/60 dark:hover:bg-m3-surface-high-dark border-t border-m3-surface-high dark:border-m3-surface-high-dark text-xs font-bold text-m3-primary dark:text-m3-primary-dark flex items-center justify-between cursor-pointer active:scale-[0.99] transition-all ${FOCUS_RING}`}
                      >
                        <span>
                          View all {liveMatchTotal} result{liveMatchTotal === 1 ? "" : "s"} in Archive
                        </span>
                        <span aria-hidden="true">→</span>
                      </button>
                    </>
                  ) : (
                    <div
                      id="welcome-live-results"
                      className="p-4 flex flex-wrap items-center justify-between gap-3"
                    >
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
                        className={`min-h-[44px] px-4 py-2 rounded-full bg-m3-surface-high/65 dark:bg-m3-surface-high-dark text-xs font-bold text-gray-900 dark:text-white hover:bg-m3-primary/15 dark:hover:bg-m3-primary-dark/20 hover:text-m3-primary dark:hover:text-m3-primary-dark active:scale-95 cursor-pointer transition-all ${FOCUS_RING}`}
                      >
                        Browse full archive
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Unboxed Inline Starter Suggestions */}
          {trimmedQuery.length === 0 && (
            <div className="flex flex-wrap items-center justify-center gap-x-2.5 sm:gap-x-1 gap-y-0.5 text-xs sm:text-sm text-gray-600 dark:text-gray-400 mb-7 sm:mb-9 px-1">
              <span className="sm:mr-1 font-medium">Try:</span>
              {STARTER_QUERIES.map((starter, idx) => (
                <span key={starter.term} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => handleStarterChipClick(starter.term)}
                    className={`touch-hit-expand inline-flex items-center px-1 sm:px-2 py-1.5 sm:py-2 rounded-full font-semibold text-gray-800 dark:text-gray-200 hover:text-m3-primary dark:hover:text-m3-primary-dark underline decoration-m3-primary/40 dark:decoration-m3-primary-dark/40 hover:decoration-m3-primary dark:hover:decoration-m3-primary-dark underline-offset-4 active:scale-95 transition-colors cursor-pointer ${FOCUS_RING}`}
                  >
                    {starter.label}
                  </button>
                  {idx < STARTER_QUERIES.length - 1 && (
                    <span aria-hidden="true" className="hidden sm:inline text-gray-400 dark:text-gray-600 select-none">
                      ·
                    </span>
                  )}
                </span>
              ))}
            </div>
          )}

          {/* One Clear Primary CTA + Quiet Borderless Secondary Links */}
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            {archiveError && onRetryArchive ? (
              <button
                type="button"
                onClick={onRetryArchive}
                className={`group inline-flex items-center gap-2 min-h-[48px] px-6 py-2.5 rounded-full bg-m3-error dark:bg-m3-error-dark text-white dark:text-gray-900 text-sm font-bold ${SPRING_TRANSITION} hover:-translate-y-0.5 active:scale-95 cursor-pointer ${FOCUS_RING}`}
              >
                <span className="material-symbols-rounded text-lg" aria-hidden="true">
                  refresh
                </span>
                <span>Retry loading archive</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartBrowsing}
                className={`group inline-flex items-center gap-2 min-h-[48px] px-6 py-2.5 rounded-full bg-m3-primary/14 hover:bg-m3-primary dark:bg-m3-primary-dark/18 dark:hover:bg-m3-primary-dark text-m3-primary hover:text-white dark:text-m3-primary-dark dark:hover:text-gray-900 text-sm font-bold ${SPRING_TRANSITION} hover:-translate-y-0.5 active:scale-95 cursor-pointer ${FOCUS_RING}`}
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
            )}

            {favoritesCount > 0 && onOpenFavorites && (
              <button
                type="button"
                onClick={onOpenFavorites}
                className={`inline-flex items-center gap-1.5 min-h-[44px] px-2.5 py-2 rounded-full text-sm font-semibold text-gray-800 dark:text-gray-200 hover:text-m3-secondary dark:hover:text-m3-secondary-dark active:scale-95 transition-colors cursor-pointer ${FOCUS_RING}`}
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

            <Link
              href="/about"
              className={`inline-flex items-center gap-1.5 min-h-[44px] px-2.5 py-2 rounded-full text-sm font-semibold text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark active:scale-95 transition-colors cursor-pointer ${FOCUS_RING}`}
            >
              <span
                className="material-symbols-rounded text-base text-m3-primary dark:text-m3-primary-dark"
                aria-hidden="true"
              >
                help
              </span>
              <span>About this wiki</span>
            </Link>
          </div>
        </div>

        {/* Grounded Editorial Ledger Rule Anchoring the Bottom of Section 1 */}
        <div className="w-full pt-4 mt-4 sm:pt-7 sm:mt-8 border-t border-m3-surface-high dark:border-m3-surface-high-dark flex flex-col items-center sm:flex-row sm:items-center sm:justify-between gap-x-6 gap-y-2 text-xs sm:text-sm text-gray-600 dark:text-gray-400 tabular-nums">
          <div role="status" aria-live="polite" className="min-h-[1.5rem] flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 sm:gap-x-3 gap-y-1">
            {archiveError ? (
              <span className="inline-flex items-center gap-2 text-m3-error dark:text-m3-error-dark font-medium">
                <span>Could not load the archive summary right now.</span>
                {onRetryArchive && (
                  <button
                    type="button"
                    onClick={onRetryArchive}
                    className={`inline-flex items-center min-h-[44px] px-3 py-1 rounded-full bg-m3-error/12 dark:bg-m3-error-dark/20 text-xs font-bold hover:bg-m3-error hover:text-white dark:hover:bg-m3-error-dark dark:hover:text-gray-900 active:scale-95 transition-all cursor-pointer ${FOCUS_RING}`}
                  >
                    Retry
                  </button>
                )}
              </span>
            ) : isArchiveLoading && totalBandishes === 0 ? (
              <span>Loading archive index...</span>
            ) : totalBandishes > 0 ? (
              <>
                <span>
                  <strong className="font-bold text-gray-900 dark:text-white">
                    {totalBandishes.toLocaleString()}
                  </strong>{" "}
                  bandishes
                </span>
                {audioCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-gray-400 dark:text-gray-600 select-none">
                      ·
                    </span>
                    <span>
                      <strong className="font-bold text-gray-900 dark:text-white">
                        {audioCount.toLocaleString()}
                      </strong>{" "}
                      with recordings
                    </span>
                  </>
                )}
                {totalRenditions > 0 && (
                  <>
                    <span aria-hidden="true" className="text-gray-400 dark:text-gray-600 select-none">
                      ·
                    </span>
                    <span>
                      <strong className="font-bold text-gray-900 dark:text-white">
                        {totalRenditions.toLocaleString()}
                      </strong>{" "}
                      {totalRenditions === 1 ? "rendition" : "renditions"}
                    </span>
                  </>
                )}
              </>
            ) : (
              <span>Archive ready to browse.</span>
            )}
          </div>

          <button
            type="button"
            onClick={scrollToSpotlight}
            className={`touch-hit-expand group/down inline-flex items-center gap-1.5 py-1.5 px-2 text-xs sm:text-sm font-semibold text-m3-primary dark:text-m3-primary-dark sm:text-gray-700 sm:dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors cursor-pointer rounded-full ${FOCUS_RING}`}
          >
            <span>Today&apos;s featured bandish</span>
            <span
              aria-hidden="true"
              className="transition-transform duration-200 group-hover/down:translate-y-0.5"
            >
              ↓
            </span>
          </button>
        </div>
        </section>
      </div>

      {/* =====================================================================
          SECTION 2 — FULL-BLEED EDITORIAL FEATURED BANDISH BAND
          Open tonal surface spanning viewport edge-to-edge (zero boxed cards)
         ===================================================================== */}
      <section
        id="welcome-spotlight"
        aria-label="Featured composition"
        onPointerMove={handleFeaturedPointerMove}
        onPointerLeave={handleFeaturedPointerLeave}
        className="relative overflow-hidden w-full bg-[#EAE2F2] dark:bg-m3-surface-container-dark border-y border-m3-primary/15 dark:border-m3-surface-high-dark"
      >
        {/* Subtle mouse-only tonal spotlight tracking pointer */}
        <div
          ref={featuredSheenRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: 0,
            background:
              "radial-gradient(560px circle at var(--sx, 50%) var(--sy, 35%), color-mix(in srgb, var(--color-m3-primary) 7%, transparent), transparent 72%)",
          }}
        />

        <div className="relative z-10 w-full max-w-6xl mx-auto page-safe-x py-12 sm:py-16 lg:py-24 text-left">
          {archiveError ? (
            <div role="alert" className="max-w-xl space-y-4">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white tracking-tight">
                Featured bandish unavailable
              </h2>
              <p className="text-sm sm:text-base text-gray-600 dark:text-gray-300 leading-relaxed">
                We could not load today&apos;s featured bandish excerpt right now. You can retry or explore the raag directory directly.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1">
                {onRetryArchive && (
                  <button
                    type="button"
                    onClick={onRetryArchive}
                    className={`inline-flex items-center gap-1.5 min-h-[44px] px-5 py-2.5 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 text-sm font-bold cursor-pointer active:scale-95 transition-all hover:opacity-90 ${FOCUS_RING}`}
                  >
                    Try again
                  </button>
                )}
                <Link
                  href="/raags"
                  className={`group inline-flex items-center gap-1.5 min-h-[44px] px-2 text-sm font-bold text-gray-900 dark:text-white hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors rounded-full ${FOCUS_RING}`}
                >
                  <span className="underline decoration-m3-surface-high dark:decoration-m3-surface-high-dark group-hover:decoration-m3-primary dark:group-hover:decoration-m3-primary-dark underline-offset-4">
                    Browse Raags
                  </span>
                  <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">→</span>
                </Link>
              </div>
            </div>
          ) : featuredSample ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-start">
              {/* Primary Editorial Typography & Open Dual-Script Verse */}
              <div className="lg:col-span-7 min-w-0">
                <div className="mb-3.5 sm:mb-4">
                  <h2 className="display-page-title text-[1.4rem] sm:text-[1.8rem] lg:text-[2.05rem] font-extrabold text-gray-900 dark:text-white tracking-tight leading-[1.15] text-balance break-words [overflow-wrap:anywhere]">
                    {featuredSample.title || `Bandish in Raag ${featuredSample.raag}`}
                  </h2>
                  <p className="text-xs sm:text-sm text-gray-700 dark:text-gray-300 font-medium mt-2">
                    Today&apos;s featured bandish · updated daily
                  </p>
                </div>

                {/* Unboxed Editorial Metadata Strip */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm mb-7 sm:mb-9">
                  <Link
                    href={featuredSampleRaagSlug ? `/raag/${featuredSampleRaagSlug}` : "/raags"}
                    className={`touch-hit-expand group/raaglink inline-flex items-center gap-1 py-1 pr-0.5 font-bold text-m3-primary dark:text-m3-primary-dark active:scale-95 transition-all rounded-full ${FOCUS_RING}`}
                  >
                    <span className="[@media(hover:hover)]:group-hover/raaglink:underline underline-offset-4">
                      Raag {featuredSample.raag}
                    </span>
                    <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover/raaglink:translate-x-0.5">→</span>
                  </Link>
                  {featuredSample.taal && (
                    <>
                      <span aria-hidden="true" className="text-gray-400 dark:text-gray-600 select-none">
                        ·
                      </span>
                      {onFilterByTaal ? (
                        <button
                          type="button"
                          onClick={() => onFilterByTaal(featuredSample.taal!)}
                          title={`Filter archive by ${featuredSample.taal}`}
                          className={`touch-hit-expand inline-flex items-center gap-1 py-1 px-1 font-semibold text-gray-800 dark:text-gray-200 hover:text-m3-primary dark:hover:text-m3-primary-dark active:scale-95 transition-colors cursor-pointer rounded-full ${FOCUS_RING}`}
                        >
                          <span className="material-symbols-rounded text-base" aria-hidden="true">
                            filter_list
                          </span>
                          <span>{featuredSample.taal}</span>
                        </button>
                      ) : (
                        <span className="font-semibold text-gray-700 dark:text-gray-300 px-1">
                          {featuredSample.taal}
                        </span>
                      )}
                    </>
                  )}
                </div>

                {/* Open Unboxed Dual-Script Opening Lines with FLIP Swap */}
                <div className="space-y-4 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-xs font-bold uppercase tracking-[0.1em] text-gray-600 dark:text-gray-400">
                      Opening lines (Sthayi)
                    </p>
                    <button
                      type="button"
                      onClick={() => setLanguage(isEnglishPrimary ? "devanagari" : "english")}
                      aria-label={`Switch featured script to ${isEnglishPrimary ? "Devanagari first" : "Phonetic first"}`}
                      className={`touch-hit-expand inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-full bg-m3-surface/85 dark:bg-m3-surface-dark/80 border border-m3-primary/20 dark:border-m3-surface-high-dark text-xs font-semibold text-gray-800 dark:text-gray-200 hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50 hover:text-m3-primary dark:hover:text-m3-primary-dark active:scale-95 transition-colors cursor-pointer ${FOCUS_RING}`}
                    >
                      <span className="material-symbols-rounded text-sm" aria-hidden="true">
                        translate
                      </span>
                      <span>{isEnglishPrimary ? "Phonetic first" : "देवनागरी first"}</span>
                    </button>
                  </div>
                  <LayoutGroup id="featured-script-morph">
                    <div className="flex flex-col gap-3.5 sm:gap-4">
                      {(isEnglishPrimary
                        ? (["eng", "dev"] as const)
                        : (["dev", "eng"] as const)
                      ).map((scriptKey) =>
                        scriptKey === "eng" ? (
                          <motion.div
                            key="eng"
                            layout
                            transition={{ type: "spring", stiffness: 360, damping: 32 }}
                            className={
                              isEnglishPrimary
                                ? "text-[1.0625rem] sm:text-2xl font-bold text-gray-900 dark:text-white leading-relaxed space-y-1.5 break-words [overflow-wrap:anywhere]"
                                : "text-base sm:text-lg text-gray-700 dark:text-gray-300 leading-relaxed italic space-y-1 break-words [overflow-wrap:anywhere]"
                            }
                          >
                            {featuredSample.englishLines.map((line, i) => (
                              <p key={`eng-${i}`}>{line}</p>
                            ))}
                          </motion.div>
                        ) : (
                          <motion.div
                            key="dev"
                            layout
                            lang="hi"
                            transition={{ type: "spring", stiffness: 360, damping: 32 }}
                            className={
                              isEnglishPrimary
                                ? "text-[0.95rem] sm:text-xl text-gray-700 dark:text-gray-300 leading-loose space-y-1 break-words [overflow-wrap:anywhere]"
                                : "text-xl sm:text-[1.75rem] font-bold text-gray-900 dark:text-white leading-loose space-y-1.5 break-words [overflow-wrap:anywhere]"
                            }
                          >
                            {featuredSample.devanagariLines.map((line, i) => (
                              <p key={`dev-${i}`}>{line}</p>
                            ))}
                          </motion.div>
                        )
                      )}
                    </div>
                  </LayoutGroup>
                </div>
              </div>

              {/* Open Companion Column (Hairline Rule Only, One Highlighted Listen CTA) */}
              <div className="lg:col-span-5 flex flex-col justify-start lg:justify-center gap-6 lg:gap-8 pt-6 border-t lg:pt-2 lg:border-t-0 lg:border-l lg:pl-12 border-m3-primary/15 dark:border-m3-surface-high-dark self-stretch">
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-[0.1em] text-gray-600 dark:text-gray-400">
                    Attribution
                  </p>
                  <div className="flex flex-col sm:flex-row sm:flex-wrap items-start sm:items-center gap-x-2 gap-y-1.5 text-[0.95rem] sm:text-base leading-snug">
                    {featuredSampleComposer && (
                      onQuickSearch ? (
                        <button
                          type="button"
                          onClick={() => onQuickSearch(featuredSampleComposer)}
                          className={`text-left font-semibold text-gray-900 dark:text-gray-100 hover:text-m3-primary dark:hover:text-m3-primary-dark underline decoration-m3-primary/35 dark:decoration-m3-primary-dark/35 hover:decoration-m3-primary dark:hover:decoration-m3-primary-dark underline-offset-4 cursor-pointer rounded ${FOCUS_RING}`}
                        >
                          {featuredSampleComposer}
                        </button>
                      ) : (
                        <span className="font-semibold text-gray-900 dark:text-gray-100">{featuredSampleComposer}</span>
                      )
                    )}
                    {featuredSampleComposer && featuredSampleBook && (
                      <span aria-hidden="true" className="hidden sm:inline text-gray-500 dark:text-gray-400">
                        ·
                      </span>
                    )}
                    {featuredSampleBook && (
                      featuredSampleBookSlug ? (
                        <Link
                          href={`/book/${featuredSampleBookSlug}`}
                          className={`group/booklink inline-flex items-center gap-1.5 font-medium text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark rounded ${FOCUS_RING}`}
                        >
                          <span className="material-symbols-rounded text-base text-m3-tertiary dark:text-m3-tertiary-dark shrink-0" aria-hidden="true">
                            menu_book
                          </span>
                          <span className="underline decoration-m3-primary/30 dark:decoration-m3-primary-dark/30 group-hover/booklink:decoration-m3-primary dark:group-hover/booklink:decoration-m3-primary-dark underline-offset-4">
                            {featuredSampleBook}
                          </span>
                        </Link>
                      ) : (
                        <span className="text-gray-700 dark:text-gray-300 font-medium">{featuredSampleBook}</span>
                      )
                    )}
                    {!featuredSampleComposer && !featuredSampleBook && (
                      <span className="text-gray-700 dark:text-gray-300 font-medium">Traditional composition</span>
                    )}
                  </div>
                </div>

                {featuredSampleNotes && (
                  <div className="space-y-1.5 pt-5 border-t border-m3-primary/15 dark:border-m3-surface-high-dark">
                    <p className="text-xs font-bold uppercase tracking-[0.1em] text-gray-600 dark:text-gray-400">
                      Notes on this bandish
                    </p>
                    <p className="text-sm sm:text-[0.95rem] text-gray-800 dark:text-gray-200 leading-relaxed whitespace-pre-line text-pretty">
                      {featuredSampleNotes}
                    </p>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-start gap-3">
                  {featuredRenditionCount > 0 ? (
                    <Link
                      href={`/bandish/${featuredSample.id}#renditions`}
                      aria-label={`Listen to ${featuredRenditionCount} recorded ${
                        featuredRenditionCount === 1 ? "rendition" : "renditions"
                      }${
                        featuredArtists.length > 0
                          ? ` featuring ${featuredArtists.slice(0, 4).join(", ")}`
                          : ""
                      }`}
                      className={`group/listen w-full sm:w-auto max-w-full inline-flex items-center justify-start gap-3.5 min-h-[54px] px-5 py-2.5 rounded-full bg-m3-surface/90 dark:bg-m3-secondary-dark/18 text-m3-secondary dark:text-m3-secondary-dark hover:bg-m3-secondary hover:text-white dark:hover:bg-m3-secondary-dark dark:hover:text-gray-900 ${SPRING_TRANSITION} [@media(hover:hover)]:hover:-translate-y-0.5 active:scale-95 ${FOCUS_RING}`}
                    >
                      <span
                        className="material-symbols-rounded text-2xl shrink-0"
                        aria-hidden="true"
                      >
                        headphones
                      </span>
                      <span className="flex-1 min-w-0 flex flex-col text-left">
                        <span className="text-sm font-bold leading-tight tabular-nums">
                          Listen to {featuredRenditionCount}{" "}
                          {featuredRenditionCount === 1 ? "rendition" : "renditions"}
                        </span>
                        <span className="text-xs font-medium opacity-85 leading-snug mt-0.5 truncate">
                          {listenButtonDetail}
                        </span>
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-sm font-bold shrink-0 pl-1 transition-transform duration-200 group-hover/listen:translate-x-0.5"
                      >
                        →
                      </span>
                    </Link>
                  ) : (
                    <Link
                      href={`/bandish/${featuredSample.id}#renditions`}
                      className={`inline-flex items-center gap-2 min-h-[44px] text-sm font-semibold text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors rounded-full ${FOCUS_RING}`}
                    >
                      <span>No recordings linked yet</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  )}

                  <Link
                    href={`/bandish/${featuredSample.id}`}
                    className={`group/sample inline-flex items-center justify-center sm:justify-start gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-m3-primary/14 hover:bg-m3-primary dark:bg-m3-primary-dark/18 dark:hover:bg-m3-primary-dark text-m3-primary hover:text-white dark:text-m3-primary-dark dark:hover:text-gray-950 text-sm font-bold ${SPRING_TRANSITION} [@media(hover:hover)]:hover:-translate-y-0.5 active:scale-95 ${FOCUS_RING}`}
                  >
                    <span>Open full bandish</span>
                    <span
                      aria-hidden="true"
                      className="transition-transform duration-200 group-hover/sample:translate-x-1"
                    >
                      →
                    </span>
                  </Link>
                </div>
              </div>
            </div>
          ) : !isArchiveLoading && !raagsLoading ? (
            <div className="max-w-xl space-y-4">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white tracking-tight">
                Explore the archive
              </h2>
              <p className="text-sm sm:text-base text-gray-600 dark:text-gray-300 leading-relaxed">
                Browse compositions by raag, taal, composer, or source book to read Devanagari lyrics and listen to reference recordings.
              </p>
              <button
                type="button"
                onClick={onStartBrowsing}
                className={`inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 text-sm font-bold active:scale-95 transition-transform cursor-pointer ${FOCUS_RING}`}
              >
                Open Archive
              </button>
            </div>
          ) : (
            <div
              aria-busy="true"
              aria-live="polite"
              className="animate-pulse grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 py-2"
            >
              <span className="sr-only">Loading featured bandish excerpt...</span>
              <div className="lg:col-span-7 space-y-5">
                <div className="space-y-2.5">
                  <div className="h-9 w-3/4 rounded-full bg-m3-primary/14 dark:bg-m3-surface-high-dark" />
                  <div className="h-4 w-1/2 rounded-full bg-m3-primary/10 dark:bg-m3-surface-high-dark/70" />
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="h-5 w-24 rounded-full bg-m3-primary/12 dark:bg-m3-surface-high-dark" />
                  <div className="h-5 w-20 rounded-full bg-m3-primary/10 dark:bg-m3-surface-high-dark/70" />
                  <div className="h-5 w-28 rounded-full bg-m3-primary/10 dark:bg-m3-surface-high-dark/60" />
                </div>
                <div className="space-y-3 pt-4">
                  <div className="h-7 w-5/6 rounded-full bg-m3-primary/12 dark:bg-m3-surface-high-dark" />
                  <div className="h-7 w-3/4 rounded-full bg-m3-primary/10 dark:bg-m3-surface-high-dark/80" />
                  <div className="h-6 w-4/5 rounded-full bg-m3-primary/10 dark:bg-m3-surface-high-dark/60" />
                  <div className="h-6 w-2/3 rounded-full bg-m3-primary/8 dark:bg-m3-surface-high-dark/50" />
                </div>
              </div>
              <div className="lg:col-span-5 space-y-6 pt-2 lg:pl-12 lg:border-l border-m3-primary/15 dark:border-m3-surface-high-dark flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="h-3.5 w-20 rounded-full bg-m3-primary/10 dark:bg-m3-surface-high-dark/60" />
                  <div className="h-5 w-48 rounded-full bg-m3-primary/12 dark:bg-m3-surface-high-dark" />
                </div>
                <div className="space-y-3 max-w-sm">
                  <div className="h-14 w-full rounded-full bg-m3-primary/12 dark:bg-m3-surface-high-dark" />
                  <div className="h-6 w-36 rounded-full bg-m3-primary/10 dark:bg-m3-surface-high-dark/60" />
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* =====================================================================
          SECTION 3 — OPEN EDITORIAL DIRECTORY & POPULAR RAAGS CLOSE
          Hairline-divided architectural columns (zero card containers)
         ===================================================================== */}
      <div className="w-full max-w-6xl mx-auto page-safe-x pt-10 sm:pt-16 lg:pt-20 pb-10 sm:pb-16 text-left">
        {/* Three Open Hairline-Divided Pillars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {/* Pillar 1: Samay-Matched Time-of-Day Raag */}
          <div className="sm:col-span-2 lg:col-span-1 pb-5 sm:pb-10 lg:pb-0 lg:pr-10">
            {!featuredRaag && (!isMounted || !activeTimeState || raagsLoading || isArchiveLoading) ? (
              <div aria-busy="true" aria-live="polite" className="animate-pulse space-y-2.5 py-1">
                <span className="sr-only">Loading time-of-day raag...</span>
                <div className="h-6 w-40 bg-m3-surface-high/70 dark:bg-m3-surface-high-dark rounded-full" />
                <div className="h-4 w-52 bg-m3-surface-high/50 dark:bg-m3-surface-high-dark/70 rounded-full" />
              </div>
            ) : raagsError ? (
              <div role="alert" className="space-y-2.5">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white leading-snug">
                  {activeTimeState?.label || "Time-of-day raag"} unavailable
                </h2>
                <button
                  type="button"
                  onClick={handleRetryRaags}
                  className={`inline-flex items-center min-h-[44px] px-4 py-2 rounded-full bg-m3-error/10 dark:bg-m3-error-dark/15 text-xs font-bold text-m3-error dark:text-m3-error-dark hover:bg-m3-error hover:text-white dark:hover:bg-m3-error-dark dark:hover:text-gray-900 active:scale-95 transition-all cursor-pointer ${FOCUS_RING}`}
                >
                  Try again
                </button>
              </div>
            ) : featuredRaag && activeTimeState ? (
              <Link
                href={
                  featuredRaag.slug
                    ? `/raag/${featuredRaag.slug}`
                    : `/raag/${slugifyRaagFallback(featuredRaag.name)}`
                }
                className={`group block min-h-[44px] py-1 rounded-xl ${FOCUS_RING}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white group-hover:text-m3-secondary dark:group-hover:text-m3-secondary-dark transition-colors tracking-tight">
                    Raag {featuredRaag.name}
                  </h2>
                  <span
                    aria-hidden="true"
                    className="text-lg font-bold text-gray-500 dark:text-gray-400 group-hover:text-m3-secondary dark:group-hover:text-m3-secondary-dark transition-transform duration-200 group-hover:translate-x-1 shrink-0"
                  >
                    →
                  </span>
                </div>
                <p className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400 font-medium mt-2 leading-relaxed tabular-nums">
                  <span
                    className="material-symbols-rounded text-base text-m3-secondary dark:text-m3-secondary-dark shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    {activeTimeState.icon}
                  </span>
                  <span>
                    {[
                      activeTimeState.label,
                      featuredRaag.thaat && `${featuredRaag.thaat}\u00A0thaat`,
                      featuredRaag.bandishCount != null &&
                        `${featuredRaag.bandishCount}\u00A0bandish${
                          featuredRaag.bandishCount !== 1 ? "es" : ""
                        }`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </p>
              </Link>
            ) : (
              <Link
                href="/raags"
                className={`group block min-h-[44px] py-1 rounded-xl ${FOCUS_RING}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white group-hover:text-m3-secondary dark:group-hover:text-m3-secondary-dark transition-colors tracking-tight">
                    Raag Directory
                  </h2>
                  <span
                    aria-hidden="true"
                    className="text-lg font-bold text-gray-500 dark:text-gray-400 group-hover:text-m3-secondary dark:group-hover:text-m3-secondary-dark transition-transform duration-200 group-hover:translate-x-1 shrink-0"
                  >
                    →
                  </span>
                </div>
                <p className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400 mt-2 leading-relaxed">
                  <WikiIcon
                    name="tanpura"
                    className="text-base text-m3-secondary dark:text-m3-secondary-dark shrink-0 mt-0.5"
                  />
                  <span>Explore by scale &amp; thaat</span>
                </p>
              </Link>
            )}
          </div>

          {/* Pillar 2: Canonical Source Books */}
          <div className="py-5 border-t sm:pt-10 sm:pb-0 sm:pr-8 lg:pt-0 lg:border-t-0 lg:border-l lg:px-10 border-m3-surface-high dark:border-m3-surface-high-dark">
            <Link
              href="/books"
              className={`group block min-h-[44px] py-1 rounded-xl ${FOCUS_RING}`}
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors tracking-tight">
                  Source Books
                </h2>
                <span
                  aria-hidden="true"
                  className="text-lg font-bold text-gray-500 dark:text-gray-400 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-transform duration-200 group-hover:translate-x-1 shrink-0"
                >
                  →
                </span>
              </div>
              <p className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400 mt-2 leading-relaxed tabular-nums">
                <span
                  className="material-symbols-rounded text-base text-m3-primary dark:text-m3-primary-dark shrink-0 mt-0.5"
                  aria-hidden="true"
                >
                  auto_stories
                </span>
                <span>
                  {bookCount > 0
                    ? `${bookCount} classical reference books`
                    : "Classical reference books"}
                </span>
              </p>
            </Link>
          </div>

          {/* Pillar 3: Open Wiki Contribution */}
          <div className="pt-5 pb-2 border-t sm:pt-10 sm:pb-0 sm:pl-8 sm:border-l lg:pt-0 lg:border-t-0 lg:pl-10 border-m3-surface-high dark:border-m3-surface-high-dark">
            {onOpenSubmit ? (
              <button
                type="button"
                onClick={onOpenSubmit}
                className={`group w-full text-left min-h-[44px] py-1 cursor-pointer rounded-xl ${FOCUS_RING}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white group-hover:text-m3-tertiary dark:group-hover:text-m3-tertiary-dark transition-colors tracking-tight">
                    Contribute
                  </h2>
                  <span
                    aria-hidden="true"
                    className="text-lg font-bold text-gray-500 dark:text-gray-400 group-hover:text-m3-tertiary dark:group-hover:text-m3-tertiary-dark transition-transform duration-200 group-hover:translate-x-1 shrink-0"
                  >
                    →
                  </span>
                </div>
                <p className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400 mt-2 leading-relaxed">
                  <span
                    className="material-symbols-rounded text-base text-m3-tertiary dark:text-m3-tertiary-dark shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    edit_note
                  </span>
                  <span>Submit a bandish for review</span>
                </p>
              </button>
            ) : (
              <Link
                href="/login"
                className={`group block min-h-[44px] py-1 rounded-xl ${FOCUS_RING}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white group-hover:text-m3-tertiary dark:group-hover:text-m3-tertiary-dark transition-colors tracking-tight">
                    Contribute
                  </h2>
                  <span
                    aria-hidden="true"
                    className="text-lg font-bold text-gray-500 dark:text-gray-400 group-hover:text-m3-tertiary dark:group-hover:text-m3-tertiary-dark transition-transform duration-200 group-hover:translate-x-1 shrink-0"
                  >
                    →
                  </span>
                </div>
                <p className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400 mt-2 leading-relaxed">
                  <span
                    className="material-symbols-rounded text-base text-m3-tertiary dark:text-m3-tertiary-dark shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    edit_note
                  </span>
                  <span>Sign in to submit bandishes</span>
                </p>
              </Link>
            )}
          </div>
        </div>

        {/* Distilled Popular Raags Index (Unboxed Editorial Close) */}
        <section
          aria-labelledby="popular-raags-heading"
          className="w-full mt-8 sm:mt-16 pt-8 sm:pt-12 border-t border-m3-surface-high dark:border-m3-surface-high-dark text-left"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-5">
            <h2
              id="popular-raags-heading"
              className="text-xs sm:text-sm font-bold uppercase tracking-[0.1em] text-gray-600 dark:text-gray-400 whitespace-nowrap"
            >
              Explore Popular Raags
            </h2>
            <Link
              href="/raags"
              className={`touch-hit-expand group/raags inline-flex items-center gap-1 py-1 text-xs sm:text-sm font-bold text-m3-primary dark:text-m3-primary-dark transition-colors whitespace-nowrap rounded-full ${FOCUS_RING}`}
            >
              <span className="[@media(hover:hover)]:group-hover/raags:underline underline-offset-4">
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
          {archiveError ? (
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Popular raags will appear once the archive loads.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {popularRaags.map((raag) => (
                <Link
                  key={raag.slug}
                  href={`/raag/${raag.slug}`}
                  className={`touch-hit-expand group/raag inline-flex items-center gap-2 min-h-[40px] sm:min-h-[44px] px-4 sm:px-5 py-2 rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/14 hover:bg-m3-primary dark:hover:bg-m3-primary-dark text-[13px] sm:text-base font-bold text-m3-primary dark:text-m3-primary-dark hover:text-white dark:hover:text-gray-950 ${SPRING_TRANSITION} [@media(hover:hover)]:hover:-translate-y-0.5 active:scale-95 ${FOCUS_RING}`}
                >
                  <span>Raag {raag.name}</span>
                  {typeof raag.count === "number" && (
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white/75 dark:bg-m3-surface-dark/60 text-m3-primary dark:text-m3-primary-dark group-hover/raag:bg-white/20 dark:group-hover/raag:bg-gray-950/20 group-hover/raag:text-white dark:group-hover/raag:text-gray-950 tabular-nums transition-colors">
                      {raag.count}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
