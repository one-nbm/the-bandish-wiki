"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Fuse from "fuse.js";
import { useLenis } from "lenis/react";
import type { BookMetadata } from "@/data/books";
import { SegmentedControl } from "@/components/SegmentedControl";
import { usePreferences } from "@/components/PreferencesProvider";
import { useBookTransition } from "@/components/BookTransitionContext";

export interface DirectoryBookItem {
  book: BookMetadata;
  publishedCount: number;
  privateCount: number;
  totalCount: number;
  raagCount: number;
}

type SortMode = "count" | "name" | "year";
type EraBucket = "19th Century" | "Early 20th C." | "Modern" | "Archival";
type EraFilter = "All" | EraBucket;

const ERA_BUCKETS: readonly EraBucket[] = [
  "19th Century",
  "Early 20th C.",
  "Modern",
  "Archival",
];

interface EnrichedBookItem extends DirectoryBookItem {
  firstYear: number | null;
  eraBucket: EraBucket;
  primaryAuthor: string;
  conciseYear: string | null;
  searchAuthors: string;
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

const BUTTON_MOTION =
  "transition-[transform,background-color,border-color,color] duration-200 ease-out [@media(hover:hover)]:hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none";

function extractFirstYear(pubYear?: string | number): number | null {
  if (typeof pubYear === "number" && Number.isFinite(pubYear)) return pubYear;
  if (!pubYear) return null;
  const match = String(pubYear).match(/\b(1[5-9]\d{2}|20\d{2})\b/);
  return match ? Number.parseInt(match[1], 10) : null;
}

function classifyEra(firstYear: number | null): EraBucket {
  if (firstYear === null) return "Archival";
  if (firstYear < 1900) return "19th Century";
  if (firstYear < 1950) return "Early 20th C.";
  return "Modern";
}

function formatConciseYear(pubYear?: string | number): string | null {
  if (typeof pubYear === "number") return String(pubYear);
  if (!pubYear) return null;
  const trimmed = pubYear.trim();
  if (!trimmed) return null;
  // Compact verbose edition strings like "1984 (1st Ed.) / 1999 (2nd Ed.)" -> "1984 / 1999"
  const years = trimmed.match(/\b(1[5-9]\d{2}|20\d{2})\b/g);
  if (trimmed.length > 14 && years && years.length >= 2) {
    return `${years[0]}–${years[years.length - 1]}`;
  }
  return trimmed;
}

function getEraIcon(era: EraBucket): string {
  switch (era) {
    case "19th Century":
      return "history_edu";
    case "Early 20th C.":
      return "auto_stories";
    case "Modern":
      return "menu_book";
    case "Archival":
      return "inventory_2";
  }
}

interface BooksDirectoryClientProps {
  books: DirectoryBookItem[];
  isAdmin: boolean;
}

export default function BooksDirectoryClient({
  books,
  isAdmin,
}: BooksDirectoryClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const eraStripRef = useRef<HTMLDivElement | null>(null);
  const coverRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const { enableGlur } = usePreferences();
  const { startBookTransition, isTransitioning } = useBookTransition();
  const [transitioningSlug, setTransitioningSlug] = useState<string | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [stripFade, setStripFade] = useState({ left: false, right: false });

  const syncStripFade = useCallback(() => {
    const el = eraStripRef.current;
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

  const lenis = useLenis(() => {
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

  useEffect(() => {
    const onPageShow = () => setTransitioningSlug(null);
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  // Hydrate filters from URL params so Back navigation & shared links preserve state
  const [query, setQuery] = useState<string>(() => searchParams.get("q") || "");
  const [activeEra, setActiveEra] = useState<EraFilter>(() => {
    const raw = searchParams.get("era");
    if (raw && (ERA_BUCKETS as readonly string[]).includes(raw)) {
      return raw as EraBucket;
    }
    return "All";
  });
  const [sortBy, setSortBy] = useState<SortMode>(() => {
    const raw = searchParams.get("sort");
    if (raw === "name" || raw === "year") return raw;
    return "count";
  });

  const syncUrl = useCallback(
    (next: {
      q: string;
      era: EraFilter;
      sort: SortMode;
    }) => {
      const params = new URLSearchParams();
      if (next.q.trim()) params.set("q", next.q.trim());
      if (next.era !== "All") params.set("era", next.era);
      if (next.sort !== "count") params.set("sort", next.sort);
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router]
  );

  const updateQuery = useCallback(
    (val: string) => {
      setQuery(val);
      syncUrl({ q: val, era: activeEra, sort: sortBy });
    },
    [activeEra, sortBy, syncUrl]
  );

  const updateEra = useCallback(
    (val: EraFilter) => {
      setActiveEra(val);
      syncUrl({ q: query, era: val, sort: sortBy });
    },
    [query, sortBy, syncUrl]
  );

  const updateSort = useCallback(
    (val: SortMode) => {
      setSortBy(val);
      syncUrl({ q: query, era: activeEra, sort: val });
    },
    [activeEra, query, syncUrl]
  );

  const resetAllFilters = useCallback(() => {
    setQuery("");
    setActiveEra("All");
    syncUrl({ q: "", era: "All", sort: sortBy });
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

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === "/" && !isEditing) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape" && document.activeElement === searchInputRef.current) {
        if (query) {
          updateQuery("");
        } else {
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [query, updateQuery]);

  const enrichedBooks = useMemo<EnrichedBookItem[]>(() => {
    return books.map((item) => {
      const firstYear = extractFirstYear(item.book.publicationYear);
      return {
        ...item,
        firstYear,
        eraBucket: classifyEra(firstYear),
        primaryAuthor: item.book.authors?.[0] || "Archival Compilation",
        conciseYear: formatConciseYear(item.book.publicationYear),
        searchAuthors: (item.book.authors || []).join(" "),
      };
    });
  }, [books]);

  const fuse = useMemo(() => {
    return new Fuse(enrichedBooks, {
      keys: [
        { name: "book.title", weight: 3 },
        { name: "book.originalTitleDevanagari", weight: 2.5 },
        { name: "searchAuthors", weight: 2.2 },
        { name: "book.publisher", weight: 1.4 },
        { name: "book.description", weight: 0.8 },
        { name: "book.language", weight: 0.8 },
      ],
      threshold: 0.35,
      ignoreLocation: true,
    });
  }, [enrichedBooks]);

  const availableEras = useMemo(() => {
    const present = new Set(enrichedBooks.map((b) => b.eraBucket));
    return ERA_BUCKETS.filter((era) => present.has(era));
  }, [enrichedBooks]);

  const filteredBooks = useMemo(() => {
    const trimmed = query.trim();
    let list: EnrichedBookItem[];
    if (trimmed) {
      list = fuse.search(trimmed).map((res) => res.item);
    } else {
      list = [...enrichedBooks];
    }

    if (activeEra !== "All") {
      list = list.filter((b) => b.eraBucket === activeEra);
    }

    list.sort((a, b) => {
      if (sortBy === "count") {
        if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
        return a.book.title.localeCompare(b.book.title);
      }
      if (sortBy === "year") {
        const ya = a.firstYear ?? 9999;
        const yb = b.firstYear ?? 9999;
        if (ya !== yb) return ya - yb;
        return a.book.title.localeCompare(b.book.title);
      }
      return a.book.title.localeCompare(b.book.title);
    });

    return list;
  }, [activeEra, enrichedBooks, fuse, query, sortBy]);

  const totalVisibleBandishes = useMemo(
    () => filteredBooks.reduce((sum, b) => sum + b.totalCount, 0),
    [filteredBooks]
  );

  const activeFacetCount =
    (activeEra !== "All" ? 1 : 0) + (sortBy !== "count" ? 1 : 0);

  const hasActiveFilters = Boolean(query.trim()) || activeEra !== "All";

  const stripMaskImage =
    stripFade.left && stripFade.right
      ? "linear-gradient(to right, transparent, black 20px, black calc(100% - 20px), transparent)"
      : stripFade.right
        ? "linear-gradient(to right, black calc(100% - 24px), transparent)"
        : stripFade.left
          ? "linear-gradient(to right, transparent, black 24px)"
          : undefined;

  const handleOpenBook = useCallback(
    (e: React.MouseEvent, book: BookMetadata) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      const bookUrl = `/book/${book.slug}`;
      if (isTransitioning || transitioningSlug) return;
      const coverEl = coverRefs.current[book.slug];
      if (coverEl) {
        const rect = coverEl.getBoundingClientRect();
        setTransitioningSlug(book.slug);
        startBookTransition({
          book,
          startRect: rect,
          url: bookUrl,
        });
      } else {
        router.push(bookUrl);
      }
    },
    [isTransitioning, router, startBookTransition, transitioningSlug]
  );

  const scrollToTop = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault();
      if (lenis) {
        lenis.scrollTo(0, { duration: 0.7 });
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [lenis]
  );

  const renderCard = (item: EnrichedBookItem) => {
    const { book, publishedCount, privateCount, totalCount, raagCount } = item;
    const bookHref = `/book/${book.slug}`;
    const coverHidden = transitioningSlug === book.slug && isTransitioning;

    return (
      <article
        key={book.slug}
        onClick={(e) => handleOpenBook(e, book)}
        className="dir-card-hover group relative cursor-pointer bg-white dark:bg-m3-surface-container-dark p-4 sm:p-6 rounded-[1.5rem] border border-m3-surface-high/80 dark:border-m3-surface-high-dark [@media(hover:hover)]:hover:border-m3-primary/50 dark:[@media(hover:hover)]:hover:border-m3-primary-dark/50 flex flex-col justify-between gap-3.5 sm:gap-4"
      >
        <div className="space-y-3 sm:space-y-3.5">
          {/* Top Row: Cover Thumbnail + Bold Title + Quiet Bandish Count Metric */}
          <div className="flex items-start justify-between gap-2.5 sm:gap-3">
            <div className="flex items-start gap-3 sm:gap-3.5 min-w-0 flex-1">
              <div
                ref={(el) => {
                  coverRefs.current[book.slug] = el;
                }}
                className={`relative w-10 h-[56px] sm:w-11 sm:h-[62px] rounded-[4px] shrink-0 border border-black/15 dark:border-white/10 overflow-hidden flex items-center justify-center transition-all duration-300 [@media(hover:hover)]:group-hover:scale-105 ${
                  coverHidden ? "opacity-0" : "opacity-100"
                }`}
                style={{ background: book.coverTheme.primaryBg }}
              >
                {book.coverImage ? (
                  <Image
                    src={book.coverImage}
                    alt={`${book.title} cover`}
                    fill
                    sizes="64px"
                    unoptimized
                    className="object-cover object-center pointer-events-none"
                  />
                ) : (
                  <>
                    <div
                      className="absolute inset-0.5 rounded-[2px] border opacity-60 pointer-events-none"
                      style={{ borderColor: book.coverTheme.goldTrim }}
                    />
                    <span
                      className="material-symbols-rounded text-lg relative z-10"
                      style={{ color: book.coverTheme.goldTrim }}
                      aria-hidden="true"
                    >
                      auto_stories
                    </span>
                  </>
                )}
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-r from-black/45 via-black/15 to-transparent pointer-events-none" />
                <div className="absolute inset-0 bg-gradient-to-tr from-black/15 via-transparent to-white/15 pointer-events-none" />
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="text-lg md:text-xl font-bold text-gray-900 dark:text-white leading-snug text-balance [overflow-wrap:break-word]">
                  <Link
                    href={bookHref}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenBook(e, book);
                    }}
                    className={`[@media(hover:hover)]:hover:text-m3-primary dark:[@media(hover:hover)]:hover:text-m3-primary-dark transition-colors rounded-lg ${FOCUS_RING}`}
                  >
                    {book.title}
                  </Link>
                </h3>
                {book.originalTitleDevanagari &&
                  book.originalTitleDevanagari !== book.title && (
                    <p
                      lang="hi"
                      className="text-xs font-medium text-gray-600 dark:text-gray-400 mt-0.5 truncate"
                    >
                      {book.originalTitleDevanagari}
                    </p>
                  )}
              </div>
            </div>

            <span
              title={`${totalCount.toLocaleString()} documented ${
                totalCount === 1 ? "bandish" : "bandishes"
              }${isAdmin && privateCount > 0 ? ` (${publishedCount.toLocaleString()} public)` : ""}`}
              className="inline-flex items-center gap-1 text-gray-600 dark:text-gray-400 shrink-0 pt-0.5 sm:pt-1 tabular-nums"
            >
              <span className="material-symbols-rounded text-[1.1rem]" aria-hidden="true">
                library_music
              </span>
              <span className="text-xs font-semibold leading-none">
                {totalCount.toLocaleString()}
              </span>
            </span>
          </div>

          {/* Concise Archival Summary */}
          {book.description && (
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 line-clamp-2 leading-relaxed">
              {book.description}
            </p>
          )}

          {/* Borderless Tinted M3 Metadata Pills (mirrors RaagCard palette & click-to-filter) */}
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                updateQuery(query.trim() === item.primaryAuthor ? "" : item.primaryAuthor);
              }}
              title={`Filter by ${item.primaryAuthor}`}
              className={`dir-touch-pill inline-flex items-center bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/10 [@media(hover:hover)]:hover:bg-m3-tertiary/20 dark:[@media(hover:hover)]:hover:bg-m3-tertiary-dark/20 text-m3-tertiary dark:text-m3-tertiary-dark px-3 py-1.5 rounded-2xl text-xs sm:text-sm font-bold tracking-wide transition duration-200 text-left [@media(hover:hover)]:hover:scale-105 active:scale-95 max-w-full min-w-0 cursor-pointer ${FOCUS_RING}`}
            >
              <span className="truncate">{item.primaryAuthor}</span>
            </button>

            {item.conciseYear && (
              <button
                type="button"
                title={String(book.publicationYear || "")}
                onClick={(e) => {
                  e.stopPropagation();
                  updateEra(activeEra === item.eraBucket ? "All" : item.eraBucket);
                }}
                className={`dir-touch-pill inline-flex items-center gap-1 bg-m3-secondary/10 dark:bg-m3-secondary-dark/10 [@media(hover:hover)]:hover:bg-m3-secondary/20 dark:[@media(hover:hover)]:hover:bg-m3-secondary-dark/20 text-m3-secondary dark:text-m3-secondary-dark px-3 py-1.5 rounded-2xl text-xs sm:text-sm font-bold tracking-wide transition duration-200 text-left [@media(hover:hover)]:hover:scale-105 active:scale-95 whitespace-nowrap cursor-pointer ${FOCUS_RING}`}
              >
                <span className="material-symbols-rounded text-[15px] shrink-0" aria-hidden="true">
                  {getEraIcon(item.eraBucket)}
                </span>
                <span>{item.conciseYear}</span>
              </button>
            )}

            {raagCount > 0 && (
              <span className="inline-flex items-center bg-m3-primary/10 dark:bg-m3-primary-dark/12 text-m3-primary dark:text-m3-primary-dark px-3 py-1.5 rounded-2xl text-xs sm:text-sm font-bold tracking-wide whitespace-nowrap tabular-nums">
                {raagCount.toLocaleString()} {raagCount === 1 ? "Raag" : "Raags"}
              </span>
            )}
          </div>
        </div>

        {/* Bottom Row: Adaptive CTA (always visible on mobile & touch tablets) + Admin Draft Indicator */}
        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <Link
            href={bookHref}
            onClick={(e) => {
              e.stopPropagation();
              handleOpenBook(e, book);
            }}
            className={`dir-cta-reveal group/link inline-flex items-center text-m3-primary dark:text-m3-primary-dark text-sm font-bold transition-opacity duration-200 w-fit rounded-lg ${FOCUS_RING}`}
          >
            <span className="[@media(hover:hover)]:group-hover/link:underline">Explore Book</span>
            <span
              className="material-symbols-rounded text-[1.15rem] ml-1 transition-transform duration-200 [@media(hover:hover)]:group-hover/link:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover/link:translate-x-0"
              aria-hidden="true"
            >
              arrow_forward
            </span>
          </Link>

          {isAdmin && privateCount > 0 && (
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 tabular-nums whitespace-nowrap">
              {publishedCount.toLocaleString()} public · {privateCount.toLocaleString()} drafts
            </span>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="w-full">
      {/* --- STICKY SEARCH & FILTER HEADER WITH COMPRESSED 6-OCTAVE PROGRESSIVE GLUR --- */}
      <div className="dir-sticky-header sticky top-0 z-40 mb-4 md:mb-6">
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
            {/* Row 1: Back Button + Pill Search Input */}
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
                  aria-label="Search books by title, Devanagari title, author, or publisher"
                  placeholder="Search title, author, or publisher..."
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
            </div>

            {/* Mobile Compact Summary + Filters & Sort Toggle (< md) */}
            <div className="flex md:hidden items-center justify-between gap-2 px-1 text-xs">
              <p
                role="status"
                aria-live="polite"
                aria-atomic="true"
                className="text-gray-600 dark:text-gray-400 font-medium whitespace-nowrap tabular-nums"
              >
                <span className="font-bold text-gray-900 dark:text-white">
                  {filteredBooks.length}
                </span>{" "}
                book{filteredBooks.length !== 1 ? "s" : ""}
                <span className="mx-1.5 opacity-30">·</span>
                <span className="font-bold text-gray-900 dark:text-white">
                  {totalVisibleBandishes.toLocaleString()}
                </span>{" "}
                bandish{totalVisibleBandishes !== 1 ? "es" : ""}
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
                  aria-controls="books-mobile-filters"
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
                  <span>Filter &amp; Sort</span>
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
              id="books-mobile-filters"
              className={`${mobileFiltersOpen ? "flex" : "hidden"} md:flex flex-col gap-2.5 md:gap-3`}
            >
              {/* Row 2: Distilled Summary (md+) + Sort SegmentedControl */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 px-1 md:px-2 pt-0.5 text-xs md:text-sm">
                <div className="hidden md:flex flex-wrap items-center gap-2">
                  <p
                    role="status"
                    aria-live="polite"
                    aria-atomic="true"
                    className="text-gray-500 dark:text-gray-400 font-medium whitespace-nowrap tabular-nums"
                  >
                    <span className="font-bold text-gray-900 dark:text-white">
                      {filteredBooks.length}
                    </span>{" "}
                    book{filteredBooks.length !== 1 ? "s" : ""}
                    <span className="mx-2 opacity-30">·</span>
                    <span className="font-bold text-gray-900 dark:text-white">
                      {totalVisibleBandishes.toLocaleString()}
                    </span>{" "}
                    bandish{totalVisibleBandishes !== 1 ? "es" : ""}
                  </p>
                </div>

                <SegmentedControl<SortMode>
                  ariaLabel="Sort books"
                  role="radiogroup"
                  size="sm"
                  surface="container"
                  className="w-full sm:w-auto shrink-0"
                  buttonClassName="dir-touch-pill flex-1 sm:flex-initial min-h-[38px] md:min-h-[32px] px-3"
                  value={sortBy}
                  onChange={updateSort}
                  options={[
                    { value: "count", label: "Most Bandishes" },
                    { value: "name", label: "A–Z" },
                    { value: "year", label: "Oldest" },
                  ]}
                />
              </div>

              {/* Row 3: Era Filter Pills with Edge-Fade Scroll Affordance */}
              {availableEras.length > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 md:px-2">
                  <div
                    ref={eraStripRef}
                    onScroll={syncStripFade}
                    role="group"
                    aria-label="Filter by publication era"
                    style={
                      stripMaskImage
                        ? { maskImage: stripMaskImage, WebkitMaskImage: stripMaskImage }
                        : undefined
                    }
                    className="flex items-center gap-1.5 max-w-full overflow-x-auto no-scrollbar touch-pan-x overscroll-x-contain py-0.5 pr-2"
                  >
                    {(["All", ...availableEras] as const).map((era) => {
                      const active = activeEra === era;
                      return (
                        <button
                          key={era}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updateEra(era)}
                          className={`dir-touch-pill shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-bold cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING} ${
                            active
                              ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950"
                              : "bg-white/80 dark:bg-m3-surface-container-dark/90 text-gray-700 dark:text-gray-300 [@media(hover:hover)]:hover:bg-m3-surface-high/60 dark:[@media(hover:hover)]:hover:bg-m3-surface-high-dark [@media(hover:hover)]:hover:text-gray-900 dark:[@media(hover:hover)]:hover:text-white"
                          }`}
                        >
                          {era !== "All" && (
                            <span
                              className="material-symbols-rounded text-[14px] shrink-0"
                              aria-hidden="true"
                            >
                              {getEraIcon(era)}
                            </span>
                          )}
                          <span>{era === "All" ? "All Eras" : era}</span>
                        </button>
                      );
                    })}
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
              )}
            </div>
          </div>
        </div>
      </div>

      {/* --- BOOK DIRECTORY GRID (aligned width & spacing with Raag Directory) --- */}
      <div className="max-w-7xl mx-auto dir-safe-x dir-safe-bottom">
        {filteredBooks.length === 0 ? (
          <div className="p-10 sm:p-12 rounded-[1.5rem] bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-center space-y-4">
            <span
              className="material-symbols-rounded text-4xl text-gray-500 dark:text-gray-400"
              aria-hidden="true"
            >
              search_off
            </span>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                No books match
                {query.trim() ? ` “${query.trim()}”` : " your current filters"}
                {activeEra !== "All" ? ` in ${activeEra}` : ""}
              </h2>
              <p className="text-sm text-gray-600 dark:text-gray-300 max-w-md mx-auto">
                Try clearing a filter or searching by author or Devanagari title.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={resetAllFilters}
                className={`inline-flex items-center min-h-[44px] px-5 py-2 rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark text-xs font-bold cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING}`}
              >
                Show all {enrichedBooks.length} books
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-8 sm:space-y-9">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
              {filteredBooks.map(renderCard)}
            </div>

            {/* Quiet Directory Footer (mirrors Raag Directory footer) */}
            <footer className="pt-8 border-t border-m3-surface-high dark:border-m3-surface-high-dark flex flex-wrap items-center justify-between gap-4 text-xs text-gray-600 dark:text-gray-400 print:hidden">
              <p className="leading-relaxed">
                Have a classical treatise or notation book to index?{" "}
                <Link
                  href="/editor"
                  className={`font-bold text-m3-primary dark:text-m3-primary-dark hover:underline rounded-full px-1 whitespace-nowrap ${FOCUS_RING}`}
                >
                  Contribute to the archive&nbsp;→
                </Link>
              </p>
              <a
                href="#books-directory-top"
                onClick={scrollToTop}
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
