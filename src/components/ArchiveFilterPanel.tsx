"use client";

import React, { memo, useMemo, useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  CANONICAL_LAY_PRESETS,
  normalizeLayItem,
  parseTaalList,
  taalMatchesFilter,
} from "@/utils/traditionFormatters";
import { acquireScrollLock } from "@/utils/scrollLock";
import { getSummaryComposer } from "@/utils/composerVisibility";
import { BandishSymbol } from "@/components/WikiIcon";

export type FilterEntry = { key: string; value: string };

type FacetKey = "raag" | "taal" | "lay" | "composer" | "book" | "tradition";

interface FacetTab {
  key: FacetKey;
  label: string;
  placeholder: string;
  icon: string;
}

const FACET_TABS: readonly FacetTab[] = [
  { key: "raag", label: "Raag", placeholder: "Find a raag...", icon: "tanpura" },
  { key: "taal", label: "Taal", placeholder: "Find a taal...", icon: "tabla" },
  { key: "lay", label: "Lay", placeholder: "Find a lay...", icon: "speed" },
  { key: "composer", label: "Composer", placeholder: "Find a composer...", icon: "person" },
  { key: "book", label: "Book", placeholder: "Find a book...", icon: "menu_book" },
  { key: "tradition", label: "Gharana", placeholder: "Find a gharana...", icon: "account_balance" },
];

const INITIAL_CHIP_LIMIT = 18;
const PLACEHOLDER_VALUES = new Set(["unknown", "n/a", "none", ""]);

export interface CompiledFilterGroup {
  key: string;
  values: FilterEntry[];
  normalizedValues: string[];
}

/**
 * Compile active filters once per filter change (O(k)), eliminating per-row allocations.
 */
export function compileFilterGroups(filters: FilterEntry[]): CompiledFilterGroup[] {
  if (filters.length === 0) return [];
  const byKey = new Map<string, FilterEntry[]>();
  for (const f of filters) {
    const list = byKey.get(f.key);
    if (list) list.push(f);
    else byKey.set(f.key, [f]);
  }
  const groups: CompiledFilterGroup[] = [];
  for (const [key, values] of byKey.entries()) {
    const normalizedValues = values.map((f) =>
      key === "book"
        ? f.value.split(",")[0].trim().toLowerCase()
        : key === "lay"
          ? normalizeLayItem(f.value).toLowerCase()
          : f.value.trim().toLowerCase()
    );
    groups.push({ key, values, normalizedValues });
  }
  return groups;
}

function matchesGroup(bandish: any, group: CompiledFilterGroup): boolean {
  const { key, values, normalizedValues } = group;
  if (key === "raag") {
    for (let i = 0; i < values.length; i++) {
      if (bandish.raag === values[i].value) return true;
    }
    return false;
  }
  if (key === "taal") {
    for (let i = 0; i < values.length; i++) {
      if (taalMatchesFilter(bandish.taal, values[i].value)) return true;
    }
    return false;
  }
  if (key === "lay") {
    if (!bandish.lay) return false;
    const lays = Array.isArray(bandish.lay) ? bandish.lay : String(bandish.lay).split(",");
    for (let i = 0; i < lays.length; i++) {
      const l = lays[i];
      if (!l) continue;
      const norm = normalizeLayItem(l).toLowerCase();
      if (normalizedValues.includes(norm)) return true;
    }
    return false;
  }
  if (key === "composer") {
    for (let i = 0; i < values.length; i++) {
      if (bandish.composer === values[i].value) return true;
    }
    return false;
  }
  if (key === "book") {
    if (!bandish.book) return false;
    const bLower = String(bandish.book).trim().toLowerCase();
    for (let i = 0; i < normalizedValues.length; i++) {
      if (bLower.startsWith(normalizedValues[i])) return true;
    }
    return false;
  }
  if (key === "tradition") {
    if (!bandish.tradition) return false;
    const parts = String(bandish.tradition).split(",");
    for (let i = 0; i < parts.length; i++) {
      if (normalizedValues.includes(parts[i].trim().toLowerCase())) return true;
    }
    return false;
  }
  if (key === "audio") {
    return Array.isArray(bandish.youtube_renditions) && bandish.youtube_renditions.length > 0;
  }
  return true;
}

/**
 * Zero-allocation check against pre-compiled filter groups (OR within key, AND across keys).
 */
export function matchesCompiledFilters(
  bandish: any,
  groups: CompiledFilterGroup[],
  excludeKey?: string
): boolean {
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    if (excludeKey && group.key === excludeKey) continue;
    if (!matchesGroup(bandish, group)) return false;
  }
  return true;
}

interface IndexedRow {
  bandish: any;
  raag: string[];
  taal: string[];
  lay: string[];
  composer: string[];
  book: string[];
  tradition: string[];
}

function buildIndexedRows(rows: any[]): IndexedRow[] {
  const out = new Array<IndexedRow>(rows.length);
  for (let i = 0; i < rows.length; i++) {
    const b = rows[i];

    const raagStr = typeof b.raag === "string" ? b.raag.trim() : "";
    const raag = raagStr && !PLACEHOLDER_VALUES.has(raagStr.toLowerCase()) ? [raagStr] : [];

    const taal = parseTaalList(b.taal).filter((t) => !PLACEHOLDER_VALUES.has(t.toLowerCase()));

    const lay: string[] = [];
    if (b.lay) {
      const rawLay = Array.isArray(b.lay) ? b.lay : String(b.lay).split(",");
      for (let j = 0; j < rawLay.length; j++) {
        if (typeof rawLay[j] !== "string") continue;
        const clean = normalizeLayItem(rawLay[j]);
        if (clean && !PLACEHOLDER_VALUES.has(clean.toLowerCase()) && !lay.includes(clean)) {
          lay.push(clean);
        }
      }
    }

    const visibleComp = getSummaryComposer(b.composer);
    const composer = visibleComp ? [visibleComp] : [];

    const bookRaw = typeof b.book === "string" ? b.book.trim() : "";
    const bookBase = bookRaw ? bookRaw.split(",")[0].trim() : "";
    const book = bookBase && !PLACEHOLDER_VALUES.has(bookBase.toLowerCase()) ? [bookBase] : [];

    const tradition: string[] = [];
    if (b.tradition) {
      const parts = String(b.tradition).split(",");
      for (let j = 0; j < parts.length; j++) {
        const clean = parts[j].trim();
        if (clean && !PLACEHOLDER_VALUES.has(clean.toLowerCase()) && !tradition.includes(clean)) {
          tradition.push(clean);
        }
      }
    }

    out[i] = { bandish: b, raag, taal, lay, composer, book, tradition };
  }
  return out;
}

const LAY_ORDER = new Map<string, number>(
  CANONICAL_LAY_PRESETS.map((preset, idx) => [preset.toLowerCase(), idx])
);

interface ArchiveFilterPanelProps {
  isOpen: boolean;
  onClose: () => void;
  visibleBaseData: any[];
  activeFilters: FilterEntry[];
  compiledFilters: CompiledFilterGroup[];
  onToggleFilter: (key: string, value: string) => void;
  onClearAll?: () => void;
  resultCount?: number;
}

function ArchiveFilterPanelImpl({
  isOpen,
  onClose,
  visibleBaseData,
  activeFilters,
  compiledFilters,
  onToggleFilter,
  onClearAll,
  resultCount,
}: ArchiveFilterPanelProps) {
  const [activeTab, setActiveTab] = useState<FacetKey>("raag");
  const [facetQuery, setFacetQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [hasOpenedOnce, setHasOpenedOnce] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const facetInputRef = useRef<HTMLInputElement>(null);

  if (isOpen && !hasOpenedOnce) {
    setHasOpenedOnce(true);
  }

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobileViewport(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!isOpen || !isMobileViewport) return;
    return acquireScrollLock();
  }, [isOpen, isMobileViewport]);

  useEffect(() => {
    setFacetQuery("");
    setShowAll(false);
  }, [activeTab, isOpen]);

  // Pre-extract facet tokens once per dataset change and retain across open/close toggles
  const indexedRows = useMemo(
    () => (hasOpenedOnce ? buildIndexedRows(visibleBaseData) : []),
    [hasOpenedOnce, visibleBaseData]
  );

  const activeByKey = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (let i = 0; i < activeFilters.length; i++) {
      const f = activeFilters[i];
      let set = map.get(f.key);
      if (!set) {
        set = new Set<string>();
        map.set(f.key, set);
      }
      set.add(f.value);
    }
    return map;
  }, [activeFilters]);

  const hasAudioFilter = activeByKey.get("audio")?.has("yes") ?? false;

  // Cross-filtered counts for the active tab only (zero per-row allocations)
  const options = useMemo(() => {
    if (!isOpen) return [];
    const counts = new Map<string, number>();

    for (let i = 0; i < indexedRows.length; i++) {
      const row = indexedRows[i];
      if (compiledFilters.length > 0 && !matchesCompiledFilters(row.bandish, compiledFilters, activeTab)) {
        continue;
      }
      const values = row[activeTab];
      for (let j = 0; j < values.length; j++) {
        const v = values[j];
        counts.set(v, (counts.get(v) || 0) + 1);
      }
    }

    const selectedSet = activeByKey.get(activeTab);
    if (selectedSet) {
      for (const v of selectedSet) {
        if (!counts.has(v)) counts.set(v, 0);
      }
    }

    const entries = Array.from(counts.entries()).map(([value, count]) => ({
      value,
      count,
      isSelected: selectedSet?.has(value) ?? false,
    }));

    if (activeTab === "lay") {
      entries.sort((a, b) => {
        const ai = LAY_ORDER.get(a.value.toLowerCase()) ?? 99;
        const bi = LAY_ORDER.get(b.value.toLowerCase()) ?? 99;
        if (ai !== bi) return ai - bi;
        return a.value.localeCompare(b.value);
      });
    } else {
      entries.sort((a, b) => {
        if (a.isSelected !== b.isSelected) return a.isSelected ? -1 : 1;
        if (b.count !== a.count) return b.count - a.count;
        return a.value.localeCompare(b.value);
      });
    }

    return entries;
  }, [isOpen, indexedRows, compiledFilters, activeTab, activeByKey]);

  const filteredOptions = useMemo(() => {
    const q = facetQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.value.toLowerCase().includes(q));
  }, [options, facetQuery]);

  if (!isOpen) return null;

  const currentTabMeta = FACET_TABS.find((t) => t.key === activeTab) || FACET_TABS[0];
  const isSearching = facetQuery.trim().length > 0;
  const displayedOptions =
    showAll || isSearching ? filteredOptions : filteredOptions.slice(0, INITIAL_CHIP_LIMIT);
  const hiddenCount = filteredOptions.length - displayedOptions.length;
  const showInlineSearch = options.length > INITIAL_CHIP_LIMIT || isSearching;

  const chipContent = (
    <>
      {displayedOptions.length === 0 ? (
        <p className="text-xs text-gray-500 dark:text-gray-400 py-3">
          No matching {currentTabMeta.label.toLowerCase()} options.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {displayedOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={opt.isSelected}
              onClick={() => onToggleFilter(activeTab, opt.value)}
              className={`touch-hit-expand inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-full text-xs font-bold transition-colors duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                opt.isSelected
                  ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900"
                  : "bg-m3-surface-container/85 [@media(hover:hover)]:hover:bg-m3-surface-high dark:bg-m3-surface-high-dark/55 dark:[@media(hover:hover)]:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200"
              }`}
            >
              <span>{opt.value}</span>
              <span
                className={`tabular-nums text-[11px] font-semibold ${
                  opt.isSelected ? "opacity-80" : "opacity-55"
                }`}
              >
                {opt.count}
              </span>
            </button>
          ))}

          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="touch-hit-expand inline-flex items-center min-h-[34px] px-2.5 text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:underline underline-offset-4 cursor-pointer rounded-full"
            >
              +{hiddenCount} more
            </button>
          )}
        </div>
      )}
    </>
  );

  const tabsRow = (
    <div
      role="tablist"
      aria-label="Filter categories"
      className="flex items-center gap-1 overflow-x-auto no-scrollbar touch-pan-x max-w-full"
    >
      {FACET_TABS.map((tab) => {
        const isSelected = activeTab === tab.key;
        const activeCount = activeByKey.get(tab.key)?.size ?? 0;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => setActiveTab(tab.key)}
            className={`touch-hit-expand inline-flex items-center gap-1.5 min-h-[34px] px-2.5 sm:px-3 rounded-full text-xs font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
              isSelected
                ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900"
                : "text-gray-600 dark:text-gray-300 [@media(hover:hover)]:hover:text-gray-900 dark:[@media(hover:hover)]:hover:text-white [@media(hover:hover)]:hover:bg-m3-surface-container/70 dark:[@media(hover:hover)]:hover:bg-m3-surface-high-dark/50"
            }`}
          >
            <BandishSymbol icon={tab.icon} className="text-[15px] leading-none shrink-0" />
            <span>{tab.label}</span>
            {activeCount > 0 && (
              <span
                className={`inline-flex items-center justify-center min-w-[1.05rem] h-[1.05rem] px-1 rounded-full text-[10px] font-extrabold tabular-nums ${
                  isSelected
                    ? "bg-white/25 dark:bg-black/20 text-white dark:text-gray-900"
                    : "bg-m3-primary/15 dark:bg-m3-primary-dark/20 text-m3-primary dark:text-m3-primary-dark"
                }`}
              >
                {activeCount}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  const recordingsSwitch = (
    <button
      type="button"
      role="switch"
      aria-checked={hasAudioFilter}
      onClick={() => onToggleFilter("audio", "yes")}
      className={`touch-hit-expand inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full text-xs font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
        hasAudioFilter
          ? "bg-m3-secondary dark:bg-m3-secondary-dark text-white dark:text-gray-950"
          : "bg-m3-surface-container/80 [@media(hover:hover)]:hover:bg-m3-surface-high dark:bg-m3-surface-high-dark/55 dark:[@media(hover:hover)]:hover:bg-m3-surface-high-dark text-gray-700 dark:text-gray-200"
      }`}
      title="Only show bandishes with reference recordings"
    >
      <span className="material-symbols-rounded text-[15px] leading-none" aria-hidden="true">
        play_circle
      </span>
      <span>With recordings</span>
    </button>
  );

  const inlineSearchBox = showInlineSearch ? (
    <div className="relative w-full md:max-w-xs">
      <span
        aria-hidden="true"
        className="material-symbols-rounded text-base text-gray-500 dark:text-gray-400 absolute left-3.5 md:left-3 top-1/2 -translate-y-1/2 pointer-events-none"
      >
        search
      </span>
      <input
        ref={facetInputRef}
        type="text"
        enterKeyHint="search"
        value={facetQuery}
        onChange={(e) => setFacetQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            if (facetQuery) setFacetQuery("");
            else onClose();
          }
        }}
        placeholder={currentTabMeta.placeholder}
        aria-label={currentTabMeta.placeholder}
        className="w-full min-h-[42px] md:min-h-0 md:h-8 pl-10 md:pl-9 pr-11 md:pr-8 rounded-full bg-m3-surface-container/80 dark:bg-m3-surface-dark/80 border border-m3-surface-high/60 dark:border-m3-surface-high-dark text-base md:text-xs font-medium text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-m3-primary/50 dark:focus:ring-m3-primary-dark/50 transition-colors"
      />
      {facetQuery && (
        <button
          type="button"
          onClick={() => {
            setFacetQuery("");
            facetInputRef.current?.focus();
          }}
          aria-label="Clear filter search"
          className="absolute right-0 md:right-1.5 top-1/2 -translate-y-1/2 w-11 h-11 md:w-6 md:h-6 flex items-center justify-center rounded-full text-gray-500 hover:text-gray-800 dark:hover:text-white cursor-pointer"
        >
          <span className="material-symbols-rounded text-base md:text-sm" aria-hidden="true">
            close
          </span>
        </button>
      )}
    </div>
  ) : null;

  // Mobile (< md): Native-feeling portaled Bottom Sheet with sticky header & thumb-reachable footer CTA
  if (isMobileViewport && typeof document !== "undefined") {
    return createPortal(
      <div
        id="archive-filter-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Filter bandishes"
        data-lenis-prevent="true"
        className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50 backdrop-blur-[2px]"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="w-full max-h-[84dvh] rounded-t-[2rem] bg-white dark:bg-m3-surface-container-dark border-t border-x border-m3-surface-high dark:border-m3-surface-high-dark flex flex-col overflow-hidden">
          {/* Drag Handle + Header */}
          <div className="shrink-0 pt-2.5 px-4 pb-3 border-b border-m3-surface-high/70 dark:border-m3-surface-high-dark space-y-3">
            <div className="w-10 h-1 rounded-full bg-m3-surface-high dark:bg-m3-surface-high-dark mx-auto" aria-hidden="true" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-gray-900 dark:text-white">Filters</h2>
                {activeFilters.length > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full bg-m3-primary/15 dark:bg-m3-primary-dark/20 text-m3-primary dark:text-m3-primary-dark text-xs font-extrabold tabular-nums">
                    {activeFilters.length}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {activeFilters.length > 0 && onClearAll && (
                  <button
                    type="button"
                    onClick={onClearAll}
                    className="inline-flex items-center min-h-[40px] px-3 rounded-full text-xs font-bold text-m3-primary dark:text-m3-primary-dark active:scale-95 cursor-pointer"
                  >
                    Clear all
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close filters"
                  className="inline-flex items-center justify-center w-11 h-11 -mr-1.5 rounded-full text-gray-600 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark active:scale-95 cursor-pointer"
                >
                  <span className="material-symbols-rounded text-xl" aria-hidden="true">close</span>
                </button>
              </div>
            </div>

            {tabsRow}
            <div className="flex items-center gap-2">
              {recordingsSwitch}
            </div>
            {inlineSearchBox}
          </div>

          {/* Scrollable Chips Body (No clipped edge, clean internal breathing room) */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 no-scrollbar">
            {chipContent}
          </div>

          {/* Sticky Bottom CTA */}
          <div className="shrink-0 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-m3-surface-high/70 dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-container-dark">
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[48px] rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 font-bold text-sm active:scale-[0.98] transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
            >
              {typeof resultCount === "number"
                ? `Show ${resultCount.toLocaleString()} bandish${resultCount === 1 ? "" : "es"}`
                : "Apply Filters"}
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // Desktop (md+): Anchored flat popover directly beneath the sticky search bar
  return (
    <div
      id="archive-filter-panel"
      role="region"
      aria-label="Filter bandishes"
      data-lenis-prevent="true"
      className="absolute left-6 right-6 sm:left-9 sm:right-9 md:left-16 md:right-16 lg:left-12 lg:right-12 xl:left-8 xl:right-8 top-full mt-1.5 z-40 rounded-[1.5rem] bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark p-4 sm:p-5 space-y-3 max-h-[min(72dvh,32rem)] overflow-y-auto overscroll-contain m3-scrollbar"
    >
      {/* Single Quiet Header Row: Category Tabs + With Recordings Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {tabsRow}
        {recordingsSwitch}
      </div>

      {inlineSearchBox}

      <div data-lenis-prevent="true" className="max-h-[42dvh] overflow-y-auto overscroll-contain pr-1 m3-scrollbar">
        {chipContent}
      </div>
    </div>
  );
}

export const ArchiveFilterPanel = memo(ArchiveFilterPanelImpl);
