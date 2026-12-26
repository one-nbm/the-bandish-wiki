"use client";

import { useState, useEffect, useRef, useCallback, useId, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { submitPublicBandish } from "@/app/actions";
import {
  cleanDevanagariLyrics,
  transliterateDevanagari,
} from "@/utils/devanagariTransliterator";
import AuthFormCard from "./AuthFormCard";
import { useToast } from "./ToastProvider";
import { acquireScrollLock } from "@/utils/scrollLock";
import { CANONICAL_LAY_PRESETS, normalizeTaal } from "@/utils/traditionFormatters";

interface PublicBandishSubmitModalProps {
  isOpen: boolean;
  onClose: () => void;
  isSignedIn: boolean;
  defaultEmail?: string;
  defaultName?: string;
}

const LAY_OPTIONS = CANONICAL_LAY_PRESETS;
const emptySubscribe = () => () => {};

export default function PublicBandishSubmitModal({
  isOpen,
  onClose,
  isSignedIn,
  defaultEmail = "",
  defaultName = "",
}: PublicBandishSubmitModalProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const { showToast } = useToast();

  const [title, setTitle] = useState("");
  const [raag, setRaag] = useState("");
  const [raagAng, setRaagAng] = useState("");
  const [taal, setTaal] = useState("");
  const [lay, setLay] = useState<string[]>(["Madhyalay"]);
  const [composer, setComposer] = useState("");
  const [tradition, setTradition] = useState("");
  const [book, setBook] = useState("");
  const [devanagari, setDevanagari] = useState("");
  const [english, setEnglish] = useState("");
  const [englishEditedManually, setEnglishEditedManually] = useState(false);
  const [submitterName, setSubmitterName] = useState(defaultName);
  const [notes, setNotes] = useState("");
  const [website, setWebsite] = useState(""); // honeypot

  const [submitting, setSubmitting] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const modalCardRef = useRef<HTMLDivElement>(null);
  const idPrefix = useId();

  const isDirty = Boolean(title.trim() || raag.trim() || devanagari.trim() || english.trim());

  const forceClose = useCallback(() => {
    setIsClosing(true);
    setIsVisible(false);
    setTimeout(() => {
      setIsClosing(false);
      onClose();
    }, 200);
  }, [onClose]);

  const handleClose = useCallback(() => {
    if (isDirty && !submitting) {
      if (!window.confirm("Discard your draft bandish submission?")) return;
    }
    forceClose();
  }, [isDirty, submitting, forceClose]);

  useEffect(() => {
    if (!isOpen) return;
    const raf = requestAnimationFrame(() => setIsVisible(true));
    const releaseScrollLock = acquireScrollLock();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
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
    window.addEventListener("keydown", handleKey);
    const timer = setTimeout(() => closeBtnRef.current?.focus(), 60);

    return () => {
      cancelAnimationFrame(raf);
      releaseScrollLock();
      window.removeEventListener("keydown", handleKey);
      clearTimeout(timer);
    };
  }, [isOpen, handleClose]);

  const handleDevanagariChange = (val: string) => {
    setDevanagari(val);
    if (!englishEditedManually) {
      setEnglish(transliterateDevanagari(val));
    }
  };

  const toggleLay = (option: string) => {
    setLay((prev) =>
      prev.includes(option)
        ? prev.length > 1
          ? prev.filter((l) => l !== option)
          : prev
        : [...prev, option]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    const formattedDevanagari = devanagari.trim()
      ? cleanDevanagariLyrics(devanagari)
      : "";

    const res = await submitPublicBandish({
      title,
      raag,
      raag_ang: raagAng,
      taal: normalizeTaal(taal),
      lay,
      composer: composer || "unknown",
      tradition: tradition || "N/A",
      book,
      lyrics: { devanagari: formattedDevanagari, english },
      submitterName,
      submitterEmail: defaultEmail,
      notes,
      website,
    });

    setSubmitting(false);
    if (!res.success) {
      const msg = res.error || "Could not submit bandish.";
      showToast({ type: "error", message: msg });
      return;
    }

    showToast({
      type: "success",
      icon: "publish",
      title: "Bandish Submitted",
      message: `"${title.trim()}" was queued for admin review.`,
    });
    setTitle("");
    setRaag("");
    setRaagAng("");
    setTaal("");
    setComposer("");
    setTradition("");
    setBook("");
    setDevanagari("");
    setEnglish("");
    setEnglishEditedManually(false);
    setNotes("");
    forceClose();
  };

  if (!isClient || !isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${idPrefix}-title`}
      data-modal-closing={isClosing ? "true" : undefined}
    >
      <div
        onClick={handleClose}
        className={`fixed inset-0 bg-gray-900/35 dark:bg-black/70 backdrop-blur-sm transition-opacity duration-200 ${
          isVisible ? "opacity-100" : "opacity-0"
        }`}
      />

      <div
        ref={modalCardRef}
        data-lenis-prevent="true"
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: isVisible ? "scale(1)" : "scale(0.95)",
          opacity: isVisible ? 1 : 0,
          transition: "transform 240ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms ease",
        }}
        className={`relative z-10 w-full ${
          isSignedIn ? "max-w-2xl" : "max-w-[460px]"
        } max-h-[90dvh] overflow-y-auto overscroll-contain m3-scrollbar bg-m3-surface dark:bg-m3-surface-dark rounded-[2rem] p-5 sm:p-8 pb-[max(1.25rem,env(safe-area-inset-bottom))] border border-m3-surface-high dark:border-m3-surface-high-dark`}
      >
        <button
          ref={closeBtnRef}
          type="button"
          onClick={handleClose}
          aria-label={isSignedIn ? "Close bandish submission form" : "Close sign in dialog"}
          className="absolute top-5 right-5 w-11 h-11 flex items-center justify-center rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
        >
          <span className="material-symbols-rounded text-xl" aria-hidden="true">
            close
          </span>
        </button>

        {isSignedIn && (
          <div className="pr-12 mb-5">
            <p className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark mb-1">
              Community Submission
            </p>
            <h2
              id={`${idPrefix}-title`}
              className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white tracking-tight"
              style={{ fontVariationSettings: '"wght" 900, "wdth" 135, "ROND" 50' }}
            >
              Submit a Bandish
            </h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300 font-medium">
              Your composition goes straight to the editorial review queue for verification and publication.
            </p>
          </div>
        )}

        {!isSignedIn ? (
          <AuthFormCard
            redirectPath="/"
            variant="modal"
            headingId={`${idPrefix}-title`}
            signInTitle="Sign in to Submit a Bandish"
          />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            className="hidden"
            aria-hidden="true"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor={`${idPrefix}-btitle`} className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Bandish Title *
              </label>
              <input
                id={`${idPrefix}-btitle`}
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Eri Aali Piya Bina"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white text-base sm:text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
              />
            </div>

            <div>
              <label htmlFor={`${idPrefix}-raag`} className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Raag *
              </label>
              <input
                id={`${idPrefix}-raag`}
                type="text"
                required
                value={raag}
                onChange={(e) => setRaag(e.target.value)}
                placeholder="e.g. Yaman, Chandrakauns"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white text-base sm:text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
              />
            </div>

            <div>
              <label htmlFor={`${idPrefix}-ang`} className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Raag Ang (Optional)
              </label>
              <input
                id={`${idPrefix}-ang`}
                type="text"
                value={raagAng}
                onChange={(e) => setRaagAng(e.target.value)}
                placeholder="e.g. Bageshri Ang, Bhairav Ang"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white text-base sm:text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
              />
            </div>

            <div>
              <label htmlFor={`${idPrefix}-taal`} className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Taal (Comma Separated) *
              </label>
              <input
                id={`${idPrefix}-taal`}
                type="text"
                required
                value={taal}
                onChange={(e) => setTaal(e.target.value)}
                placeholder="e.g. Tintaal or Tintaal, Ektaal"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white text-base sm:text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
              />
            </div>
          </div>

          {/* Lay Selector */}
          <div>
            <span className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
              Lay (Tempo)
            </span>
            <div className="flex flex-wrap gap-2">
              {LAY_OPTIONS.map((opt) => {
                const active = lay.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleLay(opt)}
                    className={`dir-touch-pill min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 border-transparent"
                        : "bg-white dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-300 border-m3-surface-high dark:border-m3-surface-high-dark"
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor={`${idPrefix}-comp`} className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Composer / Mudra
              </label>
              <input
                id={`${idPrefix}-comp`}
                type="text"
                value={composer}
                onChange={(e) => setComposer(e.target.value)}
                placeholder="e.g. Sadarang or unknown"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white text-base sm:text-sm font-medium"
              />
            </div>
            <div>
              <label htmlFor={`${idPrefix}-trad`} className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Gharana / Tradition
              </label>
              <input
                id={`${idPrefix}-trad`}
                type="text"
                value={tradition}
                onChange={(e) => setTradition(e.target.value)}
                placeholder="e.g. Gwalior, Agra"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white text-base sm:text-sm font-medium"
              />
            </div>
            <div>
              <label htmlFor={`${idPrefix}-book`} className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Source Book (Optional)
              </label>
              <input
                id={`${idPrefix}-book`}
                type="text"
                value={book}
                onChange={(e) => setBook(e.target.value)}
                placeholder="e.g. Kramik Pustak Malika"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white text-base sm:text-sm font-medium"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor={`${idPrefix}-dev`} className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Devanagari Lyrics (Sthayi &amp; Antara) *
              </label>
              <textarea
                id={`${idPrefix}-dev`}
                rows={5}
                value={devanagari}
                onChange={(e) => handleDevanagariChange(e.target.value)}
                onBlur={() => {
                  if (/\n\s*\n/.test(devanagari)) {
                    const formatted = cleanDevanagariLyrics(devanagari);
                    if (formatted !== devanagari) {
                      setDevanagari(formatted);
                    }
                    if (!englishEditedManually) {
                      setEnglish(transliterateDevanagari(formatted));
                    }
                  }
                }}
                placeholder="स्थायी और अन्तरा (दो पंक्तियों के बीच खाली पंक्ति रखें)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white text-base sm:text-sm font-medium"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor={`${idPrefix}-eng`} className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                  English Transliteration *
                </label>
                {devanagari.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      const cleaned = cleanDevanagariLyrics(devanagari);
                      setDevanagari(cleaned);
                      setEnglish(transliterateDevanagari(cleaned));
                      setEnglishEditedManually(false);
                    }}
                    className="dir-touch-pill inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:underline cursor-pointer"
                  >
                    Auto-sync
                  </button>
                )}
              </div>
              <textarea
                id={`${idPrefix}-eng`}
                rows={5}
                value={english}
                onChange={(e) => {
                  setEnglish(e.target.value);
                  setEnglishEditedManually(true);
                }}
                placeholder="Auto-filled from Devanagari or type lowercase transliteration"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white text-base sm:text-sm font-medium"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor={`${idPrefix}-sname`} className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Your Name (for Credit)
              </label>
              <input
                id={`${idPrefix}-sname`}
                type="text"
                value={submitterName}
                onChange={(e) => setSubmitterName(e.target.value)}
                placeholder="Optional"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white text-base sm:text-sm font-medium"
              />
            </div>
            <div>
              <label htmlFor={`${idPrefix}-semail`} className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
                Account Email
              </label>
              <input
                id={`${idPrefix}-semail`}
                type="email"
                value={defaultEmail}
                readOnly
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-m3-surface-container dark:bg-m3-surface-high-dark/60 border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300 text-sm font-medium cursor-not-allowed"
              />
            </div>
          </div>

          <div>
            <label htmlFor={`${idPrefix}-notes`} className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5">
              Source Notes (Optional)
            </label>
            <input
              id={`${idPrefix}-notes`}
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Learned from Pt. X, or YouTube link for reference"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white text-base sm:text-sm font-medium"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 font-bold text-sm hover:opacity-85 cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-6 py-2.5 rounded-full bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 font-bold text-sm transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-2"
            >
              <span className="material-symbols-rounded text-lg" aria-hidden="true">
                send
              </span>
              <span>{submitting ? "Submitting..." : "Submit for Review"}</span>
            </button>
          </div>
        </form>
        )}
      </div>
    </div>,
    document.body
  );
}
