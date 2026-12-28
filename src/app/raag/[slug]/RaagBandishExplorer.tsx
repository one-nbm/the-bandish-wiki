"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { parseTaalList, taalMatchesFilter } from "@/utils/traditionFormatters";
import { getSummaryComposer } from "@/utils/composerVisibility";
import { useLenis } from "lenis/react";

export interface RaagAngVariant {
  name: string;
  thaat?: string;
  aaroh?: string;
  avaroh?: string;
  vadi?: string;
  samvadi?: string;
  notes?: string;
}

export interface ExplorerBandishItem {
  id: string;
  title: string;
  taal?: string | null;
  lay?: string[] | string | null;
  composer?: string | null;
  raag_ang?: string | null;
  is_published?: boolean | null;
  renditionCount: number;
}

interface RaagBandishExplorerProps {
  raagName: string;
  raagThaat?: string | null;
  raagVadi?: string | null;
  raagSamvadi?: string | null;
  angVariants: RaagAngVariant[];
  bandishes: ExplorerBandishItem[];
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

const BUTTON_MOTION =
  "transition-[transform,background-color,border-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none";

const EASE_OUT_EXPO = (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));

function normalizeText(val?: string | null): string {
  return (val || "").trim().toLowerCase();
}

function formatLay(lay?: string[] | string | null): string | null {
  if (!lay) return null;
  if (Array.isArray(lay)) {
    const clean = lay.map((l) => l.trim()).filter(Boolean);
    return clean.length > 0 ? clean.join(" / ") : null;
  }
  const s = lay.trim();
  return s || null;
}

function matchesAng(bandishAng: string | null | undefined, variantName: string): boolean {
  const b = normalizeText(bandishAng);
  const v = normalizeText(variantName);
  if (!b || !v) return false;
  return b === v || b.includes(v) || v.includes(b);
}

export default function RaagBandishExplorer({
  raagName,
  raagThaat,
  raagVadi,
  raagSamvadi,
  angVariants,
  bandishes,
}: RaagBandishExplorerProps) {
  const [selectedAng, setSelectedAng] = useState<string>("All");
  const [selectedTaal, setSelectedTaal] = useState<string>("All");
  const [withAudioOnly, setWithAudioOnly] = useState<boolean>(false);
  const [query, setQuery] = useState<string>("");
  const bandishesSectionRef = useRef<HTMLElement | null>(null);
  const lenis = useLenis();

  // Distinct Angs present in bandishes + documented angVariants
  const angFilterOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of bandishes) {
      const a = b.raag_ang?.trim();
      if (a) counts.set(a, (counts.get(a) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [bandishes]);

  const taalOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of bandishes) {
      for (const t of parseTaalList(b.taal)) {
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [bandishes]);

  const audioCount = useMemo(
    () => bandishes.filter((b) => b.renditionCount > 0).length,
    [bandishes]
  );

  const filteredBandishes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bandishes.filter((b) => {
      if (selectedAng !== "All" && !matchesAng(b.raag_ang, selectedAng)) {
        return false;
      }
      if (selectedTaal !== "All" && !taalMatchesFilter(b.taal, selectedTaal)) {
        return false;
      }
      if (withAudioOnly && b.renditionCount === 0) {
        return false;
      }
      if (q) {
        const layText = formatLay(b.lay) || "";
        const hay = `${b.title} ${b.taal || ""} ${b.composer || ""} ${b.raag_ang || ""} ${layText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bandishes, query, selectedAng, selectedTaal, withAudioOnly]);

  const showFilterBar =
    bandishes.length > 6 || angFilterOptions.length > 0 || (audioCount > 0 && bandishes.length > 3);

  const hasActiveFilters =
    selectedAng !== "All" ||
    selectedTaal !== "All" ||
    withAudioOnly ||
    Boolean(query.trim());

  const resetFilters = () => {
    setSelectedAng("All");
    setSelectedTaal("All");
    setWithAudioOnly(false);
    setQuery("");
  };

  const handleSelectAngFromCard = (angName: string) => {
    const next = normalizeText(selectedAng) === normalizeText(angName) ? "All" : angName;
    setSelectedAng(next);
    if (next !== "All" && bandishesSectionRef.current) {
      const target = bandishesSectionRef.current;
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (lenis && !lenis.isStopped && !lenis.isLocked) {
        lenis.scrollTo(target, {
          offset: -96,
          duration: prefersReduced ? 0 : 0.8,
          immediate: prefersReduced,
          easing: EASE_OUT_EXPO,
        });
      } else {
        const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 96);
        window.scrollTo({ top, behavior: prefersReduced ? "auto" : "smooth" });
      }
    }
  };

  return (
    <div className="space-y-14">
      {/* Structured Angs & Melodic Variants Section */}
      {angVariants.length > 0 && (
        <section id="angs" className="scroll-mt-24 animate-page-enter animate-page-delay-2">
          <div className="mb-5 space-y-1">
            <div className="flex items-center gap-2.5">
              <span
                className="material-symbols-rounded text-2xl text-m3-primary dark:text-m3-primary-dark"
                aria-hidden="true"
              >
                account_tree
              </span>
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                Angs &amp; Melodic Variants
              </h2>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Distinct melodic phrasing traditions (<em>angs</em>) and regional variations within Raag {raagName}.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {angVariants.map((variant, idx) => {
              const showThaat =
                Boolean(variant.thaat?.trim()) &&
                normalizeText(variant.thaat) !== normalizeText(raagThaat);
              const showVadi =
                Boolean(variant.vadi?.trim()) &&
                normalizeText(variant.vadi) !== normalizeText(raagVadi);
              const showSamvadi =
                Boolean(variant.samvadi?.trim()) &&
                normalizeText(variant.samvadi) !== normalizeText(raagSamvadi);
              const matchingCount = bandishes.filter((b) =>
                matchesAng(b.raag_ang, variant.name)
              ).length;
              const isSelected = normalizeText(selectedAng) === normalizeText(variant.name);

              return (
                <article
                  key={`${variant.name}-${idx}`}
                  className={`p-5 sm:p-6 rounded-2xl border transition-colors motion-reduce:transition-none space-y-3 ${
                    isSelected
                      ? "bg-m3-primary/5 dark:bg-m3-primary-dark/10 border-m3-primary/50 dark:border-m3-primary-dark/50"
                      : "bg-m3-surface-container/45 dark:bg-m3-surface-container-dark/65 border-m3-surface-high dark:border-m3-surface-high-dark"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white text-balance leading-snug">
                      {variant.name}
                    </h3>
                    {showThaat && (
                      <span className="shrink-0 px-2.5 py-0.5 rounded-full text-xs font-bold bg-m3-secondary/10 dark:bg-m3-secondary-dark/15 text-m3-secondary dark:text-m3-secondary-dark">
                        {variant.thaat} Thaat
                      </span>
                    )}
                  </div>

                  {(variant.aaroh || variant.avaroh) && (
                    <div className="pt-2.5 border-t border-m3-surface-high/70 dark:border-m3-surface-high-dark space-y-1.5 text-sm">
                      {variant.aaroh && (
                        <p className="text-gray-900 dark:text-gray-100">
                          <span className="font-sans text-xs font-bold uppercase tracking-wider text-m3-secondary dark:text-m3-secondary-dark mr-2">
                            Aaroh:
                          </span>
                          <span className="font-mono leading-relaxed tracking-wider">
                            {variant.aaroh}
                          </span>
                        </p>
                      )}
                      {variant.avaroh && (
                        <p className="text-gray-900 dark:text-gray-100">
                          <span className="font-sans text-xs font-bold uppercase tracking-wider text-m3-secondary dark:text-m3-secondary-dark mr-2">
                            Avaroh:
                          </span>
                          <span className="font-mono leading-relaxed tracking-wider">
                            {variant.avaroh}
                          </span>
                        </p>
                      )}
                    </div>
                  )}

                  {(showVadi || showSamvadi) && (
                    <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                      {showVadi && <span>Vadi: {variant.vadi}</span>}
                      {showVadi && showSamvadi && <span className="mx-2">·</span>}
                      {showSamvadi && <span>Samvadi: {variant.samvadi}</span>}
                    </p>
                  )}

                  {variant.notes && (
                    <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed text-pretty">
                      {variant.notes}
                    </p>
                  )}

                  {matchingCount > 0 && (
                    <div className="pt-1">
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSelectAngFromCard(variant.name)}
                        className={`group inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer tabular-nums ${BUTTON_MOTION} ${FOCUS_RING} ${
                          isSelected
                            ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 hover:bg-m3-primary/90 dark:hover:bg-m3-primary-dark/90"
                            : "bg-white dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/10 dark:hover:bg-m3-primary-dark/15 hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60"
                        }`}
                      >
                        <span>
                          {isSelected
                            ? `Filtering ${matchingCount} ${matchingCount === 1 ? "bandish" : "bandishes"}`
                            : `Filter ${matchingCount} ${matchingCount === 1 ? "bandish" : "bandishes"}`}
                        </span>
                        <span className="material-symbols-rounded text-sm transition-transform duration-200 group-hover:translate-y-0.5 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
                          {isSelected ? "close" : "arrow_downward"}
                        </span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Associated Bandishes Hub (Primary Repertoire — placed BEFORE Further Reading) */}
      <section
        id="bandishes"
        ref={bandishesSectionRef}
        className="scroll-mt-24 animate-page-enter animate-page-delay-2"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-5">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
            Bandishes in {raagName}
          </h2>
          <p className="shrink-0 whitespace-nowrap tabular-nums text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400">
            {bandishes.length} {bandishes.length === 1 ? "Composition" : "Compositions"}
            {audioCount > 0 ? ` · ${audioCount} with audio` : ""}
          </p>
        </div>

        {/* Interactive Repertoire Filters */}
        {showFilterBar && (
          <div className="mb-5 p-3.5 sm:p-4 rounded-2xl bg-m3-surface-container/50 dark:bg-m3-surface-container-dark/70 border border-m3-surface-high dark:border-m3-surface-high-dark space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              {/* Quick Search */}
              {bandishes.length > 6 && (
                <div className="relative flex-1">
                  <span
                    className="material-symbols-rounded absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 text-lg pointer-events-none"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label={`Filter bandishes in Raag ${raagName}`}
                    placeholder="Filter by title, taal, lay, or composer..."
                    className={`w-full min-h-[44px] sm:min-h-[38px] pl-9 pr-10 py-1.5 rounded-full bg-white dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-base sm:text-sm font-medium [&::-webkit-search-cancel-button]:hidden ${FOCUS_RING}`}
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      aria-label="Clear bandish filter"
                      className={`absolute right-1 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] rounded-full inline-flex items-center justify-center text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white cursor-pointer ${FOCUS_RING}`}
                    >
                      <span className="material-symbols-rounded text-base" aria-hidden="true">
                        close
                      </span>
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {/* Taal Filter */}
                {taalOptions.length > 1 && (
                  <div>
                    <label htmlFor="raag-bandish-taal" className="sr-only">
                      Filter by Taal
                    </label>
                    <select
                      id="raag-bandish-taal"
                      value={selectedTaal}
                      onChange={(e) => setSelectedTaal(e.target.value)}
                      className={`min-h-[44px] sm:min-h-[38px] pl-3.5 pr-8 py-1.5 rounded-full bg-white dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60 text-base sm:text-xs font-bold cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING}`}
                    >
                      <option value="All">All Taals ({bandishes.length})</option>
                      {taalOptions.map(([taal, count]) => (
                        <option key={taal} value={taal}>
                          {taal} ({count})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* With Audio Toggle */}
                {audioCount > 0 && (
                  <button
                    type="button"
                    aria-pressed={withAudioOnly}
                    onClick={() => setWithAudioOnly((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer tabular-nums ${BUTTON_MOTION} ${FOCUS_RING} ${
                      withAudioOnly
                        ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 hover:bg-m3-primary/90 dark:hover:bg-m3-primary-dark/90"
                        : "bg-white dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60"
                    }`}
                  >
                    <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                      headphones
                    </span>
                    <span>With audio ({audioCount})</span>
                  </button>
                )}
              </div>
            </div>

            {/* Ang Filter Pills */}
            {angFilterOptions.length > 0 && (
              <div
                role="group"
                aria-label="Filter bandishes by Ang"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
              >
                <button
                  type="button"
                  aria-pressed={selectedAng === "All"}
                  onClick={() => setSelectedAng("All")}
                  className={`shrink-0 min-h-[40px] sm:min-h-[32px] px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING} ${
                    selectedAng === "All"
                      ? "bg-m3-secondary dark:bg-m3-secondary-dark text-white dark:text-gray-950 hover:bg-m3-secondary/90 dark:hover:bg-m3-secondary-dark/90"
                      : "bg-white dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:border-m3-secondary/60"
                  }`}
                >
                  All Angs
                </button>
                {angFilterOptions.map(([ang, count]) => {
                  const active = normalizeText(selectedAng) === normalizeText(ang);
                  return (
                    <button
                      key={ang}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedAng(active ? "All" : ang)}
                      className={`shrink-0 min-h-[40px] sm:min-h-[32px] px-3 py-1 rounded-full text-xs font-bold cursor-pointer tabular-nums ${BUTTON_MOTION} ${FOCUS_RING} ${
                        active
                          ? "bg-m3-secondary dark:bg-m3-secondary-dark text-white dark:text-gray-950 hover:bg-m3-secondary/90 dark:hover:bg-m3-secondary-dark/90"
                          : "bg-white dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:border-m3-secondary/60"
                      }`}
                    >
                      {ang} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {hasActiveFilters && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <p
                  role="status"
                  aria-live="polite"
                  className="font-semibold text-gray-600 dark:text-gray-300 tabular-nums"
                >
                  Showing {filteredBandishes.length} of {bandishes.length} compositions
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className={`group inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-full font-bold text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/12 dark:hover:bg-m3-primary-dark/18 cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING}`}
                >
                  <span className="material-symbols-rounded text-sm transition-transform duration-200 group-hover:-rotate-45 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
                    restart_alt
                  </span>
                  <span>Reset</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Bandish Cards or Actionable Empty State */}
        {bandishes.length === 0 ? (
          <div className="p-8 sm:p-10 rounded-3xl bg-m3-surface-container/45 dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-center space-y-4">
            <span
              className="material-symbols-rounded text-3xl text-m3-primary dark:text-m3-primary-dark"
              aria-hidden="true"
            >
              library_music
            </span>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                No published bandishes in Raag {raagName} yet
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-300 max-w-md mx-auto">
                Help build the open archive by adding a traditional composition, or explore sibling raags in the same family.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                href="/editor"
                className={`inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-m3-primary dark:bg-m3-primary-dark hover:bg-m3-primary/90 dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-950 text-xs font-bold ${BUTTON_MOTION} ${FOCUS_RING}`}
              >
                <span className="material-symbols-rounded text-base" aria-hidden="true">
                  add
                </span>
                <span>Contribute a bandish</span>
              </Link>
              {raagThaat && (
                <Link
                  href={`/raags?thaat=${encodeURIComponent(raagThaat)}`}
                  className={`group inline-flex items-center gap-1.5 min-h-[44px] px-5 py-2.5 rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:border-m3-primary dark:hover:border-m3-primary-dark text-xs font-bold ${BUTTON_MOTION} ${FOCUS_RING}`}
                >
                  <span>Browse {raagThaat} Thaat raags</span>
                  <span className="material-symbols-rounded text-base transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
                    arrow_forward
                  </span>
                </Link>
              )}
            </div>
          </div>
        ) : filteredBandishes.length === 0 ? (
          <div className="p-8 rounded-3xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-center space-y-3">
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">
              No bandishes in Raag {raagName} match your current filters.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className={`inline-flex items-center min-h-[44px] px-5 py-2 rounded-full bg-m3-primary dark:bg-m3-primary-dark hover:bg-m3-primary/90 dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-950 text-xs font-bold cursor-pointer ${BUTTON_MOTION} ${FOCUS_RING}`}
            >
              Show all {bandishes.length} bandishes
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredBandishes.map((b) => {
              const layLabel = formatLay(b.lay);
              const composerLabel = getSummaryComposer(b.composer);
              const metaParts = [b.taal, layLabel, composerLabel].filter(Boolean);

              return (
                <Link
                  href={`/bandish/${b.id}`}
                  key={b.id}
                  className={`group bg-white dark:bg-m3-surface-container-dark p-5 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark transition-[transform,border-color] duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 flex justify-between items-center gap-3 overflow-hidden min-w-0 ${FOCUS_RING}`}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <h3 className="font-bold text-gray-900 dark:text-white text-base sm:text-lg group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors motion-reduce:transition-none break-words [overflow-wrap:anywhere] line-clamp-2 text-balance leading-snug">
                        {b.title}
                      </h3>
                      {b.raag_ang && (
                        <span className="shrink-0 px-2.5 py-0.5 rounded-full text-xs font-bold bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark">
                          {b.raag_ang}
                        </span>
                      )}
                      {b.is_published === false && (
                        <span
                          className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/25"
                          title="Admin Only Draft"
                        >
                          <span className="material-symbols-rounded text-sm" aria-hidden="true">
                            lock
                          </span>
                          <span>Draft</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-gray-600 dark:text-gray-400">
                      <span className="text-pretty">
                        {metaParts.join(" · ") || "Traditional"}
                      </span>
                      {b.renditionCount > 0 && (
                        <>
                          <span aria-hidden="true" className="text-gray-400 dark:text-gray-500">
                            ·
                          </span>
                          <span
                            className="inline-flex items-center gap-1 text-m3-tertiary dark:text-m3-tertiary-dark text-xs font-bold tabular-nums shrink-0"
                            title={`${b.renditionCount} reference ${b.renditionCount === 1 ? "recording" : "recordings"}`}
                          >
                            <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                              headphones
                            </span>
                            <span>{b.renditionCount}</span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <span
                    className="material-symbols-rounded text-gray-500 dark:text-gray-400 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors motion-reduce:transition-none shrink-0"
                    aria-hidden="true"
                  >
                    chevron_right
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
