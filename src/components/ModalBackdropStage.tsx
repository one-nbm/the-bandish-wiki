"use client";

import React, { useEffect, useRef } from "react";

const OPEN_MODAL_SELECTOR = '[aria-modal="true"]:not([data-modal-closing="true"])';
const ZOOM_SCALE = "scale(0.95)";
const ZOOM_TRANSITION = "transform 320ms cubic-bezier(0.22, 1, 0.36, 1)";
const EXIT_CLEANUP_MS = 360;

/**
 * Gently zooms out the underlying page shell (`0.95x`) when any accessible modal is open,
 * while leaving `transform` unset at rest so sticky headers and progressive
 * `backdrop-filter` (`Glur`) stacking contexts remain intact.
 */
export default function ModalBackdropStage({
  children,
}: {
  children: React.ReactNode;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const isZoomedRef = useRef(false);
  const cleanupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinnedStickiesRef = useRef<Array<{ node: HTMLElement; prevTransform: string }>>([]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof document === "undefined" || typeof window === "undefined") {
      return;
    }

    const clearCleanupTimer = () => {
      if (cleanupTimerRef.current) {
        clearTimeout(cleanupTimerRef.current);
        cleanupTimerRef.current = null;
      }
    };

    const releasePinnedStickies = () => {
      for (const entry of pinnedStickiesRef.current) {
        entry.node.style.transform = entry.prevTransform;
      }
      pinnedStickiesRef.current = [];
    };

    const clearStageTransform = () => {
      clearCleanupTimer();
      releasePinnedStickies();
      el.style.transform = "";
      el.style.transformOrigin = "";
      el.style.transition = "";
    };

    const freezeStickyHeaders = () => {
      releasePinnedStickies();
      const stickyNodes = Array.from(el.querySelectorAll<HTMLElement>(".sticky"));
      if (stickyNodes.length === 0) return;

      // Applying scale(1) un-sticks descendant sticky elements inside the stage so we
      // can compute how far each active sticky header should remain pinned during zoom.
      el.style.transform = "scale(1)";

      stickyNodes.forEach((node) => {
        const computedTop = parseFloat(window.getComputedStyle(node).top);
        const stickyTopOffset = Number.isFinite(computedTop) ? computedTop : 0;
        const rect = node.getBoundingClientRect();
        const unpinnedTop = rect.top;

        if (unpinnedTop < stickyTopOffset - 1) {
          const parentRect = node.parentElement?.getBoundingClientRect();
          const maxDelta = parentRect
            ? Math.max(0, Math.floor(parentRect.bottom - (unpinnedTop + rect.height)))
            : Number.POSITIVE_INFINITY;
          const delta = Math.min(Math.round(stickyTopOffset - unpinnedTop), maxDelta);

          if (delta > 4) {
            pinnedStickiesRef.current.push({
              node,
              prevTransform: node.style.transform,
            });
            node.style.transform = node.style.transform
              ? `${node.style.transform} translateY(${delta}px)`
              : `translateY(${delta}px)`;
          }
        }
      });
    };

    const syncStage = () => {
      const hasOpenModal = Boolean(document.body.querySelector(OPEN_MODAL_SELECTOR));

      if (hasOpenModal && !isZoomedRef.current) {
        isZoomedRef.current = true;
        clearCleanupTimer();

        const viewportCenterY = Math.round(window.scrollY + window.innerHeight * 0.5);
        el.style.transformOrigin = `50% ${viewportCenterY}px`;
        el.style.transition = ZOOM_TRANSITION;

        if (!el.style.transform || el.style.transform === "none") {
          freezeStickyHeaders();
          // Commit scale(1) before zooming out so CSS transitions smoothly from rest.
          el.style.transform = "scale(1)";
          el.getBoundingClientRect();
        }
        el.style.transform = ZOOM_SCALE;
      } else if (!hasOpenModal && isZoomedRef.current) {
        isZoomedRef.current = false;
        el.style.transition = ZOOM_TRANSITION;
        el.style.transform = "scale(1)";
        clearCleanupTimer();
        cleanupTimerRef.current = setTimeout(() => {
          if (!isZoomedRef.current) {
            clearStageTransform();
          }
        }, EXIT_CLEANUP_MS);
      }
    };

    const handleTransitionEnd = (e: TransitionEvent) => {
      if (e.target === el && e.propertyName === "transform" && !isZoomedRef.current) {
        clearStageTransform();
      }
    };

    const observer = new MutationObserver(syncStage);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-modal", "data-modal-closing"],
    });

    el.addEventListener("transitionend", handleTransitionEnd);
    syncStage();

    return () => {
      observer.disconnect();
      el.removeEventListener("transitionend", handleTransitionEnd);
      clearStageTransform();
    };
  }, []);

  return (
    <div ref={stageRef} className="w-full min-h-screen flex flex-col">
      {children}
    </div>
  );
}
