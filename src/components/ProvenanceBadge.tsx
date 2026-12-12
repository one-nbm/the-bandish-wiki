"use client";

import React, { useId, useState, useRef, useEffect } from "react";

export type BandishSourceType = "human" | "ocr" | null | undefined;

interface ProvenanceBadgeProps {
  sourceType?: BandishSourceType;
  scanAnchorHref?: string;
  size?: "sm" | "md";
  inModal?: boolean;
}

export function ProvenanceBadge({
  sourceType,
  scanAnchorHref,
  size = "md",
  inModal = false,
}: ProvenanceBadgeProps) {
  const tooltipId = useId();
  const [isTapOpen, setIsTapOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const isOcr = sourceType === "ocr";

  useEffect(() => {
    if (!isTapOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsTapOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsTapOpen(false);
      }
    };
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isTapOpen]);

  const paddingClass =
    size === "sm"
      ? "min-h-[44px] sm:min-h-[34px] px-2.5 sm:px-3.5 py-1.5 text-xs"
      : "min-h-[44px] sm:min-h-[38px] px-4 py-2 text-xs sm:text-sm";
  const iconClass = size === "sm" ? "text-[1rem]" : "text-[1.1rem]";
  const tooltipVisibility = isTapOpen
    ? "opacity-100 pointer-events-auto"
    : "opacity-0 pointer-events-none group-hover/provenance:opacity-100 group-focus-within/provenance:opacity-100";

  const tooltipClass = `${tooltipVisibility} transition-opacity duration-200 motion-reduce:transition-none absolute left-0 top-[calc(100%+0.45rem)] z-30 w-60 max-w-[min(15.5rem,calc(100vw-3rem))] px-3.5 py-2.5 rounded-2xl bg-white dark:bg-m3-surface-container-dark border border-m3-primary/25 dark:border-m3-surface-high-dark text-xs font-medium text-gray-700 dark:text-gray-200 leading-relaxed text-left`;

  if (isOcr) {
    const baseTriggerClass = `inline-flex items-center gap-1.5 bg-m3-surface-container/80 dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-300 border border-m3-primary/20 dark:border-m3-surface-high-dark hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50 hover:text-gray-900 dark:hover:text-white ${paddingClass} rounded-full font-medium tracking-normal transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark`;

    const content = (
      <>
        <span
          className={`material-symbols-rounded ${iconClass} opacity-80 shrink-0`}
          aria-hidden="true"
        >
          document_scanner
        </span>
        <span>{inModal ? "OCR scan" : "Scanned using OCR · May not be accurate"}</span>
        {scanAnchorHref && (
          <span
            className={`material-symbols-rounded ${iconClass} opacity-70 shrink-0`}
            aria-hidden="true"
          >
            south
          </span>
        )}
      </>
    );

    const tooltipCopy = scanAnchorHref
      ? "Transcribed from a printed music book using dual-pass OCR. Compare syllables against the source scan below or report a typo."
      : inModal
        ? "Transcribed from a printed music book using dual-pass OCR. Open the full page to compare against the book scan or report a typo."
        : "Transcribed from a printed music book using dual-pass OCR. Open the source section to compare or report a typo.";

    return (
      <span ref={rootRef} className="relative inline-flex group/provenance">
        {scanAnchorHref ? (
          <a
            href={scanAnchorHref}
            aria-describedby={tooltipId}
            className={baseTriggerClass}
            aria-label="Scanned using OCR, may not be accurate — jump to original book scan below"
          >
            {content}
          </a>
        ) : (
          <button
            type="button"
            aria-describedby={tooltipId}
            aria-expanded={isTapOpen}
            onClick={() => setIsTapOpen((v) => !v)}
            className={`${baseTriggerClass} cursor-pointer`}
          >
            {content}
          </button>
        )}
        <span id={tooltipId} role="tooltip" className={tooltipClass}>
          {tooltipCopy}
        </span>
      </span>
    );
  }

  return (
    <span ref={rootRef} className="relative inline-flex group/provenance">
      <button
        type="button"
        aria-describedby={tooltipId}
        aria-expanded={isTapOpen}
        onClick={() => setIsTapOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 bg-m3-surface-container/80 dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-300 border border-m3-primary/20 dark:border-m3-surface-high-dark hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50 hover:text-gray-900 dark:hover:text-white ${paddingClass} rounded-full font-medium tracking-normal cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark`}
      >
        <span
          className={`material-symbols-rounded ${iconClass} opacity-80 shrink-0`}
          aria-hidden="true"
        >
          verified_user
        </span>
        <span>Human-verified</span>
      </button>
      <span id={tooltipId} role="tooltip" className={tooltipClass}>
        Lyrics entered or proofread directly by a human editor.
      </span>
    </span>
  );
}
