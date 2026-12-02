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
    const className = `inline-flex items-center gap-1.5 bg-m3-surface-container/70 dark:bg-white/[0.04] text-gray-600 dark:text-gray-400 border border-gray-200/80 dark:border-white/10 ${paddingClass} rounded-full font-medium tracking-normal transition-colors`;

    const content = (
      <>
        <span className={`material-symbols-rounded ${iconClass} opacity-75`}>document_scanner</span>
        <span>Scanned using OCR · May not be accurate</span>
        {scanAnchorHref && (
          <span className={`material-symbols-rounded ${iconClass} opacity-60`}>south</span>
        )}
      </>
    );

    if (scanAnchorHref) {
      return (
        <a
          href={scanAnchorHref}
          className={`${className} hover:text-gray-900 dark:hover:text-gray-200 hover:border-gray-300 dark:hover:border-white/20`}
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
      className={`inline-flex items-center gap-1.5 bg-m3-surface-container/70 dark:bg-white/[0.04] text-gray-600 dark:text-gray-400 border border-gray-200/80 dark:border-white/10 ${paddingClass} rounded-full font-medium tracking-normal`}
    >
      <span className={`material-symbols-rounded ${iconClass} opacity-75`}>verified_user</span>
      <span>Human</span>
    </span>
  );
}
