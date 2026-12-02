"use client";

import React, { useState, useEffect } from "react";

interface BookComposerPillsProps {
  composers: string[];
  composerCounts: Record<string, number>;
}

export function BookComposerPills({ composers, composerCounts }: BookComposerPillsProps) {
  const [activeComposer, setActiveComposer] = useState<string | null>(null);

  useEffect(() => {
    const handleComposerChanged = (e: Event) => {
      const customEvent = e as CustomEvent<string | null>;
      setActiveComposer(customEvent.detail ?? null);
    };

    window.addEventListener("book-composer-changed", handleComposerChanged);
    return () => {
      window.removeEventListener("book-composer-changed", handleComposerChanged);
    };
  }, []);

  const handleSelectComposer = (composer: string) => {
    const nextComposer = activeComposer === composer ? null : composer;
    setActiveComposer(nextComposer);

    window.dispatchEvent(
      new CustomEvent("select-book-composer", { detail: nextComposer })
    );

    if (nextComposer) {
      const catalogueEl = document.getElementById("book-catalogue-section");
      if (catalogueEl) {
        catalogueEl.scrollIntoView({ behavior: "smooth" });
      }
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      {composers.map((composer) => {
        const isActive = activeComposer === composer;
        const count = composerCounts[composer] || 0;

        return (
          <button
            key={composer}
            type="button"
            aria-pressed={isActive}
            onClick={() => handleSelectComposer(composer)}
            className={`group inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer text-left select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
              isActive
                ? "bg-amber-500/20 text-amber-900 dark:text-amber-200 border-amber-600/60 dark:border-amber-400/60"
                : "bg-white dark:bg-m3-surface-container-dark text-gray-800 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-tertiary dark:hover:border-m3-tertiary-dark"
            }`}
            title={
              isActive
                ? `Active filter: ${composer}. Click to clear.`
                : `Filter compositions by ${composer} (${count} bandish${count !== 1 ? "es" : ""})`
            }
          >
            <span>{composer}</span>
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                isActive
                  ? "bg-amber-600/20 text-amber-950 dark:text-amber-100"
                  : "bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-700 dark:text-gray-200"
              }`}
            >
              {count}
            </span>
            {isActive && (
              <span className="material-symbols-rounded text-sm ml-0.5" aria-hidden="true">
                close
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
