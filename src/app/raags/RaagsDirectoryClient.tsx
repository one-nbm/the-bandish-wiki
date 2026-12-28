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
import { StickySearchToolbar } from "@/components/StickySearchToolbar";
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
  publishedBandishCount: number;
  totalBandishCount: number;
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
  isAdmin?: boolean;
}

export default function RaagsDirectoryClient({
  raags,
  isAdmin = false,
}: RaagsDirectoryClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const stickyHeaderRef = useRef<HTMLDivElement | null>(null);
  const filterAreaRef = useRef<HTMLDivElement | null>(null);
  const samayStripRef = useRef<HTMLDivElement | null>(null);
  const { enableGlur, showUnpublished, setShowUnpublished } = usePreferences();
  const showDrafts = isAdmin && showUnpublished;
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [stickyHeight, setStickyHeight] = useState(148);
  const [stripFade, setStripFade] = useState({ left: false, right: false });

  // Close mobile floating filter sheet on click outside or Escape
  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (filterAreaRef.current && e.target instanceof Node && !filterAreaRef.current.contains(e.target)) {
        setMobileFiltersOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileFiltersOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown, { capture: true });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, { capture: true });
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileFiltersOpen]);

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

  // Gate raag visibility: only raags with published bandishes by default; admins with View Drafts ON see all raags + draft counts
  const visibleRaags = useMemo<DirectoryRaagItem[]>(() => {
    if (showDrafts) {
      return raags.map((r) => ({
        ...r,
        bandishCount: r.totalBandishCount,
      }));
    }
    return raags
      .filter((r) => r.publishedBandishCount > 0)
      .map((r) => ({
        ...r,
        bandishCount: r.publishedBandishCount,
      }));
  }, [raags, showDrafts]);

  // Pre-compute normalized display & phonetic fields once per active raags pool
  const enrichedRaags = useMemo<EnrichedRaagItem[]>(
    () =>
      visibleRaags.map((r) => ({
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
    [visibleRaags]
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
  const hasEmptyRaags = showDrafts && populatedCount < enrichedRaags.length;
  const effectiveWithBandishesOnly = hasEmptyRaags && withBandishesOnly;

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
      withBandishes: effectiveWithBandishesOnly,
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
    effectiveWithBandishesOnly,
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
            withBandishes: effectiveWithBandishesOnly,
          }).length
        : 0;
    const withoutSamay =
      activeSamay !== "All"
        ? applyFacetFilters(searchMatches, {
            thaat: activeThaat,
            samay: "All",
            withBandishes: effectiveWithBandishesOnly,
          }).length
        : 0;
    const includingStubs = effectiveWithBandishesOnly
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
    effectiveWithBandishesOnly,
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
    (effectiveWithBandishesOnly ? 1 : 0) +
    (sortBy !== "name" ? 1 : 0);

  const hasActiveFilters =
    Boolean(query.trim()) ||
    activeThaat !== "All" ||
    activeSamay !== "All" ||
    effectiveWithBandishesOnly;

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
        className={`dir-card-hover group relative cursor-pointer bg-white dark:bg-m3-surface-container-dark p-4 sm:p-6 rounded-[1.75rem] border border-transparent [@media(hover:hover)]:hover:border-m3-primary/35 dark:[@media(hover:hover)]:hover:border-m3-primary-dark/40 flex flex-col justify-between gap-3.5 sm:gap-4 ${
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

          {/* Borderless Tinted M3 Metadata Pills (compact editorial proportions matching BandishCard) */}
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            {raag.thaat && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  updateThaat(activeThaat === raag.thaat ? "All" : raag.thaat!);
                }}
                className={`touch-hit-expand inline-flex items-center bg-m3-secondary/10 dark:bg-m3-secondary-dark/12 [@media(hover:hover)]:hover:bg-m3-secondary/20 dark:[@media(hover:hover)]:hover:bg-m3-secondary-dark/22 text-m3-secondary dark:text-m3-secondary-dark px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs sm:text-[13px] font-bold tracking-wide transition duration-200 text-left [@media(hover:hover)]:hover:scale-105 active:scale-95 cursor-pointer ${FOCUS_RING}`}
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
              className={`touch-hit-expand inline-flex items-center gap-1 bg-m3-secondary/10 dark:bg-m3-secondary-dark/12 [@media(hover:hover)]:hover:bg-m3-secondary/20 dark:[@media(hover:hover)]:hover:bg-m3-secondary-dark/22 text-m3-secondary dark:text-m3-secondary-dark px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs sm:text-[13px] font-bold tracking-wide transition duration-200 text-left [@media(hover:hover)]:hover:scale-105 active:scale-95 max-w-full cursor-pointer ${FOCUS_RING}`}
            >
              <span className="material-symbols-rounded text-[14px] sm:text-[15px] shrink-0" aria-hidden="true">
                {samayIcon}
              </span>
              <span className="truncate">{raag.conciseSamay}</span>
            </button>
            {raag.angNames.length > 0 && (
              <span className="inline-flex items-center bg-m3-primary/10 dark:bg-m3-primary-dark/12 text-m3-primary dark:text-m3-primary-dark px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs sm:text-[13px] font-bold tracking-wide whitespace-nowrap">
                {raag.angNames.length} {raag.angNames.length === 1 ? "Ang" : "Angs"}
              </span>
            )}
            {raag.vadiSamvadiText && (
              <span className="inline-flex items-center bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/12 text-m3-tertiary dark:text-m3-tertiary-dark px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs sm:text-[13px] font-bold tracking-wide max-w-full min-w-0">
                <span className="truncate">{raag.vadiSamvadiText}</span>
              </span>
            )}
          </div>
        </div>

        {/* Action Link: Always visible on mobile & touch tablets; hover-reveal on fine-pointer desktop */}
        <Link
          href={raagHref}
          onClick={(e) => e.stopPropagation()}
          className={`dir-cta-reveal touch-hit-expand group/link py-1 inline-flex items-center text-m3-primary dark:text-m3-primary-dark text-sm font-bold transition-opacity duration-200 w-fit rounded-lg print:hidden ${FOCUS_RING}`}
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

  const showScrubber = showLetterGrouping && groupedSections.length > 3;

  return (
    <div className="w-full">
      {/* --- STICKY SEARCH & FILTER HEADER (Standard Adaptive StickySearchToolbar) --- */}
      <StickySearchToolbar
        headerRef={stickyHeaderRef}
        contentRef={filterAreaRef}
        enableGlur={enableGlur}
        showBackdrop={isScrolled}
        backHref="/"
        backLabel="Return to Bandish Wiki home"
        searchInputRef={searchInputRef}
        query={query}
        onQueryChange={updateQuery}
        searchAriaLabel="Search raags by name, thaat, samay, vadi, or ang"
        mobilePlaceholder="Search raag, thaat, time..."
        desktopPlaceholder="Search raag, thaat, time, or ang..."
        showShortcutHint
        trailingActions={<RaagTermsGuideButton variant="icon" />}
      >
        {/* Mobile Compact Summary + Filters Toggle Row (< md) — wraps cleanly on 320px–390px */}
        <div className="flex md:hidden flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-1 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <p
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="text-gray-600 dark:text-gray-400 font-medium tabular-nums min-w-0"
            >
              <span className="font-bold text-gray-900 dark:text-white">
                {filteredRaags.length}
              </span>{" "}
              raag{filteredRaags.length !== 1 ? "s" : ""}
              {hasEmptyRaags && (
                <>
                  <span className="mx-1.5 opacity-30">·</span>
                  <span className="font-bold text-gray-900 dark:text-white">{populatedCount}</span>{" "}
                  with bandishes
                </>
              )}
            </p>
            {isAdmin && (
              <button
                type="button"
                role="switch"
                aria-checked={showUnpublished}
                onClick={() => setShowUnpublished(!showUnpublished)}
                className={`dir-touch-pill inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-xs font-bold leading-none border transition-colors duration-150 cursor-pointer shrink-0 ${FOCUS_RING} ${
                  showUnpublished
                    ? "bg-white dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark"
                    : "bg-transparent text-gray-500 dark:text-gray-400 border-dashed border-gray-400/50 dark:border-gray-600/50 hover:text-gray-700 dark:hover:text-gray-200"
                }`}
                title={
                  showUnpublished
                    ? "Admin: Click to hide draft & empty raags"
                    : "Admin: Click to show draft & empty raags"
                }
              >
                <span
                  aria-hidden="true"
                  className={`w-6 h-3.5 rounded-full transition-colors relative flex items-center p-0.5 shrink-0 ${
                    showUnpublished
                      ? "bg-m3-primary dark:bg-m3-primary-dark"
                      : "bg-gray-300 dark:bg-gray-600"
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full bg-white dark:bg-gray-950 transition-transform ${
                      showUnpublished ? "translate-x-2.5" : "translate-x-0"
                    }`}
                  />
                </span>
                <span className="whitespace-nowrap">{showUnpublished ? "Drafts on" : "Drafts off"}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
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
              className={`dir-touch-pill inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-bold border transition-colors cursor-pointer ${FOCUS_RING} ${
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

        {/* Filter & Sort Controls: floating popover on < md (matches ArchiveFilterPanel, never bloats sticky bar), inline on md+ */}
        <div
          id="raags-mobile-filters"
          data-lenis-prevent={mobileFiltersOpen ? "true" : undefined}
          className={`${
            mobileFiltersOpen
              ? "flex absolute left-3 right-3 top-full mt-1.5 z-40 rounded-[1.5rem] bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark p-3.5 max-h-[65dvh] overflow-y-auto overscroll-contain m3-scrollbar"
              : "hidden"
          } md:static md:flex md:bg-transparent md:dark:bg-transparent md:border-0 md:p-0 md:mt-0 md:max-h-none md:overflow-visible flex-col gap-3`}
        >
          {/* Row 2: Distilled Summary (md+) + Facet Controls + Sort SegmentedControl */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5 text-xs md:text-sm">
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              <p
                role="status"
                aria-live="polite"
                aria-atomic="true"
                className="hidden md:block text-gray-600 dark:text-gray-400 font-medium whitespace-nowrap tabular-nums"
              >
                <span className="font-bold text-gray-900 dark:text-white">
                  {filteredRaags.length}
                </span>{" "}
                raag{filteredRaags.length !== 1 ? "s" : ""}
                {hasEmptyRaags && (
                  <>
                    <span className="mx-2 opacity-30">·</span>
                    <span className="font-bold text-gray-900 dark:text-white">{populatedCount}</span>{" "}
                    with bandishes
                  </>
                )}
              </p>

              <div className="flex flex-col sm:flex-row sm:flex-nowrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
                {/* Admin Drafts Toggle Pill (md+, synced with PreferencesProvider) */}
                {isAdmin && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showUnpublished}
                    onClick={() => setShowUnpublished(!showUnpublished)}
                    className={`hidden md:inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-bold leading-none border transition-colors duration-150 cursor-pointer shrink-0 ${FOCUS_RING} ${
                      showUnpublished
                        ? "bg-white dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark"
                        : "bg-transparent text-gray-500 dark:text-gray-400 border-dashed border-gray-400/50 dark:border-gray-600/50 hover:text-gray-700 dark:hover:text-gray-200"
                    }`}
                    title={
                      showUnpublished
                        ? "Admin: Click to hide draft & empty raags"
                        : "Admin: Click to show draft & empty raags"
                    }
                  >
                    <span
                      aria-hidden="true"
                      className={`w-6 h-3.5 rounded-full transition-colors relative flex items-center p-0.5 shrink-0 ${
                        showUnpublished
                          ? "bg-m3-primary dark:bg-m3-primary-dark"
                          : "bg-gray-300 dark:bg-gray-600"
                      }`}
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full bg-white dark:bg-gray-950 transition-transform ${
                          showUnpublished ? "translate-x-2.5" : "translate-x-0"
                        }`}
                      />
                    </span>
                    <span className="whitespace-nowrap">
                      {showUnpublished ? "Drafts on" : "Drafts off"}
                    </span>
                  </button>
                )}

                {/* With Bandishes Switch Pill (only shown when empty/reference raags are visible in admin Drafts mode) */}
                {hasEmptyRaags && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={withBandishesOnly}
                    onClick={() => updateWithBandishes(!withBandishesOnly)}
                    className={`dir-touch-pill inline-flex items-center justify-center gap-1.5 h-9 sm:h-8 px-3.5 sm:px-3 rounded-full text-xs font-bold leading-none border transition-colors duration-150 cursor-pointer tabular-nums shrink-0 ${FOCUS_RING} ${
                      withBandishesOnly
                        ? "bg-m3-secondary text-white dark:bg-m3-secondary-dark dark:text-gray-950 border-transparent"
                        : "bg-m3-surface-container/60 md:bg-white dark:bg-m3-surface-dark/70 md:dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-secondary/60 dark:hover:border-m3-secondary-dark/60"
                    }`}
                  >
                    <span className="material-symbols-rounded text-[15px] leading-none" aria-hidden="true">
                      library_music
                    </span>
                    <span className="whitespace-nowrap">With bandishes ({populatedCount})</span>
                  </button>
                )}

                {/* Count-Aware Thaat Selector (Full-width on < sm so count is never truncated) */}
                {thaatOptions.length > 1 && (
                  <div className="relative w-full sm:w-auto sm:min-w-[160px]">
                    <label htmlFor="raags-thaat-select" className="sr-only">
                      Filter by Scale Family (Thaat)
                    </label>
                    <select
                      id="raags-thaat-select"
                      value={activeThaat}
                      onChange={(e) => updateThaat(e.target.value)}
                      className={`w-full sm:w-auto min-h-[42px] sm:min-h-0 sm:h-8 pl-3.5 sm:pl-3 pr-8 rounded-full text-sm sm:text-xs font-bold bg-m3-surface-container/60 md:bg-white dark:bg-m3-surface-dark/70 md:dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60 cursor-pointer transition-colors ${FOCUS_RING}`}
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
              scrollable
              className="!flex md:!inline-flex w-full md:w-auto shrink-0"
              buttonClassName="flex-1 md:flex-initial min-h-[36px] md:min-h-[32px] px-2.5 sm:px-3"
              value={sortBy}
              onChange={updateSort}
              options={[
                { value: "name", label: "A–Z" },
                { value: "count", label: "Most Bandishes" },
                { value: "samay", label: "By Samay" },
              ]}
            />
          </div>

          {/* Row 3: Samay (Time of Day) + Ritus (Seasons) Pills — wrap cleanly inside mobile drawer (no clipped half-pills), horizontal edge-fade strip on md+ */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              ref={samayStripRef}
              onScroll={syncStripFade}
              role="group"
              aria-label="Filter by Time of Day (Samay) and Season (Ritu)"
              style={
                !mobileFiltersOpen && stripMaskImage
                  ? { maskImage: stripMaskImage, WebkitMaskImage: stripMaskImage }
                  : undefined
              }
              className="flex flex-wrap md:flex-nowrap items-center gap-1.5 max-w-full md:overflow-x-auto no-scrollbar touch-pan-x overscroll-x-contain py-0.5 md:pr-2"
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
                    className={`touch-hit-expand shrink-0 inline-flex items-center gap-1.5 min-h-[34px] md:h-8 px-3 rounded-full text-xs font-bold cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING} ${
                      active
                        ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950"
                        : "bg-m3-surface-container/80 md:bg-white/80 dark:bg-m3-surface-high-dark/55 md:dark:bg-m3-surface-container-dark/90 text-gray-700 dark:text-gray-300 [@media(hover:hover)]:hover:bg-m3-surface-high/60 dark:[@media(hover:hover)]:hover:bg-m3-surface-high-dark [@media(hover:hover)]:hover:text-gray-900 dark:[@media(hover:hover)]:hover:text-white"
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
                    className="hidden md:inline-block h-4 w-px bg-m3-surface-high dark:bg-m3-surface-high-dark mx-1 shrink-0"
                  />
                  {availableRitus.map((ritu) => {
                    const active = activeSamay === ritu;
                    return (
                      <button
                        key={ritu}
                        type="button"
                        aria-pressed={active}
                        onClick={() => updateSamay(active ? "All" : ritu)}
                        className={`touch-hit-expand shrink-0 inline-flex items-center gap-1.5 min-h-[34px] md:h-8 px-3 rounded-full text-xs font-bold cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING} ${
                          active
                            ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950"
                            : "bg-m3-surface-container/80 md:bg-white/80 dark:bg-m3-surface-high-dark/55 md:dark:bg-m3-surface-container-dark/90 text-gray-700 dark:text-gray-300 [@media(hover:hover)]:hover:bg-m3-surface-high/60 dark:[@media(hover:hover)]:hover:bg-m3-surface-high-dark [@media(hover:hover)]:hover:text-gray-900 dark:[@media(hover:hover)]:hover:text-white"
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

          {/* Mobile popover footer action */}
          <div className="flex md:hidden items-center justify-between gap-2 pt-2.5 border-t border-m3-surface-high/70 dark:border-m3-surface-high-dark/70">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetAllFilters}
                className={`inline-flex items-center min-h-[42px] px-3 rounded-full text-xs font-bold text-m3-primary dark:text-m3-primary-dark active:scale-95 cursor-pointer ${FOCUS_RING}`}
              >
                Reset filters
              </button>
            ) : (
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400 tabular-nums pl-1">
                {filteredRaags.length} matching
              </span>
            )}
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className={`inline-flex items-center justify-center min-h-[42px] px-5 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 text-xs font-bold active:scale-95 transition-transform cursor-pointer tabular-nums ${FOCUS_RING}`}
            >
              Show {filteredRaags.length} raag{filteredRaags.length !== 1 ? "s" : ""}
            </button>
          </div>
        </div>
      </StickySearchToolbar>

      {/* Android-Style Right-Edge A–Z Scrubber Rail */}
      {showScrubber && (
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

      {/* --- RAAG DIRECTORY GRID (dedicated right gutter when A–Z scrubber is active on mobile/tablet) --- */}
      <div
        className={`max-w-6xl mx-auto dir-safe-x dir-safe-bottom ${
          showScrubber ? "dir-scrubber-clearance" : ""
        }`}
      >
        {filteredRaags.length === 0 ? (
          <div className="p-10 sm:p-12 rounded-[2rem] bg-white dark:bg-m3-surface-container-dark text-center space-y-4">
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
                  className={`group inline-flex items-center gap-1 min-h-[44px] sm:min-h-0 font-bold text-m3-primary dark:text-m3-primary-dark rounded-full px-1 whitespace-nowrap ${FOCUS_RING}`}
                >
                  <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">
                    Contribute to the archive
                  </span>
                  <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">→</span>
                </Link>
              </p>
              <a
                href="#raags-directory-top"
                className={`group inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-4 py-1.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-high/70 dark:bg-m3-surface-container-dark dark:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 font-bold hover:text-m3-primary dark:hover:text-m3-primary-dark ${BUTTON_MOTION} ${FOCUS_RING}`}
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
