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
import { SegmentedControl } from "@/components/SegmentedControl";
import RaagAlphaScrubber from "./RaagAlphaScrubber";
import {
  SAMAY_BUCKETS,
  type SamayBucket,
  classifySamayBucket,
  formatConciseSamay,
  formatVadiSamvadiCompact,
  getCurrentSamayBucket,
  getSamayIcon,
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
  conciseSamay: string;
  vadiSamvadiText: string | null;
  phoneticSearchText: string;
}

const emptySubscribe = () => () => {};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

const BUTTON_MOTION =
  "transition-[transform,background-color,border-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none";

const SAMAY_ORDER: Record<SamayBucket, number> = {
  Morning: 0,
  Afternoon: 1,
  Evening: 2,
  Night: 3,
  Seasonal: 4,
};

interface RaagsDirectoryClientProps {
  raags: DirectoryRaagItem[];
}

export default function RaagsDirectoryClient({ raags }: RaagsDirectoryClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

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

  const updateThaat = (val: string) => {
    setActiveThaat(val);
    syncUrl({
      q: query,
      thaat: val,
      samay: activeSamay,
      sort: sortBy,
      withBandishes: withBandishesOnly,
    });
  };

  const updateSamay = (val: SamayFilter) => {
    setActiveSamay(val);
    syncUrl({
      q: query,
      thaat: activeThaat,
      samay: val,
      sort: sortBy,
      withBandishes: withBandishesOnly,
    });
  };

  const updateSort = (val: SortMode) => {
    setSortBy(val);
    syncUrl({
      q: query,
      thaat: activeThaat,
      samay: activeSamay,
      sort: val,
      withBandishes: withBandishesOnly,
    });
  };

  const updateWithBandishes = (val: boolean) => {
    setWithBandishesOnly(val);
    syncUrl({
      q: query,
      thaat: activeThaat,
      samay: activeSamay,
      sort: sortBy,
      withBandishes: val,
    });
  };

  const resetAllFilters = () => {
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
  };

  // Power-user keyboard shortcuts: `/` focuses search, `Esc` clears or blurs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;

      if (e.key === "/" && !isEditing && !e.metaKey && !e.ctrlKey && !e.altKey) {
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
        if (opts.samay !== "All" && r.samayBucket !== opts.samay) {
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
        id: `raag-samay-${bucket.toLowerCase()}`,
        key: bucket,
        label: bucket === "Seasonal" ? "Seasonal & Anytime" : `${bucket} Samay`,
        items: map.get(bucket) || [],
      })).filter((s) => s.items.length > 0);
    }

    return [{ id: "raag-results", key: "all", label: "", items: filteredRaags }];
  }, [showLetterGrouping, showSamayGrouping, filteredRaags]);

  const hasActiveFilters =
    Boolean(query.trim()) ||
    activeThaat !== "All" ||
    activeSamay !== "All" ||
    withBandishesOnly;

  const renderCard = (raag: EnrichedRaagItem) => {
    const isStub = raag.bandishCount === 0;
    const samayIcon = getSamayIcon(raag.samayBucket);
    return (
      <Link
        key={raag.slug}
        href={`/raag/${raag.slug}`}
        className={`group p-5 bg-white dark:bg-m3-surface-container-dark rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60 transition-[transform,border-color,opacity] duration-200 ease-out hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0 flex flex-col justify-between gap-4 ${FOCUS_RING} ${
          isStub ? "opacity-80 hover:opacity-100" : ""
        }`}
      >
        <div className="space-y-2.5">
          {/* Row 1: Title + Clear Bandish Count Metric */}
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors text-balance leading-snug">
              {raag.name}
            </h3>
            {raag.bandishCount > 0 ? (
              <span className="shrink-0 whitespace-nowrap tabular-nums text-xs font-bold px-2.5 py-1 rounded-full bg-m3-primary/12 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark">
                {raag.bandishCount} {raag.bandishCount === 1 ? "bandish" : "bandishes"}
              </span>
            ) : (
              <span className="shrink-0 whitespace-nowrap text-xs font-medium text-gray-600 dark:text-gray-400 pt-1">
                Reference
              </span>
            )}
          </div>

          {/* Row 2: Clean Typographic Musical Fingerprint (no pill soup or height jitter) */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-700 dark:text-gray-300">
            {raag.thaat && (
              <span className="font-bold text-m3-secondary dark:text-m3-secondary-dark">
                {raag.thaat}
              </span>
            )}
            {raag.thaat && (
              <span aria-hidden="true" className="text-gray-400 dark:text-gray-500">
                ·
              </span>
            )}
            <span
              title={raag.samay || undefined}
              className="inline-flex items-center gap-1 min-w-0 truncate"
            >
              <span
                className="material-symbols-rounded text-[14px] text-gray-600 dark:text-gray-400 shrink-0"
                aria-hidden="true"
              >
                {samayIcon}
              </span>
              <span className="truncate">{raag.conciseSamay}</span>
            </span>
            {raag.angNames.length > 0 && (
              <>
                <span aria-hidden="true" className="text-gray-400 dark:text-gray-500">
                  ·
                </span>
                <span className="font-semibold text-m3-primary dark:text-m3-primary-dark whitespace-nowrap">
                  {raag.angNames.length} {raag.angNames.length === 1 ? "Ang" : "Angs"}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Row 3: Complete Vadi / Samvadi Polarity + Subtle Hover Arrow */}
        <div className="flex items-center justify-between gap-2 pt-3 border-t border-m3-surface-high/60 dark:border-m3-surface-high-dark/80 text-xs text-gray-600 dark:text-gray-400">
          <span className="font-medium truncate">
            {raag.vadiSamvadiText || "Grammar documented"}
          </span>
          <span
            className="material-symbols-rounded text-base text-gray-400 dark:text-gray-500 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 shrink-0"
            aria-hidden="true"
          >
            arrow_forward
          </span>
        </div>
      </Link>
    );
  };

  return (
    <div id="raags-directory-top" className="space-y-6">
      {/* Compact Hindustani-First Filter Toolbar (zero 11-pill choice wall, mobile-slim) */}
      <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-3xl p-4 sm:p-5 space-y-3.5 animate-page-enter animate-page-delay-2">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Search Input (16px on mobile to prevent iOS zoom, explicit 44px Clear button, `/` shortcut) */}
          <div className="relative flex-1">
            <span
              className="material-symbols-rounded absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 text-xl pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => updateQuery(e.target.value)}
              aria-label="Search raags by name, thaat, samay, vadi, or ang"
              placeholder="Search raag, thaat, time, or ang..."
              className={`w-full min-h-[44px] pl-11 pr-11 py-2 rounded-2xl bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-base sm:text-sm font-medium [&::-webkit-search-cancel-button]:hidden ${FOCUS_RING}`}
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  updateQuery("");
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className={`absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] rounded-full inline-flex items-center justify-center text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:scale-105 active:scale-95 transition-[transform,background-color,color] duration-150 ease-out motion-reduce:transition-none motion-reduce:transform-none cursor-pointer ${FOCUS_RING}`}
              >
                <span className="material-symbols-rounded text-lg" aria-hidden="true">
                  close
                </span>
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md text-xs font-mono font-semibold text-gray-500 dark:text-gray-400 bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark pointer-events-none"
              >
                /
              </kbd>
            )}
          </div>

          {/* Sort Mode (radiogroup with arrow keys, full width on mobile) */}
          <SegmentedControl<SortMode>
            ariaLabel="Sort raags"
            role="radiogroup"
            size="sm"
            surface="surface"
            className="w-full sm:w-auto shrink-0"
            buttonClassName="flex-1 sm:flex-initial min-h-[44px] sm:min-h-[38px] px-3.5"
            value={sortBy}
            onChange={updateSort}
            options={[
              { value: "name", label: "A–Z" },
              { value: "count", label: "Most Bandishes" },
              { value: "samay", label: "By Samay" },
            ]}
          />
        </div>

        {/* Row 2: Samay (Time of Day) + Count-Aware Thaat Selector + With Bandishes Toggle */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* 4-Period Samay Filter + Live "Now" Shortcut */}
          <div
            role="group"
            aria-label="Filter by Time of Day (Samay)"
            className="flex items-center gap-1 max-w-full overflow-x-auto no-scrollbar py-0.5"
          >
            {(["All", "Morning", "Afternoon", "Evening", "Night"] as const).map((period) => {
              const active = activeSamay === period;
              const isNow = currentSamay === period;
              return (
                <button
                  key={period}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateSamay(period)}
                  className={`shrink-0 inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING} ${
                    active
                      ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 hover:bg-m3-primary/90 dark:hover:bg-m3-primary-dark/90"
                      : "bg-m3-surface dark:bg-m3-surface-dark text-gray-700 dark:text-gray-300 border border-m3-surface-high dark:border-m3-surface-high-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60 hover:text-gray-900 dark:hover:text-white"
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
                    <span className="text-xs opacity-85 font-semibold hidden sm:inline">
                      Now
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:ml-auto w-full sm:w-auto">
            {/* Count-Aware Thaat Selector (1 Tab stop instead of 11-pill choice wall) */}
            {thaatOptions.length > 1 && (
              <div className="relative flex-1 sm:flex-initial min-w-[155px]">
                <label htmlFor="raags-thaat-select" className="sr-only">
                  Filter by Scale Family (Thaat)
                </label>
                <select
                  id="raags-thaat-select"
                  value={activeThaat}
                  onChange={(e) => updateThaat(e.target.value)}
                  className={`w-full sm:w-auto min-h-[44px] sm:min-h-[36px] pl-3.5 pr-8 py-1.5 rounded-full text-base sm:text-xs font-bold bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60 cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING}`}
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

            {/* With Bandishes Repertoire Toggle */}
            <button
              type="button"
              aria-pressed={withBandishesOnly}
              onClick={() => updateWithBandishes(!withBandishesOnly)}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer shrink-0 tabular-nums ${BUTTON_MOTION} ${FOCUS_RING} ${
                withBandishesOnly
                  ? "bg-m3-secondary dark:bg-m3-secondary-dark text-white dark:text-gray-950 hover:bg-m3-secondary/90 dark:hover:bg-m3-secondary-dark/90"
                  : "bg-m3-surface dark:bg-m3-surface-dark text-gray-700 dark:text-gray-300 border border-m3-surface-high dark:border-m3-surface-high-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:border-m3-secondary/60 dark:hover:border-m3-secondary-dark/60 hover:text-gray-900 dark:hover:text-white"
              }`}
            >
              <span className="material-symbols-rounded text-sm" aria-hidden="true">
                library_music
              </span>
              <span>With bandishes ({populatedCount})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Status Bar + A–Z Jump Strip */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 tabular-nums"
          >
            Showing {filteredRaags.length} of {enrichedRaags.length} Raags
            {activeSamay !== "All" ? ` · ${activeSamay} Samay` : ""}
            {activeThaat !== "All" ? ` · ${activeThaat} Thaat` : ""}
          </p>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className={`group inline-flex items-center gap-1 min-h-[44px] sm:min-h-[32px] px-3 py-1 rounded-full text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/12 dark:hover:bg-m3-primary-dark/18 cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING}`}
            >
              <span className="material-symbols-rounded text-sm transition-transform duration-200 group-hover:-rotate-45 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
                restart_alt
              </span>
              <span>Reset filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Android-Style Right-Edge A–Z Scrubber Rail */}
      {showLetterGrouping && groupedSections.length > 3 && (
        <RaagAlphaScrubber
          sections={groupedSections.map((sec) => ({
            id: sec.id,
            key: sec.key,
            label: sec.label,
            count: sec.items.length,
          }))}
        />
      )}

      {/* Results Grid or Diagnostic Empty State */}
      {filteredRaags.length === 0 ? (
        <div className="p-10 sm:p-12 rounded-3xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-center space-y-4">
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
        <div
          className={`space-y-9 ${
            showLetterGrouping && groupedSections.length > 3 ? "pr-8 sm:pr-10 xl:pr-0" : ""
          }`}
        >
          {groupedSections.map((section) => (
            <section key={section.id} id={section.id} className="scroll-mt-24 space-y-4">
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
                {section.items.map(renderCard)}
              </div>
            </section>
          ))}

          {/* Quiet Directory Footer: Back to Top + Community Contribution */}
          <footer className="pt-8 border-t border-m3-surface-high dark:border-m3-surface-high-dark flex flex-wrap items-center justify-between gap-4 text-xs text-gray-600 dark:text-gray-400">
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
              <span className="material-symbols-rounded text-base transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
                arrow_upward
              </span>
              <span>Back to top</span>
            </a>
          </footer>
        </div>
      )}
    </div>
  );
}
