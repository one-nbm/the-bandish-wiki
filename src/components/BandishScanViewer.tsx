"use client";

import React, { useState, useEffect } from "react";

interface BandishScanViewerProps {
  scanImageUrl: string;
  bookTitle?: string | null;
  sourcePage?: string | null;
  bandishTitle: string;
  compact?: boolean;
}

export function BandishScanViewer({
  scanImageUrl,
  bookTitle,
  sourcePage,
  bandishTitle,
  compact = false,
}: BandishScanViewerProps) {
  const [isOpen, setIsOpen] = useState(!compact);
  const [isExpanded, setIsExpanded] = useState(false);
  const [invertScan, setInvertScan] = useState(false);
  const [highContrast, setHighContrast] = useState(false);

  useEffect(() => {
    if (!isExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isExpanded]);

  const filterStyle =
    `${invertScan ? "invert(1) hue-rotate(180deg) " : ""}${
      highContrast ? "contrast(1.45) brightness(1.05)" : ""
    }`.trim() || undefined;

  const citationLabel = [bookTitle, sourcePage ? `Page ${sourcePage}` : null]
    .filter(Boolean)
    .join(" · ");

  if (compact) {
    return (
      <div className="rounded-[1.75rem] border border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface-container/50 dark:bg-m3-surface-dark/60 overflow-hidden">
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-m3-surface-high/40 dark:hover:bg-m3-surface-high-dark/40 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-rounded text-lg text-amber-700 dark:text-amber-300">
              document_scanner
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-gray-800 dark:text-gray-200">
              Original Book Scan
            </span>
            {citationLabel && (
              <span className="text-xs text-gray-500 dark:text-gray-400 truncate">
                ({citationLabel})
              </span>
            )}
          </div>
          <span className="material-symbols-rounded text-lg text-gray-500 dark:text-gray-400 shrink-0">
            {isOpen ? "expand_less" : "expand_more"}
          </span>
        </button>

        {isOpen && (
          <div className="p-4 pt-2 border-t border-m3-surface-high dark:border-m3-surface-high-dark space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Compare lyrics directly against the scanned source page.
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setInvertScan((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                    invertScan
                      ? "bg-m3-primary/15 border-m3-primary text-m3-primary dark:text-m3-primary-dark"
                      : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300"
                  }`}
                >
                  Invert
                </button>
                <a
                  href={scanImageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200 hover:border-m3-primary"
                >
                  <span>Full PNG</span>
                  <span className="material-symbols-rounded text-xs">open_in_new</span>
                </a>
              </div>
            </div>
            <img
              src={scanImageUrl}
              alt={`Original book scan for ${bandishTitle}`}
              loading="lazy"
              style={{ filter: filterStyle }}
              className="w-full h-auto rounded-xl border border-m3-surface-high dark:border-m3-surface-high-dark bg-white"
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] overflow-hidden">
        {/* Top Controls Bar */}
        <div className="px-5 py-4 border-b border-m3-surface-high dark:border-m3-surface-high-dark flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="material-symbols-rounded text-xl text-amber-700 dark:text-amber-300">
              document_scanner
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-gray-900 dark:text-white truncate">
                {citationLabel || "Scanned Source Excerpt"}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                300 DPI source crop — verify any Devanagari syllable directly against the printed page.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setHighContrast((v) => !v)}
              title="Toggle High Contrast"
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                highContrast
                  ? "bg-m3-primary/15 border-m3-primary text-m3-primary dark:text-m3-primary-dark"
                  : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300 hover:border-m3-primary"
              }`}
            >
              <span className="material-symbols-rounded text-sm">contrast</span>
              <span className="hidden sm:inline">Contrast</span>
            </button>
            <button
              type="button"
              onClick={() => setInvertScan((v) => !v)}
              title="Invert Scan for Dark Mode Reading"
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                invertScan
                  ? "bg-m3-primary/15 border-m3-primary text-m3-primary dark:text-m3-primary-dark"
                  : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300 hover:border-m3-primary"
              }`}
            >
              <span className="material-symbols-rounded text-sm">invert_colors</span>
              <span className="hidden sm:inline">Invert</span>
            </button>
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-m3-primary/10 hover:bg-m3-primary/20 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/25 transition-colors"
            >
              <span className="material-symbols-rounded text-sm">zoom_in</span>
              <span>Expand</span>
            </button>
            <a
              href={scanImageUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open original PNG in a new tab"
              className="p-1.5 rounded-xl border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300 hover:border-m3-primary transition-colors"
            >
              <span className="material-symbols-rounded text-base block">open_in_new</span>
            </a>
          </div>
        </div>

        {/* Scan Image Display */}
        <div className="p-4 sm:p-6 bg-m3-surface-container/50 dark:bg-m3-surface-dark/70">
          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            className="w-full block cursor-zoom-in focus:outline-none group"
            aria-label="Expand original book scan"
          >
            <img
              src={scanImageUrl}
              alt={`Original book scan for ${bandishTitle}`}
              loading="lazy"
              style={{ filter: filterStyle }}
              className="w-full max-w-3xl mx-auto h-auto rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark bg-white transition-transform duration-300 group-hover:scale-[1.005]"
            />
          </button>
        </div>
      </div>

      {/* Fullscreen Flat Border Lightbox Modal (z-50, zero shadows, no transform on blur backdrop) */}
      {isExpanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={`Expanded book scan for ${bandishTitle}`}
          onClick={() => setIsExpanded(false)}
        >
          <div className="absolute inset-0 bg-gray-950/60 backdrop-blur-sm" />
          <div
            className="relative z-10 w-full max-w-6xl max-h-[90vh] bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-m3-surface-high dark:border-m3-surface-high-dark flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-rounded text-amber-700 dark:text-amber-300">
                  document_scanner
                </span>
                <span className="text-sm font-bold text-gray-900 dark:text-white truncate">
                  {bandishTitle}
                  {citationLabel ? ` — ${citationLabel}` : ""}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setHighContrast((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    highContrast
                      ? "bg-m3-primary/15 border-m3-primary text-m3-primary dark:text-m3-primary-dark"
                      : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200"
                  }`}
                >
                  Contrast
                </button>
                <button
                  type="button"
                  onClick={() => setInvertScan((v) => !v)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    invertScan
                      ? "bg-m3-primary/15 border-m3-primary text-m3-primary dark:text-m3-primary-dark"
                      : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200"
                  }`}
                >
                  Invert
                </button>
                <button
                  type="button"
                  onClick={() => setIsExpanded(false)}
                  className="p-2 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-900 dark:text-white hover:opacity-80"
                  aria-label="Close scan lightbox"
                >
                  <span className="material-symbols-rounded text-lg block">close</span>
                </button>
              </div>
            </div>
            <div className="p-4 sm:p-6 overflow-auto bg-m3-surface-container/40 dark:bg-m3-surface-dark">
              <img
                src={scanImageUrl}
                alt={`Original book scan for ${bandishTitle}`}
                style={{ filter: filterStyle }}
                className="w-full h-auto rounded-xl border border-m3-surface-high dark:border-m3-surface-high-dark bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
