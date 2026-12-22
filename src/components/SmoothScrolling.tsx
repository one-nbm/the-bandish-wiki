"use client";

import { ReactLenis, useLenis } from 'lenis/react';
import React, { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { acquireScrollLock, isScrollLocked, subscribeScrollLock } from '@/utils/scrollLock';

export const LENIS_OPTIONS = {
  lerp: 0.10,
  smoothWheel: true,
  wheelMultiplier: 1,
  touchMultiplier: 1,
  respectReducedMotion: false,
  overscroll: true,
};

const EASE_OUT_EXPO = (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));
const OPEN_MODAL_SELECTOR = '[aria-modal="true"]:not([data-modal-closing="true"])';

/**
 * Coordinates Lenis smooth-scroll locking with `scrollLock.ts` AND automatically locks
 * background scrolling whenever any accessible modal (`aria-modal="true"`) is present in
 * the DOM — preventing wheel, trackpad, touch, or momentum scroll from leaking behind any
 * open modal (including backdrops, pinned modal headers/footers, and stacked dialogs).
 */
function GlobalModalScrollLock() {
  const pathname = usePathname();
  const lenis = useLenis();
  const lenisRef = useRef(lenis);
  const observerLockReleaseRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    lenisRef.current = lenis;
    if (!lenis) return;
    if (isScrollLocked()) {
      lenis.stop();
    } else {
      lenis.start();
    }
  }, [lenis]);

  // Keep Lenis stopped whenever ANY scroll lock is active
  useEffect(() => {
    return subscribeScrollLock((locked) => {
      const activeLenis = lenisRef.current;
      if (!activeLenis) return;
      if (locked) {
        activeLenis.stop();
      } else {
        activeLenis.start();
      }
    });
  }, []);

  // Automatically acquire/release a reference-counted lock whenever any modal is mounted
  useEffect(() => {
    if (typeof document === "undefined") return;

    const syncModalLock = () => {
      const hasOpenModal = Boolean(document.body.querySelector(OPEN_MODAL_SELECTOR));
      if (hasOpenModal && !observerLockReleaseRef.current) {
        observerLockReleaseRef.current = acquireScrollLock();
      } else if (!hasOpenModal && observerLockReleaseRef.current) {
        const release = observerLockReleaseRef.current;
        observerLockReleaseRef.current = null;
        release();
      }
    };

    const observer = new MutationObserver(syncModalLock);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-modal", "data-modal-closing"],
    });

    syncModalLock();

    return () => {
      observer.disconnect();
      if (observerLockReleaseRef.current) {
        const release = observerLockReleaseRef.current;
        observerLockReleaseRef.current = null;
        release();
      }
    };
  }, []);

  // Re-sync after route navigation so a destination page is never stranded locked
  useEffect(() => {
    if (typeof document === "undefined") return;
    const hasOpenModal = Boolean(document.body.querySelector(OPEN_MODAL_SELECTOR));
    if (!hasOpenModal && observerLockReleaseRef.current) {
      const release = observerLockReleaseRef.current;
      observerLockReleaseRef.current = null;
      release();
    }
    if (!isScrollLocked()) {
      lenisRef.current?.start();
    }
  }, [pathname]);

  return null;
}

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
    if (isScrollLocked()) return;
    if (!activeRef.current) {
      activeRef.current = true;
      document.body.classList.add("is-scrolling");
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(stopScrolling, 70);
  };

  // Track Lenis smooth-scroll momentum coasting after wheel input ends
  useLenis((lenis) => {
    if (!isScrollLocked() && Math.abs(lenis.velocity) > 0.35) {
      markScrolling();
    }
  });

  // Always clear when a modal opens or on route navigation
  useEffect(() => {
    return subscribeScrollLock((locked) => {
      if (locked) stopScrolling();
    });
  }, []);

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

/**
 * Intercepts clicks on same-page `#section` anchor links globally and smoothly glides
 * through Lenis instead of snapping abruptly to the target element.
 */
function GlobalAnchorSmoothScroll() {
  const lenis = useLenis();
  const lenisRef = useRef(lenis);

  useEffect(() => {
    lenisRef.current = lenis;
  }, [lenis]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }

      const targetEl = e.target as HTMLElement | null;
      const anchor = targetEl?.closest<HTMLAnchorElement>("a[href]");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || !rawHref.startsWith("#") || rawHref === "#") return;

      const id = decodeURIComponent(rawHref.slice(1));
      const destination = document.getElementById(id);
      if (!destination) return;

      e.preventDefault();

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const computedMargin = parseFloat(window.getComputedStyle(destination).scrollMarginTop || "0");
      const offset = computedMargin > 0 ? -computedMargin : -96;

      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", `#${encodeURIComponent(id)}`);
      }

      const activeLenis = lenisRef.current;
      if (activeLenis && !activeLenis.isStopped && !activeLenis.isLocked) {
        activeLenis.scrollTo(destination, {
          offset,
          duration: prefersReduced ? 0 : 0.85,
          immediate: prefersReduced,
          easing: EASE_OUT_EXPO,
        });
      } else {
        const top = Math.max(0, destination.getBoundingClientRect().top + window.scrollY + offset);
        window.scrollTo({ top, behavior: prefersReduced ? "auto" : "smooth" });
      }
    };

    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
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
      <GlobalModalScrollLock />
      <GlobalScrollHoverGuard />
      <GlobalAnchorSmoothScroll />
      <BookRouteScrollReset />
      {children}
    </ReactLenis>
  );
}
