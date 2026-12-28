"use client";

import React, { useState, useMemo, useCallback, useEffect, useDeferredValue, useRef } from "react";
import Link from "next/link";
import { BandishCard } from "@/components/BandishCard";
import { parseTaalList, taalMatchesFilter } from "@/utils/traditionFormatters";
import { getSummaryComposer } from "@/utils/composerVisibility";
import { SegmentedControl } from "@/components/SegmentedControl";
import { usePreferences } from "@/components/PreferencesProvider";
import { getUserRole, UserRole } from "@/app/actions";
import { createClient } from "@/utils/supabase/client";
import { fetchAllBandishes } from "@/utils/supabase/fetchAll";

// Incremental grid rendering: only a window of cards is mounted to prevent multi-column masonry layout freeze
const RENDER_BATCH = 36;

interface BookCatalogueViewProps {
  initialBandishes: any[];
  bookTitle: string;
  userRole: UserRole;
  publishedCount?: number;
  privateCount?: number;
  totalCount?: number;
}

export function BookCatalogueView({
  initialBandishes,
  bookTitle,
  userRole,
  publishedCount,
  privateCount,
  totalCount,
}: BookCatalogueViewProps) {
  const [bandishes, setBandishes] = useState<any[]>(initialBandishes);
  const [role, setRole] = useState<UserRole>(userRole);
  const isAdmin = role === "admin";

  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [activeRaag, setActiveRaag] = useState<string | null>(null);
  const [activeTaal, setActiveTaal] = useState<string | null>(null);
  const [activeComposer, setActiveComposer] = useState<string | null>(null);
  const [visibilityFilter, setVisibilityFilter] = useState<"all" | "public" | "private">("all");
  const { language, setLanguage } = usePreferences();
  const [favorites, setFavorites] = useState<string[]>([]);
  const favoritesSet = useMemo(() => new Set(favorites), [favorites]);

  // Chunked rendering state
  const [renderLimit, setRenderLimit] = useState(RENDER_BATCH);
  const [sentinelEl, setSentinelEl] = useState<HTMLDivElement | null>(null);

  const supabase = useMemo(() => createClient(), []);

  // Reset chunk window back to initial batch whenever search query or filters mutate
  useEffect(() => {
    setRenderLimit(RENDER_BATCH);
  }, [searchQuery, activeRaag, activeTaal, activeComposer, visibilityFilter]);

  // Keyboard shortcuts: Ctrl+K / Cmd+K focuses catalogue search; Esc clears or blurs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === "Escape" && document.activeElement === searchInputRef.current) {
        if (searchQuery) {
          setSearchQuery("");
        } else {
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchQuery]);

  // Synchronize composer selection from external pills (e.g. book header)
  useEffect(() => {
    const handleComposerSelect = (e: Event) => {
      const customEvent = e as CustomEvent<string | null>;
      setActiveComposer(customEvent.detail ?? null);
    };

    window.addEventListener("select-book-composer", handleComposerSelect);
    return () => {
      window.removeEventListener("select-book-composer", handleComposerSelect);
    };
  }, []);

  // Broadcast active composer change so external pill components stay synchronized
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("book-composer-changed", { detail: activeComposer })
    );
  }, [activeComposer]);

  // Keep bandishes in sync if initialBandishes prop updates
  useEffect(() => {
    if (initialBandishes && initialBandishes.length > 0) {
      setBandishes(initialBandishes);
    }
  }, [initialBandishes]);

  // Synchronize client-side auth role and ensure all compositions are loaded for admins
  useEffect(() => {
    let isCancelled = false;

    const syncRoleAndData = async () => {
      try {
        const resolvedRole = await getUserRole();
        if (!isCancelled && resolvedRole) {
          setRole(resolvedRole);
        }

        const isUserAdmin = resolvedRole === "admin";
        if (isUserAdmin) {
          // If bandishes currently does not contain private ones, query all matching bandishes
          const hasPrivate = bandishes.some((b) => b.is_published === false);
          if (!hasPrivate) {
            const cleanBookPrefix = bookTitle.split(",")[0].trim();
            const data = await fetchAllBandishes((from, to, countExact) => {
              return supabase
                .from("bandishes")
                .select("id, title, raag, raag_ang, taal, composer, tradition, lyrics, youtube_renditions, is_published, lay, book, source_type, scan_image_url, source_page, notes", countExact ? { count: 'exact' } : undefined)
                .ilike("book", `${cleanBookPrefix}%`)
                .range(from, to);
            });
            if (!isCancelled && data && data.length > 0) {
              setBandishes(data);
            }
          }
        }
      } catch (err) {
        console.error("Error synchronizing admin role in BookCatalogueView:", err);
      }
    };

    syncRoleAndData();

    return () => {
      isCancelled = true;
    };
  }, [bookTitle, supabase]);

  // Sync saved favorites from local storage / auth metadata
  useEffect(() => {
    const loadFavorites = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user?.user_metadata?.favorites) {
          setFavorites(session.user.user_metadata.favorites);
        } else {
          const localFavs = localStorage.getItem("wiki-favorites");
          if (localFavs) setFavorites(JSON.parse(localFavs));
        }
      } catch { }
    };
    loadFavorites();
  }, [supabase]);

  // Toggle favorite
  const handleToggleFavorite = useCallback(async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setFavorites((prev) => {
      const exists = prev.includes(id);
      const updated = exists ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        localStorage.setItem("wiki-favorites", JSON.stringify(updated));
      } catch { }
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          supabase.auth.updateUser({ data: { favorites: updated } }).catch(() => { });
        }
      });
      return updated;
    });
  }, [supabase]);


  // Handle filter pill clicks
  const handleToggleFilter = useCallback((key: string, value: string) => {
    if (key === "raag") {
      setActiveRaag((prev) => (prev === value ? null : value));
    } else if (key === "taal") {
      setActiveTaal((prev) => (prev === value ? null : value));
    } else if (key === "composer") {
      setActiveComposer((prev) => (prev === value ? null : value));
    }
  }, []);

  // Filter options derived from the book's bandishes
  const availableRaags = useMemo(() => {
    const set = new Set<string>();
    bandishes.forEach((b) => {
      if (!isAdmin && b.is_published === false) return;
      if (b.raag) set.add(b.raag);
    });
    return Array.from(set).sort();
  }, [bandishes, isAdmin]);

  const availableTaals = useMemo(() => {
    const set = new Set<string>();
    bandishes.forEach((b) => {
      if (!isAdmin && b.is_published === false) return;
      for (const token of parseTaalList(b.taal)) {
        set.add(token);
      }
    });
    return Array.from(set).sort();
  }, [bandishes, isAdmin]);

  const availableComposers = useMemo(() => {
    const set = new Set<string>();
    bandishes.forEach((b) => {
      if (!isAdmin && b.is_published === false) return;
      const visibleComposer = getSummaryComposer(b.composer);
      if (visibleComposer) {
        set.add(visibleComposer);
      }
    });
    return Array.from(set).sort();
  }, [bandishes, isAdmin]);

  // Client-side instant search and filtering (deferred query keeps typing lag-free on 1,900+ row books)
  const filteredBandishes = useMemo(() => {
    const query = deferredSearchQuery.trim().toLowerCase();

    return bandishes.filter((b) => {
      // 0. Non-admins should NEVER see unpublished drafts
      if (!isAdmin && b.is_published === false) return false;

      // Admin Visibility Filter
      if (isAdmin && visibilityFilter === "public" && b.is_published === false) return false;
      if (isAdmin && visibilityFilter === "private" && b.is_published !== false) return false;

      // 1. Text search query
      if (query) {
        const titleMatch = b.title?.toLowerCase().includes(query);
        const raagMatch = b.raag?.toLowerCase().includes(query);
        const taalMatch = b.taal?.toLowerCase().includes(query);
        const compMatch = b.composer?.toLowerCase().includes(query);
        const engLyrics = b.lyrics?.english?.toLowerCase().includes(query);
        const devLyrics = b.lyrics?.devanagari?.toLowerCase().includes(query);

        if (!titleMatch && !raagMatch && !taalMatch && !compMatch && !engLyrics && !devLyrics) {
          return false;
        }
      }

      // 2. Raag Filter
      if (activeRaag && b.raag !== activeRaag) return false;

      // 3. Taal Filter
      if (activeTaal && !taalMatchesFilter(b.taal, activeTaal)) return false;

      // 4. Composer Filter
      if (activeComposer && b.composer !== activeComposer) return false;

      return true;
    });
  }, [bandishes, deferredSearchQuery, activeRaag, activeTaal, activeComposer, isAdmin, visibilityFilter]);

  const hasMore = filteredBandishes.length > renderLimit;
  const visibleBandishes = useMemo(() => {
    return filteredBandishes.length > renderLimit
      ? filteredBandishes.slice(0, renderLimit)
      : filteredBandishes;
  }, [filteredBandishes, renderLimit]);

  // Load the next batch smoothly before the user reaches the bottom
  useEffect(() => {
    if (!hasMore || !sentinelEl) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRenderLimit((prev) => prev + RENDER_BATCH);
        }
      },
      { rootMargin: "0px 0px 1200px 0px" }
    );
    observer.observe(sentinelEl);
    return () => observer.disconnect();
  }, [hasMore, sentinelEl, renderLimit]);

  const hasActiveFilters = Boolean(searchQuery || activeRaag || activeTaal || activeComposer || visibilityFilter !== "all");

  const clearFilters = () => {
    setSearchQuery("");
    setActiveRaag(null);
    setActiveTaal(null);
    setActiveComposer(null);
    setVisibilityFilter("all");
  };

  const actualPublishedCount = useMemo(() => {
    return bandishes.filter((b) => b.is_published !== false).length;
  }, [bandishes]);

  const actualPrivateCount = useMemo(() => {
    return bandishes.filter((b) => b.is_published === false).length;
  }, [bandishes]);

  const actualTotalCount = bandishes.length;

  return (
    <section id="book-catalogue-section" className="w-full pt-12 md:pt-16 animate-page-enter scroll-mt-24">
      {/* Catalogue Header & Controls Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2.5 tracking-tight">
            <span className="material-symbols-rounded text-m3-primary dark:text-m3-primary-dark text-[1.7rem]" aria-hidden="true">
              library_music
            </span>
            <span>Compositions in this Book</span>
          </h2>
          {isAdmin ? (
            hasActiveFilters ? (
              <p
                role="status"
                aria-live="polite"
                className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1 font-medium text-pretty tabular-nums"
              >
                Showing{" "}
                <span className="font-bold text-gray-900 dark:text-white">
                  {filteredBandishes.length.toLocaleString()}
                </span>{" "}
                of {actualTotalCount.toLocaleString()} bandishes ({actualPublishedCount.toLocaleString()} public, {actualPrivateCount.toLocaleString()} drafts) from {bookTitle}
              </p>
            ) : (
              <p
                role="status"
                aria-live="polite"
                className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1 font-medium text-pretty tabular-nums"
              >
                Showing{" "}
                <span className="font-bold text-gray-900 dark:text-white">
                  {actualPublishedCount.toLocaleString()}
                </span>{" "}
                published bandish{actualPublishedCount !== 1 ? "es" : ""}{" "}
                {actualPrivateCount > 0 && (
                  <>
                    and{" "}
                    <span className="font-bold text-amber-700 dark:text-amber-400">
                      {actualPrivateCount.toLocaleString()}
                    </span>{" "}
                    draft{actualPrivateCount !== 1 ? "s" : ""}{" "}
                  </>
                )}
                from {bookTitle}
              </p>
            )
          ) : (
            <p
              role="status"
              aria-live="polite"
              className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1 font-medium text-pretty tabular-nums"
            >
              Showing{" "}
              <span className="font-bold text-gray-900 dark:text-white">
                {filteredBandishes.length.toLocaleString()}
              </span>{" "}
              of {actualPublishedCount.toLocaleString()} published bandish{actualPublishedCount !== 1 ? "es" : ""} from {bookTitle}
            </p>
          )}
        </div>

        {/* Controls Pill: Visibility Toggle for Admins & Script Preferences */}
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          {/* Admin Visibility Toggle */}
          {isAdmin && actualPrivateCount > 0 && (
            <SegmentedControl<"all" | "public" | "private">
              ariaLabel="Filter compositions by visibility"
              size="xs"
              surface="white"
              value={visibilityFilter}
              onChange={setVisibilityFilter}
              options={[
                { value: "all", label: `All (${actualTotalCount.toLocaleString()})` },
                { value: "public", label: `Public (${actualPublishedCount.toLocaleString()})` },
                {
                  value: "private",
                  label: `Drafts (${actualPrivateCount.toLocaleString()})`,
                  activePillClassName: "bg-amber-500",
                  activeTextClassName: "text-white",
                  inactiveTextClassName:
                    "text-amber-700 dark:text-amber-400 hover:text-amber-900 dark:hover:text-amber-300 hover:bg-amber-500/10",
                },
              ]}
            />
          )}

          {/* Script Preferences Pill */}
          <SegmentedControl<"english" | "devanagari">
            ariaLabel="Lyrics script preference"
            size="xs"
            surface="white"
            value={language}
            onChange={setLanguage}
            options={[
              { value: "english", label: "English" },
              { value: "devanagari", label: "देवनागरी" },
            ]}
          />
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 mb-7">
        {/* Search Input (aligned with /raags & /books pill search input) */}
        <div className="relative w-full group">
          <span className="absolute inset-y-0 left-4 md:left-5 flex items-center pointer-events-none text-gray-500 dark:text-gray-400 group-focus-within:text-m3-primary dark:group-focus-within:text-m3-primary-dark transition-colors">
            <span className="material-symbols-rounded text-xl" aria-hidden="true">search</span>
          </span>
          <input
            ref={searchInputRef}
            type="search"
            enterKeyHint="search"
            aria-label={`Search bandishes in ${bookTitle}`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${(isAdmin ? actualTotalCount : actualPublishedCount).toLocaleString()} bandishes in ${bookTitle}... (Ctrl+K)`}
            className="w-full min-h-[48px] pl-12 md:pl-14 pr-12 py-3 rounded-full bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-sm sm:text-base font-medium focus:border-m3-primary dark:focus:border-m3-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark transition-colors [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search query"
              onClick={() => {
                setSearchQuery("");
                searchInputRef.current?.focus();
              }}
              className="absolute inset-y-0 right-1.5 flex items-center justify-center w-10 h-10 my-auto rounded-full text-gray-600 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
            >
              <span className="material-symbols-rounded text-lg" aria-hidden="true">close</span>
            </button>
          )}
        </div>

        {/* Quick Filter Chips (borderless tonal pills matching /raags & /books) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 no-scrollbar text-xs">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 h-8 px-3 rounded-full bg-m3-error/12 dark:bg-m3-error-dark/18 text-m3-error dark:text-m3-error-dark font-bold hover:bg-m3-error/20 dark:hover:bg-m3-error-dark/28 shrink-0 transition-[transform,background-color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
            >
              <span className="material-symbols-rounded text-sm" aria-hidden="true">filter_alt_off</span>
              <span>Clear All</span>
            </button>
          )}

          {/* Active filter badges */}
          {activeRaag && (
            <button
              type="button"
              onClick={() => setActiveRaag(null)}
              aria-label={`Remove Raag filter: ${activeRaag}`}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 font-bold shrink-0 transition-[transform,opacity] duration-200 hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
            >
              <span>Raag: {activeRaag}</span>
              <span className="material-symbols-rounded text-sm" aria-hidden="true">close</span>
            </button>
          )}

          {activeTaal && (
            <button
              type="button"
              onClick={() => setActiveTaal(null)}
              aria-label={`Remove Taal filter: ${activeTaal}`}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-m3-secondary dark:bg-m3-secondary-dark text-white dark:text-gray-950 font-bold shrink-0 transition-[transform,opacity] duration-200 hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
            >
              <span>Taal: {activeTaal}</span>
              <span className="material-symbols-rounded text-sm" aria-hidden="true">close</span>
            </button>
          )}

          {activeComposer && (
            <button
              type="button"
              onClick={() => setActiveComposer(null)}
              aria-label={`Remove Composer filter: ${activeComposer}`}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-m3-tertiary dark:bg-m3-tertiary-dark text-white dark:text-gray-950 font-bold shrink-0 transition-[transform,opacity] duration-200 hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
            >
              <span>Composer: {activeComposer}</span>
              <span className="material-symbols-rounded text-sm" aria-hidden="true">close</span>
            </button>
          )}

          {/* Suggested Quick Raag Chips (Top 8) */}
          {!activeRaag && availableRaags.slice(0, 8).map((raag) => (
            <button
              key={`quick-raag-${raag}`}
              type="button"
              onClick={() => setActiveRaag(raag)}
              className="inline-flex items-center h-8 px-3 rounded-full bg-white/85 dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-300 font-bold hover:bg-m3-surface-high/70 dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white shrink-0 transition-[transform,background-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
            >
              {raag}
            </button>
          ))}
        </div>
      </div>

      {/* Compositions Grid */}
      {filteredBandishes.length > 0 ? (
        <>
          <div className="columns-1 md:columns-2 lg:columns-3 gap-4">
            {visibleBandishes.map((bandish, index) => (
              <BandishCard
                key={bandish.id}
                bandish={bandish}
                index={index}
                isFavorited={favoritesSet.has(bandish.id)}
                language={language}
                isSearching={Boolean(deferredSearchQuery)}
                disableEntranceAnimation={true}
                linkDirectly={true}
                onToggleFavorite={handleToggleFavorite}
                onToggleFilter={handleToggleFilter}
              />
            ))}
          </div>

          {/* Incremental Chunk Loading Sentinel & Manual Fallback */}
          {hasMore && (
            <div
              ref={setSentinelEl}
              className="w-full py-10 flex flex-col items-center justify-center gap-3 mt-4"
            >
              <div className="flex items-center gap-2.5 text-xs font-semibold text-gray-600 dark:text-gray-400 tabular-nums">
                <span className="w-4 h-4 border-2 border-m3-primary/30 dark:border-m3-primary-dark/30 border-t-m3-primary dark:border-t-m3-primary-dark rounded-full animate-spin" aria-hidden="true" />
                <span>
                  Loading more compositions... ({visibleBandishes.length.toLocaleString()} of {filteredBandishes.length.toLocaleString()} shown)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRenderLimit((prev) => prev + RENDER_BATCH)}
                className="min-h-[40px] px-5 py-2 rounded-full text-xs font-bold text-gray-800 dark:text-gray-200 bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60 transition-[transform,border-color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
              >
                Load next {Math.min(RENDER_BATCH, filteredBandishes.length - visibleBandishes.length)} bandishes
              </button>
            </div>
          )}

          {/* Quiet Footer matching /books & /raags */}
          <footer className="mt-12 pt-8 border-t border-m3-surface-high dark:border-m3-surface-high-dark flex flex-wrap items-center justify-between gap-4 text-xs text-gray-600 dark:text-gray-400">
            <p className="leading-relaxed">
              Exploring the archive?{" "}
              <Link
                href="/books"
                className="group inline-flex items-center gap-1 font-bold text-m3-primary dark:text-m3-primary-dark rounded-full px-1 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
              >
                <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">Browse all books</span>
                <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">→</span>
              </Link>
            </p>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="group inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[36px] px-3.5 py-1.5 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60 text-gray-800 dark:text-gray-200 font-bold hover:text-m3-primary dark:hover:text-m3-primary-dark transition-[transform,border-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
            >
              <span
                className="material-symbols-rounded text-base transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:transform-none"
                aria-hidden="true"
              >
                arrow_upward
              </span>
              <span>Back to top</span>
            </button>
          </footer>
        </>
      ) : (
        /* Open Unboxed Empty Search State */
        <div className="flex flex-col items-center justify-center py-14 px-4 text-center space-y-3">
          <span className="material-symbols-rounded text-4xl text-gray-400 dark:text-gray-500" aria-hidden="true">search_off</span>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              No compositions found
            </h3>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 max-w-sm">
              No bandishes in {bookTitle} match your current search query or active filters.
            </p>
          </div>
          <button
            type="button"
            onClick={clearFilters}
            className="min-h-[44px] px-5 py-2 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 text-xs font-bold hover:opacity-90 transition-[transform,opacity] duration-200 hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
          >
            Clear All Filters
          </button>
        </div>
      )}
    </section>
  );
}
