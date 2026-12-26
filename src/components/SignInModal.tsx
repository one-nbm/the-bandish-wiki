"use client";

import { useState, useRef, useEffect, useCallback, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import AuthFormCard from "./AuthFormCard";
import { acquireScrollLock } from "@/utils/scrollLock";

interface SignInModalProps {
  /** Optional button label override (defaults to "Sign In"). */
  label?: string;
  /** Optional custom button styling class. */
  triggerClassName?: string;
  /** Optional explicit redirect path after sign-in. */
  redirectPath?: string;
}

interface MorphRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const emptySubscribe = () => () => {};

export default function SignInModal({
  label = "Sign In",
  triggerClassName,
  redirectPath,
}: SignInModalProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [isOpen, setIsOpen] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [morphStyle, setMorphStyle] = useState<React.CSSProperties>({});

  const triggerRef = useRef<HTMLButtonElement>(null);
  const modalCardRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const originRectRef = useRef<MorphRect | null>(null);

  const computeTransformFromOrigin = useCallback((origin: MorphRect | null) => {
    if (!origin || typeof window === "undefined") {
      return { transform: "scale(0.94) translateY(8px)", opacity: 0 };
    }
    const targetW = Math.min(460, window.innerWidth - 32);
    const targetH = 540;
    const targetLeft = (window.innerWidth - targetW) / 2;
    const targetTop = (window.innerHeight - targetH) / 2;

    const dx = origin.left + origin.width / 2 - (targetLeft + targetW / 2);
    const dy = origin.top + origin.height / 2 - (targetTop + targetH / 2);
    const sx = Math.max(0.25, Math.min(0.95, origin.width / targetW));
    const sy = Math.max(0.15, Math.min(0.95, origin.height / targetH));

    return {
      transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
      opacity: 0,
    };
  }, []);

  const openModal = () => {
    if (triggerRef.current) {
      const r = triggerRef.current.getBoundingClientRect();
      originRectRef.current = { top: r.top, left: r.left, width: r.width, height: r.height };
    } else {
      originRectRef.current = null;
    }

    setIsClosing(false);
    setMorphStyle(computeTransformFromOrigin(originRectRef.current));
    setIsOpen(true);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setIsVisible(true);
        setMorphStyle({ transform: "translate(0px, 0px) scale(1, 1)", opacity: 1 });
      });
    });
  };

  const closeModal = useCallback(() => {
    setIsClosing(true);
    setIsVisible(false);
    setMorphStyle(computeTransformFromOrigin(originRectRef.current));
    setTimeout(() => {
      setIsOpen(false);
      setIsClosing(false);
      triggerRef.current?.focus({ preventScroll: true });
    }, 260);
  }, [computeTransformFromOrigin]);

  // Escape key & scroll lock while open
  useEffect(() => {
    if (!isOpen) return;

    const releaseScrollLock = acquireScrollLock();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeModal();
        return;
      }
      if (e.key === "Tab" && modalCardRef.current) {
        const focusables = modalCardRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    const focusTimer = setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 60);

    return () => {
      releaseScrollLock();
      window.removeEventListener("keydown", handleKeyDown);
      clearTimeout(focusTimer);
    };
  }, [isOpen, closeModal]);

  return (
    <>
      {/* Trigger Button (hidden while modal is open per morphing modal rules) */}
      <button
        ref={triggerRef}
        type="button"
        onClick={openModal}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className={
          triggerClassName ||
          `flex items-center justify-center gap-1.5 sm:gap-2 min-h-[44px] sm:min-h-[40px] px-4 py-2 sm:px-5 sm:py-2.5 bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 rounded-full font-bold text-sm sm:text-base transition-all duration-300 active:scale-95 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2 ${
            isOpen ? "opacity-0 pointer-events-none" : "opacity-100"
          }`
        }
      >
        <span className="material-symbols-rounded text-[1.15rem] sm:text-[1.25rem]" aria-hidden="true">
          login
        </span>
        <span>{label}</span>
      </button>

      {/* Portaled Morphing Modal (z-50, flat border, no shadow, blur isolated from transform) */}
      {isClient &&
        isOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label="Sign in to The Bandish Wiki"
            data-modal-closing={isClosing ? "true" : undefined}
          >
            {/* Backdrop — no transform on blur container */}
            <div
              onClick={closeModal}
              className={`fixed inset-0 bg-gray-900/35 dark:bg-black/70 backdrop-blur-sm transition-opacity duration-250 ${
                isVisible ? "opacity-100" : "opacity-0"
              }`}
            />

            {/* Modal Card */}
            <div
              ref={modalCardRef}
              data-lenis-prevent="true"
              onClick={(e) => e.stopPropagation()}
              style={{
                ...morphStyle,
                transition: "transform 280ms cubic-bezier(0.16, 1, 0.3, 1), opacity 220ms ease",
              }}
              className="relative z-10 w-full max-w-[460px] max-h-[90dvh] overflow-y-auto overscroll-contain m3-scrollbar bg-m3-surface dark:bg-m3-surface-dark rounded-[2rem] p-5 sm:p-8 pb-[max(1.25rem,env(safe-area-inset-bottom))] border border-m3-surface-high dark:border-m3-surface-high-dark"
            >
              <button
                ref={closeBtnRef}
                type="button"
                onClick={closeModal}
                aria-label="Close sign in dialog"
                className="absolute top-5 right-5 w-11 h-11 flex items-center justify-center bg-m3-surface-container dark:bg-m3-surface-high-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-container-dark text-gray-900 dark:text-white rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
              >
                <span className="material-symbols-rounded text-xl" aria-hidden="true">
                  close
                </span>
              </button>

              <AuthFormCard
                variant="modal"
                redirectPath={redirectPath}
                onAuthSuccess={closeModal}
              />
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
