"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Fuse from "fuse.js";
import { useLenis } from "lenis/react";
import { SegmentedControl } from "@/components/SegmentedControl";
import { usePreferences } from "@/components/PreferencesProvider";
import RaagTermsGuideButton from "@/components/RaagTermsGuideButton";
import RaagAlphaScrubber from "./RaagAlphaScrubber";
import {
  PRAHAR_BUCKETS,
  RITU_BUCKETS,
  SAMAY_BUCKETS,
  type SamayBucket,
  classifySamayBucket,
  classifySamayTags,
  formatConciseSamay,
  formatVadiSamvadiCompact,
  getCurrentSamayBucket,
  getSamayIcon,
  isRituBucket,
  normalizePhoneticSearch,
} from "@/utils/raagHelpers";

export interface DirectoryRaagItem {
  id: string;
  name: string;
  slug: string;
  thaat?: string | null;
  samay?: string | null;
  vadi?: string | null;
  samvadi?: string | null;
  angNames: string[];
  bandishCount: number;
}

type SortMode = "name" | "count" | "samay";
type SamayFilter = "All" | SamayBucket;

interface EnrichedRaagItem extends DirectoryRaagItem {
  samayBucket: SamayBucket;
  samayTags: SamayBucket[];
  conciseSamay: string;
  vadiSamvadiText: string | null;
  phoneticSearchText: string;
}

const emptySubscribe = () => () => {};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

const BUTTON_MOTION =
  "transition-[transform,background-color,border-color,color] duration-200 ease-out [@media(hover:hover)]:hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none";

const SAMAY_ORDER: Record<SamayBucket, number> = {
  Morning: 0,
  Afternoon: 1,
  Evening: 2,
  Night: 3,
  Spring: 4,
  Summer: 5,
  Monsoon: 6,
  Autumn: 7,
  "Pre-Winter": 8,
  Winter: 9,
  Seasonal: 10,
};

interface RaagsDirectoryClientProps {
  raags: DirectoryRaagItem[];
}

export default function RaagsDirectoryClient({ raags }: RaagsDirectoryClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const stickyHeaderRef = useRef<HTMLDivElement | null>(null);
  const samayStripRef = useRef<HTMLDivElement | null>(null);
  const { enableGlur } = usePreferences();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [stickyHeight, setStickyHeight] = useState(148);
  const [stripFade, setStripFade] = useState({ left: false, right: false });

  // Measure live sticky header height so A–Z jumps and scroll-margin-top never clip under the header
  useEffect(() => {
    const el = stickyHeaderRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0) setStickyHeight((prev) => (prev === h ? prev : h));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const syncStripFade = useCallback(() => {
    const el = samayStripRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setStripFade((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right }
    );
  }, []);

  useEffect(() => {
    syncStripFade();
    window.addEventListener("resize", syncStripFade, { passive: true });
    return () => window.removeEventListener("resize", syncStripFade);
  }, [syncStripFade, mobileFiltersOpen]);

  const syncScrollState = useCallback(() => {
    const next = typeof window !== "undefined" && window.scrollY > 8;
    setIsScrolled((prev) => (prev === next ? prev : next));
  }, []);

  useLenis(() => {
    syncScrollState();
  });

  useEffect(() => {
    const raf = requestAnimationFrame(syncScrollState);
    window.addEventListener("scroll", syncScrollState, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", syncScrollState);
    };
  }, [syncScrollState]);

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const currentSamay = useMemo(
    () => (isClient ? getCurrentSamayBucket(new Date()) : null),
    [isClient]
  );

  // Hydrate filters from URL params so Back navigation & shared links preserve state
  const [query, setQuery] = useState<string>(() => searchParams.get("q") || "");
  const [activeThaat, setActiveThaat] = useState<string>(
    () => searchParams.get("thaat") || "All"
  );
  const [activeSamay, setActiveSamay] = useState<SamayFilter>(() => {
    const raw = searchParams.get("samay");
    if (raw && (SAMAY_BUCKETS as readonly string[]).includes(raw)) {
      return raw as SamayBucket;
    }
    return "All";
  });
  const [sortBy, setSortBy] = useState<SortMode>(() => {
    const raw = searchParams.get("sort");
    if (raw === "count" || raw === "samay") return raw;
    return "name";
  });
  const [withBandishesOnly, setWithBandishesOnly] = useState<boolean>(
    () => searchParams.get("repertoire") === "1"
  );

  // Sync URL query params without pushing extra history entries
  const syncUrl = useCallback(
    (next: {
      q: string;
      thaat: string;
      samay: SamayFilter;
      sort: SortMode;
      withBandishes: boolean;
    }) => {
      const params = new URLSearchParams();
      if (next.q.trim()) params.set("q", next.q.trim());
      if (next.thaat !== "All") params.set("thaat", next.thaat);
      if (next.samay !== "All") params.set("samay", next.samay);
      if (next.sort !== "name") params.set("sort", next.sort);
      if (next.withBandishes) params.set("repertoire", "1");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router]
  );

  const updateQuery = useCallback(
    (val: string) => {
      setQuery(val);
      syncUrl({
        q: val,
        thaat: activeThaat,
        samay: activeSamay,
        sort: sortBy,
        withBandishes: withBandishesOnly,
      });
    },
    [activeSamay, activeThaat, sortBy, syncUrl, withBandishesOnly]
  );

  const updateThaat = useCallback(
    (val: string) => {
      setActiveThaat(val);
      syncUrl({
        q: query,
        thaat: val,
        samay: activeSamay,
        sort: sortBy,
        withBandishes: withBandishesOnly,
      });
    },
    [activeSamay, query, sortBy, syncUrl, withBandishesOnly]
  );

  const updateSamay = useCallback(
    (val: SamayFilter) => {
      setActiveSamay(val);
      syncUrl({
        q: query,
        thaat: activeThaat,
        samay: val,
        sort: sortBy,
        withBandishes: withBandishesOnly,
      });
    },
    [activeThaat, query, sortBy, syncUrl, withBandishesOnly]
  );

  const updateSort = useCallback(
    (val: SortMode) => {
      setSortBy(val);
      syncUrl({
        q: query,
        thaat: activeThaat,
        samay: activeSamay,
        sort: val,
        withBandishes: withBandishesOnly,
      });
    },
    [activeSamay, activeThaat, query, syncUrl, withBandishesOnly]
  );

  const updateWithBandishes = useCallback(
    (val: boolean) => {
      setWithBandishesOnly(val);
      syncUrl({
        q: query,
        thaat: activeThaat,
        samay: activeSamay,
        sort: sortBy,
        withBandishes: val,
      });
    },
    [activeSamay, activeThaat, query, sortBy, syncUrl]
  );

  const resetAllFilters = useCallback(() => {
    setQuery("");
    setActiveThaat("All");
    setActiveSamay("All");
    setWithBandishesOnly(false);
    syncUrl({
      q: "",
      thaat: "All",
      samay: "All",
      sort: sortBy,
      withBandishes: false,
    });
  }, [sortBy, syncUrl]);

  // Keyboard shortcuts: Ctrl+K / Cmd+K or `/` focuses search, `Esc` clears or blurs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "/" && !isEditing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape" && document.activeElement === searchInputRef.current) {
        if (query) {
          e.preventDefault();
          updateQuery("");
        } else {
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [query, updateQuery]);

  // Pre-compute normalized display & phonetic fields once per raags payload
  const enrichedRaags = useMemo<EnrichedRaagItem[]>(
    () =>
      raags.map((r) => ({
        ...r,
        samayBucket: classifySamayBucket(r.samay),
        samayTags: classifySamayTags(r.samay),
        conciseSamay: formatConciseSamay(r.samay),
        vadiSamvadiText: formatVadiSamvadiCompact(r.vadi, r.samvadi),
        phoneticSearchText: normalizePhoneticSearch(
          [r.name, r.thaat, r.samay, r.vadi, r.samvadi, ...r.angNames]
            .filter(Boolean)
            .join(" ")
        ),
      })),
    [raags]
  );

  // Relevant Ritus present in the catalog (Spring, Summer, Monsoon, Autumn, Pre-Winter, Winter)
  const availableRitus = useMemo(
    () =>
      RITU_BUCKETS.filter((ritu) =>
        enrichedRaags.some((r) => r.samayTags.includes(ritu))
      ),
    [enrichedRaags]
  );

  // Fuse.js fuzzy + phonetic search index
  const fuse = useMemo(
    () =>
      new Fuse(enrichedRaags, {
        threshold: 0.32,
        ignoreLocation: true,
        keys: [
          { name: "name", weight: 3 },
          { name: "phoneticSearchText", weight: 2 },
          { name: "angNames", weight: 2 },
          { name: "thaat", weight: 1.5 },
          { name: "samay", weight: 1 },
          { name: "vadi", weight: 0.8 },
          { name: "samvadi", weight: 0.8 },
        ],
      }),
    [enrichedRaags]
  );

  // Per-Thaat & Repertoire counts for recognition without guessing
  const thaatOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of enrichedRaags) {
      const t = r.thaat?.trim();
      if (t && t.toLowerCase() !== "unknown" && t.toLowerCase() !== "n/a") {
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [enrichedRaags]);

  const populatedCount = useMemo(
    () => enrichedRaags.filter((r) => r.bandishCount > 0).length,
    [enrichedRaags]
  );

  const searchMatches = useMemo(() => {
    const rawQ = query.trim();
    if (!rawQ) return enrichedRaags;
    const normQ = normalizePhoneticSearch(rawQ);
    const directHits = fuse.search(rawQ).map((res) => res.item);
    if (normQ && normQ !== rawQ.toLowerCase()) {
      const phoneticHits = fuse.search(normQ).map((res) => res.item);
      const seen = new Set(directHits.map((r) => r.id));
      for (const hit of phoneticHits) {
        if (!seen.has(hit.id)) {
          seen.add(hit.id);
          directHits.push(hit);
        }
      }
    }
    return directHits;
  }, [enrichedRaags, fuse, query]);

  const applyFacetFilters = useCallback(
    (
      pool: EnrichedRaagItem[],
      opts: { thaat: string; samay: SamayFilter; withBandishes: boolean }
    ) =>
      pool.filter((r) => {
        if (
          opts.thaat !== "All" &&
          (r.thaat || "").trim().toLowerCase() !== opts.thaat.toLowerCase()
        ) {
          return false;
        }
        if (opts.samay !== "All" && !r.samayTags.includes(opts.samay)) {
          return false;
        }
        if (opts.withBandishes && r.bandishCount === 0) {
          return false;
        }
        return true;
      }),
    []
  );

  const filteredRaags = useMemo(() => {
    const list = applyFacetFilters(searchMatches, {
      thaat: activeThaat,
      samay: activeSamay,
      withBandishes: withBandishesOnly,
    });

    if (sortBy === "count") {
      return [...list].sort(
        (a, b) => b.bandishCount - a.bandishCount || a.name.localeCompare(b.name)
      );
    }
    if (sortBy === "samay") {
      return [...list].sort(
        (a, b) =>
          SAMAY_ORDER[a.samayBucket] - SAMAY_ORDER[b.samayBucket] ||
          b.bandishCount - a.bandishCount ||
          a.name.localeCompare(b.name)
      );
    }
    // Preserve Fuse relevance ordering when searching, otherwise A–Z
    if (query.trim()) return list;
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [
    applyFacetFilters,
    searchMatches,
    activeThaat,
    activeSamay,
    withBandishesOnly,
    sortBy,
    query,
  ]);

  // Cross-filter conflict diagnosis for helpful empty-state recovery
  const recoveryOptions = useMemo(() => {
    if (filteredRaags.length > 0) return null;
    const withoutThaat =
      activeThaat !== "All"
        ? applyFacetFilters(searchMatches, {
            thaat: "All",
            samay: activeSamay,
            withBandishes: withBandishesOnly,
          }).length
        : 0;
    const withoutSamay =
      activeSamay !== "All"
        ? applyFacetFilters(searchMatches, {
            thaat: activeThaat,
            samay: "All",
            withBandishes: withBandishesOnly,
          }).length
        : 0;
    const includingStubs = withBandishesOnly
      ? applyFacetFilters(searchMatches, {
          thaat: activeThaat,
          samay: activeSamay,
          withBandishes: false,
        }).length
      : 0;
    return { withoutThaat, withoutSamay, includingStubs };
  }, [
    filteredRaags.length,
    activeThaat,
    activeSamay,
    withBandishesOnly,
    applyFacetFilters,
    searchMatches,
  ]);

  // Group into A–Z or Samay sections for scannability & jump navigation
  const showLetterGrouping = sortBy === "name" && !query.trim() && filteredRaags.length > 12;
  const showSamayGrouping = sortBy === "samay" && filteredRaags.length > 0;

  const groupedSections = useMemo(() => {
    if (showLetterGrouping) {
      const map = new Map<string, EnrichedRaagItem[]>();
      for (const r of filteredRaags) {
        const ch = (r.name[0] || "#").toUpperCase();
        const key = /[A-Z]/.test(ch) ? ch : "#";
        const arr = map.get(key) || [];
        arr.push(r);
        map.set(key, arr);
      }
      return Array.from(map.entries()).map(([key, items]) => ({
        id: `raag-letter-${key}`,
        key,
        label: key,
        items,
      }));
    }

    if (showSamayGrouping) {
      const map = new Map<SamayBucket, EnrichedRaagItem[]>();
      for (const b of SAMAY_BUCKETS) map.set(b, []);
      for (const r of filteredRaags) {
        map.get(r.samayBucket)?.push(r);
      }
      return SAMAY_BUCKETS.map((bucket) => ({
        id: `raag-samay-${bucket.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        key: bucket,
        label:
          bucket === "Seasonal"
            ? "Seasonal & Anytime"
            : isRituBucket(bucket)
              ? `${bucket} Ritu`
              : `${bucket} Samay`,
        items: map.get(bucket) || [],
      })).filter((s) => s.items.length > 0);
    }

    return [{ id: "raag-results", key: "all", label: "", items: filteredRaags }];
  }, [showLetterGrouping, showSamayGrouping, filteredRaags]);

  const activeFacetCount =
    (activeThaat !== "All" ? 1 : 0) +
    (activeSamay !== "All" ? 1 : 0) +
    (withBandishesOnly ? 1 : 0) +
    (sortBy !== "name" ? 1 : 0);

  const hasActiveFilters =
    Boolean(query.trim()) ||
    activeThaat !== "All" ||
    activeSamay !== "All" ||
    withBandishesOnly;

  const stripMaskImage =
    stripFade.left && stripFade.right
      ? "linear-gradient(to right, transparent, black 20px, black calc(100% - 20px), transparent)"
      : stripFade.right
        ? "linear-gradient(to right, black calc(100% - 24px), transparent)"
        : stripFade.left
          ? "linear-gradient(to right, transparent, black 24px)"
          : undefined;

  const renderCard = (raag: EnrichedRaagItem) => {
    const isStub = raag.bandishCount === 0;
    const samayIcon = getSamayIcon(raag.samayBucket);
    const raagHref = `/raag/${raag.slug}`;

    return (
      <article
        key={raag.slug}
        onClick={() => router.push(raagHref)}
        className={`dir-card-hover group relative cursor-pointer bg-white dark:bg-m3-surface-container-dark p-4 sm:p-6 rounded-[1.5rem] border border-m3-surface-high/80 dark:border-m3-surface-high-dark [@media(hover:hover)]:hover:border-m3-primary/50 dark:[@media(hover:hover)]:hover:border-m3-primary-dark/50 flex flex-col justify-between gap-3.5 sm:gap-4 ${
          isStub ? "opacity-85 [@media(hover:hover)]:hover:opacity-100" : ""
        }`}
      >
        <div>
          {/* Top Row: Bold Title + Quiet Bandish Count Metric (mirrors BandishCard) */}
          <div className="flex items-start justify-between gap-2.5 sm:gap-3 mb-3">
            <h3 className="text-lg sm:text-2xl font-bold text-gray-900 dark:text-white leading-tight min-w-0 break-words [overflow-wrap:anywhere]">
              <Link
                href={raagHref}
                onClick={(e) => e.stopPropagation()}
                className={`[@media(hover:hover)]:hover:text-m3-primary dark:[@media(hover:hover)]:hover:text-m3-primary-dark transition-colors rounded-lg ${FOCUS_RING}`}
              >
                {raag.name}
              </Link>
            </h3>
            {raag.bandishCount > 0 ? (
              <span
                title={`${raag.bandishCount} documented ${raag.bandishCount === 1 ? "bandish" : "bandishes"}`}
                className="inline-flex items-center gap-1 text-gray-600 dark:text-gray-400 shrink-0 pt-0.5 sm:pt-1 tabular-nums"
              >
                <span className="material-symbols-rounded text-[1.1rem]" aria-hidden="true">
                  library_music
                </span>
                <span className="text-xs font-semibold leading-none">{raag.bandishCount}</span>
              </span>
            ) : (
              <span className="shrink-0 whitespace-nowrap text-xs font-medium text-gray-500 dark:text-gray-400 pt-0.5 sm:pt-1">
                Reference
              </span>
            )}
          </div>

          {/* Borderless Tinted M3 Metadata Pills (mirrors BandishCard palette & click-to-filter) */}
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            {raag.thaat && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  updateThaat(activeThaat === raag.thaat ? "All" : raag.thaat!);
                }}
                className={`dir-touch-pill inline-flex items-center bg-m3-secondary/10 dark:bg-m3-secondary-dark/10 [@media(hover:hover)]:hover:bg-m3-secondary/20 dark:[@media(hover:hover)]:hover:bg-m3-secondary-dark/20 text-m3-secondary dark:text-m3-secondary-dark px-3 py-1.5 rounded-2xl text-xs sm:text-sm font-bold tracking-wide transition duration-200 text-left [@media(hover:hover)]:hover:scale-105 active:scale-95 cursor-pointer ${FOCUS_RING}`}
              >
                {raag.thaat}
              </button>
            )}
            <button
              type="button"
              title={raag.samay || undefined}
              onClick={(e) => {
                e.stopPropagation();
                updateSamay(activeSamay === raag.samayBucket ? "All" : raag.samayBucket);
              }}
              className={`dir-touch-pill inline-flex items-center gap-1 bg-m3-secondary/10 dark:bg-m3-secondary-dark/10 [@media(hover:hover)]:hover:bg-m3-secondary/20 dark:[@media(hover:hover)]:hover:bg-m3-secondary-dark/20 text-m3-secondary dark:text-m3-secondary-dark px-3 py-1.5 rounded-2xl text-xs sm:text-sm font-bold tracking-wide transition duration-200 text-left [@media(hover:hover)]:hover:scale-105 active:scale-95 max-w-full cursor-pointer ${FOCUS_RING}`}
            >
              <span className="material-symbols-rounded text-[15px] shrink-0" aria-hidden="true">
                {samayIcon}
              </span>
              <span className="truncate">{raag.conciseSamay}</span>
            </button>
            {raag.angNames.length > 0 && (
              <span className="inline-flex items-center bg-m3-primary/10 dark:bg-m3-primary-dark/12 text-m3-primary dark:text-m3-primary-dark px-3 py-1.5 rounded-2xl text-xs sm:text-sm font-bold tracking-wide whitespace-nowrap">
                {raag.angNames.length} {raag.angNames.length === 1 ? "Ang" : "Angs"}
              </span>
            )}
            {raag.vadiSamvadiText && (
              <span className="inline-flex items-center bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/10 text-m3-tertiary dark:text-m3-tertiary-dark px-3 py-1.5 rounded-2xl text-xs sm:text-sm font-bold tracking-wide max-w-full min-w-0">
                <span className="truncate">{raag.vadiSamvadiText}</span>
              </span>
            )}
          </div>
        </div>

        {/* Action Link: Always visible on mobile & touch tablets; hover-reveal on fine-pointer desktop */}
        <Link
          href={raagHref}
          onClick={(e) => e.stopPropagation()}
          className={`dir-cta-reveal group/link pt-1 inline-flex items-center text-m3-primary dark:text-m3-primary-dark text-sm font-bold transition-opacity duration-200 w-fit rounded-lg print:hidden ${FOCUS_RING}`}
        >
          <span className="[@media(hover:hover)]:group-hover/link:underline">Explore Raag</span>
          <span
            className="material-symbols-rounded text-[1.15rem] ml-1 transition-transform duration-200 [@media(hover:hover)]:group-hover/link:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover/link:translate-x-0"
            aria-hidden="true"
          >
            arrow_forward
          </span>
        </Link>
      </article>
    );
  };

  return (
    <div className="w-full">
      {/* --- STICKY SEARCH & FILTER HEADER WITH COMPRESSED 6-OCTAVE PROGRESSIVE GLUR --- */}
      <div ref={stickyHeaderRef} className="dir-sticky-header sticky top-0 z-40 mb-4 md:mb-6">
        {enableGlur ? (
          <div
            aria-hidden="true"
            className={`absolute inset-x-0 top-0 h-[calc(100%+2.5rem)] md:h-[calc(100%+2.75rem)] pointer-events-none z-0 transition-opacity duration-200 ease-out motion-reduce:transition-none ${
              isScrolled ? "opacity-100" : "opacity-0"
            }`}
          >
            <div className="absolute inset-0 bg-gradient-to-b from-m3-surface-container/68 from-62% via-m3-surface-container/24 via-82% to-transparent dark:from-m3-surface-dark/72 dark:from-62% dark:via-m3-surface-dark/26 dark:via-82% dark:to-transparent" />
            <div
              className="absolute inset-0"
              style={{
                backdropFilter: "blur(1.5px)",
                WebkitBackdropFilter: "blur(1.5px)",
                maskImage: "linear-gradient(to bottom, black 93%, transparent 100%)",
                WebkitMaskImage: "linear-gradient(to bottom, black 93%, transparent 100%)",
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                backdropFilter: "blur(3px)",
                WebkitBackdropFilter: "blur(3px)",
                maskImage: "linear-gradient(to bottom, black 87%, transparent 94%)",
                WebkitMaskImage: "linear-gradient(to bottom, black 87%, transparent 94%)",
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                backdropFilter: "blur(6px)",
                WebkitBackdropFilter: "blur(6px)",
                maskImage: "linear-gradient(to bottom, black 81%, transparent 89%)",
                WebkitMaskImage: "linear-gradient(to bottom, black 81%, transparent 89%)",
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                backdropFilter: "blur(12px)",
                WebkitBackdropFilter: "blur(12px)",
                maskImage: "linear-gradient(to bottom, black 75%, transparent 83%)",
                WebkitMaskImage: "linear-gradient(to bottom, black 75%, transparent 83%)",
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                backdropFilter: "blur(22px)",
                WebkitBackdropFilter: "blur(22px)",
                maskImage: "linear-gradient(to bottom, black 68%, transparent 77%)",
                WebkitMaskImage: "linear-gradient(to bottom, black 68%, transparent 77%)",
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                backdropFilter: "blur(36px)",
                WebkitBackdropFilter: "blur(36px)",
                maskImage: "linear-gradient(to bottom, black 60%, transparent 70%)",
                WebkitMaskImage: "linear-gradient(to bottom, black 60%, transparent 70%)",
              }}
            />
          </div>
        ) : (
          <div
            aria-hidden="true"
            className={`absolute inset-0 pointer-events-none z-0 bg-m3-surface-container dark:bg-m3-surface-dark border-b border-m3-surface-high/30 dark:border-m3-surface-high-dark/40 transition-opacity duration-200 ease-out motion-reduce:transition-none ${
              isScrolled ? "opacity-100" : "opacity-0"
            }`}
          />
        )}

        <div className="relative z-10 pt-2.5 pb-2 md:pt-4 md:pb-3 max-w-7xl mx-auto dir-safe-x">
          <div className="flex flex-col gap-2 md:gap-3">
            {/* Row 1: Back Button + Pill Search Input + Circular Raag Terms Guide Button */}
            <div className="flex flex-row items-center gap-2 md:gap-3 px-0.5 md:px-2">
              <Link
                href="/"
                aria-label="Return to Bandish Wiki home"
                title="Return to Welcome Overview"
                className={`group flex items-center justify-center w-[3rem] h-[3rem] md:w-[3.25rem] md:h-[3.25rem] p-0 bg-white dark:bg-m3-surface-container-dark [@media(hover:hover)]:hover:bg-m3-surface-high dark:[@media(hover:hover)]:hover:bg-m3-surface-high-dark text-gray-700 dark:text-gray-300 rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] [@media(hover:hover)]:hover:scale-[1.04] active:scale-95 border border-m3-surface-high dark:border-m3-surface-high-dark shrink-0 ${FOCUS_RING}`}
              >
                <span
                  className="material-symbols-rounded text-[1.3rem] transition-transform [@media(hover:hover)]:group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none"
                  aria-hidden="true"
                >
                  arrow_back
                </span>
              </Link>

              <div className="relative flex-1 min-w-0 group transition-all duration-300">
                <div className="absolute inset-y-0 left-0 flex items-center pl-4 md:pl-5 pointer-events-none z-10">
                  <span
                    className="material-symbols-rounded transition-colors duration-300 text-gray-500 dark:text-gray-400 group-focus-within:text-m3-primary dark:group-focus-within:text-m3-primary-dark text-xl"
                    aria-hidden="true"
                  >
                    search
                  </span>
                </div>
                <input
                  ref={searchInputRef}
                  type="search"
                  enterKeyHint="search"
                  value={query}
                  onChange={(e) => updateQuery(e.target.value)}
                  aria-label="Search raags by name, thaat, samay, vadi, or ang"
                  placeholder="Search raag, thaat, time, or ang..."
                  className={`w-full bg-white dark:bg-m3-surface-container-dark text-gray-900 dark:text-white text-base md:text-lg pl-[3rem] md:pl-[3.75rem] ${
                    query.trim().length > 0 ? "pr-12" : "pr-4 md:pr-24"
                  } py-3 md:py-3.5 rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark focus:border-m3-primary dark:focus:border-m3-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark transition-all duration-300 placeholder-gray-500 dark:placeholder-gray-400 [&::-webkit-search-cancel-button]:hidden`}
                />
                {query.trim().length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      updateQuery("");
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search query"
                    className="absolute inset-y-0 right-1.5 my-auto w-11 h-11 flex items-center justify-center rounded-full text-gray-600 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                  >
                    <span className="material-symbols-rounded text-xl" aria-hidden="true">
                      close
                    </span>
                  </button>
                ) : (
                  <kbd
                    aria-hidden="true"
                    className="dir-kbd-hint hidden md:inline-flex items-center gap-0.5 pointer-events-none absolute inset-y-0 right-4 my-auto h-6 px-2 rounded-full text-[11px] font-bold text-gray-500 dark:text-gray-400 bg-m3-surface-container dark:bg-m3-surface-high-dark/70 border border-m3-surface-high dark:border-m3-surface-high-dark"
                  >
                    Ctrl K
                  </kbd>
                )}
              </div>

              <RaagTermsGuideButton variant="icon" />
            </div>

            {/* Mobile Compact Summary + Filters Toggle Row (< md) so sticky chrome stays compact on phones */}
            <div className="flex md:hidden items-center justify-between gap-2 px-1 text-xs">
              <p
                role="status"
                aria-live="polite"
                aria-atomic="true"
                className="text-gray-600 dark:text-gray-400 font-medium whitespace-nowrap tabular-nums"
              >
                <span className="font-bold text-gray-900 dark:text-white">
                  {filteredRaags.length}
                </span>{" "}
                raag{filteredRaags.length !== 1 ? "s" : ""}
                <span className="mx-1.5 opacity-30">·</span>
                <span className="font-bold text-gray-900 dark:text-white">{populatedCount}</span>{" "}
                with bandishes
              </p>

              <div className="flex items-center gap-1.5 shrink-0">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className={`dir-touch-pill inline-flex items-center px-2.5 h-9 rounded-full text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/10 dark:hover:bg-m3-primary-dark/15 cursor-pointer active:scale-95 transition-colors ${FOCUS_RING}`}
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  aria-expanded={mobileFiltersOpen}
                  aria-controls="raags-mobile-filters"
                  onClick={() => setMobileFiltersOpen((v) => !v)}
                  className={`dir-touch-pill inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
                    mobileFiltersOpen || activeFacetCount > 0
                      ? "bg-m3-primary/12 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border-m3-primary/30 dark:border-m3-primary-dark/30"
                      : "bg-white dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark"
                  }`}
                >
                  <span className="material-symbols-rounded text-[16px] leading-none" aria-hidden="true">
                    tune
                  </span>
                  <span>Filters</span>
                  {activeFacetCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 text-[10px] font-extrabold leading-none tabular-nums">
                      {activeFacetCount}
                    </span>
                  )}
                  <span
                    className={`material-symbols-rounded text-[16px] leading-none transition-transform duration-200 ${
                      mobileFiltersOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </button>
              </div>
            </div>

            {/* Expandable Filter & Sort Tray (collapsible on < md, permanently open on md+) */}
            <div
              id="raags-mobile-filters"
              className={`${mobileFiltersOpen ? "flex" : "hidden"} md:flex flex-col gap-2.5 md:gap-3`}
            >
              {/* Row 2: Distilled Summary (md+) + Facet Controls + Sort SegmentedControl */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 px-1 md:px-2 pt-0.5 text-xs md:text-sm">
                <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                  <p
                    role="status"
                    aria-live="polite"
                    aria-atomic="true"
                    className="hidden md:block text-gray-500 dark:text-gray-400 font-medium whitespace-nowrap tabular-nums"
                  >
                    <span className="font-bold text-gray-900 dark:text-white">
                      {filteredRaags.length}
                    </span>{" "}
                    raag{filteredRaags.length !== 1 ? "s" : ""}
                    <span className="mx-2 opacity-30">·</span>
                    <span className="font-bold text-gray-900 dark:text-white">{populatedCount}</span>{" "}
                    with bandishes
                  </p>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
                    {/* With Bandishes Switch Pill */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={withBandishesOnly}
                      onClick={() => updateWithBandishes(!withBandishesOnly)}
                      className={`dir-touch-pill inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-full text-xs font-bold leading-none border transition-colors duration-150 cursor-pointer tabular-nums shrink-0 ${FOCUS_RING} ${
                        withBandishesOnly
                          ? "bg-m3-secondary text-white dark:bg-m3-secondary-dark dark:text-gray-950 border-transparent"
                          : "bg-white dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-secondary/60 dark:hover:border-m3-secondary-dark/60"
                      }`}
                    >
                      <span className="material-symbols-rounded text-[15px] leading-none" aria-hidden="true">
                        library_music
                      </span>
                      <span className="whitespace-nowrap">With bandishes ({populatedCount})</span>
                    </button>

                    {/* Count-Aware Thaat Selector */}
                    {thaatOptions.length > 1 && (
                      <div className="relative flex-1 sm:flex-initial min-w-[140px]">
                        <label htmlFor="raags-thaat-select" className="sr-only">
                          Filter by Scale Family (Thaat)
                        </label>
                        <select
                          id="raags-thaat-select"
                          value={activeThaat}
                          onChange={(e) => updateThaat(e.target.value)}
                          className={`dir-touch-pill w-full sm:w-auto h-8 pl-3 pr-7 rounded-full text-xs font-bold bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200 hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60 cursor-pointer transition-colors ${FOCUS_RING}`}
                        >
                          <option value="All">All Thaats ({enrichedRaags.length})</option>
                          {thaatOptions.map(([thaatName, count]) => (
                            <option key={thaatName} value={thaatName}>
                              {thaatName} Thaat ({count})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>

                {/* Sort Mode SegmentedControl */}
                <SegmentedControl<SortMode>
                  ariaLabel="Sort raags"
                  role="radiogroup"
                  size="sm"
                  surface="container"
                  className="w-full sm:w-auto shrink-0"
                  buttonClassName="dir-touch-pill flex-1 sm:flex-initial min-h-[38px] md:min-h-[32px] px-3"
                  value={sortBy}
                  onChange={updateSort}
                  options={[
                    { value: "name", label: "A–Z" },
                    { value: "count", label: "Most Bandishes" },
                    { value: "samay", label: "By Samay" },
                  ]}
                />
              </div>

              {/* Row 3: Samay (Time of Day) + Ritus (Seasons) Pills with Edge-Fade Scroll Affordance */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 md:px-2">
                <div
                  ref={samayStripRef}
                  onScroll={syncStripFade}
                  role="group"
                  aria-label="Filter by Time of Day (Samay) and Season (Ritu)"
                  style={
                    stripMaskImage
                      ? { maskImage: stripMaskImage, WebkitMaskImage: stripMaskImage }
                      : undefined
                  }
                  className="flex items-center gap-1.5 max-w-full overflow-x-auto no-scrollbar touch-pan-x overscroll-x-contain py-0.5 pr-2"
                >
                  {(["All", ...PRAHAR_BUCKETS] as const).map((period) => {
                    const active = activeSamay === period;
                    const isNow = currentSamay === period;
                    return (
                      <button
                        key={period}
                        type="button"
                        aria-pressed={active}
                        onClick={() => updateSamay(period)}
                        className={`dir-touch-pill shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-bold cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING} ${
                          active
                            ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950"
                            : "bg-white/80 dark:bg-m3-surface-container-dark/90 text-gray-700 dark:text-gray-300 [@media(hover:hover)]:hover:bg-m3-surface-high/60 dark:[@media(hover:hover)]:hover:bg-m3-surface-high-dark [@media(hover:hover)]:hover:text-gray-900 dark:[@media(hover:hover)]:hover:text-white"
                        }`}
                      >
                        {isNow && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              active
                                ? "bg-white dark:bg-gray-950"
                                : "bg-m3-tertiary dark:bg-m3-tertiary-dark"
                            }`}
                            aria-hidden="true"
                          />
                        )}
                        <span>{period === "All" ? "All Times" : period}</span>
                        {isNow && (
                          <span className="text-[11px] opacity-85 font-semibold hidden sm:inline">
                            Now
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {availableRitus.length > 0 && (
                    <>
                      <span
                        aria-hidden="true"
                        className="h-4 w-px bg-m3-surface-high dark:bg-m3-surface-high-dark mx-1 shrink-0"
                      />
                      {availableRitus.map((ritu) => {
                        const active = activeSamay === ritu;
                        return (
                          <button
                            key={ritu}
                            type="button"
                            aria-pressed={active}
                            onClick={() => updateSamay(active ? "All" : ritu)}
                            className={`dir-touch-pill shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-bold cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING} ${
                              active
                                ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950"
                                : "bg-white/80 dark:bg-m3-surface-container-dark/90 text-gray-700 dark:text-gray-300 [@media(hover:hover)]:hover:bg-m3-surface-high/60 dark:[@media(hover:hover)]:hover:bg-m3-surface-high-dark [@media(hover:hover)]:hover:text-gray-900 dark:[@media(hover:hover)]:hover:text-white"
                            }`}
                          >
                            <span
                              className="material-symbols-rounded text-[14px] shrink-0"
                              aria-hidden="true"
                            >
                              {getSamayIcon(ritu)}
                            </span>
                            <span>{ritu}</span>
                          </button>
                        );
                      })}
                    </>
                  )}
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className={`hidden md:inline-flex items-center min-h-[32px] text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:text-gray-900 dark:hover:text-white underline underline-offset-4 px-2 cursor-pointer active:scale-95 transition-transform duration-200 shrink-0 ${FOCUS_RING}`}
                  >
                    Clear All
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Android-Style Right-Edge A–Z Scrubber Rail */}
      {showLetterGrouping && groupedSections.length > 3 && (
        <RaagAlphaScrubber
          stickyOffset={stickyHeight}
          sections={groupedSections.map((sec) => ({
            id: sec.id,
            key: sec.key,
            label: sec.label,
            count: sec.items.length,
          }))}
        />
      )}

      {/* --- RAAG DIRECTORY GRID (aligned width & spacing with Bandish Search Page) --- */}
      <div className="max-w-7xl mx-auto dir-safe-x dir-safe-bottom">
        {filteredRaags.length === 0 ? (
          <div className="p-10 sm:p-12 rounded-[1.5rem] bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-center space-y-4">
            <span
              className="material-symbols-rounded text-4xl text-gray-500 dark:text-gray-400"
              aria-hidden="true"
            >
              search_off
            </span>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                No raags match
                {query.trim() ? ` “${query.trim()}”` : " your current filters"}
                {activeThaat !== "All" ? ` in ${activeThaat} Thaat` : ""}
                {activeSamay !== "All" ? ` (${activeSamay} Samay)` : ""}
              </h2>
              <p className="text-sm text-gray-600 dark:text-gray-300 max-w-md mx-auto">
                Try relaxing a filter below or checking another spelling.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {recoveryOptions && recoveryOptions.withoutThaat > 0 && (
                <button
                  type="button"
                  onClick={() => updateThaat("All")}
                  className={`inline-flex items-center min-h-[44px] px-5 py-2 rounded-full bg-m3-primary dark:bg-m3-primary-dark hover:bg-m3-primary/90 dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-950 text-xs font-bold cursor-pointer tabular-nums ${BUTTON_MOTION} ${FOCUS_RING}`}
                >
                  Search across all Thaats ({recoveryOptions.withoutThaat} matches)
                </button>
              )}
              {recoveryOptions && recoveryOptions.withoutSamay > 0 && (
                <button
                  type="button"
                  onClick={() => updateSamay("All")}
                  className={`inline-flex items-center min-h-[44px] px-5 py-2 rounded-full bg-m3-primary/12 dark:bg-m3-primary-dark/15 hover:bg-m3-primary/20 dark:hover:bg-m3-primary-dark/25 text-m3-primary dark:text-m3-primary-dark text-xs font-bold cursor-pointer tabular-nums ${BUTTON_MOTION} ${FOCUS_RING}`}
                >
                  Show all times of day ({recoveryOptions.withoutSamay} matches)
                </button>
              )}
              {recoveryOptions && recoveryOptions.includingStubs > 0 && (
                <button
                  type="button"
                  onClick={() => updateWithBandishes(false)}
                  className={`inline-flex items-center min-h-[44px] px-5 py-2 rounded-full bg-m3-secondary/12 dark:bg-m3-secondary-dark/15 hover:bg-m3-secondary/20 dark:hover:bg-m3-secondary-dark/25 text-m3-secondary dark:text-m3-secondary-dark text-xs font-bold cursor-pointer tabular-nums ${BUTTON_MOTION} ${FOCUS_RING}`}
                >
                  Include reference-only raags ({recoveryOptions.includingStubs} matches)
                </button>
              )}
              <button
                type="button"
                onClick={resetAllFilters}
                className={`inline-flex items-center min-h-[44px] px-5 py-2 rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark text-xs font-bold cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING}`}
              >
                Show all {enrichedRaags.length} raags
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-8 sm:space-y-9">
            {groupedSections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                style={{ scrollMarginTop: `${stickyHeight + 16}px` }}
                className="space-y-3.5 sm:space-y-4"
              >
                {section.label && (
                  <div className="flex items-center gap-3">
                    <h2 className="text-sm font-bold uppercase tracking-widest text-m3-primary dark:text-m3-primary-dark shrink-0">
                      {section.label}
                    </h2>
                    <div className="h-px flex-1 bg-m3-surface-high dark:bg-m3-surface-high-dark" />
                    <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 tabular-nums shrink-0">
                      {section.items.length}
                    </span>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
                  {section.items.map(renderCard)}
                </div>
              </section>
            ))}

            {/* Quiet Directory Footer: Back to Top + Community Contribution */}
            <footer className="pt-8 border-t border-m3-surface-high dark:border-m3-surface-high-dark flex flex-wrap items-center justify-between gap-4 text-xs text-gray-600 dark:text-gray-400 print:hidden">
              <p className="leading-relaxed">
                Missing a rare raag or bandish?{" "}
                <Link
                  href="/editor"
                  className={`font-bold text-m3-primary dark:text-m3-primary-dark hover:underline rounded-full px-1 whitespace-nowrap ${FOCUS_RING}`}
                >
                  Contribute to the archive&nbsp;→
                </Link>
              </p>
              <a
                href="#raags-directory-top"
                className={`group inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60 text-gray-800 dark:text-gray-200 font-bold hover:text-m3-primary dark:hover:text-m3-primary-dark ${BUTTON_MOTION} ${FOCUS_RING}`}
              >
                <span
                  className="material-symbols-rounded text-base transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:transform-none"
                  aria-hidden="true"
                >
                  arrow_upward
                </span>
                <span>Back to top</span>
              </a>
            </footer>
          </div>
        )}
      </div>
    </div>
  );
}
