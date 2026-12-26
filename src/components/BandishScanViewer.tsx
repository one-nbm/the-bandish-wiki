"use client";

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useId,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { useTheme } from "@/app/ThemeProvider";
import { SegmentedControl } from "@/components/SegmentedControl";
import { acquireScrollLock } from "@/utils/scrollLock";

interface BandishScanViewerProps {
  scanImageUrl: string;
  bookTitle?: string | null;
  sourcePage?: string | null;
  bandishTitle: string;
  lyrics?: {
    devanagari?: string | null;
    english?: string | null;
  } | null;
  compact?: boolean;
  /** Renders only an "Open Original Scan" button that opens the full lightbox on click. */
  triggerOnly?: boolean;
}

const emptySubscribe = () => () => {};

type ZoomLevel = 100 | 150 | 200;

export function BandishScanViewer({
  scanImageUrl,
  bookTitle,
  sourcePage,
  bandishTitle,
  lyrics,
  compact = false,
  triggerOnly = false,
}: BandishScanViewerProps) {
  const { isDarkMode } = useTheme();
  const dialogTitleId = useId();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [isOpen, setIsOpen] = useState(!compact);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [invertScan, setInvertScan] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [zoom, setZoom] = useState<ZoomLevel>(100);
  const [showLyricsPane, setShowLyricsPane] = useState(false);
  const [imageStatus, setImageStatus] = useState<"loading" | "loaded" | "error">("loading");
  const [retryKey, setRetryKey] = useState(0);
  const [morphOffset, setMorphOffset] = useState<{
    dx: number;
    dy: number;
    scale: number;
  } | null>(null);
  const [morphSettled, setMorphSettled] = useState(false);

  const previewRef = useRef<HTMLButtonElement>(null);
  const inlineImgRef = useRef<HTMLImageElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);

  const hasLyrics = Boolean(lyrics?.devanagari?.trim() || lyrics?.english?.trim());

  const openLightbox = useCallback((triggerEl?: HTMLElement | null) => {
    lastTriggerRef.current = triggerEl || previewRef.current;
    const rectSource = previewRef.current || triggerEl;
    if (rectSource && typeof window !== "undefined") {
      const rect = rectSource.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const dx = rect.left + rect.width / 2 - vw / 2;
        const dy = rect.top + rect.height / 2 - vh / 2;
        const targetW = Math.min(vw * 0.92, 1152);
        const scale = Math.max(0.25, Math.min(0.95, rect.width / targetW));
        setMorphOffset({ dx, dy, scale });
      } else {
        setMorphOffset(null);
      }
    }
    setMorphSettled(false);
    setIsClosing(false);
    setIsExpanded(true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setMorphSettled(true);
      });
    });
  }, []);

  const closeLightbox = useCallback(() => {
    setIsClosing(true);
    setMorphSettled(false);
    setTimeout(() => {
      setIsExpanded(false);
      setIsClosing(false);
      setZoom(100);
      lastTriggerRef.current?.focus();
    }, 240);
  }, []);

  // Body scroll lock, Escape close, and focus trap inside lightbox
  useEffect(() => {
    if (!isExpanded) return;

    const releaseScrollLock = acquireScrollLock();

    // Move focus into the dialog
    const focusTimer = setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeLightbox();
        return;
      }

      if (e.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      releaseScrollLock();
    };
  }, [isExpanded, closeLightbox]);

  const filterStyle =
    `${invertScan ? "invert(1) hue-rotate(180deg) " : ""}${
      highContrast ? "contrast(1.45) brightness(1.05)" : ""
    }`.trim() || undefined;

  const darkGlareClass = !invertScan ? "dark:brightness-90" : "";

  const formattedPage = sourcePage?.trim()
    ? /^(vol\.|p\.|pp\.|page\b)/i.test(sourcePage.trim())
      ? sourcePage.trim()
      : `Page ${sourcePage.trim()}`
    : null;
  const citationLabel = [bookTitle, formattedPage].filter(Boolean).join(" · ");

  const imageSrcWithRetry =
    retryKey > 0
      ? `${scanImageUrl}${scanImageUrl.includes("?") ? "&" : "?"}retry=${retryKey}`
      : scanImageUrl;

  // Reset status on URL change and immediately resolve already-cached PNGs
  useEffect(() => {
    const img = inlineImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setImageStatus("loaded");
    } else {
      setImageStatus("loading");
    }
  }, [imageSrcWithRetry]);

  if (compact) {
    return (
      <div className="rounded-[1.75rem] border border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface-container/50 dark:bg-m3-surface-dark/60 overflow-hidden">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-expanded={isOpen}
          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-m3-surface-high/40 dark:hover:bg-m3-surface-high-dark/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="material-symbols-rounded text-lg text-amber-700 dark:text-amber-300"
              aria-hidden="true"
            >
              document_scanner
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-gray-800 dark:text-gray-200">
              Original Book Scan
            </span>
            {citationLabel && (
              <span className="text-xs text-gray-600 dark:text-gray-400 truncate">
                ({citationLabel})
              </span>
            )}
          </div>
          <span
            className="material-symbols-rounded text-lg text-gray-600 dark:text-gray-400 shrink-0"
            aria-hidden="true"
          >
            {isOpen ? "expand_less" : "expand_more"}
          </span>
        </button>

        {isOpen && (
          <div className="p-4 pt-2 border-t border-m3-surface-high dark:border-m3-surface-high-dark space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-gray-600 dark:text-gray-400">
                Compare lyrics directly against the scanned source page.
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={invertScan}
                  onClick={() => setInvertScan((v) => !v)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold border transition-colors ${
                    invertScan
                      ? "bg-m3-primary/15 border-m3-primary text-m3-primary dark:text-m3-primary-dark"
                      : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300"
                  }`}
                >
                  Invert
                </button>
                <a
                  href={scanImageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200 hover:border-m3-primary"
                >
                  <span>Full PNG</span>
                  <span className="material-symbols-rounded text-xs" aria-hidden="true">
                    open_in_new
                  </span>
                </a>
              </div>
            </div>
            <Image
              src={imageSrcWithRetry}
              alt={`Original book scan for ${bandishTitle}`}
              width={1200}
              height={800}
              unoptimized
              style={{ filter: filterStyle }}
              className={`w-full h-auto rounded-xl border border-m3-surface-high dark:border-m3-surface-high-dark bg-white ${darkGlareClass}`}
            />
          </div>
        )}
      </div>
    );
  }

  const modalTransformStyle: React.CSSProperties =
    morphOffset && !morphSettled
      ? {
          transform: `translate(${morphOffset.dx}px, ${morphOffset.dy}px) scale(${morphOffset.scale})`,
          opacity: 0.15,
        }
      : {
          transform: "translate(0px, 0px) scale(1)",
          opacity: 1,
        };

  return (
    <>
      {triggerOnly ? (
        <button
          ref={previewRef}
          type="button"
          onClick={(e) => openLightbox(e.currentTarget)}
          className="group inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-high dark:bg-m3-surface-high-dark/70 dark:hover:bg-m3-surface-high-dark text-gray-900 dark:text-gray-100 text-sm font-bold transition-[transform,background-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
        >
          <span
            className="material-symbols-rounded text-[1.15rem] text-m3-tertiary dark:text-m3-tertiary-dark shrink-0"
            aria-hidden="true"
          >
            document_scanner
          </span>
          <span>Open Original Scan</span>
        </button>
      ) : (
      <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] overflow-hidden">
        {/* Top Controls Bar */}
        <div className="px-5 py-4 border-b border-m3-surface-high dark:border-m3-surface-high-dark flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-gray-900 dark:text-white truncate">
              {citationLabel || "Scanned Source Excerpt"}
            </p>
            <p className="text-xs text-gray-600 dark:text-gray-400">
              300 DPI source crop — verify any Devanagari syllable directly against the printed page.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              aria-pressed={highContrast}
              onClick={() => setHighContrast((v) => !v)}
              title="Toggle high contrast"
              className={`inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] rounded-xl text-xs font-bold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                highContrast
                  ? "bg-m3-primary/15 border-m3-primary text-m3-primary dark:text-m3-primary-dark"
                  : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300 hover:border-m3-primary"
              }`}
            >
              <span className="material-symbols-rounded text-base" aria-hidden="true">
                contrast
              </span>
              <span className="hidden sm:inline">Contrast</span>
            </button>
            <button
              type="button"
              aria-pressed={invertScan}
              onClick={() => setInvertScan((v) => !v)}
              title="Invert scan colors for dark mode reading"
              className={`inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] rounded-xl text-xs font-bold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                invertScan
                  ? "bg-m3-primary/15 border-m3-primary text-m3-primary dark:text-m3-primary-dark"
                  : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300 hover:border-m3-primary"
              }`}
            >
              <span className="material-symbols-rounded text-base" aria-hidden="true">
                invert_colors
              </span>
              <span className="hidden sm:inline">Invert</span>
            </button>
            <button
              type="button"
              onClick={(e) => openLightbox(e.currentTarget)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[44px] rounded-xl text-xs font-bold bg-m3-primary/10 hover:bg-m3-primary/20 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/25 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
            >
              <span className="material-symbols-rounded text-base" aria-hidden="true">
                zoom_in
              </span>
              <span>Expand</span>
            </button>
            <a
              href={scanImageUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open original PNG scan in a new tab"
              title="Open original PNG in a new tab"
              className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300 hover:border-m3-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
            >
              <span className="material-symbols-rounded text-base" aria-hidden="true">
                open_in_new
              </span>
            </a>
          </div>
        </div>

        {/* Scan Image Display */}
        <div className="p-4 sm:p-6 bg-m3-surface-container/50 dark:bg-m3-surface-dark/70">
          {imageStatus === "error" ? (
            <div
              role="alert"
              className="max-w-xl mx-auto py-10 px-6 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-container-dark text-center space-y-3"
            >
              <span
                className="material-symbols-rounded text-3xl text-m3-error dark:text-m3-error-dark"
                aria-hidden="true"
              >
                broken_image
              </span>
              <p className="text-sm font-bold text-gray-900 dark:text-white">
                Could not load the source scan image.
              </p>
              <p className="text-xs text-gray-600 dark:text-gray-400">
                Check your connection and retry, or open the original PNG directly.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setImageStatus("loading");
                    setRetryKey((k) => k + 1);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-xl text-xs font-bold bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900"
                >
                  <span className="material-symbols-rounded text-base" aria-hidden="true">
                    refresh
                  </span>
                  Retry
                </button>
                <a
                  href={scanImageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-xl text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200"
                >
                  Open PNG
                </a>
              </div>
            </div>
          ) : (
            <button
              ref={previewRef}
              type="button"
              onClick={(e) => openLightbox(e.currentTarget)}
              className={`w-full block cursor-zoom-in rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark group transition-opacity duration-200 ${
                isExpanded ? "opacity-0 pointer-events-none" : "opacity-100"
              }`}
              aria-label={`Expand original book scan for ${bandishTitle}`}
            >
              <div
                className={`relative max-w-3xl mx-auto ${
                  imageStatus === "loading" ? "min-h-[14rem]" : ""
                }`}
              >
                {imageStatus === "loading" && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface-container dark:bg-m3-surface-high-dark/40 animate-pulse"
                  />
                )}
                <Image
                  ref={inlineImgRef}
                  key={`${scanImageUrl}-${retryKey}`}
                  src={imageSrcWithRetry}
                  alt={`Original book scan for ${bandishTitle}`}
                  width={1200}
                  height={800}
                  loading="eager"
                  unoptimized
                  onLoad={() => setImageStatus("loaded")}
                  onError={() => setImageStatus("error")}
                  style={{ filter: filterStyle }}
                  className={`w-full h-auto rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark bg-white transition-[transform,opacity] duration-300 group-hover:scale-[1.005] ${darkGlareClass} ${
                    imageStatus === "loading" ? "opacity-0" : "opacity-100"
                  }`}
                />
              </div>
            </button>
          )}
        </div>
      </div>
      )}

      {/* Portaled Fullscreen Lightbox (z-50 on document.body, flat borders, no transform on blur backdrop) */}
      {isExpanded &&
        mounted &&
        createPortal(
          <div className={isDarkMode ? "dark" : ""}>
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
              role="dialog"
              aria-modal="true"
              aria-labelledby={dialogTitleId}
              data-modal-closing={isClosing ? "true" : undefined}
              onClick={closeLightbox}
            >
              {/* Separate blur backdrop without transform */}
              <div
                className={`absolute inset-0 bg-gray-950/65 backdrop-blur-sm transition-opacity duration-200 ${
                  morphSettled && !isClosing ? "opacity-100" : "opacity-0"
                }`}
              />

              <div
                ref={dialogRef}
                data-lenis-prevent="true"
                style={modalTransformStyle}
                className="relative z-10 w-full max-w-6xl max-h-[92dvh] bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] overflow-hidden flex flex-col transition-[transform,opacity] duration-250 ease-[cubic-bezier(0.2,0,0,1)]"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header Toolbar */}
                <div className="px-4 sm:px-6 py-3.5 border-b border-m3-surface-high dark:border-m3-surface-high-dark flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="material-symbols-rounded text-amber-700 dark:text-amber-300 shrink-0"
                      aria-hidden="true"
                    >
                      document_scanner
                    </span>
                    <h2
                      id={dialogTitleId}
                      className="text-sm sm:text-base font-bold text-gray-900 dark:text-white truncate"
                    >
                      {bandishTitle}
                      {citationLabel ? ` — ${citationLabel}` : ""}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {/* Zoom segmented buttons */}
                    <SegmentedControl<`${ZoomLevel}`>
                      ariaLabel="Scan zoom level"
                      size="xs"
                      surface="container"
                      scrollable
                      buttonClassName="dir-touch-segment min-h-[34px] px-2.5"
                      value={`${zoom}`}
                      onChange={(next) => setZoom(Number(next) as ZoomLevel)}
                      options={[
                        { value: "100", label: "100%" },
                        { value: "150", label: "150%" },
                        { value: "200", label: "200%" },
                      ]}
                    />

                    {hasLyrics && (
                      <button
                        type="button"
                        aria-pressed={showLyricsPane}
                        onClick={() => setShowLyricsPane((v) => !v)}
                        className={`dir-touch-pill inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-xs font-bold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                          showLyricsPane
                            ? "bg-m3-primary/15 border-m3-primary text-m3-primary dark:text-m3-primary-dark"
                            : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200 hover:border-m3-primary"
                        }`}
                      >
                        <span className="material-symbols-rounded text-base" aria-hidden="true">
                          vertical_split
                        </span>
                        <span className="hidden sm:inline">Compare Lyrics</span>
                      </button>
                    )}

                    <button
                      type="button"
                      aria-pressed={highContrast}
                      onClick={() => setHighContrast((v) => !v)}
                      className={`dir-touch-pill px-3 min-h-[40px] rounded-xl text-xs font-bold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                        highContrast
                          ? "bg-m3-primary/15 border-m3-primary text-m3-primary dark:text-m3-primary-dark"
                          : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200"
                      }`}
                    >
                      Contrast
                    </button>
                    <button
                      type="button"
                      aria-pressed={invertScan}
                      onClick={() => setInvertScan((v) => !v)}
                      className={`dir-touch-pill px-3 min-h-[40px] rounded-xl text-xs font-bold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                        invertScan
                          ? "bg-m3-primary/15 border-m3-primary text-m3-primary dark:text-m3-primary-dark"
                          : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200"
                      }`}
                    >
                      Invert
                    </button>
                    <button
                      ref={closeButtonRef}
                      type="button"
                      onClick={closeLightbox}
                      className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-900 dark:text-white hover:bg-m3-surface-high dark:hover:bg-m3-surface-container-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                      aria-label="Close scan lightbox"
                    >
                      <span className="material-symbols-rounded text-lg" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </div>
                </div>

                {/* Body: Scan + Optional Side-by-Side Lyrics */}
                <div
                  className={`flex-1 min-h-0 overflow-hidden grid ${
                    showLyricsPane && hasLyrics
                      ? "grid-cols-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-1 lg:grid-cols-12"
                      : "grid-cols-1"
                  }`}
                >
                  <div
                    className={`${
                      showLyricsPane && hasLyrics ? "lg:col-span-8" : ""
                    } p-4 sm:p-6 overflow-auto overscroll-contain bg-m3-surface-container/40 dark:bg-m3-surface-dark m3-scrollbar`}
                  >
                    <div
                      style={{ width: `${zoom}%` }}
                      className="mx-auto transition-[width] duration-200 ease-[cubic-bezier(0.2,0,0,1)]"
                    >
                      <Image
                        src={imageSrcWithRetry}
                        alt={`Original book scan for ${bandishTitle}`}
                        width={1600}
                        height={1100}
                        unoptimized
                        style={{ filter: filterStyle }}
                        className={`w-full h-auto rounded-xl border border-m3-surface-high dark:border-m3-surface-high-dark bg-white ${darkGlareClass}`}
                      />
                    </div>
                  </div>

                  {showLyricsPane && hasLyrics && (
                    <aside className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-m3-surface-high dark:border-m3-surface-high-dark p-5 overflow-y-auto overscroll-contain bg-m3-surface dark:bg-m3-surface-container-dark m3-scrollbar space-y-6">
                      {lyrics?.devanagari && (
                        <div>
                          <h3 className="text-xs font-bold uppercase tracking-widest text-m3-primary dark:text-m3-primary-dark mb-2">
                            Devanagari
                          </h3>
                          <p className="text-gray-900 dark:text-white text-lg leading-[1.8] whitespace-pre-wrap font-medium">
                            {lyrics.devanagari}
                          </p>
                        </div>
                      )}
                      {lyrics?.english && (
                        <div>
                          <h3 className="text-xs font-bold uppercase tracking-widest text-m3-primary dark:text-m3-primary-dark mb-2">
                            Transliteration
                          </h3>
                          <p className="text-gray-900 dark:text-white text-base leading-[1.8] whitespace-pre-wrap font-medium">
                            {lyrics.english}
                          </p>
                        </div>
                      )}
                    </aside>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
