"use client";

import React, { useState } from "react";
import type { DraftSection } from "@/data/aboutPages";

interface AdminDraftPreviewToggleProps {
  sections: readonly DraftSection[];
}

/**
 * Rendered ONLY on the server for authenticated Administrators.
 * Keeps the default visitor view strictly on "Coming Soon" while letting admins
 * expand and inspect the structured placeholder outline + lorem ipsum scaffold.
 */
export function AdminDraftPreviewToggle({ sections }: AdminDraftPreviewToggleProps) {
  const [showDraft, setShowDraft] = useState(false);

  return (
    <div className="pt-8 mt-8 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-gray-600 dark:text-gray-400">
          <span
            className="material-symbols-rounded text-base text-m3-tertiary dark:text-m3-tertiary-dark"
            aria-hidden="true"
          >
            admin_panel_settings
          </span>
          <span>Admin only · This page is non-indexed and shows Coming Soon to public visitors.</span>
        </div>
        <button
          type="button"
          aria-expanded={showDraft}
          onClick={() => setShowDraft((v) => !v)}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-m3-tertiary/12 hover:bg-m3-tertiary/20 dark:bg-m3-tertiary-dark/16 dark:hover:bg-m3-tertiary-dark/24 text-m3-tertiary dark:text-m3-tertiary-dark text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
        >
          <span className="material-symbols-rounded text-base" aria-hidden="true">
            {showDraft ? "visibility_off" : "visibility"}
          </span>
          <span>{showDraft ? "Hide draft outline" : "Preview draft outline"}</span>
        </button>
      </div>

      {showDraft && (
        <div className="mt-6 rounded-[2rem] bg-white dark:bg-m3-surface-container-dark p-6 sm:p-8 space-y-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-m3-tertiary/12 dark:bg-m3-tertiary-dark/18 text-m3-tertiary dark:text-m3-tertiary-dark text-xs font-bold uppercase tracking-wider">
              <span className="material-symbols-rounded text-sm" aria-hidden="true">
                lock
              </span>
              Internal Draft Scaffold (Not Public)
            </span>
          </div>

          <div className="space-y-7 divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/60">
            {sections.map((section, idx) => (
              <section key={section.heading} className={idx > 0 ? "pt-6 space-y-2.5" : "space-y-2.5"}>
                <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white tracking-tight">
                  {section.heading}
                </h2>
                <div className="space-y-3">
                  {section.paragraphs.map((para, pIdx) => (
                    <p
                      key={pIdx}
                      className="text-sm sm:text-base text-gray-700 dark:text-gray-300 leading-relaxed max-w-[65ch]"
                    >
                      {para}
                    </p>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
