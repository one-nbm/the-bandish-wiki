"use client";

import { useState, useMemo } from "react";
import Link from "next/link";

export interface DirectoryRaagItem {
  id: string;
  name: string;
  slug: string;
  thaat?: string | null;
  samay?: string | null;
  vadi?: string | null;
  samvadi?: string | null;
  angNames: string[];
  bandishCount: number;
}

interface RaagsDirectoryClientProps {
  raags: DirectoryRaagItem[];
}

export default function RaagsDirectoryClient({ raags }: RaagsDirectoryClientProps) {
  const [query, setQuery] = useState("");
  const [activeThaat, setActiveThaat] = useState<string>("All");
  const [sortBy, setSortBy] = useState<"name" | "count">("name");

  const thaats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of raags) {
      const t = r.thaat?.trim();
      if (t && t.toLowerCase() !== "unknown" && t.toLowerCase() !== "n/a") {
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    return ["All", ...Array.from(counts.keys()).sort((a, b) => a.localeCompare(b))];
  }, [raags]);

  const filteredRaags = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = raags.filter((r) => {
      if (activeThaat !== "All") {
        if ((r.thaat || "").trim().toLowerCase() !== activeThaat.toLowerCase()) {
          return false;
        }
      }
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        (r.thaat || "").toLowerCase().includes(q) ||
        (r.samay || "").toLowerCase().includes(q) ||
        r.angNames.some((ang) => ang.toLowerCase().includes(q))
      );
    });

    if (sortBy === "count") {
      return [...list].sort((a, b) => b.bandishCount - a.bandishCount || a.name.localeCompare(b.name));
    }
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [raags, query, activeThaat, sortBy]);

  return (
    <div className="space-y-6">
      {/* Search, Thaat Filter & Sort Toolbar */}
      <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <span
              className="material-symbols-rounded absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400 text-xl pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Filter raags by name, thaat, samay, or ang"
              placeholder={`Search ${raags.length} raags by name, thaat, time, or ang...`}
              className="w-full min-h-[44px] pl-11 pr-4 py-2.5 rounded-2xl bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSortBy("name")}
              aria-pressed={sortBy === "name"}
              className={`min-h-[44px] px-4 py-2 rounded-2xl text-xs font-bold border transition-colors cursor-pointer ${
                sortBy === "name"
                  ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 border-transparent"
                  : "bg-m3-surface dark:bg-m3-surface-dark text-gray-700 dark:text-gray-300 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50"
              }`}
            >
              A–Z
            </button>
            <button
              type="button"
              onClick={() => setSortBy("count")}
              aria-pressed={sortBy === "count"}
              className={`min-h-[44px] px-4 py-2 rounded-2xl text-xs font-bold border transition-colors cursor-pointer ${
                sortBy === "count"
                  ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 border-transparent"
                  : "bg-m3-surface dark:bg-m3-surface-dark text-gray-700 dark:text-gray-300 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50"
              }`}
            >
              Most Bandishes
            </button>
          </div>
        </div>

        {/* Thaat Filter Pills */}
        {thaats.length > 2 && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by Thaat">
            {thaats.map((t) => {
              const active = activeThaat === t;
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setActiveThaat(t)}
                  className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? "bg-m3-secondary dark:bg-m3-secondary-dark text-white dark:text-gray-900 border-transparent"
                      : "bg-m3-surface dark:bg-m3-surface-dark text-gray-700 dark:text-gray-300 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-secondary/50"
                  }`}
                >
                  {t === "All" ? "All Thaats" : t}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between px-1">
        <p className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400">
          Showing {filteredRaags.length} of {raags.length} Raags
        </p>
        {(query || activeThaat !== "All") && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setActiveThaat("All");
            }}
            className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:underline cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Raag Grid */}
      {filteredRaags.length === 0 ? (
        <div className="p-12 rounded-3xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-center space-y-3">
          <span
            className="material-symbols-rounded text-4xl text-gray-500 dark:text-gray-400"
            aria-hidden="true"
          >
            search_off
          </span>
          <p className="text-base font-bold text-gray-900 dark:text-white">
            No raags match your filter
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setActiveThaat("All");
            }}
            className="inline-flex items-center min-h-[40px] px-5 py-2 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 text-xs font-bold cursor-pointer"
          >
            Show all raags
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
          {filteredRaags.map((raag) => (
            <Link
              key={raag.slug}
              href={`/raag/${raag.slug}`}
              className="group p-5 bg-white dark:bg-m3-surface-container-dark hover:bg-white dark:hover:bg-m3-surface-high-dark rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50 transition-all duration-200 hover:-translate-y-1 flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <h2 className="text-xl font-bold text-gray-900 dark:text-white group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors text-balance">
                    {raag.name}
                  </h2>
                  <span
                    className="material-symbols-rounded text-gray-500 dark:text-gray-400 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors shrink-0 text-[1.2rem]"
                    aria-hidden="true"
                  >
                    arrow_outward
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-4">
                  {raag.thaat && (
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-m3-secondary/10 dark:bg-m3-secondary-dark/15 text-m3-secondary dark:text-m3-secondary-dark">
                      {raag.thaat} Thaat
                    </span>
                  )}
                  {raag.samay && (
                    <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-700 dark:text-gray-300 truncate max-w-full">
                      {raag.samay}
                    </span>
                  )}
                  {raag.angNames.length > 0 && (
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark">
                      {raag.angNames.length} {raag.angNames.length === 1 ? "Ang" : "Angs"}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-m3-surface-high/70 dark:border-m3-surface-high-dark flex items-center justify-between text-xs text-gray-600 dark:text-gray-400 font-medium gap-2">
                <span>
                  {raag.bandishCount} bandish{raag.bandishCount !== 1 ? "es" : ""}
                </span>
                {raag.vadi && raag.samvadi && (
                  <span className="truncate">
                    Vadi: {raag.vadi}
                  </span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
