"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLenis } from "lenis/react";

export interface AlphaSectionItem {
  id: string;
  key: string;
  label: string;
  count: number;
}

interface RaagAlphaScrubberProps {
  sections: AlphaSectionItem[];
}

const EASE_OUT_EXPO = (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));

export default function RaagAlphaScrubber({ sections }: RaagAlphaScrubberProps) {
  const lenis = useLenis();
  const lenisRef = useRef(lenis);
  const railRef = useRef<HTMLDivElement | null>(null);
  const letterBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const isScrubbingRef = useRef(false);
  const lastScrolledIdRef = useRef<string | null>(null);
  const hideBubbleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [activeKey, setActiveKey] = useState<string>(sections[0]?.key || "A");
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [isRailHovered, setIsRailHovered] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [isPastHeader, setIsPastHeader] = useState(false);
  const [bubbleLetter, setBubbleLetter] = useState<string | null>(null);
  const [bubbleTop, setBubbleTop] = useState<number>(0);

  useEffect(() => {
    lenisRef.current = lenis;
  }, [lenis]);

  // Keep active letter valid if filtered sections change
  const effectiveActiveKey = sections.some((s) => s.key === activeKey)
    ? activeKey
    : sections[0]?.key || "";

  const computeBubbleTop = useCallback((idx: number) => {
    const rail = railRef.current;
    const btn = letterBtnRefs.current[idx];
    if (!rail || !btn) return 0;
    const railRect = rail.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    return btnRect.top - railRect.top + btnRect.height / 2;
  }, []);

  const scrollToSection = useCallback((section: AlphaSectionItem, mode: "click" | "scrub") => {
    const el = document.getElementById(section.id);
    if (!el) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const computedMargin = parseFloat(window.getComputedStyle(el).scrollMarginTop || "0");
    const offset = computedMargin > 0 ? -computedMargin : -96;

    const activeLenis = lenisRef.current;
    if (activeLenis && !activeLenis.isStopped && !activeLenis.isLocked) {
      activeLenis.scrollTo(el, {
        offset,
        duration: prefersReduced ? 0 : mode === "scrub" ? 0.34 : 0.8,
        immediate: prefersReduced,
        easing: EASE_OUT_EXPO,
      });
    } else {
      const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY + offset);
      window.scrollTo({ top, behavior: prefersReduced ? "auto" : "smooth" });
    }
  }, []);

  // Track currently visible letter section while scrolling normally
  const syncActiveFromScroll = useCallback(() => {
    if (sections.length === 0) return;
    const past = window.scrollY > 220;
    setIsPastHeader((prev) => (prev === past ? prev : past));
    if (isScrubbingRef.current) return;
    const threshold = 150;
    let current = sections[0].key;
    for (const sec of sections) {
      const el = document.getElementById(sec.id);
      if (!el) continue;
      if (el.getBoundingClientRect().top <= threshold) {
        current = sec.key;
      } else {
        break;
      }
    }
    setActiveKey((prev) => (prev === current ? prev : current));
  }, [sections]);

  useLenis(() => {
    syncActiveFromScroll();
  });

  useEffect(() => {
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        syncActiveFromScroll();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [syncActiveFromScroll]);

  useEffect(() => {
    return () => {
      if (hideBubbleTimerRef.current) clearTimeout(hideBubbleTimerRef.current);
    };
  }, []);

  const pickIndexFromClientY = useCallback(
    (clientY: number) => {
      const rail = railRef.current;
      if (!rail || sections.length === 0) return -1;
      const rect = rail.getBoundingClientRect();
      const pad = 6;
      const usableHeight = Math.max(1, rect.height - pad * 2);
      const ratio = Math.min(1, Math.max(0, (clientY - rect.top - pad) / usableHeight));
      return Math.min(sections.length - 1, Math.floor(ratio * sections.length));
    },
    [sections.length]
  );

  const activateScrubAtY = useCallback(
    (clientY: number, mode: "click" | "scrub") => {
      const idx = pickIndexFromClientY(clientY);
      if (idx < 0 || idx >= sections.length) return;
      const sec = sections[idx];
      setActiveKey(sec.key);
      setBubbleLetter(sec.label);
      setBubbleTop(computeBubbleTop(idx));

      if (lastScrolledIdRef.current !== sec.id || mode === "click") {
        lastScrolledIdRef.current = sec.id;
        scrollToSection(sec, mode);
      }
    },
    [computeBubbleTop, pickIndexFromClientY, scrollToSection, sections]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    if (hideBubbleTimerRef.current) {
      clearTimeout(hideBubbleTimerRef.current);
      hideBubbleTimerRef.current = null;
    }
    isScrubbingRef.current = true;
    setIsScrubbing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    activateScrubAtY(e.clientY, "click");
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    e.preventDefault();
    activateScrubAtY(e.clientY, "scrub");
  };

  const endScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    isScrubbingRef.current = false;
    setIsScrubbing(false);
    lastScrolledIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore if capture was already released
    }
    if (hideBubbleTimerRef.current) clearTimeout(hideBubbleTimerRef.current);
    hideBubbleTimerRef.current = setTimeout(() => {
      setBubbleLetter(null);
    }, 320);
  };

  const handleLetterHover = (idx: number, sec: AlphaSectionItem) => {
    if (isScrubbingRef.current) return;
    setHoveredKey(sec.key);
    setBubbleLetter(sec.label);
    setBubbleTop(computeBubbleTop(idx));
  };

  const handleRailMouseEnter = () => {
    setIsRailHovered(true);
  };

  const handleRailMouseLeave = () => {
    setIsRailHovered(false);
    setHoveredKey(null);
    if (!isScrubbingRef.current) {
      setBubbleLetter(null);
    }
  };

  const handleLetterClick = (idx: number, sec: AlphaSectionItem) => {
    setActiveKey(sec.key);
    setBubbleLetter(sec.label);
    setBubbleTop(computeBubbleTop(idx));
    scrollToSection(sec, "click");
    if (hideBubbleTimerRef.current) clearTimeout(hideBubbleTimerRef.current);
    hideBubbleTimerRef.current = setTimeout(() => {
      if (!isScrubbingRef.current) setBubbleLetter(null);
    }, 450);
  };

  if (sections.length === 0) return null;

  const showBubble = Boolean(bubbleLetter);
  const railLit = isRailHovered || isScrubbing;

  return (
    <aside
      aria-label="Alphabetical quick-scroll index"
      className={`fixed right-2 sm:right-3.5 inset-y-0 my-auto h-fit z-30 flex items-center pointer-events-none transition-opacity duration-200 ease-out motion-reduce:transition-none ${
        isPastHeader || isScrubbing
          ? "opacity-100"
          : "opacity-0 xl:opacity-100"
      }`}
    >
      <div
        className={`relative flex items-center ${
          isPastHeader || isScrubbing
            ? "pointer-events-auto"
            : "pointer-events-none xl:pointer-events-auto"
        }`}
      >
        {/* Android / Material 3 Expressive Floating Teardrop Bubble (tip rotated 45° CCW to point right, softened corner) */}
        <div
          aria-hidden="true"
          style={{ top: `${bubbleTop}px` }}
          className={`pointer-events-none absolute right-full mr-3.5 -translate-y-1/2 w-14 h-14 flex items-center justify-center transition-[opacity,transform,top] duration-150 ease-out motion-reduce:transition-none ${
            showBubble
              ? isScrubbing
                ? "opacity-100 scale-105"
                : "opacity-100 scale-100"
              : "opacity-0 scale-75"
          }`}
        >
          <span className="absolute inset-0 -rotate-45 rounded-[50%_50%_18%_50%] bg-m3-primary dark:bg-m3-primary-dark border-2 border-m3-surface dark:border-m3-surface-dark" />
          <span
            className="relative z-10 text-2xl font-extrabold leading-none text-white dark:text-gray-950"
            style={{ fontVariationSettings: '"wght" 900, "wdth" 125, "ROND" 60' }}
          >
            {bubbleLetter}
          </span>
        </div>

        {/* Borderless Floating Right-Edge Letter Rail (all letters fade together on hover/scrub/focus) */}
        <div
          ref={railRef}
          role="navigation"
          aria-label="Jump to raags by letter"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endScrub}
          onPointerCancel={endScrub}
          onMouseEnter={handleRailMouseEnter}
          onMouseLeave={handleRailMouseLeave}
          className={`touch-none select-none flex flex-col items-center justify-center gap-1.5 py-2 px-1.5 transition-opacity duration-200 ease-out motion-reduce:transition-none max-h-[calc(100dvh-7.5rem)] overflow-y-auto no-scrollbar focus-within:opacity-100 ${
            railLit ? "opacity-100" : "opacity-30"
          } ${isScrubbing ? "cursor-grabbing" : "cursor-pointer"}`}
        >
          {sections.map((sec, idx) => {
            const isActive = effectiveActiveKey === sec.key;
            const isHovered = hoveredKey === sec.key;
            return (
              <button
                key={sec.key}
                ref={(el) => {
                  letterBtnRefs.current[idx] = el;
                }}
                type="button"
                aria-label={`Jump to letter ${sec.label} (${sec.count} ${sec.count === 1 ? "raag" : "raags"})`}
                aria-current={isActive ? "true" : undefined}
                onMouseEnter={() => handleLetterHover(idx, sec)}
                onClick={() => handleLetterClick(idx, sec)}
                className={`w-6 h-6 shrink-0 aspect-square rounded-full inline-flex items-center justify-center text-xs font-bold leading-none tabular-nums transition-[transform,background-color,color] duration-150 ease-out motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                  isActive
                    ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 scale-110"
                    : isHovered
                      ? "bg-m3-primary/18 dark:bg-m3-primary-dark/22 text-m3-primary dark:text-m3-primary-dark scale-110"
                      : "text-gray-700 dark:text-gray-200 hover:bg-m3-primary/18 dark:hover:bg-m3-primary-dark/22 hover:text-m3-primary dark:hover:text-m3-primary-dark"
                }`}
              >
                {sec.label}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
