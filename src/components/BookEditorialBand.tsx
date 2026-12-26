"use client";

import React, { useCallback, useEffect, useRef } from "react";

interface BookEditorialBandProps {
  id?: string;
  ariaLabel?: string;
  glowColor?: string;
  children: React.ReactNode;
}

export function BookEditorialBand({
  id = "book-editorial-band",
  ariaLabel = "Historical notes, editions, and composers",
  glowColor,
  children,
}: BookEditorialBandProps) {
  const sheenRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    const section = e.currentTarget;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(() => {
      const sheen = sheenRef.current;
      if (!sheen) return;
      const rect = section.getBoundingClientRect();
      sheen.style.setProperty("--sx", `${Math.round(clientX - rect.left)}px`);
      sheen.style.setProperty("--sy", `${Math.round(clientY - rect.top)}px`);
      sheen.style.opacity = "1";
      rafRef.current = null;
    });
  }, []);

  const handlePointerLeave = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sheenRef.current) {
      sheenRef.current.style.opacity = "0";
    }
  }, []);

  const accent = glowColor || "var(--color-m3-primary)";

  return (
    <section
      id={id}
      aria-label={ariaLabel}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative overflow-hidden z-10 w-full bg-[#EAE2F2] dark:bg-m3-surface-container-dark border-y border-m3-primary/15 dark:border-m3-surface-high-dark"
    >
      {/* Subtle mouse-only tonal spotlight tracking pointer (matches WelcomeScreen Section 2) */}
      <div
        ref={sheenRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: 0,
          background: `radial-gradient(560px circle at var(--sx, 50%) var(--sy, 35%), color-mix(in srgb, ${accent} 8%, transparent), transparent 72%)`,
        }}
      />
      <div className="relative z-10">{children}</div>
    </section>
  );
}

interface BookScrollCueProps {
  targetId?: string;
  label: string;
}

export function BookScrollCue({
  targetId = "book-editorial-band",
  label,
}: BookScrollCueProps) {
  const handleScroll = useCallback(() => {
    const target = document.getElementById(targetId);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [targetId]);

  return (
    <button
      type="button"
      onClick={handleScroll}
      className="group/down inline-flex items-center gap-1.5 min-h-[44px] px-1 text-xs sm:text-sm font-semibold text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
    >
      <span>{label}</span>
      <span
        aria-hidden="true"
        className="transition-transform duration-200 group-hover/down:translate-y-0.5"
      >
        ↓
      </span>
    </button>
  );
}

export function BookBackToTopButton() {
  const handleBackToTop = useCallback(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return (
    <button
      type="button"
      onClick={handleBackToTop}
      className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[40px] px-3 rounded-full text-xs sm:text-sm font-bold text-gray-600 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-container-dark transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
    >
      <span className="material-symbols-rounded text-base" aria-hidden="true">
        arrow_upward
      </span>
      <span>Back to top</span>
    </button>
  );
}
