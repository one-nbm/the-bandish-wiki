"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { WikiPageHeader } from "@/components/WikiPageHeader";
import { decodeSurExamples } from "@/utils/raagHelpers";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

/**
 * Renders the Sur Notation page header (adapting breadcrumbs if opened from a Raag page)
 * plus the contextual Decoded Example block when `?aaroh=` or `?avaroh=` params are present.
 */
export function SurNotationContextHeader() {
  const searchParams = useSearchParams();
  const raagName = searchParams.get("raag")?.trim() || null;
  const raagSlug = searchParams.get("slug")?.trim() || null;
  const sampleAaroh = searchParams.get("aaroh")?.trim() || null;
  const sampleAvaroh = searchParams.get("avaroh")?.trim() || null;

  const decodedExamples = useMemo(
    () => decodeSurExamples(sampleAaroh, sampleAvaroh),
    [sampleAaroh, sampleAvaroh]
  );

  const breadcrumbs = useMemo(() => {
    if (raagName && raagSlug) {
      return [
        { label: "Wiki", href: "/", icon: "arrow_back" },
        { label: `Raag ${raagName}`, href: `/raag/${raagSlug}` },
        { label: "Sur Notation" },
      ];
    }
    return [
      { label: "Wiki", href: "/", icon: "arrow_back" },
      { label: "About This Wiki", href: "/about" },
      { label: "Sur Notation" },
    ];
  }, [raagName, raagSlug]);

  return (
    <>
      <WikiPageHeader
        breadcrumbs={breadcrumbs}
        title="Sur Notation"
        subtitle="A simple, keyboard-friendly Romanized swara notation inspired by Bhatkhande's system."
      />

      {(sampleAaroh || sampleAvaroh) && (
        <div className="mt-8 p-5 sm:p-6 rounded-[1.75rem] bg-m3-secondary/10 dark:bg-m3-secondary-dark/14 space-y-3.5 animate-page-enter">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-m3-secondary dark:text-m3-secondary-dark">
              Decoded Example{raagName ? ` — Raag ${raagName}` : ""}
            </p>
            {raagSlug && raagName && (
              <Link
                href={`/raag/${raagSlug}`}
                className={`touch-hit-expand group inline-flex items-center gap-1 text-xs font-bold text-m3-primary dark:text-m3-primary-dark rounded ${FOCUS_RING}`}
              >
                <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:-translate-x-0.5">
                  ←
                </span>
                <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">
                  Back to Raag {raagName}
                </span>
              </Link>
            )}
          </div>
          <div className="space-y-1.5">
            {sampleAaroh && (
              <p className="text-sm sm:text-base font-medium text-gray-900 dark:text-white">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mr-2">
                  Aaroh:
                </span>
                <span className="font-mono tracking-wider leading-relaxed break-words [overflow-wrap:anywhere]">
                  {sampleAaroh}
                </span>
              </p>
            )}
            {sampleAvaroh && (
              <p className="text-sm sm:text-base font-medium text-gray-900 dark:text-white">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mr-2">
                  Avaroh:
                </span>
                <span className="font-mono tracking-wider leading-relaxed break-words [overflow-wrap:anywhere]">
                  {sampleAvaroh}
                </span>
              </p>
            )}
          </div>

          {decodedExamples.length > 0 && (
            <div className="pt-3 border-t border-m3-secondary/15 dark:border-m3-secondary-dark/20 flex flex-wrap gap-2">
              {decodedExamples.map((item) => (
                <span
                  key={item.token}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 dark:bg-m3-surface-dark/80 text-xs"
                >
                  <strong className="font-mono font-bold text-m3-secondary dark:text-m3-secondary-dark">
                    {item.token}
                  </strong>
                  <span className="text-gray-700 dark:text-gray-300">= {item.meaning}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
