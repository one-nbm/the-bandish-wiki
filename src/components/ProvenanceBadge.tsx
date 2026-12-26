"use client";

import React, { useId, useState, useRef, useEffect, useCallback } from "react";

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
  const [tooltipOffsetX, setTooltipOffsetX] = useState(0);
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const tooltipRef = useRef<HTMLSpanElement | null>(null);
  const isOcr = sourceType === "ocr";

  const clampTooltipToViewport = useCallback(() => {
    const root = rootRef.current;
    const tip = tooltipRef.current;
    if (!root || !tip) return;
    const margin = 16;
    const rootRect = root.getBoundingClientRect();
    const tipWidth = tip.offsetWidth || 240;
    const vw = window.innerWidth;
    let offset = 0;
    if (rootRect.left + tipWidth > vw - margin) {
      offset = vw - margin - (rootRect.left + tipWidth);
    }
    if (rootRect.left + offset < margin) {
      offset = margin - rootRect.left;
    }
    setTooltipOffsetX(Math.round(offset));
  }, []);

  useEffect(() => {
    if (!isTapOpen) return;
    clampTooltipToViewport();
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
    window.addEventListener("resize", clampTooltipToViewport);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", clampTooltipToViewport);
    };
  }, [isTapOpen, clampTooltipToViewport]);

  const paddingClass =
    size === "sm"
      ? "touch-hit-expand min-h-[30px] px-2.5 py-1 text-xs"
      : "touch-hit-expand min-h-[34px] sm:min-h-[40px] px-3 sm:px-3.5 py-1 sm:py-1.5 text-xs sm:text-sm";
  const iconClass = size === "sm" ? "text-[0.95rem]" : "text-[1rem] sm:text-[1.1rem]";
  const tooltipVisibility = isTapOpen
    ? "opacity-100 pointer-events-auto"
    : "opacity-0 pointer-events-none group-hover/provenance:opacity-100 group-focus-within/provenance:opacity-100";

  const tooltipClass = `${tooltipVisibility} transition-opacity duration-200 motion-reduce:transition-none absolute left-0 top-[calc(100%+0.45rem)] z-30 w-60 max-w-[calc(100vw-2rem)] px-3.5 py-2.5 rounded-2xl bg-white dark:bg-m3-surface-container-dark border border-m3-primary/25 dark:border-m3-surface-high-dark text-xs font-medium text-gray-700 dark:text-gray-200 leading-relaxed text-left`;

  if (isOcr) {
    const baseTriggerClass = `inline-flex items-center gap-1.5 bg-m3-surface-container/80 hover:bg-m3-surface-high dark:bg-m3-surface-high-dark/60 dark:hover:bg-m3-surface-high-dark text-gray-700 dark:text-gray-200 hover:text-gray-900 dark:hover:text-white ${paddingClass} rounded-full font-semibold tracking-normal transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark`;

    const content = (
      <>
        <span
          className={`material-symbols-rounded ${iconClass} opacity-80 shrink-0`}
          aria-hidden="true"
        >
          document_scanner
        </span>
        <span>{inModal ? "OCR scan" : "Scanned via OCR"}</span>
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
      <span
        ref={rootRef}
        onMouseEnter={clampTooltipToViewport}
        onFocus={clampTooltipToViewport}
        className="relative inline-flex group/provenance"
      >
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
            onClick={() => {
              clampTooltipToViewport();
              setIsTapOpen((v) => !v);
            }}
            className={`${baseTriggerClass} cursor-pointer`}
          >
            {content}
          </button>
        )}
        <span
          ref={tooltipRef}
          id={tooltipId}
          role="tooltip"
          style={tooltipOffsetX !== 0 ? { left: `${tooltipOffsetX}px` } : undefined}
          className={tooltipClass}
        >
          {tooltipCopy}
        </span>
      </span>
    );
  }

  return (
    <span
      ref={rootRef}
      onMouseEnter={clampTooltipToViewport}
      onFocus={clampTooltipToViewport}
      className="relative inline-flex group/provenance"
    >
      <button
        type="button"
        aria-describedby={tooltipId}
        aria-expanded={isTapOpen}
        onClick={() => {
          clampTooltipToViewport();
          setIsTapOpen((v) => !v);
        }}
        className={`inline-flex items-center gap-1.5 bg-m3-surface-container/80 hover:bg-m3-surface-high dark:bg-m3-surface-high-dark/60 dark:hover:bg-m3-surface-high-dark text-gray-700 dark:text-gray-200 hover:text-gray-900 dark:hover:text-white ${paddingClass} rounded-full font-semibold tracking-normal cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark`}
      >
        <span
          className={`material-symbols-rounded ${iconClass} opacity-80 shrink-0`}
          aria-hidden="true"
        >
          verified_user
        </span>
        <span>Human-verified</span>
      </button>
      <span
        ref={tooltipRef}
        id={tooltipId}
        role="tooltip"
        style={tooltipOffsetX !== 0 ? { left: `${tooltipOffsetX}px` } : undefined}
        className={tooltipClass}
      >
        Lyrics entered or proofread directly by a human editor.
      </span>
    </span>
  );
}
