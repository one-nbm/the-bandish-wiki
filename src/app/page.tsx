"use client";

import { useState, useEffect, useMemo, useRef, useCallback, useDeferredValue } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Fuse from "fuse.js";
import { createClient } from "@/utils/supabase/client";
import { getUserRole, UserRole } from "./actions";
import WelcomeScreen, {
  type SampleBandishExcerpt,
  type HeroSearchMatch,
} from "@/components/WelcomeScreen";
import { BandishCard } from "@/components/BandishCard";
import { BandishModal } from "@/components/BandishModal";
import BandishFormModal from "@/components/BandishFormModal";
import PublicBandishSubmitModal from "@/components/PublicBandishSubmitModal";
import { motion, AnimatePresence } from "framer-motion";
import { ReactLenis, useLenis } from 'lenis/react';
import { LENIS_OPTIONS } from '@/components/SmoothScrolling';
import { stepCardIndex, pickFirstVisibleIndex, pickHorizontalNeighbor, computeScrollDelta } from "@/lib/cardNavigation";
import { normalizeLayItem } from "@/utils/traditionFormatters";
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
// Flat keycap used by the keyboard hints (borders only, no shadows)
const KBD_CAP_CLASS = "inline-flex items-center justify-center min-w-[1.15rem] h-[1.15rem] px-1 rounded border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-dark font-sans text-[0.65rem] leading-none text-gray-700 dark:text-gray-300";

// Session-scoped in-memory archive cache (prevents re-downloading the full archive on back-navigation)
const ARCHIVE_CACHE_TTL_MS = 3 * 60 * 1000;
let archiveSessionCache: { role: UserRole; data: Record<string, unknown>[]; ts: number } | null = null;
const HOME_BANDISH_COLUMNS =
  "id, title, raag, raag_ang, taal, lay, composer, tradition, book, source_page, source_type, scan_image_url, lyrics, lyric_versions, youtube_renditions, contributor, is_published";

export default function Home() {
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
  const [contributorName, setContributorName] = useState("Anonymous");

  // --- 3. MODAL VISIBILITY STATES ---
  const [selectedBandish, setSelectedBandish] = useState<any | null>(null);
  const [isModalAnimating, setIsModalAnimating] = useState(false);
  const [selectedBandishRect, setSelectedBandishRect] = useState<DOMRect | null>(null);
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [isInfoClosing, setIsInfoClosing] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isPublicSubmitOpen, setIsPublicSubmitOpen] = useState(false);
  const [editingBandish, setEditingBandish] = useState<any | null>(null);
  const [editingVersionId, setEditingVersionId] = useState<string>("primary");
  const [confirmDialog, setConfirmDialog] = useState<{ message: string, onConfirm: () => void } | null>(null);
  // Keyboard-highlighted card lives in refs (never React state) so arrow keys cause zero re-renders of the grid
  const activeCardRef = useRef<{ id: string; el: HTMLElement } | null>(null);
  const processedDataRef = useRef<any[]>([]);
  const headerRef = useRef<HTMLDivElement>(null);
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

  // Lock Background Scrolling
  useEffect(() => {
    if (!(selectedBandish || isInfoOpen || isAddOpen || editingBandish)) return;
    return acquireScrollLock();
  }, [selectedBandish, isInfoOpen, isAddOpen, editingBandish]);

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
      if (hasAudio) audioCount += 1;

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
  const closeInfoModal = () => { setIsInfoClosing(true); setTimeout(() => { setIsInfoOpen(false); setIsInfoClosing(false); }, 300); };

  const openEditModal = (bandish: any, versionId: string = "primary") => {
    setEditingVersionId(versionId || "primary");
    setEditingBandish(bandish);
    // Close the viewing modal without animation to transition smoothly to edit
    setSelectedBandish(null);
  };

  const maxExistingId = useMemo(() => {
    const currentIds = baseData.map(b => parseInt(b.id, 10)).filter(n => !isNaN(n));
    return currentIds.length > 0 ? Math.max(...currentIds) : 0;
  }, [baseData]);

  // --- 7. DATA PROCESSING ---
  const preSearchData = useMemo(() => {
    let data = baseData;
    if (isAdmin && !showUnpublished) {
      data = data.filter((bandish) => bandish.is_published !== false);
    }
    if (showFavoritesOnly) data = data.filter((bandish) => favorites.includes(bandish.id));
    if (activeFilters.length > 0) {
      data = data.filter((bandish) => activeFilters.every((filter) => {
        if (filter.key === "raag") return bandish.raag === filter.value;
        if (filter.key === "taal") return bandish.taal === filter.value;
        if (filter.key === "lay") {
          if (!bandish.lay) return false;
          const lays = Array.isArray(bandish.lay) ? bandish.lay : [bandish.lay];
          return lays.some((l: string) => l && l.trim().toLowerCase() === filter.value.trim().toLowerCase());
        }
        if (filter.key === "composer") return bandish.composer === filter.value;
        if (filter.key === "tradition") {
          if (!bandish.tradition) return false;
          const traditions = bandish.tradition.split(",").map((t: string) => t.trim().toLowerCase());
          return traditions.includes(filter.value.trim().toLowerCase());
        }
        return true;
      }));
    }
    return data;
  }, [baseData, isAdmin, showUnpublished, showFavoritesOnly, favorites, activeFilters]);

  const fuseBandishes = useMemo(
    () =>
      new Fuse(preSearchData, {
        keys: ["title", "raag", "raag_ang", "composer", "taal", "lay", "tradition"],
        threshold: 0.4,
      }),
    [preSearchData]
  );

  const heroLiveSearch = useMemo(() => {
    const trimmed = deferredQuery.trim();
    if (!trimmed || hasStartedBrowsing) {
      return { matches: [] as HeroSearchMatch[], total: 0 };
    }
    const results = fuseBandishes.search(trimmed);
    const matches: HeroSearchMatch[] = results.slice(0, 5).map(({ item }) => ({
      id: String(item.id),
      title: item.title || "Untitled Bandish",
      raag: item.raag || "Classical",
      taal: item.taal || null,
      composer: item.composer || null,
      hasAudio: Array.isArray(item.youtube_renditions) && item.youtube_renditions.length > 0,
    }));
    return { matches, total: results.length };
  }, [deferredQuery, hasStartedBrowsing, fuseBandishes]);

  const processedData = useMemo(() => {
    if (deferredQuery) {
      return fuseBandishes.search(deferredQuery).map((result) => result.item);
    }
    return preSearchData;
  }, [preSearchData, deferredQuery, fuseBandishes]);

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
  const uniqueRaagsCount = new Set(processedData.map((b) => b.raag)).size;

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
        showToast({ message: "Bandish updated successfully!", type: "success" });
      }
      setEditingBandish(null);
    } else if (action === "delete") {
      if (id) {
        setBaseData(prev => prev.filter(b => b.id !== id));
      }
      setEditingBandish(null);
      setSelectedBandish(null);
      showToast({ message: "Bandish deleted.", type: "success" });
    }
  }, [userRole, showToast]);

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

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isModalOpen = Boolean(selectedBandish || isAddOpen || editingBandish);

      if (e.key === "Escape") {
        if (confirmDialog) setConfirmDialog(null);
        else if (isSettingsOpen) closeSettings();
        else if (isInfoOpen) closeInfoModal();
        else if (!isModalOpen) clearActiveCard(); // closing the bandish modal with Esc keeps the highlight
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        clearActiveCard();
        // Focus whichever search input is currently mounted (WelcomeScreen or Browse header) without dropping focus
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      // Arrow / Enter navigation across cards while browsing
      if (!hasStartedBrowsing || isModalOpen || isInfoOpen || confirmDialog || isSettingsOpen) return;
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
  }, [confirmDialog, isSettingsOpen, closeSettings, isInfoOpen, isAddOpen, editingBandish, selectedBandish, hasStartedBrowsing, selectBandish, clearActiveCard, activateCard]);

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
    const set = new Set<string>();
    baseData.forEach((b) => {
      if (b.taal) set.add(b.taal.trim());
    });
    ["Tintaal", "Ektaal", "Jhaptaal", "Rupak", "Tilwada", "Jhoomra", "Deepchandi", "Ada Chautaal", "Dhamar", "Chautaal", "Keherwa", "Dadra"].forEach((t) => set.add(t));
    return Array.from(set).filter(Boolean).sort();
  }, [baseData]);

  const allLays = useMemo(() => {
    const set = new Set<string>(["Vilambit", "Madhya", "Madhyalay", "Drut", "Dhrut", "Ati Drut"]);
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
  const fuseComposers = useMemo(() => new Fuse(allComposers, { threshold: 0.4 }), [allComposers]);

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

        <AnimatePresence mode="popLayout">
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
        </AnimatePresence>
      </div>
      {hasMoreCards && <div ref={setSentinelEl} aria-hidden="true" className="h-px w-full" />}
      </>
    );
  };

  return (
    <main className="min-h-screen bg-transparent transition-colors duration-500 relative font-sans">
      <AnimatePresence mode="wait">
            {!hasStartedBrowsing ? (
              <motion.div
                key="welcome"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10, transition: { duration: 0.2 } }}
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
                  onOpenInfo={() => setIsInfoOpen(true)}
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
                  totalBandishes={welcomeSummary.totalBandishes}
                  totalRaags={welcomeSummary.totalRaags}
                  audioCount={welcomeSummary.audioCount}
                  bookCount={welcomeSummary.bookCount}
                  isArchiveLoading={isArchiveLoading}
                  archiveError={archiveError}
                  onRetryArchive={() => void loadArchiveData(true)}
                  raagCounts={welcomeSummary.raagCounts}
                  sampleBandishes={welcomeSummary.sampleBandishes}
                  topRaags={topRaags}
                  liveMatches={heroLiveSearch.matches}
                  liveMatchTotal={heroLiveSearch.total}
                  deferredQuery={deferredQuery}
                  searchInputRef={searchInputRef}
                />
              </motion.div>
            ) : (
              <motion.div
                key="search"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.1 }}
                className="w-full"
              >
                {/* --- HERO SEARCH SECTION --- */}
                <div ref={headerRef} className="sticky top-0 z-40 mb-4 md:mb-6">
                  {/* PROGRESSIVE GLUR BACKGROUND */}
                  {enableGlur && !isModalAnimating && (
                    <div
                      className="absolute inset-x-0 top-0 h-[calc(100%+2rem)] md:h-[calc(100%+2.5rem)] pointer-events-none z-0"
                    >
                      <div className="absolute inset-0 bg-m3-surface-container/80 dark:bg-m3-surface-dark/80" style={{ maskImage: 'linear-gradient(to bottom, black 50%, transparent 100%)', WebkitMaskImage: 'linear-gradient(to bottom, black 50%, transparent 100%)' }} />
                      <div className="absolute inset-0" style={{ backdropFilter: 'blur(2px)', WebkitBackdropFilter: 'blur(2px)', maskImage: 'linear-gradient(to bottom, black 60%, transparent 100%)', WebkitMaskImage: 'linear-gradient(to bottom, black 60%, transparent 100%)' }} />
                      <div className="absolute inset-0" style={{ backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)', maskImage: 'linear-gradient(to bottom, black 40%, transparent 80%)', WebkitMaskImage: 'linear-gradient(to bottom, black 40%, transparent 80%)' }} />
                      <div className="absolute inset-0" style={{ backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)', maskImage: 'linear-gradient(to bottom, black 20%, transparent 60%)', WebkitMaskImage: 'linear-gradient(to bottom, black 20%, transparent 60%)' }} />
                      <div className="absolute inset-0" style={{ backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', maskImage: 'linear-gradient(to bottom, black 0%, transparent 40%)', WebkitMaskImage: 'linear-gradient(to bottom, black 0%, transparent 40%)' }} />
                    </div>
                  )}
                  {/* FAST FALLBACK GRADIENT DURING ANIMATION (No Blur) */}
                  {enableGlur && isModalAnimating && (
                    <div
                      className="absolute inset-x-0 top-0 h-[calc(100%+2rem)] md:h-[calc(100%+2.5rem)] pointer-events-none z-0"
                    >
                      <div className="absolute inset-0 bg-m3-surface-container dark:bg-m3-surface-dark" style={{ maskImage: 'linear-gradient(to bottom, black 50%, transparent 100%)', WebkitMaskImage: 'linear-gradient(to bottom, black 50%, transparent 100%)' }} />
                    </div>
                  )}
                  {!enableGlur && (
                    <div className="absolute inset-0 pointer-events-none z-0 bg-m3-surface-container dark:bg-m3-surface-dark border-b border-m3-surface-high/30 dark:border-m3-surface-high-dark/40" />
                  )}
                  <div className="relative z-10 pt-3 pb-2 md:pt-5 md:pb-3 max-w-7xl mx-auto px-4 sm:px-8 md:px-16 lg:px-24">
                    <div className="flex flex-col gap-2 md:gap-3 mb-1 md:mb-2">
                      {/* Search Bar + Controls */}
                      <div className="flex flex-row items-center gap-2 md:gap-3 px-1 md:px-2">
                        {/* Return to Overview / Welcome Button */}
                        <button
                          onClick={() => {
                            setHasStartedBrowsing(false);
                            setQuery("");
                            setActiveFilters([]);
                            setShowFavoritesOnly(false);
                            window.dispatchEvent(new Event("reset-browsing"));
                          }}
                          className="group flex items-center justify-center w-[3rem] h-[3rem] md:w-[3.25rem] md:h-[3.25rem] p-0 bg-white dark:bg-m3-surface-container-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-high-dark text-gray-700 dark:text-gray-300 rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04] active:scale-95 border border-m3-surface-high dark:border-m3-surface-high-dark shrink-0"
                          title="Return to Welcome Overview"
                        >
                          <span className="material-symbols-rounded text-[1.3rem] transition-transform group-hover:-translate-x-0.5">arrow_back</span>
                        </button>

                        <div className="relative flex-1 group transition-all duration-300">
                          <div className="absolute inset-y-0 left-0 flex items-center pl-4 md:pl-5 pointer-events-none z-10 transition-transform duration-300">
                            <span className="material-symbols-rounded transition-colors duration-300 text-gray-500 dark:text-gray-400 group-focus-within:text-m3-primary dark:group-focus-within:text-m3-primary-dark text-xl">search</span>
                          </div>
                          <input
                            ref={searchInputRef}
                            type="text"
                            enterKeyHint="search"
                            aria-label="Search by bandish, raag, taal, or composer"
                            placeholder="Search bandish, raag, taal, composer... (Ctrl+K)"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Escape" && query.trim().length > 0) {
                                e.preventDefault();
                                setQuery("");
                              }
                            }}
                            className="w-full bg-white dark:bg-m3-surface-container-dark text-gray-900 dark:text-white text-base md:text-lg pl-[3.25rem] md:pl-[3.75rem] pr-12 py-3 md:py-3.5 rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark focus:border-m3-primary dark:focus:border-m3-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark transition-all duration-300 placeholder-gray-500 dark:placeholder-gray-400"
                          />
                          {query.trim().length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setQuery("");
                                searchInputRef.current?.focus();
                              }}
                              aria-label="Clear search query"
                              className="absolute inset-y-0 right-1.5 my-auto w-11 h-11 flex items-center justify-center rounded-full text-gray-600 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                            >
                              <span className="material-symbols-rounded text-xl" aria-hidden="true">close</span>
                            </button>
                          )}
                        </div>

                        {/* Info Button (Hidden on Mobile Search Row) */}
                        <button onClick={() => setIsInfoOpen(true)} className="group hidden sm:flex items-center justify-center w-[3rem] h-[3rem] md:w-[3.25rem] md:h-[3.25rem] p-0 bg-m3-primary/5 hover:bg-m3-primary/10 dark:bg-m3-primary-dark/10 dark:hover:bg-m3-primary-dark/20 text-m3-primary dark:text-m3-primary-dark rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04] active:scale-95 border border-m3-primary/20 dark:border-m3-primary-dark/20 shrink-0" title="How to use the wiki">
                          <span className="material-symbols-rounded text-[1.35rem]">info</span>
                        </button>

                        {/* Add Button */}
                        {userRole === "admin" || userRole === "contributor" ? (
                          <button onClick={() => setIsAddOpen(true)} className="group flex items-center justify-center w-[3rem] h-[3rem] md:w-auto md:h-[3.25rem] md:px-5 bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04] active:scale-95 shrink-0" title={userRole === "admin" ? "Add a new Bandish" : "Contribute a new Bandish"}>
                            <span className="material-symbols-rounded text-[1.35rem]">add</span>
                            <span className="hidden md:block font-bold text-sm ml-1">Add</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setIsPublicSubmitOpen(true)}
                            className="group flex items-center justify-center w-[3rem] h-[3rem] md:w-auto md:h-[3.25rem] md:px-5 bg-m3-primary/5 hover:bg-m3-primary/10 dark:bg-m3-primary-dark/10 dark:hover:bg-m3-primary-dark/20 text-m3-primary dark:text-m3-primary-dark rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04] active:scale-95 border border-m3-primary/20 dark:border-m3-primary-dark/20 shrink-0 cursor-pointer"
                            title="Submit a Bandish"
                          >
                            <span className="material-symbols-rounded text-[1.35rem]" aria-hidden="true">add</span>
                            <span className="hidden md:block font-bold text-sm ml-1">Submit</span>
                          </button>
                        )}
                      </div>

                      {/* Meta/Summary Row - Distilled & Bilaterally Balanced */}
                      <div className="flex flex-row items-center justify-between px-2 pt-1 text-xs md:text-sm">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-gray-500 dark:text-gray-400 font-medium whitespace-nowrap">
                            <span className="font-bold text-gray-900 dark:text-white">{bandishCount}</span> bandish{bandishCount !== 1 ? "es" : ""}
                            <span className="mx-2 opacity-30">·</span>
                            <span className="font-bold text-gray-900 dark:text-white">{uniqueRaagsCount}</span> raag{uniqueRaagsCount !== 1 ? "s" : ""}
                          </p>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={showFavoritesOnly}
                            disabled={favorites.length === 0 && !showFavoritesOnly}
                            onClick={() => setShowFavoritesOnly((prev) => !prev)}
                            title={
                              favorites.length === 0 && !showFavoritesOnly
                                ? "Heart any bandish to save it for practice"
                                : showFavoritesOnly
                                  ? "Showing saved favorites — click to show all bandishes"
                                  : `Filter to ${favorites.length} saved favorite${favorites.length !== 1 ? "s" : ""}`
                            }
                            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-bold leading-none border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                              showFavoritesOnly
                                ? "bg-m3-secondary text-white dark:bg-m3-secondary-dark dark:text-gray-950 border-transparent cursor-pointer"
                                : favorites.length === 0
                                  ? "bg-transparent text-gray-400 dark:text-gray-500 border-m3-surface-high/70 dark:border-m3-surface-high-dark/70 cursor-not-allowed opacity-70"
                                  : "bg-white dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-secondary/60 dark:hover:border-m3-secondary-dark/60 cursor-pointer"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className="material-symbols-rounded text-[15px] leading-none"
                              style={{ fontVariationSettings: showFavoritesOnly ? '"FILL" 1' : '"FILL" 0' }}
                            >
                              favorite
                            </span>
                            <span className="whitespace-nowrap">
                              Favorites{favorites.length > 0 ? ` (${favorites.length})` : ""}
                            </span>
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={showUnpublished}
                              onClick={() => setShowUnpublished(!showUnpublished)}
                              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-bold leading-none border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                                showUnpublished
                                  ? "bg-white dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark"
                                  : "bg-transparent text-gray-400 dark:text-gray-500 border-dashed border-gray-400/40 dark:border-gray-600/40 hover:text-gray-600 dark:hover:text-gray-300"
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
                              <span className="whitespace-nowrap">{showUnpublished ? "Drafts on" : "Drafts off"}</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {bandishCount > 0 && (
                            <div className="hidden lg:inline-flex items-center gap-1.5 text-xs text-gray-400 dark:text-gray-500 font-medium select-none" title="Use arrow keys to navigate bandish cards">
                              <kbd className={KBD_CAP_CLASS}>↑</kbd>
                              <kbd className={KBD_CAP_CLASS}>↓</kbd>
                              <span className="text-[0.7rem] text-gray-500 dark:text-gray-400 ml-0.5">navigate</span>
                            </div>
                          )}

                          {/* Info Button for Mobile */}
                          <button onClick={() => setIsInfoOpen(true)} className="sm:hidden flex items-center text-m3-primary dark:text-m3-primary-dark p-1" title="How to use the wiki">
                            <span className="material-symbols-rounded text-[1.25rem]">info</span>
                          </button>
                        </div>
                      </div>

                      {/* Active Filters */}
                      <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${activeFilters.length > 0 ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                        <div className="overflow-hidden">
                          <div className="flex flex-wrap justify-start gap-2 md:gap-3 pt-1 px-2">
                            {activeFilters.map((filter) => (
                              <div key={`${filter.key}-${filter.value}`} className="inline-flex items-center gap-1.5 h-8 bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 pl-3 pr-2 rounded-full text-xs font-bold leading-none transition-transform duration-300 hover:scale-105">
                                <span className="capitalize opacity-80 font-medium">{filter.key}:</span><span>{filter.value}</span>
                                <button onClick={() => toggleFilter(filter.key, filter.value)} className="flex items-center justify-center hover:rotate-90 hover:bg-white/20 dark:hover:bg-black/10 rounded-full p-0.5 transition-all duration-300 cursor-pointer"><span className="material-symbols-rounded text-[15px] leading-none">close</span></button>
                              </div>
                            ))}
                            {activeFilters.length > 1 && (
                              <button onClick={clearAllFiltersWithUndo} className="text-xs md:text-sm font-bold text-m3-primary dark:text-m3-primary-dark hover:text-gray-900 dark:hover:text-white underline underline-offset-4 px-2 active:scale-95 transition-transform duration-200">Clear All</button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                {/* --- BANDISH GRID --- */}
                <div className="max-w-7xl mx-auto px-4 sm:px-8 md:px-16 lg:px-24 space-y-6 md:space-y-8 pb-8">
                  {!isMounted ? (
                  /* Masonry Skeleton Preview */
                  <div className="columns-1 md:columns-2 xl:columns-3 gap-4">
                    {[180, 220, 160, 240, 190, 210].map((h, i) => (
                      <div
                        key={i}
                        className="bg-white dark:bg-m3-surface-container-dark p-6 rounded-[1.5rem] border border-gray-100 dark:border-m3-surface-high-dark break-inside-avoid mb-4 animate-pulse flex flex-col justify-between"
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
          </AnimatePresence>

      {/* --- INFO MODAL --- */}
      {isMounted && isInfoOpen && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="How to use this Wiki"
          data-modal-closing={isInfoClosing ? "true" : undefined}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
          onClick={closeInfoModal}
        >
          <div className={`absolute inset-0 bg-gray-900/20 dark:bg-black/60 backdrop-blur-sm ${isInfoClosing ? 'animate-backdrop-exit' : 'animate-backdrop-enter'}`}></div>
          <div className={`relative w-full max-w-3xl max-h-[90vh] bg-white dark:bg-m3-surface-container-dark rounded-[2.5rem] border border-gray-100 dark:border-m3-surface-high-dark overflow-hidden flex flex-col ${isInfoClosing ? 'animate-modal-exit' : 'animate-modal-enter'}`} onClick={(e) => e.stopPropagation()}>
            <ReactLenis 
              options={LENIS_OPTIONS} 
              data-lenis-prevent="true"
              className="w-full max-h-[90vh] overflow-y-auto m3-scrollbar overscroll-contain"
              onWheel={(e: React.WheelEvent) => e.stopPropagation()}
              onTouchMove={(e: React.TouchEvent) => e.stopPropagation()}
            >
              <div className="p-8 md:p-12">
            <div className="absolute top-6 right-6 md:top-8 md:right-8">
              <button onClick={closeInfoModal} className="flex items-center justify-center p-2 bg-m3-surface-container dark:bg-m3-surface-high-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-container-dark text-gray-900 dark:text-white rounded-full transition-colors duration-200">
                <span className="material-symbols-rounded">close</span>
              </button>
            </div>
            <div className="mb-4">
              <div className="flex items-center gap-3 mb-6 pr-14">
                <span className="material-symbols-rounded text-[2.5rem] text-m3-primary dark:text-m3-primary-dark shrink-0">info</span>
                <h2 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white" style={{ fontVariationSettings: '"wght" 900, "wdth" 141, "ROND" 50' }}>How to use this Wiki</h2>
              </div>
              <div className="space-y-4 md:space-y-5">
                <div className="bg-m3-surface-container dark:bg-m3-surface-container-dark p-5 sm:p-6 rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark">
                  <h3 className="font-bold text-lg sm:text-xl text-m3-primary dark:text-m3-primary-dark flex items-center gap-2 mb-2">
                    <span className="material-symbols-rounded text-[1.4rem]">search</span>
                    Smart Search & Suggestions
                  </h3>
                  <p className="text-gray-700 dark:text-gray-300 leading-relaxed text-sm sm:text-base">
                    Type anything in the search bar! The engine fuzzy-searches titles, raags, taals, and composers simultaneously, and surfaces intelligent suggestion banners when you search for specific raags or artists.
                  </p>
                </div>

                <div className="bg-m3-surface-container dark:bg-m3-surface-container-dark p-5 sm:p-6 rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark">
                  <h3 className="font-bold text-lg sm:text-xl text-m3-primary dark:text-m3-primary-dark flex items-center gap-2 mb-2">
                    <span className="material-symbols-rounded text-[1.4rem]">keyboard</span>
                    Keyboard Navigation
                  </h3>
                  <p className="text-gray-700 dark:text-gray-300 leading-relaxed text-sm sm:text-base">
                    Type anything in the home or browse search bar for instant fuzzy matching across titles, raags, taals, and composers. Once browsing cards, press <kbd className={KBD_CAP_CLASS}>↓</kbd> to step into the grid, use <kbd className={KBD_CAP_CLASS}>↑</kbd> <kbd className={KBD_CAP_CLASS}>↓</kbd> and <kbd className={KBD_CAP_CLASS}>←</kbd> <kbd className={KBD_CAP_CLASS}>→</kbd> to move across columns, and press <kbd className={KBD_CAP_CLASS}>Enter</kbd> to open the highlighted bandish. <kbd className={KBD_CAP_CLASS}>Esc</kbd> clears highlights or closes popovers, and <kbd className={KBD_CAP_CLASS}>Ctrl</kbd>+<kbd className={KBD_CAP_CLASS}>K</kbd> jumps back to search.
                  </p>
                </div>

                <div className="bg-m3-surface-container dark:bg-m3-surface-container-dark p-5 sm:p-6 rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark">
                  <h3 className="font-bold text-lg sm:text-xl text-m3-primary dark:text-m3-primary-dark flex items-center gap-2 mb-2">
                    <span className="material-symbols-rounded text-[1.4rem]">filter_list</span>
                    Tag Filtering & Raag Wiki Pages
                  </h3>
                  <p className="text-gray-700 dark:text-gray-300 leading-relaxed text-sm sm:text-base">
                    Tap any badge on a bandish card (Raag, Taal, Composer) to instantly filter the library. Click through dedicated Raag links to explore full theoretical details like Thaat, Samay, Vadi, Samvadi, and Aaroh/Avaroh.
                  </p>
                </div>

                <div className="bg-m3-surface-container dark:bg-m3-surface-container-dark p-5 sm:p-6 rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark">
                  <h3 className="font-bold text-lg sm:text-xl text-m3-primary dark:text-m3-primary-dark flex items-center gap-2 mb-2">
                    <span className="material-symbols-rounded text-[1.4rem]">translate</span>
                    Dual-Script Lyrics
                  </h3>
                  <p className="text-gray-700 dark:text-gray-300 leading-relaxed text-sm sm:text-base">
                    Toggle seamlessly between English phonetics and Devanagari script using the Preferences button in the top bar (Ctrl+,). You can also view lyrics in both formats inside any bandish card and copy them with one click.
                  </p>
                </div>

                <div className="bg-m3-surface-container dark:bg-m3-surface-container-dark p-5 sm:p-6 rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark">
                  <h3 className="font-bold text-lg sm:text-xl text-m3-primary dark:text-m3-primary-dark flex items-center gap-2 mb-2">
                    <span className="material-symbols-rounded text-[1.4rem]">favorite</span>
                    Favorites & Cloud Sync
                  </h3>
                  <p className="text-gray-700 dark:text-gray-300 leading-relaxed text-sm sm:text-base">
                    Tap the heart icon on any bandish to bookmark it. Use the &ldquo;Favorites Only&rdquo; toggle to view your curated collection. When you sign in, your favorites are securely saved to your account across all your devices.
                  </p>
                </div>

                <div className="bg-m3-surface-container dark:bg-m3-surface-container-dark p-5 sm:p-6 rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark">
                  <h3 className="font-bold text-lg sm:text-xl text-m3-primary dark:text-m3-primary-dark flex items-center gap-2 mb-2">
                    <span className="material-symbols-rounded text-[1.4rem]">edit_note</span>
                    Contributing & Editor Access
                  </h3>
                  <p className="text-gray-700 dark:text-gray-300 leading-relaxed text-sm sm:text-base">
                    Signed-in users can add and edit notable audio/video renditions. If you would like to contribute new bandishes or revise musical notations, click your account menu and choose &ldquo;Become an Editor&rdquo;!
                  </p>
                </div>
                  </div>
                </div>
              </div>
            </ReactLenis>
          </div>
        </div>,
        document.body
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

      {/* --- EXPANDED BANDISH MODAL (GPU-accelerated FLIP animation) --- */}
      <AnimatePresence onExitComplete={() => setIsModalAnimating(false)}>
        {selectedBandish && !editingBandish && (
          <BandishModal
            key={`modal-${selectedBandish.id}`}
            bandish={selectedBandish}
            sourceRect={selectedBandishRect}
            isAdmin={isAdmin}
            userRole={userRole}
            onClose={closeModal}
            onEdit={openEditModal}
          />
        )}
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
        defaultName={contributorName !== "Anonymous" ? contributorName : ""}
      />
    </main>
  );
}