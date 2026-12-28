import React from "react";
import Link from "next/link";

interface RaagTermsGuideButtonProps {
  variant?: "pill" | "icon";
}

export default function RaagTermsGuideButton({
  variant = "pill",
}: RaagTermsGuideButtonProps) {
  if (variant === "icon") {
    return (
      <Link
        href="/about/raag-terms"
        aria-label="About This Wiki — Raag Terms"
        title="About This Wiki — Raag Terms"
        className="group flex items-center justify-center w-[3rem] h-[3rem] md:w-[3.25rem] md:h-[3.25rem] p-0 bg-m3-primary/10 hover:bg-m3-primary/18 dark:bg-m3-primary-dark/14 dark:hover:bg-m3-primary-dark/24 text-m3-primary dark:text-m3-primary-dark rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04] active:scale-95 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
      >
        <span className="material-symbols-rounded text-[1.35rem]" aria-hidden="true">
          info
        </span>
      </Link>
    );
  }

  return (
    <Link
      href="/about/raag-terms"
      className="group inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-full text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white transition-[transform,background-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
    >
      <span
        className="material-symbols-rounded text-[17px] transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none motion-reduce:transform-none"
        aria-hidden="true"
      >
        help
      </span>
      <span>Raag Terms Guide</span>
    </Link>
  );
}
