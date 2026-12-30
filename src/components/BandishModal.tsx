"use client";

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CopyButton from "@/components/CopyButton";
import { SegmentedControl } from "@/components/SegmentedControl";
import { ProvenanceBadge, type BandishSourceType } from "@/components/ProvenanceBadge";
import { usePreferences } from "@/components/PreferencesProvider";
import { useToast } from "@/components/ToastProvider";
import { motion, useIsPresent, useReducedMotion } from "framer-motion";
import { type BandishLyricVersion, type UserRole } from "@/app/actions";
import { formatGharanaDisplay } from "@/utils/traditionFormatters";
import { getSummaryComposer } from "@/utils/composerVisibility";
import { slugifyBookTitle } from "@/data/books";
import { acquireScrollLock } from "@/utils/scrollLock";

export interface BandishModalRecord {
  id: string;
  title: string;
  raag: string;
  raag_ang?: string | null;
  taal?: string | null;
  lay?: string[] | null;
  composer?: string | null;
  tradition?: string | null;
  book?: string | null;
  contributor?: string | null;
  is_published?: boolean | null;
  source_type?: BandishSourceType;
  scan_image_url?: string | null;
  source_page?: string | null;
  notes?: string | null;
  lyrics?: {
    devanagari?: string | null;
    english?: string | null;
  } | null;
  lyric_versions?: BandishLyricVersion[] | null;
  youtube_renditions?: Array<{ url?: string; youtube_url?: string; videoId?: string }> | null;
}

interface BandishModalProps {
  bandish: BandishModalRecord;
  sourceRect: DOMRect | null;
  isAdmin: boolean;
  userRole?: UserRole;
  isFavorited?: boolean;
  onToggleFavorite?: (e: React.MouseEvent, id: string) => void;
  onNavigateRelative?: (delta: -1 | 1) => void;
  canNavigatePrev?: boolean;
  canNavigateNext?: boolean;
  onClose: () => void;
  onEdit: (bandish: BandishModalRecord, versionId?: string) => void;
  onMerge?: (bandish: BandishModalRecord) => void;
}

const emptySubscribe = () => () => {};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

const BUTTON_MOTION =
  "transition-[transform,background-color,border-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none";

function slugifyRaagName(name: string): string {
  return (name || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

function formatVersionSubtitle(ver: BandishLyricVersion): string | null {
  const parts: string[] = [];
  const labelLower = (ver.label || "").toLowerCase();
  if (ver.source_book && !labelLower.includes(ver.source_book.toLowerCase())) {
    parts.push(ver.source_book);
  }
  if (ver.source_page && !labelLower.includes(ver.source_page.toLowerCase())) {
    parts.push(ver.source_page);
  }
  return parts.length > 0 ? parts.join(", ") : null;
}

function countValidRenditions(
  raw?: Array<{ url?: string; youtube_url?: string; videoId?: string }> | null
): number {
  if (!Array.isArray(raw)) return 0;
  return raw.filter(
    (item) =>
      item &&
      ((typeof item.url === "string" && item.url.trim().length > 0) ||
        (typeof item.youtube_url === "string" && item.youtube_url.trim().length > 0) ||
        (typeof item.videoId === "string" && item.videoId.trim().length > 0))
  ).length;
}

function computeMorphOffset(rect: DOMRect | null) {
  if (!rect || typeof window === "undefined") {
    return { x: 0, y: 14, scale: 0.96 };
  }
  const offScreen =
    rect.bottom < -40 ||
    rect.top > window.innerHeight + 40 ||
    rect.width < 40;
  if (offScreen) {
    return { x: 0, y: 14, scale: 0.96 };
  }
  return {
    x: rect.left + rect.width / 2 - window.innerWidth / 2,
    y: rect.top + rect.height / 2 - window.innerHeight / 2,
    scale: Math.max(
      0.48,
      Math.min(0.92, rect.width / Math.min(768, window.innerWidth - 32))
    ),
  };
}

export function BandishModal({
  bandish,
  sourceRect,
  isAdmin,
  userRole,
  isFavorited = false,
  onToggleFavorite,
  onNavigateRelative,
  canNavigatePrev = false,
  canNavigateNext = false,
  onClose,
  onEdit,
  onMerge,
}: BandishModalProps) {
  const router = useRouter();
  const { language, enableGlur, showUnpublished } = usePreferences();
  const { showToast } = useToast();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const isPresent = useIsPresent();
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const idPrefix = useId();
  const titleId = `${idPrefix}-title`;
  const lyricsPanelId = `${idPrefix}-lyrics-panel`;

  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const navigatingOutRef = useRef(false);

  const effectiveRole: UserRole = userRole || (isAdmin ? "admin" : "viewer");
  const canEdit = effectiveRole === "admin" || effectiveRole === "contributor";

  const [activeVersionId, setActiveVersionId] = useState<string>("primary");
  const [linkCopied, setLinkCopied] = useState(false);
  const [versionAnnouncement, setVersionAnnouncement] = useState("");
  const [exitOffset, setExitOffset] = useState<{ x: number; y: number; scale: number } | null>(
    null
  );

  const versions: BandishLyricVersion[] = useMemo(() => {
    const raw = Array.isArray(bandish.lyric_versions) ? bandish.lyric_versions : [];
    return raw.filter(
      (v) => v.is_published !== false || (effectiveRole === "admin" && showUnpublished)
    );
  }, [bandish.lyric_versions, effectiveRole, showUnpublished]);

  const activeAltVersion = useMemo(
    () =>
      activeVersionId === "primary"
        ? null
        : versions.find((v) => v.id === activeVersionId) || null,
    [activeVersionId, versions]
  );

  const resolvedVersionId = activeAltVersion ? activeAltVersion.id : "primary";

  const activeAltLegacyLyrics = activeAltVersion
    ? (activeAltVersion as BandishLyricVersion & {
        lyrics?: { devanagari?: string | null; english?: string | null; roman?: string | null };
      }).lyrics
    : undefined;

  const activeDevanagari = (
    activeAltVersion
      ? activeAltVersion.devanagari ?? activeAltLegacyLyrics?.devanagari
      : bandish.lyrics?.devanagari
  )?.trim();
  const activeEnglish = (
    activeAltVersion
      ? activeAltVersion.english ?? activeAltLegacyLyrics?.english ?? activeAltLegacyLyrics?.roman
      : bandish.lyrics?.english
  )?.trim();
  const hasDevanagari = Boolean(activeDevanagari);
  const hasEnglish = Boolean(activeEnglish);

  const activeTaal = activeAltVersion?.taal || bandish.taal;
  const activeBook = activeAltVersion
    ? activeAltVersion.source_book || null
    : bandish.book;
  const activeSourcePage = (() => {
    const raw = (activeAltVersion ? activeAltVersion.source_page : bandish.source_page) || "";
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^(vol\.|p\.|pp\.|page\b)/i.test(trimmed)) return trimmed;
    return `p. ${trimmed}`;
  })();
  const activeSourceType: BandishSourceType = activeAltVersion
    ? activeAltVersion.source_type || (activeAltVersion.scan_image_url ? "ocr" : "human")
    : bandish.source_type;
  const activeTradition = activeAltVersion?.tradition || bandish.tradition;
  const activeVersionSubtitle = activeAltVersion
    ? formatVersionSubtitle(activeAltVersion)
    : null;

  const gharanaList = useMemo(
    () =>
      formatGharanaDisplay(activeTradition).filter(
        (g) => g && g.trim().toLowerCase() !== "n/a"
      ),
    [activeTradition]
  );

  const cleanComposer = getSummaryComposer(bandish.composer);

  const cleanBook =
    activeBook &&
    activeBook.trim() &&
    activeBook.trim().toLowerCase() !== "n/a" &&
    activeBook.trim().toLowerCase() !== "unknown"
      ? activeBook.trim()
      : null;

  const bookSlug = cleanBook ? slugifyBookTitle(cleanBook) : null;
  const raagSlug = slugifyRaagName(bandish.raag);
  const renditionCount = countValidRenditions(bandish.youtube_renditions);

  const primaryLabel =
    bandish.book && bandish.book.trim() && bandish.book.trim().toLowerCase() !== "n/a"
      ? `Primary · ${bandish.book.trim()}`
      : "Primary Version";

  const initialOffset = useMemo(
    () =>
      prefersReducedMotion
        ? { x: 0, y: 0, scale: 1 }
        : computeMorphOffset(sourceRect),
    [prefersReducedMotion, sourceRect]
  );

  const requestClose = useCallback(() => {
    if (!prefersReducedMotion && typeof document !== "undefined") {
      const cardEl = document.querySelector<HTMLElement>(
        `[data-bandish-id="${CSS.escape(bandish.id)}"]`
      );
      setExitOffset(
        cardEl ? computeMorphOffset(cardEl.getBoundingClientRect()) : { x: 0, y: 12, scale: 0.96 }
      );
    }
    onClose();
  }, [bandish.id, onClose, prefersReducedMotion]);

  const handleVersionChange = useCallback(
    (nextId: string) => {
      setActiveVersionId(nextId);
      const nextLabel =
        nextId === "primary"
          ? primaryLabel
          : versions.find((v) => v.id === nextId)?.label || "Alternate version";
      setVersionAnnouncement(`Switched to ${nextLabel}.`);
    },
    [primaryLabel, versions]
  );

  const handleCopyShareLink = useCallback(async () => {
    const shareUrl = `${window.location.origin}/bandish/${bandish.id}`;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(shareUrl);
      setLinkCopied(true);
      showToast({
        id: "bandish-share-link",
        type: "success",
        icon: "link",
        message: "Link copied to clipboard.",
        duration: 2200,
      });
      setTimeout(() => setLinkCopied(false), 2200);
    } catch {
      showToast({
        id: "bandish-share-link",
        type: "error",
        message: "Could not copy the link automatically.",
      });
    }
  }, [bandish.id, showToast]);

  const copyActiveLyrics = useCallback(async () => {
    const parts: string[] = [];
    if (language === "english") {
      if (activeEnglish) parts.push(activeEnglish);
      if (activeDevanagari) parts.push(activeDevanagari);
    } else {
      if (activeDevanagari) parts.push(activeDevanagari);
      if (activeEnglish) parts.push(activeEnglish);
    }
    const text = parts.join("\n\n").trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast({
        id: "clipboard-copy",
        type: "success",
        icon: "content_copy",
        message: "Copied lyrics to clipboard.",
        duration: 2200,
      });
    } catch {
      showToast({
        id: "clipboard-copy",
        type: "error",
        message: "Could not copy automatically. Please select and copy manually.",
      });
    }
  }, [activeDevanagari, activeEnglish, language, showToast]);

  // Self-contained scroll lock + focus capture/restore (prevents spurious mouse focus ring)
  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const releaseScrollLock = acquireScrollLock();

    const rafId = requestAnimationFrame(() => {
      panelRef.current?.focus({ preventScroll: true });
    });

    return () => {
      cancelAnimationFrame(rafId);
      releaseScrollLock();
      if (!navigatingOutRef.current) {
        const prev = previousFocusRef.current;
        if (prev && prev.isConnected) {
          requestAnimationFrame(() => {
            prev.focus({ preventScroll: true });
          });
        }
      }
    };
  }, []);

  // Keyboard trap (Tab / Shift+Tab), guarded Escape, and power-user shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (e.defaultPrevented) return;
        e.preventDefault();
        e.stopPropagation();
        requestClose();
        return;
      }

      if (e.key === "Tab" && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((node) => node.offsetParent !== null);

        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || active === panelRef.current || !panelRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !panelRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
        return;
      }

      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isEditable =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;
      if (isEditable) return;

      const inTablist = Boolean(target?.closest('[role="tablist"], [role="radiogroup"]'));

      if (e.key === "ArrowLeft" && !inTablist && onNavigateRelative && canNavigatePrev) {
        e.preventDefault();
        onNavigateRelative(-1);
      } else if (e.key === "ArrowRight" && !inTablist && onNavigateRelative && canNavigateNext) {
        e.preventDefault();
        onNavigateRelative(1);
      } else if (e.key.toLowerCase() === "c" && !window.getSelection()?.toString()) {
        e.preventDefault();
        void copyActiveLyrics();
      } else if (e.key.toLowerCase() === "o") {
        e.preventDefault();
        navigatingOutRef.current = true;
        router.push(`/bandish/${bandish.id}`);
      } else if (e.key.toLowerCase() === "e" && canEdit) {
        e.preventDefault();
        onEdit(bandish, resolvedVersionId);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    bandish,
    canEdit,
    canNavigateNext,
    canNavigatePrev,
    copyActiveLyrics,
    onEdit,
    onNavigateRelative,
    requestClose,
    resolvedVersionId,
    router,
  ]);

  if (!isClient) return null;

  const preferEnglishFirst = language === "english";

  const versionDiffItems = activeAltVersion
    ? [
        activeAltVersion.taal && activeAltVersion.taal !== bandish.taal
          ? `Taal: ${activeAltVersion.taal}`
          : null,
        activeAltVersion.tradition && activeAltVersion.tradition !== bandish.tradition
          ? `Gharana: ${activeAltVersion.tradition}`
          : null,
        activeVersionSubtitle,
        activeAltVersion.notes,
      ].filter(Boolean)
    : [];

  const devanagariSection = hasDevanagari ? (
    <section key="devanagari-block" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xs font-bold uppercase tracking-widest text-m3-primary dark:text-m3-primary-dark">
          Devanagari
        </h3>
        <CopyButton
          textToCopy={activeDevanagari!}
          label="Copy Devanagari lyrics"
          showLabel
        />
      </div>
      <p
        lang="hi"
        className="text-xl sm:text-2xl text-gray-900 dark:text-white leading-[1.8] whitespace-pre-line font-medium break-words [overflow-wrap:anywhere]"
      >
        {activeDevanagari}
      </p>
    </section>
  ) : null;

  const englishSection = hasEnglish ? (
    <section key="english-block" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xs font-bold uppercase tracking-widest text-m3-secondary dark:text-m3-secondary-dark">
          Transliteration
        </h3>
        <CopyButton
          textToCopy={activeEnglish!}
          label="Copy English transliteration"
          showLabel
        />
      </div>
      <p className="text-lg sm:text-xl text-gray-800 dark:text-gray-200 leading-relaxed whitespace-pre-line break-words [overflow-wrap:anywhere]">
        {activeEnglish}
      </p>
    </section>
  ) : null;

  const orderedLyricSections = (
    preferEnglishFirst
      ? [englishSection, devanagariSection]
      : [devanagariSection, englishSection]
  ).filter(Boolean);

  const resolvedExit = prefersReducedMotion
    ? { x: 0, y: 0, scale: 1 }
    : exitOffset || initialOffset;

  const ctaLabel =
    renditionCount > 0
      ? `Open Full Page & ${renditionCount} ${renditionCount === 1 ? "Rendition" : "Renditions"}`
      : "Open Full Page";

  return createPortal(
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overscroll-none"
      onClick={requestClose}
      aria-modal="true"
      role="dialog"
      aria-labelledby={titleId}
      data-lenis-prevent="true"
      data-modal-closing={!isPresent ? "true" : undefined}
    >
      {/* Backdrop — zero transform on backdrop-blur container */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{
          duration: prefersReducedMotion ? 0.05 : isPresent ? 0.26 : 0.18,
          ease: "easeOut",
        }}
        className="fixed inset-0 bg-gray-900/35 dark:bg-black/65 backdrop-blur-sm"
      />

      {/* Flat M3 Bandish Modal Card with Sticky Top Glur Header & Pinned Footer */}
      <motion.div
        ref={panelRef}
        tabIndex={-1}
        initial={{
          opacity: 0,
          scale: initialOffset.scale,
          x: initialOffset.x,
          y: initialOffset.y,
        }}
        animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
        exit={{
          opacity: 0,
          scale: resolvedExit.scale,
          x: resolvedExit.x,
          y: resolvedExit.y,
        }}
        transition={
          prefersReducedMotion
            ? { duration: 0.05 }
            : {
                duration: isPresent ? 0.3 : 0.2,
                ease: isPresent ? [0.16, 1, 0.3, 1] : "easeInOut",
              }
        }
        className="relative z-10 w-full max-w-3xl max-h-[90dvh] bg-white dark:bg-m3-surface-container-dark rounded-[2.5rem] border border-m3-surface-high dark:border-m3-surface-high-dark flex flex-col outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Inner clip-path stage clips AFTER backdrop-filter runs so rounded corners never pull dark backdrop pixels inward */}
        <div
          style={{ clipPath: "inset(0 round calc(2.5rem - 1px))" }}
          className="flex-1 min-h-0 flex flex-col bg-white dark:bg-m3-surface-container-dark"
        >
        {/* Scrollable Content Stage */}
        <div
          data-lenis-prevent="true"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar sm:m3-scrollbar relative isolate bg-white dark:bg-m3-surface-container-dark"
          onWheel={(e) => e.stopPropagation()}
        >
          {/* Sticky Top Header with Compressed iOS-Style 6-Octave Progressive Glur */}
          <header className="sticky top-0 z-20 px-4 sm:px-8 pt-4 sm:pt-6 pb-1.5 sm:pb-2">
            {enableGlur ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-[calc(100%+2.5rem)] sm:h-[calc(100%+2.75rem)] z-0"
              >
                <div className="absolute inset-0 bg-gradient-to-b from-white/44 from-62% via-white/16 via-82% to-transparent dark:from-m3-surface-container-dark/48 dark:from-62% dark:via-m3-surface-container-dark/18 dark:via-82% dark:to-transparent" />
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
                className="pointer-events-none absolute inset-0 z-0 bg-white dark:bg-m3-surface-container-dark border-b border-m3-surface-high/40 dark:border-m3-surface-high-dark/60"
              />
            )}

            <div className="relative z-10 space-y-3.5">
              {/* Top Utility Bar */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {onNavigateRelative && (canNavigatePrev || canNavigateNext) && (
                    <div className="hidden sm:inline-flex items-center gap-1 mr-1">
                      <button
                        type="button"
                        disabled={!canNavigatePrev}
                        onClick={() => onNavigateRelative(-1)}
                        aria-label="Previous bandish"
                        title="Previous bandish (←)"
                        className={`w-9 h-9 rounded-full inline-flex items-center justify-center bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-primary/20 dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:border-m3-primary/60 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING}`}
                      >
                        <span className="material-symbols-rounded text-lg" aria-hidden="true">
                          chevron_left
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={!canNavigateNext}
                        onClick={() => onNavigateRelative(1)}
                        aria-label="Next bandish"
                        title="Next bandish (→)"
                        className={`w-9 h-9 rounded-full inline-flex items-center justify-center bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-primary/20 dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:border-m3-primary/60 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING}`}
                      >
                        <span className="material-symbols-rounded text-lg" aria-hidden="true">
                          chevron_right
                        </span>
                      </button>
                    </div>
                  )}

                  <Link
                    href={`/raag/${raagSlug}`}
                    onClick={() => {
                      navigatingOutRef.current = true;
                    }}
                    className={`group inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-full bg-m3-secondary/12 hover:bg-m3-secondary/20 dark:bg-m3-secondary-dark/15 dark:hover:bg-m3-secondary-dark/25 text-m3-secondary dark:text-m3-secondary-dark text-xs sm:text-sm font-bold tracking-wide max-w-full ${BUTTON_MOTION} ${FOCUS_RING}`}
                  >
                    <span className="truncate">
                      Raag {bandish.raag}
                      {bandish.raag_ang ? ` · ${bandish.raag_ang}` : ""}
                    </span>
                    <span
                      className="material-symbols-rounded text-[1rem] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:transform-none"
                      aria-hidden="true"
                    >
                      arrow_outward
                    </span>
                  </Link>
                </div>

                {/* Pinned Right Action Controls */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {onToggleFavorite && (
                    <button
                      type="button"
                      onClick={(e) => onToggleFavorite(e, bandish.id)}
                      aria-pressed={isFavorited}
                      aria-label={isFavorited ? "Remove from favorites" : "Add to favorites"}
                      title={isFavorited ? "Remove from favorites" : "Save to favorites"}
                      className={`w-11 h-11 rounded-full inline-flex items-center justify-center border cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING} ${
                        isFavorited
                          ? "bg-m3-error/12 dark:bg-m3-error-dark/20 border-m3-error/35 dark:border-m3-error-dark/40 text-m3-error dark:text-m3-error-dark"
                          : "bg-m3-surface-container dark:bg-m3-surface-high-dark border-m3-primary/25 dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200 hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60"
                      }`}
                    >
                      <span
                        className="material-symbols-rounded text-[1.25rem]"
                        style={{ fontVariationSettings: isFavorited ? '"FILL" 1' : '"FILL" 0' }}
                        aria-hidden="true"
                      >
                        favorite
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    aria-label={linkCopied ? "Bandish link copied" : "Copy link to bandish"}
                    title={linkCopied ? "Link copied!" : "Copy link"}
                    className={`w-11 h-11 rounded-full inline-flex items-center justify-center border cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING} ${
                      linkCopied
                        ? "bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300"
                        : "bg-m3-surface-container dark:bg-m3-surface-high-dark border-m3-primary/25 dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200 hover:text-m3-primary dark:hover:text-m3-primary-dark hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60"
                    }`}
                  >
                    <span className="material-symbols-rounded text-[1.2rem]" aria-hidden="true">
                      {linkCopied ? "check" : "share"}
                    </span>
                  </button>

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(bandish, resolvedVersionId)}
                      aria-label={
                        effectiveRole === "admin"
                          ? activeAltVersion
                            ? `Edit ${activeAltVersion.label}`
                            : "Edit bandish"
                          : "Suggest edits to bandish"
                      }
                      className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-full border text-xs font-bold cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING} ${
                        effectiveRole === "admin"
                          ? "bg-m3-surface-container dark:bg-m3-surface-high-dark border-m3-primary/25 dark:border-m3-surface-high-dark text-m3-primary dark:text-m3-primary-dark hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60"
                          : "bg-m3-surface-container dark:bg-m3-surface-high-dark border-m3-tertiary/35 text-m3-tertiary dark:text-m3-tertiary-dark hover:border-m3-tertiary/70"
                      }`}
                    >
                      <span className="material-symbols-rounded text-[1.15rem]" aria-hidden="true">
                        {effectiveRole === "admin" ? "edit" : "edit_note"}
                      </span>
                      <span className="hidden sm:inline">
                        {effectiveRole === "admin" ? "Edit" : "Suggest"}
                      </span>
                    </button>
                  )}

                  {effectiveRole === "admin" && onMerge && (
                    <button
                      type="button"
                      onClick={() => onMerge(bandish)}
                      aria-label="Combine with another bandish"
                      title="Combine with another bandish"
                      className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-full border text-xs font-bold cursor-pointer bg-m3-surface-container dark:bg-m3-surface-high-dark border-m3-secondary/25 dark:border-m3-surface-high-dark text-m3-secondary dark:text-m3-secondary-dark hover:border-m3-secondary/60 dark:hover:border-m3-secondary-dark/60 ${BUTTON_MOTION} ${FOCUS_RING}`}
                    >
                      <span className="material-symbols-rounded text-[1.15rem]" aria-hidden="true">
                        merge
                      </span>
                      <span className="hidden sm:inline">Merge</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={requestClose}
                    aria-label="Close bandish preview"
                    className={`w-11 h-11 rounded-full inline-flex items-center justify-center bg-m3-surface-container dark:bg-m3-surface-high-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-dark text-gray-900 dark:text-white border border-m3-primary/25 dark:border-m3-surface-high-dark cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING}`}
                  >
                    <span className="material-symbols-rounded text-[1.3rem]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
              </div>

              {/* Title + Clean 2-Tier Metadata */}
              <div className="space-y-2 min-w-0">
                <h2
                  id={titleId}
                  className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 dark:text-white tracking-tight leading-tight text-balance break-words [overflow-wrap:anywhere]"
                  style={{
                    fontVariationSettings: '"wght" 900, "wdth" 122, "ROND" 50',
                  }}
                >
                  {bandish.title}
                </h2>

                {(activeTaal ||
                  (bandish.lay && bandish.lay.length > 0) ||
                  cleanComposer ||
                  gharanaList.length > 0) && (
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm font-semibold text-gray-700 dark:text-gray-300">
                    {activeTaal && (
                      <span className="text-gray-900 dark:text-white">{activeTaal}</span>
                    )}
                    {bandish.lay && bandish.lay.length > 0 && (
                      <>
                        {activeTaal && (
                          <span aria-hidden="true" className="text-gray-400 dark:text-gray-500">
                            ·
                          </span>
                        )}
                        <span>{bandish.lay.join(" / ")}</span>
                      </>
                    )}
                    {cleanComposer && (
                      <>
                        {(activeTaal || (bandish.lay && bandish.lay.length > 0)) && (
                          <span aria-hidden="true" className="text-gray-400 dark:text-gray-500">
                            ·
                          </span>
                        )}
                        <span className="text-m3-tertiary dark:text-m3-tertiary-dark">
                          {cleanComposer}
                        </span>
                      </>
                    )}
                    {gharanaList.length > 0 && (
                      <>
                        {(activeTaal ||
                          (bandish.lay && bandish.lay.length > 0) ||
                          cleanComposer) && (
                          <span aria-hidden="true" className="text-gray-400 dark:text-gray-500">
                            ·
                          </span>
                        )}
                        <span>{gharanaList.join(", ")}</span>
                      </>
                    )}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {cleanBook && bookSlug && (
                    <Link
                      href={`/book/${bookSlug}`}
                      onClick={() => {
                        navigatingOutRef.current = true;
                      }}
                      className={`group inline-flex items-center gap-1 min-h-[44px] sm:min-h-[34px] px-2.5 sm:px-3 py-1 rounded-full bg-amber-500/10 hover:bg-amber-500/18 dark:bg-amber-400/12 dark:hover:bg-amber-400/20 text-amber-800 dark:text-amber-300 border border-amber-500/25 dark:border-amber-400/25 text-xs font-bold max-w-full ${BUTTON_MOTION} ${FOCUS_RING}`}
                    >
                      <span className="material-symbols-rounded text-sm shrink-0" aria-hidden="true">
                        menu_book
                      </span>
                      <span className="truncate">
                        {cleanBook}
                        {activeSourcePage && !cleanBook.toLowerCase().includes(activeSourcePage.toLowerCase())
                          ? ` · ${activeSourcePage}`
                          : ""}
                      </span>
                      <span
                        className="material-symbols-rounded text-[0.9rem] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:transform-none"
                        aria-hidden="true"
                      >
                        arrow_outward
                      </span>
                    </Link>
                  )}

                  {bandish.is_published === false && (
                    <span className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark border border-m3-primary/25 dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 text-xs font-bold uppercase tracking-wider">
                      <span className="material-symbols-rounded text-sm" aria-hidden="true">
                        lock
                      </span>
                      <span>Admin Draft</span>
                    </span>
                  )}

                  <ProvenanceBadge sourceType={activeSourceType} size="sm" inModal />

                  {canEdit && versions.length === 0 && (
                    <button
                      type="button"
                      onClick={() => onEdit(bandish, "__new__")}
                      className={`inline-flex items-center gap-1 min-h-[44px] sm:min-h-[34px] px-3 py-1 rounded-full text-xs font-bold text-m3-primary dark:text-m3-primary-dark bg-m3-primary/10 hover:bg-m3-primary/18 dark:bg-m3-primary-dark/15 dark:hover:bg-m3-primary-dark/25 cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING}`}
                    >
                      <span className="material-symbols-rounded text-sm" aria-hidden="true">
                        add
                      </span>
                      <span>Add Version</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </header>

          {/* Open Borderless Lyrics Canvas (slides smoothly beneath the sticky top Glur) */}
          <div className="px-4 sm:px-8 pt-8 sm:pt-11 pb-7 sm:pb-8 space-y-6 sm:space-y-7">
            {/* Version Switcher — rendered when alternate lyric versions exist */}
            {versions.length > 0 && (
              <div className="pb-5 border-b border-m3-surface-high/70 dark:border-m3-surface-high-dark space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-widest text-gray-600 dark:text-gray-400">
                    Lyric Versions ({versions.length + 1})
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(bandish, "__new__")}
                      className={`inline-flex items-center gap-1 min-h-[44px] sm:min-h-[34px] px-3 rounded-full text-xs font-bold text-m3-primary dark:text-m3-primary-dark bg-m3-primary/10 hover:bg-m3-primary/18 dark:bg-m3-primary-dark/15 dark:hover:bg-m3-primary-dark/25 cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING}`}
                    >
                      <span className="material-symbols-rounded text-sm" aria-hidden="true">
                        add
                      </span>
                      <span>Add Version</span>
                    </button>
                  )}
                </div>
                <SegmentedControl<string>
                  role="tablist"
                  ariaLabel="Lyric versions"
                  wrap
                  size="sm"
                  surface="surface"
                  buttonClassName="min-h-[44px] sm:min-h-[38px] px-4"
                  value={resolvedVersionId}
                  onChange={handleVersionChange}
                  options={[
                    { value: "primary", label: primaryLabel },
                    ...versions.map((ver) => ({
                      value: ver.id,
                      label: ver.label,
                      icon: ver.is_published === false ? "lock" : undefined,
                    })),
                  ]}
                />

                {versionDiffItems.length > 0 && (
                  <p className="text-xs text-gray-600 dark:text-gray-300 font-medium leading-relaxed">
                    {versionDiffItems.join(" · ")}
                  </p>
                )}

                <span className="sr-only" aria-live="polite" role="status">
                  {versionAnnouncement}
                </span>
              </div>
            )}

            {/* Primary Bandish Notes — open, borderless editorial text matching the lyrics canvas */}
            {!activeAltVersion && bandish.notes && bandish.notes.trim().length > 0 && (
              <div className="pb-6 border-b border-m3-surface-high/60 dark:border-m3-surface-high-dark space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-widest text-gray-600 dark:text-gray-400">
                  Notes on this bandish
                </p>
                <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-line text-pretty">
                  {bandish.notes.trim()}
                </p>
              </div>
            )}

            {/* Borderless Lyrics Panel (centered hairline divider between scripts when both exist) */}
            <div
              id={lyricsPanelId}
              role={versions.length > 0 ? "tabpanel" : undefined}
              className="divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark [&>*:not(:first-child)]:pt-7 [&>*:not(:last-child)]:pb-7"
            >
              {orderedLyricSections.length > 0 ? (
                orderedLyricSections
              ) : (
                <div className="py-8 text-center space-y-3">
                  <span
                    className="material-symbols-rounded text-3xl text-gray-500 dark:text-gray-400"
                    aria-hidden="true"
                  >
                    lyrics
                  </span>
                  <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                    Lyrics have not been added for this version yet.
                  </p>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(bandish, resolvedVersionId)}
                      className={`inline-flex items-center gap-1.5 min-h-[44px] px-5 py-2 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 text-xs font-bold cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING}`}
                    >
                      <span className="material-symbols-rounded text-base" aria-hidden="true">
                        edit
                      </span>
                      <span>{effectiveRole === "admin" ? "Add lyrics" : "Suggest lyrics"}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Pinned Compact Footer (Attribution, desktop hints, count-aware Full Page CTA) */}
        <footer className="shrink-0 px-5 sm:px-8 py-3.5 sm:py-4 border-t border-m3-surface-high/70 dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-container-dark flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 truncate">
              {activeAltVersion?.contributor
                ? `Version contributed by ${activeAltVersion.contributor}`
                : bandish.contributor
                  ? `Contributed by ${bandish.contributor}`
                  : "Contributed by The Bandish Wiki"}
            </span>
            <span className="hidden md:inline text-xs text-gray-600 dark:text-gray-400">
              <kbd className="font-mono font-bold">C</kbd> copy ·{" "}
              <kbd className="font-mono font-bold">O</kbd> full page
              {onNavigateRelative && (canNavigatePrev || canNavigateNext) ? (
                <>
                  {" "}
                  · <kbd className="font-mono font-bold">←/→</kbd> prev/next
                </>
              ) : null}
            </span>
          </div>

          <Link
            href={`/bandish/${bandish.id}`}
            onClick={() => {
              navigatingOutRef.current = true;
            }}
            className={`group inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-950 font-bold text-xs sm:text-sm w-full sm:w-auto ${BUTTON_MOTION} ${FOCUS_RING}`}
          >
            {renditionCount > 0 && (
              <span className="material-symbols-rounded text-base" aria-hidden="true">
                headphones
              </span>
            )}
            <span>{ctaLabel}</span>
            <span
              className="material-symbols-rounded text-lg transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none"
              aria-hidden="true"
            >
              arrow_forward
            </span>
          </Link>
        </footer>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
}
