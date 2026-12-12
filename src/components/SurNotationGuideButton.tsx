"use client";

import React, { useCallback, useRef, useState } from "react";
import WikiInfoModal from "@/components/WikiInfoModal";

export default function SurNotationGuideButton({
  sampleAaroh,
  sampleAvaroh,
  raagName,
}: {
  sampleAaroh?: string | null;
  sampleAvaroh?: string | null;
  raagName?: string;
}) {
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
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className="group inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] -ml-2.5 sm:ml-0 px-2.5 py-1.5 rounded-full text-xs font-semibold text-m3-secondary dark:text-m3-secondary-dark hover:bg-m3-secondary/15 dark:hover:bg-m3-secondary-dark/20 transition-[transform,background-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
      >
        <span
          className="material-symbols-rounded text-[16px] transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none motion-reduce:transform-none"
          aria-hidden="true"
        >
          help
        </span>
        <span>How to read this notation</span>
      </button>

      <WikiInfoModal
        isOpen={isOpen}
        onClose={handleClose}
        initialTab="notation"
        sampleAaroh={sampleAaroh}
        sampleAvaroh={sampleAvaroh}
        raagName={raagName}
      />
    </>
  );
}
