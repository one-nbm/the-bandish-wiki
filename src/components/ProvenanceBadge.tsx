import React from "react";

export type BandishSourceType = "human" | "ocr" | null | undefined;

interface ProvenanceBadgeProps {
  sourceType?: BandishSourceType;
  scanAnchorHref?: string;
  size?: "sm" | "md";
}

export function ProvenanceBadge({
  sourceType,
  scanAnchorHref,
  size = "md",
}: ProvenanceBadgeProps) {
  const isOcr = sourceType === "ocr";
  const paddingClass = size === "sm" ? "px-3.5 py-1.5 text-xs" : "px-4 py-2 text-xs sm:text-sm";
  const iconClass = size === "sm" ? "text-[1rem]" : "text-[1.1rem]";

  if (isOcr) {
    const className = `inline-flex items-center gap-1.5 bg-m3-surface-container/80 dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-300 border border-m3-surface-high dark:border-m3-surface-high-dark ${paddingClass} rounded-full font-medium tracking-normal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark`;

    const content = (
      <>
        <span
          className={`material-symbols-rounded ${iconClass} opacity-80`}
          aria-hidden="true"
        >
          document_scanner
        </span>
        <span>Scanned using OCR · May not be accurate</span>
        {scanAnchorHref && (
          <span
            className={`material-symbols-rounded ${iconClass} opacity-70`}
            aria-hidden="true"
          >
            south
          </span>
        )}
      </>
    );

    return (
      <span className="relative inline-flex group/provenance">
        {scanAnchorHref ? (
          <a
            href={scanAnchorHref}
            className={`${className} hover:text-gray-900 dark:hover:text-white hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50`}
            aria-label="Scanned using OCR, may not be accurate — jump to original book scan below"
          >
            {content}
          </a>
        ) : (
          <span tabIndex={0} className={className}>
            {content}
          </span>
        )}
        <span
          role="tooltip"
          className="pointer-events-none opacity-0 group-hover/provenance:opacity-100 group-focus-within/provenance:opacity-100 transition-opacity duration-200 absolute left-0 top-[calc(100%+0.5rem)] z-20 w-64 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-xs font-medium text-gray-700 dark:text-gray-200 leading-relaxed"
        >
          {scanAnchorHref
            ? "Transcribed from a printed music book using dual-pass OCR. Compare syllables against the source scan below or report a typo."
            : "Transcribed from a printed music book using dual-pass OCR. Report a typo if you spot any discrepancy."}
        </span>
      </span>
    );
  }

  return (
    <span className="relative inline-flex group/provenance">
      <span
        tabIndex={0}
        className={`inline-flex items-center gap-1.5 bg-m3-surface-container/80 dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-300 border border-m3-surface-high dark:border-m3-surface-high-dark ${paddingClass} rounded-full font-medium tracking-normal cursor-help focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark`}
      >
        <span
          className={`material-symbols-rounded ${iconClass} opacity-80`}
          aria-hidden="true"
        >
          verified_user
        </span>
        <span>Human-verified</span>
      </span>
      <span
        role="tooltip"
        className="pointer-events-none opacity-0 group-hover/provenance:opacity-100 group-focus-within/provenance:opacity-100 transition-opacity duration-200 absolute left-0 top-[calc(100%+0.5rem)] z-20 w-60 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-xs font-medium text-gray-700 dark:text-gray-200 leading-relaxed"
      >
        Lyrics entered or proofread directly by a human editor.
      </span>
    </span>
  );
}
