"use client";

import React from "react";
import Link from "next/link";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

interface StickySearchToolbarProps {
  /** Outer sticky container ref (for height measurement / keyboard scroll clearance) */
  headerRef?: React.RefObject<HTMLDivElement | null>;
  /** Inner interactive container ref (for click-outside dismissal of popovers) */
  contentRef?: React.RefObject<HTMLDivElement | null>;
  /** Enable progressive Glur backdrop */
  enableGlur: boolean;
  /** Disable live backdrop-filter during FLIP modal animations to avoid compositing jank */
  suspendGlur?: boolean;
  /** Whether the sticky backdrop should currently be visible (e.g. only once scrolled, or always) */
  showBackdrop?: boolean;
  /** Back navigation: either an `href` Link or an `onClick` handler */
  backHref?: string;
  onBackClick?: () => void;
  backLabel?: string;
  /** Search input props */
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (value: string) => void;
  onSearchKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  searchAriaLabel: string;
  mobilePlaceholder: string;
  desktopPlaceholder?: string;
  /** Show the `Ctrl K` shortcut hint on fine-pointer desktop screens when input is empty */
  showShortcutHint?: boolean;
  /** Controls rendered to the right of the search input on Row 1 */
  trailingActions?: React.ReactNode;
  /** Secondary rows (summary, filters, active chips) rendered below Row 1 inside the sticky bar */
  children?: React.ReactNode;
  /** Optional floating popover anchored inside `contentRef` (e.g. ArchiveFilterPanel or mobile filter sheet) */
  floatingOverlay?: React.ReactNode;
  className?: string;
}

/**
 * Standard adaptive sticky search toolbar with Progressive Glur backdrop.
 * - Un-sticks automatically in short mobile landscape viewports (`.dir-sticky-header`)
 * - Applies safe-area horizontal insets (`.dir-safe-x`)
 * - Uses 16px (`text-base`) input text on mobile to prevent iOS Safari auto-zoom
 * - Strictly flat M3 borders, zero `shadow-*`, and zero `transform` on Glur containers (AGENTS.md)
 */
export function StickySearchToolbar({
  headerRef,
  contentRef,
  enableGlur,
  suspendGlur = false,
  showBackdrop = true,
  backHref,
  onBackClick,
  backLabel = "Return to Welcome Overview",
  searchInputRef,
  query,
  onQueryChange,
  onSearchKeyDown,
  searchAriaLabel,
  mobilePlaceholder,
  desktopPlaceholder,
  showShortcutHint = true,
  trailingActions,
  children,
  floatingOverlay,
  className = "mb-4 md:mb-6",
}: StickySearchToolbarProps) {
  const hasQuery = query.trim().length > 0;
  const resolvedDesktopPlaceholder = desktopPlaceholder || mobilePlaceholder;

  const backButtonClasses = `group flex items-center justify-center w-11 h-11 sm:w-[3rem] sm:h-[3rem] md:w-[3.25rem] md:h-[3.25rem] p-0 bg-white dark:bg-m3-surface-container-dark [@media(hover:hover)]:hover:bg-m3-surface-high dark:[@media(hover:hover)]:hover:bg-m3-surface-high-dark text-gray-700 dark:text-gray-300 rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] [@media(hover:hover)]:hover:scale-[1.04] active:scale-95 border border-m3-surface-high dark:border-m3-surface-high-dark shrink-0 cursor-pointer ${FOCUS_RING}`;

  return (
    <div ref={headerRef} className={`dir-sticky-header sticky top-0 z-40 ${className}`}>
      {/* Progressive Glur Backdrop (No transform on container per AGENTS.md Rule 4) */}
      {enableGlur && !suspendGlur && (
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 h-[calc(100%+2rem)] md:h-[calc(100%+2.5rem)] pointer-events-none z-0 transition-opacity duration-200 ease-out motion-reduce:transition-none ${
            showBackdrop ? "opacity-100" : "opacity-0"
          }`}
        >
          <div
            className="absolute inset-0 bg-m3-surface-container/90 dark:bg-m3-surface-dark/92"
            style={{
              maskImage: "linear-gradient(to bottom, black 72%, rgba(0,0,0,0.68) 86%, transparent 100%)",
              WebkitMaskImage: "linear-gradient(to bottom, black 72%, rgba(0,0,0,0.68) 86%, transparent 100%)",
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              backdropFilter: "blur(3px)",
              WebkitBackdropFilter: "blur(3px)",
              maskImage: "linear-gradient(to bottom, black 76%, transparent 100%)",
              WebkitMaskImage: "linear-gradient(to bottom, black 76%, transparent 100%)",
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              backdropFilter: "blur(10px)",
              WebkitBackdropFilter: "blur(10px)",
              maskImage: "linear-gradient(to bottom, black 58%, transparent 88%)",
              WebkitMaskImage: "linear-gradient(to bottom, black 58%, transparent 88%)",
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              backdropFilter: "blur(16px)",
              WebkitBackdropFilter: "blur(16px)",
              maskImage: "linear-gradient(to bottom, black 34%, transparent 72%)",
              WebkitMaskImage: "linear-gradient(to bottom, black 34%, transparent 72%)",
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              backdropFilter: "blur(24px)",
              WebkitBackdropFilter: "blur(24px)",
              maskImage: "linear-gradient(to bottom, black 0%, transparent 52%)",
              WebkitMaskImage: "linear-gradient(to bottom, black 0%, transparent 52%)",
            }}
          />
        </div>
      )}

      {/* Fast Fallback Gradient During FLIP Modal Animation */}
      {enableGlur && suspendGlur && (
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 h-[calc(100%+2rem)] md:h-[calc(100%+2.5rem)] pointer-events-none z-0 ${
            showBackdrop ? "opacity-100" : "opacity-0"
          }`}
        >
          <div
            className="absolute inset-0 bg-m3-surface-container dark:bg-m3-surface-dark"
            style={{
              maskImage: "linear-gradient(to bottom, black 50%, transparent 100%)",
              WebkitMaskImage: "linear-gradient(to bottom, black 50%, transparent 100%)",
            }}
          />
        </div>
      )}

      {/* Solid Surface When Glur Is Disabled */}
      {!enableGlur && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 pointer-events-none z-0 bg-m3-surface-container dark:bg-m3-surface-dark border-b border-m3-surface-high/30 dark:border-m3-surface-high-dark/40 transition-opacity duration-200 ease-out motion-reduce:transition-none ${
            showBackdrop ? "opacity-100" : "opacity-0"
          }`}
        />
      )}

      <div ref={contentRef} className="relative z-10 pt-2.5 pb-2 md:pt-4 md:pb-3 max-w-7xl mx-auto dir-safe-x">
        <div className="flex flex-col gap-2 md:gap-3">
          {/* Row 1: Back Button + Spacious Pill Search Input + Trailing Controls */}
          <div className="flex flex-row items-center gap-2 md:gap-3 px-0.5 md:px-2">
            {backHref ? (
              <Link href={backHref} aria-label={backLabel} title={backLabel} className={backButtonClasses}>
                <span
                  className="material-symbols-rounded text-[1.25rem] sm:text-[1.3rem] transition-transform [@media(hover:hover)]:group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none"
                  aria-hidden="true"
                >
                  arrow_back
                </span>
              </Link>
            ) : onBackClick ? (
              <button
                type="button"
                onClick={onBackClick}
                aria-label={backLabel}
                title={backLabel}
                className={backButtonClasses}
              >
                <span
                  className="material-symbols-rounded text-[1.25rem] sm:text-[1.3rem] transition-transform [@media(hover:hover)]:group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none"
                  aria-hidden="true"
                >
                  arrow_back
                </span>
              </button>
            ) : null}

            <div className="relative flex-1 min-w-0 group transition-all duration-300">
              <div className="absolute inset-y-0 left-0 flex items-center pl-3.5 sm:pl-4 md:pl-5 pointer-events-none z-10">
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
                aria-label={searchAriaLabel}
                placeholder={mobilePlaceholder}
                title={resolvedDesktopPlaceholder}
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                onKeyDown={onSearchKeyDown}
                className={`w-full bg-white dark:bg-m3-surface-container-dark text-gray-900 dark:text-white text-base md:text-lg pl-11 sm:pl-[3rem] md:pl-[3.75rem] ${
                  hasQuery ? "pr-12" : showShortcutHint ? "pr-4 md:pr-24" : "pr-4"
                } py-2.5 sm:py-3 md:py-3.5 min-h-[44px] rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark focus:border-m3-primary dark:focus:border-m3-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark transition-all duration-300 placeholder-gray-500 dark:placeholder-gray-400 [&::-webkit-search-cancel-button]:hidden`}
              />

              {hasQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    onQueryChange("");
                    searchInputRef?.current?.focus();
                  }}
                  aria-label="Clear search query"
                  className="absolute inset-y-0 right-1 my-auto w-11 h-11 flex items-center justify-center rounded-full text-gray-600 dark:text-gray-300 [@media(hover:hover)]:hover:bg-m3-surface-container dark:[@media(hover:hover)]:hover:bg-m3-surface-high-dark transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                >
                  <span className="material-symbols-rounded text-xl" aria-hidden="true">
                    close
                  </span>
                </button>
              ) : (
                showShortcutHint && (
                  <kbd
                    aria-hidden="true"
                    className="dir-kbd-hint hidden md:inline-flex items-center gap-0.5 pointer-events-none absolute inset-y-0 right-4 my-auto h-6 px-2 rounded-full text-[11px] font-bold text-gray-500 dark:text-gray-400 bg-m3-surface-container dark:bg-m3-surface-high-dark/70 border border-m3-surface-high dark:border-m3-surface-high-dark"
                  >
                    Ctrl K
                  </kbd>
                )
              )}
            </div>

            {trailingActions}
          </div>

          {children}
        </div>

        {floatingOverlay}
      </div>
    </div>
  );
}
