"use client";

import React, { useCallback, useRef, useState } from "react";
import WikiInfoModal from "@/components/WikiInfoModal";

interface RaagTermsGuideButtonProps {
  variant?: "pill" | "icon";
}

export default function RaagTermsGuideButton({
  variant = "pill",
}: RaagTermsGuideButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, []);

  return (
    <>
      {variant === "icon" ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setIsOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-label="Wiki Guide & Raag Terms"
          title="Wiki Guide & Raag Terms"
          className="group flex items-center justify-center w-[3rem] h-[3rem] md:w-[3.25rem] md:h-[3.25rem] p-0 bg-m3-primary/5 hover:bg-m3-primary/10 dark:bg-m3-primary-dark/10 dark:hover:bg-m3-primary-dark/20 text-m3-primary dark:text-m3-primary-dark rounded-full transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.04] active:scale-95 border border-m3-primary/20 dark:border-m3-primary-dark/20 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
        >
          <span className="material-symbols-rounded text-[1.35rem]" aria-hidden="true">
            info
          </span>
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setIsOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          className="group inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-3 py-1.5 rounded-full text-xs font-semibold text-gray-700 dark:text-gray-300 border border-transparent hover:border-m3-surface-high dark:hover:border-m3-surface-high-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white transition-[transform,background-color,border-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
        >
          <span
            className="material-symbols-rounded text-[17px] transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none motion-reduce:transform-none"
            aria-hidden="true"
          >
            help
          </span>
          <span>Raag Terms Guide</span>
        </button>
      )}

      <WikiInfoModal
        isOpen={isOpen}
        onClose={handleClose}
        initialTab="terms"
      />
    </>
  );
}
