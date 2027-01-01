"use client";

import { useState, useEffect, useMemo, useRef, useCallback, useDeferredValue } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Fuse from "fuse.js";
import { createClient } from "@/utils/supabase/client";
import { getUserRole, UserRole } from "@/app/actions";
import WelcomeScreen, {
  type SampleBandishExcerpt,
  type HeroSearchMatch,
  type TopRaagCount,
  type WelcomeRaagRecord,
  type InitialFeaturedRaag,
} from "@/components/WelcomeScreen";
import { BandishCard } from "@/components/BandishCard";
import { BandishModal } from "@/components/BandishModal";
import BandishFormModal from "@/components/BandishFormModal";
import MergeBandishModal from "@/components/MergeBandishModal";
import PublicBandishSubmitModal from "@/components/PublicBandishSubmitModal";
import {
  ArchiveFilterPanel,
  compileFilterGroups,
  matchesCompiledFilters,
} from "@/components/ArchiveFilterPanel";
import { StickySearchToolbar } from "@/components/StickySearchToolbar";
import { AdaptiveFilterChip, RemovableFilterChip } from "@/components/AdaptiveChip";
import { WikiPageHeader } from "@/components/WikiPageHeader";
import { motion, AnimatePresence } from "framer-motion";
import { ReactLenis, useLenis } from 'lenis/react';
import { LENIS_OPTIONS } from '@/components/SmoothScrolling';
import { stepCardIndex, pickFirstVisibleIndex, pickHorizontalNeighbor, computeScrollDelta } from "@/lib/cardNavigation";
import { getSummaryComposer } from "@/utils/composerVisibility";
import {
  CANONICAL_LAY_PRESETS,
  CANONICAL_TAALS,
  normalizeLayItem,
  parseTaalList,
} from "@/utils/traditionFormatters";
import { fetchAllBandishes } from "@/utils/supabase/fetchAll";
import { useToast } from "@/components/ToastProvider";
import { usePreferences } from "@/components/PreferencesProvider";
import { sanitizeBandishScans } from "@/data/books";
import { acquireScrollLock } from "@/utils/scrollLock";

// Keyboard navigation: breathing room kept between a highlighted card and the sticky header / viewport bottom
const KB_SCROLL_TOP_GAP = 36;
const KB_SCROLL_BOTTOM_GAP = 24;
const KB_SCROLL_DURATION = 0.4;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
// Incremental grid rendering: only a window of cards is mounted so hover/style/paint cost stays flat as the library grows
const RENDER_BATCH = 36;
const RENDER_PREFETCH_MARGIN = 12;
// Flat M3E tonal keycap used by the keyboard hints (zero shadows)
const KBD_CAP_CLASS = "inline-flex items-center justify-center min-w-[1.35rem] h-[1.35rem] px-1.5 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark font-sans text-[0.68rem] font-bold leading-none text-gray-700 dark:text-gray-300";

// Session-scoped in-memory archive cache (prevents re-downloading the full archive on back-navigation)
const ARCHIVE_CACHE_TTL_MS = 3 * 60 * 1000;
let archiveSessionCache: { role: UserRole; data: Record<string, unknown>[]; ts: number } | null = null;
const HOME_BANDISH_COLUMNS =
  "id, title, raag, raag_ang, taal, lay, composer, tradition, book, source_page, source_type, scan_image_url, notes, lyrics, lyric_versions, youtube_renditions, contributor, is_published";

export interface InitialWelcomeData {
  totalBandishes: number;
  totalRaags: number;
  audioCount: number;
  totalRenditions: number;
  bookCount: number;
  raagCounts: Record<string, number>;
  topRaags: TopRaagCount[];
  featuredSample: SampleBandishExcerpt | null;
  initialRaags: WelcomeRaagRecord[];
  initialFeaturedRaag: InitialFeaturedRaag | null;
}

export default function HomeClient({
  initialWelcome,
}: {
  initialWelcome?: InitialWelcomeData;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { showToast } = useToast();
  const {
    language,
    enableGlur,
    showUnpublished,
    setShowUnpublished,
    isSettingsOpen,
    closeSettings,
  } = usePreferences();

  // --- 1. SEARCH & FILTER STATES ---
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [activeFilters, setActiveFilters] = useState<{ key: string, value: string }[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const favoritesRef = useRef<string[]>(favorites);
  
  useEffect(() => {
    favoritesRef.current = favorites;
  }, [favorites]);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [hasStartedBrowsing, setHasStartedBrowsing] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [isUrlHydrated, setIsUrlHydrated] = useState(false);
  const [isInitialUrlBrowse, setIsInitialUrlBrowse] = useState(false);
  if (
    hasStartedBrowsing &&
    !hasSearched &&
    (query.trim() !== "" || activeFilters.length > 0 || showFavoritesOnly)
  ) {
    setHasSearched(true);
  }

  // --- 2. DATA STATES ---
  const [baseData, setBaseData] = useState<any[]>([]);
  const [isArchiveLoading, setIsArchiveLoading] = useState(true);
  const [archiveError, setArchiveError] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [userRole, setUserRole] = useState<UserRole>("viewer");
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  const [contributorName, setContributorName] = useState("The Bandish Wiki");

  // --- 3. MODAL VISIBILITY STATES ---
  const [selectedBandish, setSelectedBandish] = useState<any | null>(null);
  const [isModalAnimating, setIsModalAnimating] = useState(false);
  const [selectedBandishRect, setSelectedBandishRect] = useState<DOMRect | null>(null);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isPublicSubmitOpen, setIsPublicSubmitOpen] = useState(false);
  const [editingBandish, setEditingBandish] = useState<any | null>(null);
  const [editingVersionId, setEditingVersionId] = useState<string>("primary");
  const [mergingBandish, setMergingBandish] = useState<any | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ message: string, onConfirm: () => void } | null>(null);
  // Keyboard-highlighted card lives in refs (never React state) so arrow keys cause zero re-renders of the grid
  const activeCardRef = useRef<{ id: string; el: HTMLElement } | null>(null);
  const processedDataRef = useRef<any[]>([]);
  const headerRef = useRef<HTMLDivElement>(null);
  const filterAreaRef = useRef<HTMLDivElement>(null);
  const scrollDestRef = useRef<number | null>(null);
  const lenis = useLenis();
  const lenisRef = useRef(lenis);
  useEffect(() => {
    lenisRef.current = lenis;
  }, [lenis]);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [renderLimit, setRenderLimit] = useState(RENDER_BATCH);
  const renderLimitRef = useRef(RENDER_BATCH);
  const [sentinelEl, setSentinelEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    renderLimitRef.current = renderLimit;
  }, [renderLimit]);

  const enterBrowseMode = useCallback(() => {
    setHasStartedBrowsing(true);
    window.dispatchEvent(new Event("start-browsing"));
  }, []);

  // Hydrate browse mode, query, favorites, and filters from URL on mount and Back/Forward
  useEffect(() => {
    const readFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const qParam = params.get("q") || "";
      const favParam = params.get("favorites") === "1";
      const filterParams = params
        .getAll("filter")
        .map((raw) => {
          const sep = raw.indexOf(":");
          if (sep <= 0) return null;
          return { key: raw.slice(0, sep), value: raw.slice(sep + 1) };
        })
        .filter((f): f is { key: string; value: string } => Boolean(f && f.value));
      const browseParam =
        params.get("view") === "browse" ||
        Boolean(qParam) ||
        favParam ||
        filterParams.length > 0;

      setQuery(qParam);
      setShowFavoritesOnly(favParam);
      setActiveFilters(filterParams);
      setHasStartedBrowsing(browseParam);
      if (browseParam) {
        window.dispatchEvent(new Event("start-browsing"));
      } else {
        window.dispatchEvent(new Event("reset-browsing"));
      }
      setIsInitialUrlBrowse((prev) => prev || browseParam);
      setIsUrlHydrated(true);
    };

    readFromUrl();
    window.addEventListener("popstate", readFromUrl);
    return () => window.removeEventListener("popstate", readFromUrl);
  }, []);

  // Sync browse state back into the URL so Back/Forward and reloads never wipe progress
  useEffect(() => {
    if (!isUrlHydrated) return;
    const params = new URLSearchParams();
    if (hasStartedBrowsing) params.set("view", "browse");
    const trimmed = deferredQuery.trim();
    if (trimmed) params.set("q", trimmed);
    if (showFavoritesOnly) params.set("favorites", "1");
    for (const f of activeFilters) {
      params.append("filter", `${f.key}:${f.value}`);
    }
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [isUrlHydrated, hasStartedBrowsing, deferredQuery, showFavoritesOnly, activeFilters]);

  // --- 5. EFFECTS ---
  const loadArchiveData = useCallback(async (forceRefresh = false) => {
    setIsArchiveLoading(true);
    setArchiveError(false);
    try {
      const role = await getUserRole();
      setUserRole(role);
      const isAdministrator = role === "admin";
      setIsAdmin(isAdministrator);

      if (
        !forceRefresh &&
        archiveSessionCache &&
        archiveSessionCache.role === role &&
        Date.now() - archiveSessionCache.ts < ARCHIVE_CACHE_TTL_MS
      ) {
        setBaseData(archiveSessionCache.data);
        setIsMounted(true);
        setIsArchiveLoading(false);
        return;
      }

      let data: Record<string, unknown>[] | null = null;

      // Public visitors read from cached /api/archive (CDN + Next.js Data Cache = 0 Supabase egress on hits)
      if (!isAdministrator) {
        try {
          const resp = await fetch("/api/archive");
          if (resp.ok) {
            const json = await resp.json();
            if (Array.isArray(json?.data)) {
              data = json.data;
            }
          }
        } catch {
          // Fall back to direct Supabase fetch below
        }
      }

      if (!data) {
        data = await fetchAllBandishes((from, to, countExact) => {
          let q = supabase
            .from('bandishes')
            .select(HOME_BANDISH_COLUMNS, countExact ? { count: 'exact' } : undefined);
          if (!isAdministrator) {
            q = q.neq('is_published', false);
          }
          return q.order('id', { ascending: true }).range(from, to);
        });
      }

      if (data && data.length > 0) {
        const sanitized = isAdministrator
          ? [...data]
          : data.map((row) => sanitizeBandishScans(row, false));
        for (let i = sanitized.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [sanitized[i], sanitized[j]] = [sanitized[j], sanitized[i]];
        }
        archiveSessionCache = { role, data: sanitized, ts: Date.now() };
        setBaseData(sanitized);
      } else {
        setBaseData([]);
      }
      setIsMounted(true);
    } catch (err) {
      console.error("Failed to load archive data:", err);
      setArchiveError(true);
      setIsMounted(true);
    } finally {
      setIsArchiveLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadArchiveData();

    const fetchUserAndFavorites = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        setIsSignedIn(true);
        setUserEmail(session.user.email || "");
        if (session.user.user_metadata?.contributor_name) {
          setContributorName(session.user.user_metadata.contributor_name);
        }
        const userFavs = session.user.user_metadata?.favorites;
        if (Array.isArray(userFavs)) {
          setFavorites(userFavs);
        } else {
          // fallback to local storage if no user metadata yet
          const savedFavs = localStorage.getItem("wiki-favorites");
          if (savedFavs) { try { setFavorites(JSON.parse(savedFavs)); } catch { } }
        }
      } else {
        setIsSignedIn(false);
        const savedFavs = localStorage.getItem("wiki-favorites");
        if (savedFavs) { try { setFavorites(JSON.parse(savedFavs)); } catch { } }
      }
    };

    fetchUserAndFavorites();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setIsSignedIn(true);
        setUserEmail(session.user.email || "");
        if (session.user.user_metadata?.contributor_name) {
          setContributorName(session.user.user_metadata.contributor_name);
        }
      } else {
        setIsSignedIn(false);
        setUserEmail("");
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase, loadArchiveData]);

  // Lock Background Scrolling (BandishModal & WikiInfoModal manage their own lock through exit animations)
  useEffect(() => {
    if (!(isAddOpen || editingBandish || mergingBandish)) return;
    return acquireScrollLock();
  }, [isAddOpen, editingBandish, mergingBandish]);

  const topRaags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of baseData) {
      if (b.is_published === false) continue;
      const r = (b.raag || "").trim();
      if (!r) continue;
      counts.set(r, (counts.get(r) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => (b.count !== a.count ? b.count - a.count : a.name.localeCompare(b.name)))
      .slice(0, 12);
  }, [baseData]);

  const welcomeSummary = useMemo(() => {
    const pub = baseData.filter((b) => b.is_published !== false);
    const raagsSet = new Set<string>();
    const raagCounts: Record<string, number> = {};
    const booksSet = new Set<string>();
    let audioCount = 0;
    let totalRenditions = 0;
    const samples: SampleBandishExcerpt[] = [];

    for (const b of pub) {
      const raagTrimmed = (b.raag || "").trim();
      if (raagTrimmed) {
        raagsSet.add(raagTrimmed);
        const key = raagTrimmed.toLowerCase();
        raagCounts[key] = (raagCounts[key] || 0) + 1;
      }
      const bk = (b.book || "").trim();
      if (bk && bk.toLowerCase() !== "n/a") {
        booksSet.add(bk.split(",")[0].trim().toLowerCase());
      }
      const renditions = Array.isArray(b.youtube_renditions) ? b.youtube_renditions : [];
      const renditionCount = renditions.length;
      const hasAudio = renditionCount > 0;
      if (hasAudio) {
        audioCount += 1;
        totalRenditions += renditionCount;
      }

      const devRaw = (b.lyrics?.devanagari || "").trim();
      const engRaw = (b.lyrics?.english || "").trim();
      if (devRaw && engRaw) {
        const devLines = devRaw.split(/\n+/).map((s: string) => s.trim()).filter(Boolean).slice(0, 2);
        const engLines = engRaw.split(/\n+/).map((s: string) => s.trim()).filter(Boolean).slice(0, 2);
        if (devLines.length > 0 && engLines.length > 0) {
          const seenArtists = new Set<string>();
          const renditionArtists: string[] = [];
          for (const item of renditions) {
            const rawArtist = typeof item?.artist === "string" ? item.artist.trim() : "";
            if (!rawArtist) continue;
            const artistKey = rawArtist.toLowerCase();
            if (!seenArtists.has(artistKey)) {
              seenArtists.add(artistKey);
              renditionArtists.push(rawArtist);
            }
          }

          samples.push({
            id: String(b.id),
            title: b.title || "",
            raag: raagTrimmed || "Classical",
            taal: b.taal || null,
            composer: b.composer || null,
            book: b.book || null,
            notes: typeof b.notes === "string" && b.notes.trim() ? b.notes.trim() : null,
            hasAudio,
            renditionCount,
            renditionArtists,
            devanagariLines: devLines,
            englishLines: engLines,
          });
        }
      }
    }

    // Prefer recorded & well-documented samples first, sorted deterministically by ID
    samples.sort((a, b) => {
      const aFeatured = (a.renditionCount ?? 0) >= 3 ? 1 : 0;
      const bFeatured = (b.renditionCount ?? 0) >= 3 ? 1 : 0;
      if (aFeatured !== bFeatured) return bFeatured - aFeatured;
      if (a.hasAudio !== b.hasAudio) return a.hasAudio ? -1 : 1;
      return a.id.localeCompare(b.id);
    });

    return {
      totalBandishes: pub.length,
      totalRaags: raagsSet.size,
      raagCounts,
      audioCount,
      totalRenditions,
      bookCount: booksSet.size,
      sampleBandishes: samples,
    };
  }, [baseData]);

  // --- 6. HANDLERS ---
  const closeModal = () => { setSelectedBandish(null); setSelectedBandishRect(null); };
  const selectBandish = useCallback((bandish: any, rect: DOMRect) => {
    setSelectedBandish(bandish);
    setSelectedBandishRect(rect);
    setIsModalAnimating(true);
  }, []);

  const openEditModal = (bandish: any, versionId: string = "primary") => {
    setEditingVersionId(versionId || "primary");
    setEditingBandish(bandish);
    // Close the viewing modal without animation to transition smoothly to edit
    setSelectedBandish(null);
  };

  const openMergeModal = (bandish: any) => {
    setMergingBandish(bandish);
    setSelectedBandish(null);
  };

  const handleMergeSuccess = useCallback(
    ({
      targetBandish,
      deletedSourceId,
    }: {
      targetBandish: Record<string, unknown>;
      addedVersionId: string;
      deletedSourceId: string;
    }) => {
      archiveSessionCache = null;
      const targetId = String(targetBandish.id);
      setBaseData((prev) =>
        prev
          .filter((b) => b.id !== deletedSourceId)
          .map((b) => (b.id === targetId ? targetBandish : b))
      );
      setMergingBandish(null);
      setSelectedBandish(targetBandish);
      router.refresh();
      showToast({
        message: `Combined into "${String(targetBandish.title || "bandish")}" successfully!`,
        type: "success",
      });
    },
    [router, showToast]
  );

  const maxExistingId = useMemo(() => {
    const currentIds = baseData.map(b => parseInt(b.id, 10)).filter(n => !isNaN(n));
    return currentIds.length > 0 ? Math.max(...currentIds) : 0;
  }, [baseData]);

  // --- 7. DATA PROCESSING ---
  const visibleBaseData = useMemo(() => {
    let data = baseData;
    if (isAdmin && !showUnpublished) {
      data = data.filter((bandish) => bandish.is_published !== false);
    }
    if (showFavoritesOnly) data = data.filter((bandish) => favorites.includes(bandish.id));
    return data;
  }, [baseData, isAdmin, showUnpublished, showFavoritesOnly, favorites]);

  const deferredFilters = useDeferredValue(activeFilters);

  const compiledFilters = useMemo(
    () => compileFilterGroups(activeFilters),
    [activeFilters]
  );

  const compiledDeferredFilters = useMemo(
    () => compileFilterGroups(deferredFilters),
    [deferredFilters]
  );

  const preSearchData = useMemo(() => {
    if (compiledDeferredFilters.length === 0) return visibleBaseData;
    return visibleBaseData.filter((bandish) => matchesCompiledFilters(bandish, compiledDeferredFilters));
  }, [visibleBaseData, compiledDeferredFilters]);

  const trimmedDeferredQuery = deferredQuery.trim();

  // Lazily build Fuse index ONLY when there is an active search query (0ms cost during pure filter clicks)
  const fuseBandishes = useMemo(() => {
    if (!trimmedDeferredQuery) return null;
    return new Fuse(preSearchData, {
      keys: ["title", "raag", "raag_ang", "composer", "taal", "lay", "tradition", "book"],
      threshold: 0.4,
    });
  }, [preSearchData, trimmedDeferredQuery]);

  const heroLiveSearch = useMemo(() => {
    if (!trimmedDeferredQuery || hasStartedBrowsing || !fuseBandishes) {
      return { matches: [] as HeroSearchMatch[], total: 0 };
    }
    const results = fuseBandishes.search(trimmedDeferredQuery);
    const matches: HeroSearchMatch[] = results.slice(0, 5).map(({ item }) => ({
      id: String(item.id),
      title: item.title || "Untitled Bandish",
      raag: item.raag || "Classical",
      taal: item.taal || null,
      composer: item.composer || null,
      hasAudio: Array.isArray(item.youtube_renditions) && item.youtube_renditions.length > 0,
    }));
    return { matches, total: results.length };
  }, [trimmedDeferredQuery, hasStartedBrowsing, fuseBandishes]);

  const processedData = useMemo(() => {
    if (trimmedDeferredQuery && fuseBandishes) {
      return fuseBandishes.search(trimmedDeferredQuery).map((result) => result.item);
    }
    return preSearchData;
  }, [preSearchData, trimmedDeferredQuery, fuseBandishes]);

  // Restart from the first batch only when the *result set definition* changes (search / filters / favorites view).
  // Keyed on a string, not array identity, so toggling a favorite never collapses the grid and jumps the scroll.
  const gridResetKey = `${deferredQuery}|${showFavoritesOnly}|${showUnpublished}|${activeFilters.map((f) => `${f.key}:${f.value}`).join(",")}`;
  const [prevGridResetKey, setPrevGridResetKey] = useState(gridResetKey);
  if (prevGridResetKey !== gridResetKey) {
    setPrevGridResetKey(gridResetKey);
    setRenderLimit(RENDER_BATCH);
  }

  const hasMoreCards = processedData.length > renderLimit;
  const visibleData = useMemo(
    () => (processedData.length > renderLimit ? processedData.slice(0, renderLimit) : processedData),
    [processedData, renderLimit]
  );

  // Load the next batch well before the user reaches the end of the rendered cards
  useEffect(() => {
    if (!hasMoreCards || !sentinelEl) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setRenderLimit((limit) => limit + RENDER_BATCH);
      },
      { rootMargin: "0px 0px 1600px 0px" }
    );
    observer.observe(sentinelEl);
    return () => observer.disconnect();
  }, [hasMoreCards, sentinelEl, renderLimit]);

  const bandishCount = processedData.length;
  const uniqueRaagsCount = useMemo(
    () => new Set(processedData.map((b) => b.raag)).size,
    [processedData]
  );

  const handleBandishModalSuccess = useCallback((action: "add" | "edit" | "delete", data?: any, id?: string) => {
    archiveSessionCache = null;
    if (action === "add") {
      if (userRole === "contributor") {
        showToast({ message: "New bandish submitted for administrator approval!", type: "success" });
      } else {
        if (data) {
          setBaseData(prev => [data, ...prev]);
        }
        showToast({ message: "Bandish published successfully!", type: "success" });
      }
      setIsAddOpen(false);
    } else if (action === "edit") {
      if (userRole === "contributor") {
        showToast({ message: "Suggested edits submitted for administrator approval!", type: "success" });
      } else {
        if (data && id) {
          setBaseData(prev => prev.map(b => b.id === id ? data : b));
          setSelectedBandish(data);
        }
        router.refresh();
        showToast({ message: "Bandish updated successfully!", type: "success" });
      }
      setEditingBandish(null);
    } else if (action === "delete") {
      if (id) {
        setBaseData(prev => prev.filter(b => b.id !== id));
      }
      router.refresh();
      setEditingBandish(null);
      setSelectedBandish(null);
      showToast({ message: "Bandish deleted.", type: "success" });
    }
  }, [userRole, showToast, router]);

  // --- KEYBOARD CARD NAVIGATION ---
  // Zero-render design: the active card is tracked in a ref and highlighted by toggling a data attribute
  // on its DOM node (styled in globals.css). React never re-renders the grid for a keypress, so holding an
  // arrow key stays smooth on a 160+ card masonry and cannot reintroduce the hover/selection lag.
  const clearActiveCard = useCallback(() => {
    const active = activeCardRef.current;
    if (!active) return;
    active.el.removeAttribute("data-kb-active");
    active.el.removeAttribute("aria-current");
    activeCardRef.current = null;
  }, []);

  const activateCard = useCallback((id: string, el: HTMLElement) => {
    const previous = activeCardRef.current;
    if (previous && previous.el !== el) {
      previous.el.removeAttribute("data-kb-active");
      previous.el.removeAttribute("aria-current");
    }
    el.setAttribute("data-kb-active", "true");
    el.setAttribute("aria-current", "true");
    activeCardRef.current = { id, el };
  }, []);

  // Keep the latest visible list available to the key handler without re-registering it,
  // and drop the highlight if its card disappeared (deleted, unfavorited in favorites view, etc.)
  useEffect(() => {
    processedDataRef.current = processedData;
    const active = activeCardRef.current;
    if (active && !processedData.some((b) => b.id === active.id)) clearActiveCard();
  }, [processedData, clearActiveCard]);

  // Anything that changes what is shown (search, filters, favorites view, welcome <-> browse) resets the highlight
  useEffect(() => {
    clearActiveCard();
  }, [query, activeFilters, showFavoritesOnly, hasStartedBrowsing, clearActiveCard]);

  // The mouse takes over: pressing on a card drops the keyboard highlight
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (activeCardRef.current && e.target instanceof Element && e.target.closest(".bandish-card")) {
        clearActiveCard();
      }
    };
    window.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
    return () => window.removeEventListener("pointerdown", onPointerDown, { capture: true });
  }, [clearActiveCard]);

  // Close the Filter panel on click outside (ignore portaled mobile bottom sheet)
  useEffect(() => {
    if (!isFilterOpen) return;
    const onOutsidePointerDown = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest("#archive-filter-panel")) {
        return;
      }
      if (filterAreaRef.current && e.target instanceof Node && !filterAreaRef.current.contains(e.target)) {
        setIsFilterOpen(false);
      }
    };
    window.addEventListener("pointerdown", onOutsidePointerDown, { capture: true });
    return () => window.removeEventListener("pointerdown", onOutsidePointerDown, { capture: true });
  }, [isFilterOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isModalOpen = Boolean(selectedBandish || isAddOpen || editingBandish || mergingBandish);

      if (e.key === "Escape") {
        if (confirmDialog) setConfirmDialog(null);
        else if (isSettingsOpen) closeSettings();
        else if (isFilterOpen) setIsFilterOpen(false);
        else if (!isModalOpen) clearActiveCard(); // closing the bandish modal with Esc keeps the highlight
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        clearActiveCard();
        setIsFilterOpen(false);
        // Focus whichever search input is currently mounted (WelcomeScreen or Browse header) without dropping focus
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      // Arrow / Enter navigation across cards while browsing
      if (!hasStartedBrowsing || isModalOpen || isFilterOpen || confirmDialog || isSettingsOpen) return;
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;

      const key = e.key;
      const isVertical = key === "ArrowUp" || key === "ArrowDown";
      const isHorizontal = key === "ArrowLeft" || key === "ArrowRight";
      if (!isVertical && !isHorizontal && key !== "Enter") return;

      const data = processedDataRef.current;
      if (data.length === 0) return;

      const target = e.target instanceof HTMLElement ? e.target : null;
      const searchInput = searchInputRef.current;
      const inSearch = target !== null && target === searchInput;
      // Never hijack keys while the user is typing in some other field
      if (!inSearch && target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;

      const active = activeCardRef.current;

      // ENTER: open the highlighted card
      if (key === "Enter") {
        if (!active || e.repeat) return;
        if (!inSearch && target && target.closest("button, a, [role='button']")) return;
        const bandish = active.el.isConnected ? data.find((b) => b.id === active.id) : undefined;
        if (!bandish) {
          clearActiveCard();
          return;
        }
        e.preventDefault();
        const rect = active.el.getBoundingClientRect();
        if (inSearch) searchInput?.blur(); // don't leave a caret blinking behind the modal
        selectBandish(bandish, rect);
        return;
      }

      // Left / Right must keep moving the caret inside the search box
      if (isHorizontal && inSearch) return;

      let currentIndex = -1;
      if (active) {
        currentIndex = active.el.isConnected ? data.findIndex((b) => b.id === active.id) : -1;
        if (currentIndex === -1) clearActiveCard();
      }
      // ArrowUp inside the search box with nothing highlighted is just caret movement
      if (currentIndex === -1 && key === "ArrowUp" && inSearch) return;

      // --- All layout reads happen first (single reflow), writes after ---
      const headerBottom = headerRef.current ? headerRef.current.getBoundingClientRect().bottom : 0;
      const viewTop = headerBottom + KB_SCROLL_TOP_GAP;
      const viewBottom = window.innerHeight - KB_SCROLL_BOTTOM_GAP;

      const collectCards = () => {
        const byId = new Map<string, HTMLElement>();
        document.querySelectorAll<HTMLElement>(".bandish-card[data-bandish-id]").forEach((el) => {
          const id = el.getAttribute("data-bandish-id");
          if (id !== null) byId.set(id, el);
        });
        const els = data.map((b) => byId.get(String(b.id)) ?? null);
        const rects = els.map((el) => (el ? el.getBoundingClientRect() : null));
        return { els, rects };
      };

      let nextIndex = -1;
      let nextEl: HTMLElement | null = null;
      let nextRect: DOMRect | null = null;

      if (active && currentIndex !== -1) {
        if (isVertical) {
          nextIndex = stepCardIndex(currentIndex, key === "ArrowUp" ? "up" : "down", data.length, inSearch);
          if (nextIndex === -1) {
            // ArrowUp past the first card hands control back to the search box
            e.preventDefault();
            clearActiveCard();
            return;
          }
          if (nextIndex === currentIndex) {
            nextEl = active.el;
            nextRect = active.el.getBoundingClientRect();
          } else {
            nextEl = document.querySelector<HTMLElement>(`.bandish-card[data-bandish-id="${CSS.escape(String(data[nextIndex].id))}"]`);
            nextRect = nextEl ? nextEl.getBoundingClientRect() : null;
          }
        } else {
          const { els, rects } = collectCards();
          const currentRect = active.el.getBoundingClientRect();
          const neighbor = pickHorizontalNeighbor(currentRect, rects, currentIndex, key === "ArrowLeft" ? "left" : "right");
          // No column in that direction: keep the current card, just make sure it is visible
          nextIndex = neighbor === -1 ? currentIndex : neighbor;
          nextEl = els[nextIndex];
          nextRect = rects[nextIndex];
        }
      } else {
        // Nothing highlighted yet: start from the first card actually visible below the header
        const { els, rects } = collectCards();
        nextIndex = pickFirstVisibleIndex(rects, viewTop, viewBottom);
        if (nextIndex === -1) nextIndex = els.findIndex((el) => el !== null);
        if (nextIndex !== -1) {
          nextEl = els[nextIndex];
          nextRect = rects[nextIndex];
        }
      }

      e.preventDefault();
      if (nextIndex === -1 || !nextEl || !nextRect) return;

      // Virtual focus: a stale focused button/link would otherwise swallow Enter, so release it
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && focused !== document.body && focused !== searchInput) focused.blur();

      // --- Scroll the card into the free area under the sticky header ---
      const lenisInstance = lenisRef.current;
      const smooth = lenisInstance && !lenisInstance.isStopped && !lenisInstance.isLocked ? lenisInstance : null;
      const animatedScroll = smooth ? smooth.animatedScroll : window.scrollY;
      // Where the page will rest once any in-flight animation finishes (programmatic Lenis scrolls
      // overwrite targetScroll every frame, so our own destination is tracked separately).
      let currentDest = animatedScroll;
      if (smooth) {
        if (Math.abs(smooth.targetScroll - smooth.animatedScroll) > 1) currentDest = smooth.targetScroll;
        else if (smooth.isScrolling && scrollDestRef.current !== null) currentDest = scrollDestRef.current;
      }
      const pending = currentDest - animatedScroll;
      const delta = computeScrollDelta(
        { top: nextRect.top - pending, bottom: nextRect.bottom - pending, left: nextRect.left, right: nextRect.right },
        viewTop,
        viewBottom
      );
      if (delta !== 0) {
        const instant = e.repeat || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (smooth) {
          const destination = Math.max(0, Math.min(currentDest + delta, smooth.limit));
          scrollDestRef.current = destination;
          smooth.scrollTo(destination, instant ? { immediate: true } : { duration: KB_SCROLL_DURATION, easing: easeOutCubic });
        } else {
          window.scrollTo({ top: Math.max(0, currentDest + delta), behavior: instant ? "auto" : "smooth" });
        }
      }

      activateCard(String(data[nextIndex].id), nextEl);

      // Keep cards rendered ahead of the highlighted one so Arrow keys never run off the end of the mounted window
      if (nextIndex >= renderLimitRef.current - RENDER_PREFETCH_MARGIN) {
        setRenderLimit((limit) => Math.max(limit, nextIndex + RENDER_BATCH));
      }
    };

    const handleResetBrowsing = () => {
      setHasStartedBrowsing(false);
      setIsFilterOpen(false);
      setQuery("");
      setActiveFilters([]);
      clearActiveCard();
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("reset-browsing", handleResetBrowsing);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("reset-browsing", handleResetBrowsing);
    };
  }, [confirmDialog, isSettingsOpen, closeSettings, isFilterOpen, isAddOpen, editingBandish, mergingBandish, selectedBandish, hasStartedBrowsing, selectBandish, clearActiveCard, activateCard]);

  const clearAllFiltersWithUndo = useCallback(() => {
    if (activeFilters.length === 0) return;
    const previous = [...activeFilters];
    setActiveFilters([]);
    showToast({
      id: "clear-filters-undo",
      message: `Cleared ${previous.length} filter${previous.length !== 1 ? "s" : ""}`,
      type: "info",
      icon: "filter_alt_off",
      actionLabel: "Undo",
      onAction: () => {
        setActiveFilters(previous);
      },
    });
  }, [activeFilters, showToast]);

  const toggleFilter = useCallback((key: string, value: string) => {
    setActiveFilters((prev) => {
      const isAlreadyActive = prev.some((f) => f.key === key && f.value === value);
      if (isAlreadyActive) return prev.filter((f) => !(f.key === key && f.value === value));
      return [...prev, { key, value }];
    });
  }, []);

  const toggleFavorite = useCallback(async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();

    const currentFavs = favoritesRef.current;
    const newFavs = currentFavs.includes(id)
      ? currentFavs.filter((favId) => favId !== id)
      : [...currentFavs, id];

    setFavorites(newFavs);

    if (isSignedIn) {
      await supabase.auth.updateUser({
        data: { favorites: newFavs }
      });
    } else {
      localStorage.setItem("wiki-favorites", JSON.stringify(newFavs));
    }
  }, [isSignedIn, supabase]);

  const allRaags = useMemo(() => Array.from(new Set(baseData.map(b => b.raag).filter(Boolean))).sort(), [baseData]);
  const allTaals = useMemo(() => {
    const set = new Set<string>(CANONICAL_TAALS);
    baseData.forEach((b) => {
      for (const token of parseTaalList(b.taal)) {
        set.add(token);
      }
    });
    return Array.from(set).filter(Boolean).sort();
  }, [baseData]);

  const allLays = useMemo(() => {
    const set = new Set<string>(CANONICAL_LAY_PRESETS);
    baseData.forEach((b) => {
      if (!b.lay) return;
      if (Array.isArray(b.lay)) {
        b.lay.forEach((l: any) => {
          if (typeof l === "string") {
            const clean = normalizeLayItem(l);
            if (clean) set.add(clean);
          }
        });
      } else if (typeof b.lay === "string") {
        b.lay.split(",").forEach((l: string) => {
          const clean = normalizeLayItem(l);
          if (clean) set.add(clean);
        });
      }
    });
    return Array.from(set).filter(Boolean).sort();
  }, [baseData]);

  const allComposers = useMemo(() => Array.from(new Set(baseData.map(b => b.composer).filter(Boolean))).sort(), [baseData]);
  const summaryComposers = useMemo(
    () =>
      Array.from(
        new Set(
          baseData
            .map((b) => getSummaryComposer(b.composer))
            .filter((c): c is string => Boolean(c))
        )
      ).sort(),
    [baseData]
  );
  const allTraditions = useMemo(() => {
    const set = new Set<string>();
    baseData.forEach((b) => {
      if (b.tradition && b.tradition !== "N/A" && b.tradition !== "None") {
        b.tradition.split(",").forEach((t: string) => {
          const clean = t.trim();
          if (clean && clean !== "N/A" && clean !== "None") {
            set.add(clean);
          }
        });
      }
    });
    ["Agra", "Gwalior", "Jaipur-Atrauli", "Kirana", "Patiala", "Bhendibazaar", "Mewati", "Rampur-Sahaswan", "Banaras", "Delhi"].forEach((t) => set.add(t));
    return Array.from(set).filter(Boolean).sort();
  }, [baseData]);

  const allBooks = useMemo(() => {
    const set = new Set<string>();
    baseData.forEach((b: any) => {
      if (b.book && b.book !== "N/A" && b.book !== "None") {
        set.add(b.book.trim());
      }
    });
    ["Sangita Raga-Kalpadruma", "Raag Sarita", "Kramik Pustak Malika"].forEach((bk) => set.add(bk));
    return Array.from(set).filter(Boolean).sort();
  }, [baseData]);

  const fuseRaags = useMemo(() => new Fuse(allRaags, { threshold: 0.4 }), [allRaags]);
  const fuseComposers = useMemo(() => new Fuse(summaryComposers, { threshold: 0.4 }), [summaryComposers]);

  const suggestedRaag = useMemo(() => {
    const cleanQuery = deferredQuery.trim();
    if (!cleanQuery || cleanQuery.length < 3) return null;
    const results = fuseRaags.search(cleanQuery);
    if (results.length > 0 && !activeFilters.some(f => f.key === "raag" && f.value === results[0].item)) return results[0].item;
    return null;
  }, [deferredQuery, fuseRaags, activeFilters]);

  const suggestedComposer = useMemo(() => {
    const cleanQuery = deferredQuery.trim();
    if (!cleanQuery || cleanQuery.length < 3) return null;
    const results = fuseComposers.search(cleanQuery);
    if (results.length > 0 && !activeFilters.some(f => f.key === "composer" && f.value === results[0].item)) return results[0].item;
    return null;
  }, [deferredQuery, fuseComposers, activeFilters]);

  // --- 8. MEMOIZED GRID ---
  const selectedBandishId = selectedBandish?.id ?? null;

  const renderGrid = () => {
    if (processedData.length === 0 && !suggestedRaag && !suggestedComposer) {
      return (
        <div className="text-center py-16 animate-card">
          <p className="text-lg text-gray-400 dark:text-gray-500 font-medium tracking-wide">
            {showFavoritesOnly ? "You haven't saved any favorites yet!" : "No bandishes found... Adjust your filters or search query."}
          </p>
        </div>
      );
    }

    return (
      <>
      <div className="columns-1 md:columns-2 xl:columns-3 gap-4">
        {suggestedRaag && (
          <div className="group relative bg-m3-secondary/10 dark:bg-m3-secondary-dark/10 p-6 md:p-8 rounded-[1.5rem] border border-m3-secondary/20 flex flex-col items-start break-inside-avoid mb-4 transition duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-2 hover:scale-[1.01] transform-gpu">
            <div className="flex items-center gap-3 mb-4">
              <span className="material-symbols-rounded text-[2rem] text-m3-secondary dark:text-m3-secondary-dark">manage_search</span>
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white leading-tight">Looking for Raag {suggestedRaag}?</h2>
            </div>
            <p className="text-gray-700 dark:text-gray-300 mb-6 text-[1.05rem]">Switch to a tag filter to see a clean list of all bandishes in this raag.</p>
            <div className="flex flex-wrap gap-3 mt-1">
              <button
                onClick={() => { toggleFilter("raag", suggestedRaag); setQuery(""); }}
                className="flex items-center gap-2 bg-m3-secondary hover:bg-m3-secondary/90 dark:bg-m3-secondary-dark dark:hover:bg-m3-secondary-dark/90 text-white dark:text-gray-900 px-5 py-2.5 rounded-3xl text-sm font-bold transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04] active:scale-95"
              >
                <span className="material-symbols-rounded text-[1.2rem]">filter_list</span>
                Filter by {suggestedRaag}
              </button>
              <Link
                href={`/raag/${suggestedRaag.toLowerCase().replace(/\s+/g, '-')}`}
                className="flex items-center gap-2 bg-m3-primary/10 hover:bg-m3-primary/20 dark:bg-m3-primary-dark/10 dark:hover:bg-m3-primary-dark/20 text-m3-primary dark:text-m3-primary-dark px-5 py-2.5 rounded-3xl text-sm font-bold transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04] active:scale-95 group"
              >
                <span className="material-symbols-rounded text-[1.2rem] transition-transform group-hover:scale-110">menu_book</span>
                Read Raag Wiki
              </Link>
            </div>
          </div>
        )}

        {suggestedComposer && (
          <div className="group relative bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/10 p-6 md:p-8 rounded-[1.5rem] border border-m3-tertiary/20 flex flex-col items-start break-inside-avoid mb-4 transition duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-2 hover:scale-[1.01] transform-gpu">
            <div className="flex items-center gap-3 mb-4">
              <span className="material-symbols-rounded text-[2rem] text-m3-tertiary dark:text-m3-tertiary-dark">person_search</span>
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white leading-tight">Looking for {suggestedComposer}?</h2>
            </div>
            <p className="text-gray-700 dark:text-gray-300 mb-6 text-[1.05rem]">Switch to a tag filter to see a clean list of all bandishes by this composer.</p>
            <button onClick={() => { toggleFilter("composer", suggestedComposer); setQuery(""); }} className="flex items-center gap-2 bg-m3-tertiary hover:bg-m3-tertiary/90 dark:bg-m3-tertiary-dark dark:hover:bg-m3-tertiary-dark/90 text-white dark:text-gray-900 px-6 py-3 rounded-3xl font-bold transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04] active:scale-95">
              <span className="material-symbols-rounded text-[1.2rem]">filter_list</span> Filter by {suggestedComposer}
            </button>
          </div>
        )}

        {visibleData.map((bandish, index) => (
            <BandishCard
              key={bandish.id}
              bandish={bandish}
              index={index}
              isSelected={selectedBandishId === bandish.id}
              isFavorited={favorites.includes(bandish.id)}
              language={language}
              isSearching={deferredQuery.trim() !== ""}
              disableEntranceAnimation={hasSearched}
              onSelect={selectBandish}
              onToggleFavorite={toggleFavorite}
              onToggleFilter={toggleFilter}
            />
          ))}
      </div>
      {hasMoreCards && <div ref={setSentinelEl} aria-hidden="true" className="h-px w-full" />}
      </>
    );
  };

  return (
    <main className="min-h-screen bg-transparent transition-colors duration-500 relative font-sans">
            {!hasStartedBrowsing ? (
              <motion.div
                key="welcome"
                initial={false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="w-full"
              >
                <WelcomeScreen
                  query={query}
                  setQuery={setQuery}
                  onStartBrowsing={enterBrowseMode}
                  onOpenSubmit={() => {
                    if (userRole === "admin" || userRole === "contributor") {
                      setIsAddOpen(true);
                    } else {
                      setIsPublicSubmitOpen(true);
                    }
                  }}
                  onOpenFavorites={() => {
                    setShowFavoritesOnly(true);
                    enterBrowseMode();
                  }}
                  onFilterByTaal={(taal) => {
                    setActiveFilters([{ key: "taal", value: taal }]);
                    enterBrowseMode();
                  }}
                  onQuickSearch={(term) => {
                    setQuery(term);
                    enterBrowseMode();
                  }}
                  favoritesCount={favorites.length}
                  totalBandishes={
                    welcomeSummary.totalBandishes > 0
                      ? welcomeSummary.totalBandishes
                      : initialWelcome?.totalBandishes ?? 0
                  }
                  totalRaags={
                    welcomeSummary.totalRaags > 0
                      ? welcomeSummary.totalRaags
                      : initialWelcome?.totalRaags ?? 0
                  }
                  audioCount={
                    welcomeSummary.totalBandishes > 0
                      ? welcomeSummary.audioCount
                      : initialWelcome?.audioCount ?? 0
                  }
                  totalRenditions={
                    welcomeSummary.totalBandishes > 0
                      ? welcomeSummary.totalRenditions
                      : initialWelcome?.totalRenditions ?? 0
                  }
                  bookCount={
                    welcomeSummary.totalBandishes > 0
                      ? welcomeSummary.bookCount
                      : initialWelcome?.bookCount ?? 0
                  }
                  isArchiveLoading={isArchiveLoading && !initialWelcome}
                  archiveError={archiveError}
                  onRetryArchive={() => void loadArchiveData(true)}
                  raagCounts={
                    welcomeSummary.totalBandishes > 0
                      ? welcomeSummary.raagCounts
                      : initialWelcome?.raagCounts ?? {}
                  }
                  sampleBandishes={welcomeSummary.sampleBandishes}
                  initialFeaturedSample={initialWelcome?.featuredSample ?? null}
                  initialRaags={initialWelcome?.initialRaags ?? []}
                  initialFeaturedRaag={initialWelcome?.initialFeaturedRaag ?? null}
                  topRaags={
                    topRaags.length > 0 ? topRaags : initialWelcome?.topRaags ?? []
                  }
                  liveMatches={heroLiveSearch.matches}
                  liveMatchTotal={heroLiveSearch.total}
                  deferredQuery={deferredQuery}
                  searchInputRef={searchInputRef}
                />
              </motion.div>
            ) : (
              <motion.div
                key="search"
                initial={isInitialUrlBrowse ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={isInitialUrlBrowse ? { duration: 0 } : { duration: 0.4, delay: 0.1 }}
                className="w-full"
              >
                {/* Standardized Wiki Directory Header (matches /raags and /books) */}
                <div className="max-w-6xl mx-auto dir-safe-x">
                  <WikiPageHeader
                    compact
                    breadcrumbs={[
                      {
                        label: "Wiki",
                        href: "/",
                        icon: "arrow_back",
                        onClick: (e) => {
                          e.preventDefault();
                          setIsInitialUrlBrowse(false);
                          setHasStartedBrowsing(false);
                          setIsFilterOpen(false);
                          setQuery("");
                          setActiveFilters([]);
                          setShowFavoritesOnly(false);
                          window.dispatchEvent(new Event("reset-browsing"));
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        },
                      },
                      { label: "Bandishes" },
                    ]}
                    title="Bandish Directory"
                    subtitle="Browse Hindustani classical compositions by raag, taal, lay, composer, source book, or gharana."
                  />
                </div>

                {/* --- HERO SEARCH SECTION (Standard Adaptive StickySearchToolbar) --- */}
                <StickySearchToolbar
                  headerRef={headerRef}
                  contentRef={filterAreaRef}
                  enableGlur={enableGlur}
                  suspendGlur={isModalAnimating}
                  onBackClick={() => {
                    setIsInitialUrlBrowse(false);
                    setHasStartedBrowsing(false);
                    setIsFilterOpen(false);
                    setQuery("");
                    setActiveFilters([]);
                    setShowFavoritesOnly(false);
                    window.dispatchEvent(new Event("reset-browsing"));
                  }}
                  backLabel="Return to Welcome Overview"
                  searchInputRef={searchInputRef}
                  query={query}
                  onQueryChange={setQuery}
                  onSearchKeyDown={(e) => {
                    if (e.key === "Escape" && query.trim().length > 0) {
                      e.preventDefault();
                      setQuery("");
                    }
                  }}
                  searchAriaLabel="Search by bandish, raag, taal, or composer"
                  mobilePlaceholder="Search bandish, raag..."
                  desktopPlaceholder="Search bandish, raag, taal, composer..."
                  showShortcutHint
                  trailingActions={
                    <>
                      {/* Filter Drawer Trigger Button */}
                      <button
                        type="button"
                        onClick={() => setIsFilterOpen((prev) => !prev)}
                        aria-expanded={isFilterOpen}
                        aria-controls="archive-filter-panel"
                        aria-label={isFilterOpen ? "Close filters" : "Open filters"}
                        className={`group relative flex items-center justify-center gap-1.5 w-11 h-11 sm:w-[3rem] sm:h-[3rem] md:w-auto md:h-[3.25rem] md:px-4 rounded-full border transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] [@media(hover:hover)]:hover:scale-[1.04] active:scale-95 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark ${
                          isFilterOpen || activeFilters.length > 0
                            ? "bg-m3-primary/12 dark:bg-m3-primary-dark/18 text-m3-primary dark:text-m3-primary-dark border-m3-primary/40 dark:border-m3-primary-dark/40"
                            : "bg-white dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark [@media(hover:hover)]:hover:border-m3-primary/50 dark:[@media(hover:hover)]:hover:border-m3-primary-dark/50"
                        }`}
                        title={isFilterOpen ? "Close filters" : "Filter by Raag, Taal, Lay, Composer, Book, or Gharana"}
                      >
                        <span className="material-symbols-rounded text-[1.25rem] sm:text-[1.3rem]" aria-hidden="true">
                          filter_list
                        </span>
                        <span className="hidden md:inline font-bold text-sm">Filters</span>
                        {activeFilters.length > 0 && (
                          <span className="absolute -top-1 -right-1 md:static inline-flex items-center justify-center min-w-[1.2rem] h-[1.2rem] px-1 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 text-[11px] font-extrabold tabular-nums">
                            {activeFilters.length}
                          </span>
                        )}
                      </button>

                      {/* Info Link (Desktop Row 1; moved to Row 2 on < md to keep search spacious) */}
                      <Link
                        href="/about"
                        aria-label="About This Wiki"
                        className="group hidden md:flex items-center justify-center w-[3.25rem] h-[3.25rem] p-0 bg-m3-primary/10 hover:bg-m3-primary/18 dark:bg-m3-primary-dark/14 dark:hover:bg-m3-primary-dark/24 text-m3-primary dark:text-m3-primary-dark rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04] active:scale-95 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                        title="About This Wiki"
                      >
                        <span className="material-symbols-rounded text-[1.35rem]" aria-hidden="true">info</span>
                      </Link>

                      {/* Add / Submit Button (Desktop Row 1; moved to Row 2 on < md to keep search spacious) */}
                      {userRole === "admin" || userRole === "contributor" ? (
                        <button
                          type="button"
                          onClick={() => setIsAddOpen(true)}
                          className="group hidden md:flex items-center justify-center h-[3.25rem] px-5 bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04] active:scale-95 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                          title={userRole === "admin" ? "Add a new Bandish" : "Contribute a new Bandish"}
                        >
                          <span className="material-symbols-rounded text-[1.35rem]" aria-hidden="true">add</span>
                          <span className="font-bold text-sm ml-1">Add</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsPublicSubmitOpen(true)}
                          className="group hidden md:flex items-center justify-center h-[3.25rem] px-5 bg-m3-primary/10 hover:bg-m3-primary/18 dark:bg-m3-primary-dark/14 dark:hover:bg-m3-primary-dark/24 text-m3-primary dark:text-m3-primary-dark rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04] active:scale-95 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                          title="Submit a Bandish"
                        >
                          <span className="material-symbols-rounded text-[1.35rem]" aria-hidden="true">add</span>
                          <span className="font-bold text-sm ml-1">Submit</span>
                        </button>
                      )}
                    </>
                  }
                  floatingOverlay={
                    <ArchiveFilterPanel
                      isOpen={isFilterOpen}
                      onClose={() => setIsFilterOpen(false)}
                      visibleBaseData={visibleBaseData}
                      activeFilters={activeFilters}
                      compiledFilters={compiledFilters}
                      onToggleFilter={toggleFilter}
                      onClearAll={clearAllFiltersWithUndo}
                      resultCount={processedData.length}
                    />
                  }
                >
                  {/* Meta/Summary Row - Single Balanced Line on Mobile (320px+) & Desktop */}
                  <div className="flex items-center justify-between gap-x-2 gap-y-1.5 pt-0.5 text-xs md:text-sm flex-nowrap sm:flex-wrap">
                    <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                      <p className="text-gray-600 dark:text-gray-400 font-medium whitespace-nowrap tabular-nums truncate">
                        <span className="font-bold text-gray-900 dark:text-white">{bandishCount}</span> bandish{bandishCount !== 1 ? "es" : ""}
                        <span className="hidden min-[360px]:inline">
                          <span className="mx-1.5 opacity-35">·</span>
                          <span className="font-bold text-gray-900 dark:text-white">{uniqueRaagsCount}</span> raag{uniqueRaagsCount !== 1 ? "s" : ""}
                        </span>
                      </p>

                      <AdaptiveFilterChip
                        toggleRole="switch"
                        tone="secondary"
                        active={showFavoritesOnly}
                        disabled={favorites.length === 0 && !showFavoritesOnly}
                        icon="favorite"
                        iconFilled={showFavoritesOnly}
                        onClick={() => setShowFavoritesOnly((prev) => !prev)}
                        aria-label={
                          favorites.length === 0 && !showFavoritesOnly
                            ? "No saved favorites yet"
                            : showFavoritesOnly
                              ? "Showing saved favorites"
                              : `Filter to ${favorites.length} saved favorites`
                        }
                        title={
                          favorites.length === 0 && !showFavoritesOnly
                            ? "Heart any bandish to save it for practice"
                            : showFavoritesOnly
                              ? "Showing saved favorites — click to show all bandishes"
                              : `Filter to ${favorites.length} saved favorite${favorites.length !== 1 ? "s" : ""}`
                        }
                        className={`shrink-0 ${
                          !showFavoritesOnly && favorites.length > 0
                            ? "bg-white dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark [@media(hover:hover)]:hover:border-m3-secondary/60 dark:[@media(hover:hover)]:hover:border-m3-secondary-dark/60"
                            : favorites.length === 0 && !showFavoritesOnly
                              ? "!text-gray-500 dark:!text-gray-400 !border-m3-surface-high dark:!border-m3-surface-high-dark !opacity-80"
                              : ""
                        }`}
                      >
                        <span className="hidden sm:inline">Favorites</span>
                        <span className="sm:hidden">{favorites.length > 0 ? favorites.length : "Saved"}</span>
                        {favorites.length > 0 && <span className="hidden sm:inline"> ({favorites.length})</span>}
                      </AdaptiveFilterChip>

                      {isAdmin && (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={showUnpublished}
                          onClick={() => setShowUnpublished(!showUnpublished)}
                          className={`dir-touch-pill inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-full text-xs font-bold leading-none border transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                            showUnpublished
                              ? "bg-white dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark"
                              : "bg-transparent text-gray-500 dark:text-gray-400 border-dashed border-gray-400/50 dark:border-gray-600/50 hover:text-gray-700 dark:hover:text-gray-200"
                          }`}
                          title={showUnpublished ? "Admin: Click to hide unpublished compositions" : "Admin: Click to show unpublished compositions"}
                        >
                          <div
                            className={`w-6 h-3.5 rounded-full transition-colors relative flex items-center p-0.5 shrink-0 ${
                              showUnpublished
                                ? "bg-m3-primary dark:bg-m3-primary-dark"
                                : "bg-gray-300 dark:bg-gray-600"
                            }`}
                          >
                            <div
                              className={`w-2.5 h-2.5 rounded-full bg-white dark:bg-gray-900 transition-transform duration-200 ${
                                showUnpublished ? "translate-x-2.5" : "translate-x-0"
                              }`}
                            />
                          </div>
                          <span className="hidden sm:inline whitespace-nowrap">{showUnpublished ? "Drafts on" : "Drafts off"}</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 ml-auto">
                      {bandishCount > 0 && (
                        <div className="dir-kbd-hint hidden lg:inline-flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-400 font-medium select-none" title="Use arrow keys to navigate bandish cards">
                          <kbd className={KBD_CAP_CLASS}>↑</kbd>
                          <kbd className={KBD_CAP_CLASS}>↓</kbd>
                          <span className="text-[0.7rem] text-gray-600 dark:text-gray-400 ml-0.5">navigate</span>
                        </div>
                      )}

                      {/* Mobile/Tablet Secondary Actions (< md): sleek inline icons on the exact same row */}
                      <Link
                        href="/about"
                        aria-label="About This Wiki"
                        title="About This Wiki"
                        className="md:hidden touch-hit-expand inline-flex items-center justify-center w-9 h-9 rounded-full text-m3-primary dark:text-m3-primary-dark active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                      >
                        <span className="material-symbols-rounded text-[1.2rem]" aria-hidden="true">info</span>
                      </Link>

                      {userRole === "admin" || userRole === "contributor" ? (
                        <button
                          type="button"
                          onClick={() => setIsAddOpen(true)}
                          aria-label={userRole === "admin" ? "Add a new Bandish" : "Contribute a new Bandish"}
                          title={userRole === "admin" ? "Add a new Bandish" : "Contribute a new Bandish"}
                          className="md:hidden touch-hit-expand inline-flex items-center justify-center gap-1 w-9 h-9 sm:w-auto sm:px-3.5 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 text-xs font-bold active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                        >
                          <span className="material-symbols-rounded text-[1.15rem]" aria-hidden="true">add</span>
                          <span className="hidden sm:inline">Add</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsPublicSubmitOpen(true)}
                          aria-label="Submit a Bandish"
                          title="Submit a Bandish"
                          className="md:hidden touch-hit-expand inline-flex items-center justify-center gap-1 w-9 h-9 sm:w-auto sm:px-3.5 rounded-full bg-m3-primary/10 hover:bg-m3-primary/18 dark:bg-m3-primary-dark/14 dark:hover:bg-m3-primary-dark/22 text-m3-primary dark:text-m3-primary-dark text-xs font-bold active:scale-95 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                        >
                          <span className="material-symbols-rounded text-[1.15rem]" aria-hidden="true">add</span>
                          <span className="hidden sm:inline">Submit</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Active Filters */}
                  <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${activeFilters.length > 0 ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                    <div className="overflow-hidden">
                      <div className="flex flex-wrap items-center justify-start gap-2 md:gap-2.5 pt-1 px-1 md:px-2">
                        {activeFilters.map((filter) => (
                          <RemovableFilterChip
                            key={`${filter.key}-${filter.value}`}
                            prefix={
                              filter.key === "audio"
                                ? undefined
                                : filter.key === "tradition"
                                  ? "Gharana"
                                  : filter.key
                            }
                            label={filter.key === "audio" ? "With recordings" : filter.value}
                            onRemove={() => toggleFilter(filter.key, filter.value)}
                            removeAriaLabel={`Remove ${filter.key} filter ${filter.value}`}
                          />
                        ))}
                        {activeFilters.length > 1 && (
                          <button
                            type="button"
                            onClick={clearAllFiltersWithUndo}
                            className="dir-touch-pill inline-flex items-center text-xs md:text-sm font-bold text-m3-primary dark:text-m3-primary-dark hover:text-gray-900 dark:hover:text-white underline underline-offset-4 px-2 active:scale-95 transition-transform duration-200 cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                          >
                            Clear All
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </StickySearchToolbar>

                {/* --- BANDISH GRID --- */}
                <div className="max-w-6xl mx-auto dir-safe-x dir-safe-bottom space-y-6 md:space-y-8">
                  {!isMounted ? (
                  /* Masonry Skeleton Preview */
                  <div className="columns-1 md:columns-2 xl:columns-3 gap-4">
                    {[180, 220, 160, 240, 190, 210].map((h, i) => (
                      <div
                        key={i}
                        className="bg-white dark:bg-m3-surface-container-dark p-6 rounded-[1.75rem] break-inside-avoid mb-4 animate-pulse flex flex-col justify-between"
                        style={{ minHeight: `${h}px` }}
                      >
                        <div>
                          <div className="h-6 bg-m3-surface-container dark:bg-m3-surface-high-dark rounded-full w-3/4 mb-4" />
                          <div className="flex gap-2 mb-6">
                            <div className="h-4 bg-m3-surface-container dark:bg-m3-surface-high-dark rounded-full w-20" />
                            <div className="h-4 bg-m3-surface-container dark:bg-m3-surface-high-dark rounded-full w-28" />
                          </div>
                          <div className="space-y-2">
                            <div className="h-3 bg-m3-surface-container/60 dark:bg-m3-surface-high-dark/60 rounded-full w-full" />
                            <div className="h-3 bg-m3-surface-container/60 dark:bg-m3-surface-high-dark/60 rounded-full w-5/6" />
                          </div>
                        </div>
                        <div className="flex justify-between items-center pt-6 mt-4 border-t border-gray-100 dark:border-gray-800">
                          <div className="flex gap-2">
                            <div className="h-5 bg-m3-surface-container dark:bg-m3-surface-high-dark rounded-full w-14" />
                            <div className="h-5 bg-m3-surface-container dark:bg-m3-surface-high-dark rounded-full w-16" />
                          </div>
                          <div className="h-5 bg-m3-surface-container dark:bg-m3-surface-high-dark rounded-full w-6" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : bandishCount === 0 ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                    className="min-h-[40vh] flex flex-col items-center justify-center gap-6 text-center px-4 mt-8 md:mt-12"
                  >
                    <div className="w-24 h-24 bg-m3-surface-container dark:bg-m3-surface-container-dark rounded-full flex items-center justify-center mb-2">
                      <span className="material-symbols-rounded text-5xl text-m3-secondary dark:text-m3-secondary-dark opacity-60">search_off</span>
                    </div>
                    <div>
                      <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-2" style={{ fontVariationSettings: '"wdth" 120' }}>No bandishes found</h3>
                      <p className="text-gray-600 dark:text-gray-400 max-w-md mx-auto">
                        We couldn't find any compositions matching your filters.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
                      {(query || activeFilters.length > 0) && (
                        <button onClick={() => { setQuery(""); setActiveFilters([]); }} className="px-6 py-3 rounded-full font-bold text-m3-primary dark:text-m3-primary-dark bg-m3-primary/10 dark:bg-m3-primary-dark/10 hover:bg-m3-primary/20 transition-colors">
                          Clear Filters
                        </button>
                      )}
                      {userRole === "admin" || userRole === "contributor" ? (
                        <button onClick={() => setIsAddOpen(true)} className="px-6 py-3 rounded-full font-bold text-white bg-m3-primary dark:bg-m3-primary-dark hover:bg-m3-primary/90 transition-all duration-300 active:scale-95 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04]">
                          Add New Bandish
                        </button>
                      ) : (
                        <button type="button" onClick={() => setIsPublicSubmitOpen(true)} className="px-6 py-3 rounded-full font-bold text-white dark:text-gray-900 bg-m3-primary dark:bg-m3-primary-dark hover:bg-m3-primary/90 transition-all duration-300 active:scale-95 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04] cursor-pointer">
                          Submit a New Bandish
                        </button>
                      )}
                    </div>
                  </motion.div>
                ) : (
                  renderGrid()
                )}
                </div>
              </motion.div>
            )}

      {/* --- ADD BANDISH MODAL --- */}
      <BandishFormModal
        isOpen={isAddOpen}
        isEdit={false}
        userRole={userRole}
        contributorName={contributorName}
        allRaags={allRaags}
        allTaals={allTaals}
        allLays={allLays}
        allComposers={allComposers}
        allTraditions={allTraditions}
        allBooks={allBooks}
        maxExistingId={maxExistingId}
        onClose={() => setIsAddOpen(false)}
        onSuccess={handleBandishModalSuccess}
      />

      {/* --- EDIT BANDISH MODAL --- */}
      <BandishFormModal
        isOpen={Boolean(editingBandish)}
        isEdit={true}
        bandish={editingBandish}
        initialVersionId={editingVersionId}
        userRole={userRole}
        contributorName={contributorName}
        allRaags={allRaags}
        allTaals={allTaals}
        allLays={allLays}
        allComposers={allComposers}
        allTraditions={allTraditions}
        allBooks={allBooks}
        onClose={() => {
          const prev = editingBandish;
          setEditingBandish(null);
          if (prev) {
            const latest = baseData.find((b) => b.id === prev.id);
            if (latest) setSelectedBandish(latest);
          }
        }}
        onSuccess={handleBandishModalSuccess}
      />

      {/* --- MERGE BANDISH MODAL (Admin only) --- */}
      {isAdmin && (
        <MergeBandishModal
          isOpen={Boolean(mergingBandish)}
          bandish={
            mergingBandish
              ? {
                  ...mergingBandish,
                  lyric_versions_count: Array.isArray(mergingBandish.lyric_versions)
                    ? mergingBandish.lyric_versions.length
                    : 0,
                  renditions_count: Array.isArray(mergingBandish.youtube_renditions)
                    ? mergingBandish.youtube_renditions.length
                    : 0,
                }
              : null
          }
          onClose={() => {
            const prev = mergingBandish;
            setMergingBandish(null);
            if (prev) {
              const latest = baseData.find((b) => b.id === prev.id);
              if (latest) setSelectedBandish(latest);
            }
          }}
          onMerged={handleMergeSuccess}
        />
      )}

      {/* --- EXPANDED BANDISH MODAL (GPU-accelerated FLIP animation) --- */}
      <AnimatePresence onExitComplete={() => setIsModalAnimating(false)}>
        {selectedBandish && !editingBandish && !mergingBandish && (() => {
          const currentIdx = processedData.findIndex((b) => b.id === selectedBandish.id);
          const canPrev = currentIdx > 0;
          const canNext = currentIdx >= 0 && currentIdx < processedData.length - 1;
          const handleStepModal = (delta: -1 | 1) => {
            if (currentIdx < 0) return;
            const nextIdx = currentIdx + delta;
            if (nextIdx < 0 || nextIdx >= processedData.length) return;
            const nextBandish = processedData[nextIdx];
            if (nextIdx >= renderLimit - RENDER_PREFETCH_MARGIN) {
              setRenderLimit((limit) => Math.max(limit, nextIdx + RENDER_BATCH));
            }
            const nextEl = document.querySelector<HTMLElement>(
              `[data-bandish-id="${CSS.escape(String(nextBandish.id))}"]`
            );
            setSelectedBandishRect(nextEl ? nextEl.getBoundingClientRect() : null);
            setSelectedBandish(nextBandish);
          };
          return (
            <BandishModal
              key={`modal-${selectedBandish.id}`}
              bandish={selectedBandish}
              sourceRect={selectedBandishRect}
              isAdmin={isAdmin}
              userRole={userRole}
              isFavorited={favorites.includes(selectedBandish.id)}
              onToggleFavorite={toggleFavorite}
              onNavigateRelative={currentIdx >= 0 ? handleStepModal : undefined}
              canNavigatePrev={canPrev}
              canNavigateNext={canNext}
              onClose={closeModal}
              onEdit={openEditModal}
              onMerge={isAdmin ? openMergeModal : undefined}
            />
          );
        })()}
      </AnimatePresence>

      {/* --- CUSTOM CONFIRM DIALOG --- */}
      {isMounted && confirmDialog && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmation dialog"
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6"
          onClick={() => setConfirmDialog(null)}
        >
          <div className="absolute inset-0 bg-gray-900/20 dark:bg-black/60 backdrop-blur-sm animate-backdrop-enter"></div>
          <div className="relative w-full max-w-sm bg-m3-surface dark:bg-m3-surface-dark rounded-[2.5rem] p-8 border border-m3-surface-high dark:border-m3-surface-high-dark animate-modal-enter text-center" onClick={(e) => e.stopPropagation()}>
            <span className="material-symbols-rounded text-5xl text-m3-error dark:text-m3-error-dark mb-4">warning</span>
            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Are you sure?</h3>
            <p className="text-m3-secondary dark:text-m3-secondary-dark mb-8">{confirmDialog.message}</p>
            <div className="flex gap-3 justify-center">
              <button onClick={() => setConfirmDialog(null)} className="px-6 py-3 rounded-full font-bold text-gray-700 dark:text-gray-300 bg-m3-surface-container dark:bg-m3-surface-high-dark hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">Cancel</button>
              <button onClick={() => { confirmDialog.onConfirm(); setConfirmDialog(null); }} className="px-6 py-3 rounded-full font-bold text-white dark:text-gray-900 bg-m3-error dark:bg-m3-error-dark hover:opacity-90 transition-opacity">Delete</button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Integrated Public Bandish Submission Modal */}
      <PublicBandishSubmitModal
        isOpen={isPublicSubmitOpen}
        onClose={() => setIsPublicSubmitOpen(false)}
        isSignedIn={isSignedIn}
        defaultEmail={userEmail}
        defaultName={
          contributorName !== "The Bandish Wiki" && contributorName !== "Anonymous"
            ? contributorName
            : ""
        }
      />
    </main>
  );
}