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
  const paddingClass = size === "sm" ? "px-3.5 py-1.5 text-xs" : "px-5 py-2.5 text-sm";
  const iconClass = size === "sm" ? "text-[1rem]" : "text-[1.1rem]";

  if (isOcr) {
    const className = `inline-flex items-center gap-1.5 bg-amber-500/10 dark:bg-amber-400/10 text-amber-800 dark:text-amber-300 border border-amber-500/25 dark:border-amber-400/25 ${paddingClass} rounded-full font-bold tracking-wide transition-colors`;

    const content = (
      <>
        <span className={`material-symbols-rounded ${iconClass}`}>document_scanner</span>
        <span>Scanned using OCR · May not be accurate</span>
        {scanAnchorHref && (
          <span className={`material-symbols-rounded ${iconClass} opacity-75`}>south</span>
        )}
      </>
    );

    if (scanAnchorHref) {
      return (
        <a
          href={scanAnchorHref}
          className={`${className} hover:bg-amber-500/20 dark:hover:bg-amber-400/20`}
          title="Jump to original book scan below"
        >
          {content}
        </a>
      );
    }

    return <span className={className}>{content}</span>;
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 bg-emerald-500/10 dark:bg-emerald-400/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 dark:border-emerald-400/25 ${paddingClass} rounded-full font-bold tracking-wide`}
    >
      <span className={`material-symbols-rounded ${iconClass}`}>verified_user</span>
      <span>Human</span>
    </span>
  );
}
