"use client";

import { ReactLenis, useLenis } from 'lenis/react';
import React, { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

export const LENIS_OPTIONS = {
  lerp: 0.10,
  smoothWheel: true,
  wheelMultiplier: 1,
  touchMultiplier: 1,
  respectReducedMotion: false,
  overscroll: true,
};

/**
 * Global scroll-hover guard (mirrors & enhances the main search screen fix across ALL routes:
 * `/`, `/book/[slug]`, `/raag/[slug]`, etc.).
 *
 * Adds `body.is-scrolling` during native scroll/wheel AND Lenis smooth-scroll momentum coasting
 * so `.bandish-card` suppresses hover hit-testing, transforms, and repaints while gliding.
 * Capture-phase `pointerdown`/`touchstart` bypasses immediately so zero clicks are ever swallowed.
 */
function GlobalScrollHoverGuard() {
  const pathname = usePathname();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(false);

  const stopScrolling = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (activeRef.current) {
      document.body.classList.remove("is-scrolling");
      activeRef.current = false;
    }
  };

  const markScrolling = () => {
    if (!activeRef.current) {
      activeRef.current = true;
      document.body.classList.add("is-scrolling");
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(stopScrolling, 70);
  };

  // Track Lenis smooth-scroll momentum coasting after wheel input ends
  useLenis((lenis) => {
    if (Math.abs(lenis.velocity) > 0.35) {
      markScrolling();
    }
  });

  // Always clear on route navigation
  useEffect(() => {
    stopScrolling();
  }, [pathname]);

  useEffect(() => {
    const handleScrollActivity = () => markScrolling();
    const handlePointerDown = () => stopScrolling();

    window.addEventListener("scroll", handleScrollActivity, { passive: true });
    window.addEventListener("wheel", handleScrollActivity, { passive: true });
    window.addEventListener("pointerdown", handlePointerDown, { capture: true, passive: true });
    window.addEventListener("touchstart", handlePointerDown, { capture: true, passive: true });
    window.addEventListener("blur", stopScrolling);

    return () => {
      window.removeEventListener("scroll", handleScrollActivity);
      window.removeEventListener("wheel", handleScrollActivity);
      window.removeEventListener("pointerdown", handlePointerDown, { capture: true });
      window.removeEventListener("touchstart", handlePointerDown, { capture: true });
      window.removeEventListener("blur", stopScrolling);
      stopScrolling();
    };
  }, []);

  return null;
}

function BookRouteScrollReset() {
  const pathname = usePathname();
  const lenis = useLenis();

  useEffect(() => {
    if (pathname.startsWith("/book/")) {
      if (typeof window !== "undefined" && "scrollRestoration" in window.history) {
        window.history.scrollRestoration = "manual";
      }
      if (lenis) {
        lenis.scrollTo(0, { immediate: true });
      }
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    }
  }, [pathname, lenis]);

  return null;
}

export default function SmoothScrolling({ children }: { children: React.ReactNode }) {
  return (
    <ReactLenis
      root
      autoRaf={true}
      options={LENIS_OPTIONS}
    >
      <GlobalScrollHoverGuard />
      <BookRouteScrollReset />
      {children}
    </ReactLenis>
  );
}

