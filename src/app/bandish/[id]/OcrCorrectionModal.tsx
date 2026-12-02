"use client";

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useId,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useTheme } from "@/app/ThemeProvider";
import {
  UserRole,
  updateBandishSecurely,
  submitOcrCorrectionReport,
} from "@/app/actions";
import { transliterateDevanagari } from "@/utils/devanagariTransliterator";

interface OcrCorrectionModalProps {
  bandishId: string;
  bandishTitle: string;
  initialDevanagari: string;
  initialEnglish: string;
  userRole: UserRole;
}

const emptySubscribe = () => () => {};

export default function OcrCorrectionModal({
  bandishId,
  bandishTitle,
  initialDevanagari,
  initialEnglish,
  userRole,
}: OcrCorrectionModalProps) {
  const router = useRouter();
  const { isDarkMode } = useTheme();
  const titleId = useId();
  const devanagariId = useId();
  const englishId = useId();
  const notesId = useId();
  const nameId = useId();

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isAdmin = userRole === "admin";

  const [isOpen, setIsOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [morphOffset, setMorphOffset] = useState<{
    dx: number;
    dy: number;
    scale: number;
  } | null>(null);
  const [morphSettled, setMorphSettled] = useState(false);

  const [devanagari, setDevanagari] = useState(initialDevanagari);
  const [english, setEnglish] = useState(initialEnglish);
  const [markHumanVerified, setMarkHumanVerified] = useState(true);
  const [notes, setNotes] = useState("");
  const [reporterName, setReporterName] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    type: "error" | "success";
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstFieldRef = useRef<HTMLTextAreaElement>(null);

  const isDirty =
    devanagari !== initialDevanagari ||
    english !== initialEnglish ||
    notes.trim().length > 0;

  const openModal = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const dx = rect.left + rect.width / 2 - vw / 2;
      const dy = rect.top + rect.height / 2 - vh / 2;
      const scale = Math.max(0.25, Math.min(0.85, rect.width / Math.min(vw * 0.9, 672)));
      setMorphOffset({ dx, dy, scale });
    } else {
      setMorphOffset(null);
    }

    setDevanagari(initialDevanagari);
    setEnglish(initialEnglish);
    setMarkHumanVerified(true);
    setNotes("");
    setFeedback(null);
    setShowDiscardConfirm(false);
    setMorphSettled(false);
    setIsClosing(false);
    setIsOpen(true);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setMorphSettled(true);
      });
    });
  };

  const forceClose = useCallback(() => {
    setIsClosing(true);
    setMorphSettled(false);
    setShowDiscardConfirm(false);
    setTimeout(() => {
      setIsOpen(false);
      setIsClosing(false);
      setFeedback(null);
      triggerRef.current?.focus();
    }, 240);
  }, []);

  const requestClose = useCallback(() => {
    if (isSubmitting) return;
    if (isDirty && feedback?.type !== "success") {
      setShowDiscardConfirm(true);
      return;
    }
    forceClose();
  }, [isDirty, isSubmitting, feedback?.type, forceClose]);

  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    document.body.style.overflow = "hidden";

    const focusTimer = setTimeout(() => {
      firstFieldRef.current?.focus();
    }, 40);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (showDiscardConfirm) {
          setShowDiscardConfirm(false);
        } else {
          requestClose();
        }
        return;
      }

      if (e.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]):not([tabindex="-1"]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
    };
  }, [isOpen, showDiscardConfirm, requestClose]);

  const handleAutoTransliterate = () => {
    if (!devanagari.trim()) return;
    setEnglish(transliterateDevanagari(devanagari));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFeedback(null);

    try {
      if (isAdmin) {
        const result = await updateBandishSecurely(bandishId, {
          lyrics: {
            devanagari: devanagari.trim(),
            english: english.trim(),
          },
          source_type: markHumanVerified ? "human" : "ocr",
        });

        if (!result.success) {
          throw new Error(result.error || "Failed to update lyrics.");
        }

        setFeedback({
          message: markHumanVerified
            ? "Lyrics saved and marked as Human-verified!"
            : "Lyrics updated successfully.",
          type: "success",
        });
        router.refresh();
        setTimeout(() => forceClose(), 1100);
      } else {
        const result = await submitOcrCorrectionReport(bandishId, {
          devanagari,
          english,
          notes,
          reporterName,
          website,
        });

        if (!result.success) {
          throw new Error(result.error || "Could not submit your correction.");
        }

        setFeedback({
          message:
            "Thank you! Your OCR correction has been queued for an editor to review.",
          type: "success",
        });
        setTimeout(() => forceClose(), 1600);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.";
      setFeedback({ message: msg, type: "error" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const modalTransformStyle: React.CSSProperties =
    morphOffset && !morphSettled
      ? {
          transform: `translate(${morphOffset.dx}px, ${morphOffset.dy}px) scale(${morphOffset.scale})`,
          opacity: 0.15,
        }
      : {
          transform: "translate(0px, 0px) scale(1)",
          opacity: 1,
        };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openModal}
        className={`inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-full text-xs sm:text-sm font-bold border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
          isOpen ? "opacity-0 pointer-events-none" : "opacity-100"
        } ${
          isAdmin
            ? "bg-m3-primary/10 hover:bg-m3-primary/20 dark:bg-m3-primary-dark/15 dark:hover:bg-m3-primary-dark/25 text-m3-primary dark:text-m3-primary-dark border-m3-primary/30 dark:border-m3-primary-dark/30"
            : "bg-m3-surface-container hover:bg-m3-surface-high dark:bg-m3-surface-container-dark dark:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark"
        }`}
      >
        <span className="material-symbols-rounded text-base" aria-hidden="true">
          {isAdmin ? "edit_note" : "flag"}
        </span>
        <span>{isAdmin ? "Edit / Verify Lyrics" : "Report OCR Typo"}</span>
      </button>

      {isOpen &&
        mounted &&
        createPortal(
          <div className={isDarkMode ? "dark" : ""}>
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 text-left"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              onClick={requestClose}
            >
              {/* Blur backdrop (no transform!) */}
              <div
                className={`absolute inset-0 bg-gray-950/55 backdrop-blur-sm transition-opacity duration-200 ${
                  morphSettled && !isClosing ? "opacity-100" : "opacity-0"
                }`}
              />

              <div
                ref={dialogRef}
                data-lenis-prevent="true"
                style={modalTransformStyle}
                className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto overscroll-contain bg-m3-surface dark:bg-m3-surface-dark rounded-[2rem] p-6 sm:p-8 border border-m3-surface-high dark:border-m3-surface-high-dark m3-scrollbar transition-[transform,opacity] duration-250 ease-[cubic-bezier(0.2,0,0,1)]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-4 mb-6">
                  <div>
                    <h2
                      id={titleId}
                      className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white"
                      style={{ fontVariationSettings: '"wght" 900, "wdth" 130, "ROND" 50' }}
                    >
                      {isAdmin ? "Edit & Verify OCR Lyrics" : "Report an OCR Typo"}
                    </h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                      {isAdmin
                        ? `Correct any misread Devanagari syllables for "${bandishTitle}" and upgrade provenance to Human-verified.`
                        : `Spotted a misread matra or syllable in "${bandishTitle}"? Edit the line below or describe the fix — an editor will review it.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={requestClose}
                    aria-label="Close modal"
                    className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-900 dark:text-white hover:bg-m3-surface-high dark:hover:bg-m3-surface-container-dark transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                  >
                    <span className="material-symbols-rounded" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>

                {showDiscardConfirm && (
                  <div
                    role="alertdialog"
                    aria-label="Confirm discard unsaved changes"
                    className="mb-5 p-4 rounded-2xl border border-m3-error/30 dark:border-m3-error-dark/30 bg-m3-error/5 dark:bg-m3-error-dark/10 flex flex-wrap items-center justify-between gap-3"
                  >
                    <p className="text-sm font-bold text-gray-900 dark:text-white">
                      Discard your unsaved changes?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowDiscardConfirm(false)}
                        className="px-4 min-h-[40px] rounded-full text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200"
                      >
                        Keep Editing
                      </button>
                      <button
                        type="button"
                        onClick={forceClose}
                        className="px-4 min-h-[40px] rounded-full text-xs font-bold bg-m3-error dark:bg-m3-error-dark text-white dark:text-m3-surface-dark"
                      >
                        Discard
                      </button>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                  {/* Honeypot field for bots */}
                  <input
                    type="text"
                    name="website"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    className="hidden"
                  />

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <label
                        htmlFor={devanagariId}
                        className="block text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark"
                      >
                        Devanagari Lyrics
                      </label>
                      <button
                        type="button"
                        onClick={handleAutoTransliterate}
                        className="inline-flex items-center gap-1 text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:underline"
                      >
                        <span className="material-symbols-rounded text-sm" aria-hidden="true">
                          translate
                        </span>
                        Auto-sync transliteration
                      </button>
                    </div>
                    <textarea
                      ref={firstFieldRef}
                      id={devanagariId}
                      rows={5}
                      value={devanagari}
                      onChange={(e) => setDevanagari(e.target.value)}
                      className="w-full bg-m3-surface-container dark:bg-m3-surface-container-dark text-gray-900 dark:text-white px-4 py-3 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark text-base leading-relaxed focus:outline-none focus:ring-2 focus:ring-m3-primary dark:focus:ring-m3-primary-dark"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={englishId}
                      className="block text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark mb-2"
                    >
                      Transliteration
                    </label>
                    <textarea
                      id={englishId}
                      rows={5}
                      value={english}
                      onChange={(e) => setEnglish(e.target.value)}
                      className="w-full bg-m3-surface-container dark:bg-m3-surface-container-dark text-gray-900 dark:text-white px-4 py-3 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark text-base leading-relaxed focus:outline-none focus:ring-2 focus:ring-m3-primary dark:focus:ring-m3-primary-dark"
                    />
                  </div>

                  {isAdmin ? (
                    <label className="flex items-center gap-3 p-4 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface-container/60 dark:bg-m3-surface-container-dark cursor-pointer">
                      <input
                        type="checkbox"
                        checked={markHumanVerified}
                        onChange={(e) => setMarkHumanVerified(e.target.checked)}
                        className="w-5 h-5 accent-m3-primary rounded"
                      />
                      <div>
                        <span className="block text-sm font-bold text-gray-900 dark:text-white">
                          Upgrade provenance to &ldquo;Human-verified&rdquo;
                        </span>
                        <span className="block text-xs text-gray-600 dark:text-gray-400">
                          Removes the OCR accuracy warning while keeping the source book scan visible below.
                        </span>
                      </div>
                    </label>
                  ) : (
                    <>
                      <div>
                        <label
                          htmlFor={notesId}
                          className="block text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark mb-2"
                        >
                          What needs fixing? (Optional if you edited lines above)
                        </label>
                        <textarea
                          id={notesId}
                          rows={2}
                          placeholder="e.g. Line 2 says 'नकसो' but the scan reads 'निकसो' (nikaso)."
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          className="w-full bg-m3-surface-container dark:bg-m3-surface-container-dark text-gray-900 dark:text-white px-4 py-3 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark text-sm focus:outline-none focus:ring-2 focus:ring-m3-primary dark:focus:ring-m3-primary-dark placeholder-gray-500 dark:placeholder-gray-400"
                        />
                      </div>

                      {userRole === "viewer" && (
                        <div>
                          <label
                            htmlFor={nameId}
                            className="block text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark mb-2"
                          >
                            Your Name (Optional)
                          </label>
                          <input
                            id={nameId}
                            type="text"
                            placeholder="e.g. Meera S."
                            value={reporterName}
                            onChange={(e) => setReporterName(e.target.value)}
                            className="w-full bg-m3-surface-container dark:bg-m3-surface-container-dark text-gray-900 dark:text-white px-4 py-3 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark text-sm focus:outline-none focus:ring-2 focus:ring-m3-primary dark:focus:ring-m3-primary-dark placeholder-gray-500 dark:placeholder-gray-400"
                          />
                        </div>
                      )}
                    </>
                  )}

                  {feedback && (
                    <div
                      role={feedback.type === "error" ? "alert" : "status"}
                      className={`p-4 rounded-2xl border text-sm font-bold flex items-center gap-2.5 ${
                        feedback.type === "error"
                          ? "bg-m3-error dark:bg-m3-error-dark text-white dark:text-m3-surface-dark border-m3-error dark:border-m3-error-dark"
                          : "bg-emerald-700 dark:bg-emerald-400 text-white dark:text-gray-950 border-emerald-700 dark:border-emerald-400"
                      }`}
                    >
                      <span className="material-symbols-rounded text-lg shrink-0" aria-hidden="true">
                        {feedback.type === "error" ? "error" : "check_circle"}
                      </span>
                      <span>{feedback.message}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={requestClose}
                      disabled={isSubmitting}
                      className="px-6 min-h-[44px] rounded-full font-bold text-sm text-gray-700 dark:text-gray-300 bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-high-dark transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="inline-flex items-center justify-center gap-2 px-7 min-h-[44px] rounded-full font-bold text-sm bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 transition-colors disabled:opacity-50"
                    >
                      <span className="material-symbols-rounded text-lg" aria-hidden="true">
                        {isAdmin ? "save" : "send"}
                      </span>
                      <span>
                        {isSubmitting
                          ? isAdmin
                            ? "Saving..."
                            : "Submitting..."
                          : isAdmin
                          ? "Save Changes"
                          : "Submit Correction"}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
