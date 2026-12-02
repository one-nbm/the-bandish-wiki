"use client";

import React, { useState, useEffect, useRef, useId, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  addBandishLyricVersion,
  updateBandishLyricVersion,
  type BandishLyricVersion,
  type UserRole,
} from "@/app/actions";
import { transliterateDevanagari } from "@/utils/devanagariTransliterator";

interface LyricVersionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  bandishId: string;
  bandishTitle: string;
  userRole: UserRole;
  editingVersion?: BandishLyricVersion | null;
  onSaved: (version: BandishLyricVersion, queued: boolean, isEdit: boolean) => void;
}

const emptySubscribe = () => () => {};

export default function LyricVersionFormModal({
  isOpen,
  onClose,
  bandishId,
  bandishTitle,
  userRole,
  editingVersion = null,
  onSaved,
}: LyricVersionFormModalProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isEdit = Boolean(editingVersion);
  const [label, setLabel] = useState(editingVersion?.label || "");
  const [sourceBook, setSourceBook] = useState(editingVersion?.source_book || "");
  const [sourcePage, setSourcePage] = useState(editingVersion?.source_page || "");
  const [devanagari, setDevanagari] = useState(editingVersion?.devanagari || "");
  const [english, setEnglish] = useState(editingVersion?.english || "");
  const [englishEditedManually, setEnglishEditedManually] = useState(
    Boolean(editingVersion?.english)
  );
  const [notes, setNotes] = useState(editingVersion?.notes || "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const idPrefix = useId();

  useEffect(() => {
    if (!isOpen) return;
    const raf = requestAnimationFrame(() => setIsVisible(true));
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setIsVisible(false);
        setTimeout(onClose, 180);
      }
    };
    window.addEventListener("keydown", handleKey);
    const timer = setTimeout(() => closeBtnRef.current?.focus(), 60);

    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
      clearTimeout(timer);
    };
  }, [isOpen, onClose]);

  const handleRequestClose = () => {
    setIsVisible(false);
    setTimeout(onClose, 180);
  };

  const handleDevanagariChange = (val: string) => {
    setDevanagari(val);
    if (!englishEditedManually) {
      setEnglish(transliterateDevanagari(val));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    if (isEdit && editingVersion) {
      const res = await updateBandishLyricVersion(bandishId, editingVersion.id, {
        label,
        devanagari,
        english,
        source_book: sourceBook,
        source_page: sourcePage,
        notes,
      });
      setSubmitting(false);
      if (!res.success || !res.version) {
        setError(res.error || "Could not update lyric version.");
        return;
      }
      onSaved(res.version, false, true);
      handleRequestClose();
      return;
    }

    const res = await addBandishLyricVersion(bandishId, {
      label,
      devanagari,
      english,
      source_book: sourceBook,
      source_page: sourcePage,
      notes,
    });
    setSubmitting(false);
    if (!res.success || !res.version) {
      setError(res.error || "Could not save lyric version.");
      return;
    }
    onSaved(res.version, Boolean(res.queued), false);
    handleRequestClose();
  };

  if (!isClient || !isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${idPrefix}-title`}
    >
      {/* Flat backdrop — no transform on blur container */}
      <div
        onClick={handleRequestClose}
        className={`fixed inset-0 bg-gray-900/35 dark:bg-black/70 backdrop-blur-sm transition-opacity duration-200 ${
          isVisible ? "opacity-100" : "opacity-0"
        }`}
      />

      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: isVisible ? "scale(1)" : "scale(0.96)",
          opacity: isVisible ? 1 : 0,
          transition: "transform 220ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease",
        }}
        className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto m3-scrollbar bg-m3-surface dark:bg-m3-surface-dark rounded-[2rem] p-6 sm:p-8 border border-m3-surface-high dark:border-m3-surface-high-dark"
      >
        <button
          ref={closeBtnRef}
          type="button"
          onClick={handleRequestClose}
          aria-label="Close lyric version form"
          className="absolute top-5 right-5 w-11 h-11 flex items-center justify-center rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white hover:opacity-80 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
        >
          <span className="material-symbols-rounded text-xl" aria-hidden="true">
            close
          </span>
        </button>

        <div className="pr-12 mb-5">
          <p className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark mb-1">
            {isEdit ? "Edit Alternate Version" : "Alternate Lyric Version"}
          </p>
          <h2
            id={`${idPrefix}-title`}
            className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white tracking-tight text-balance"
            style={{ fontVariationSettings: '"wght" 900, "wdth" 135, "ROND" 50' }}
          >
            {bandishTitle}
          </h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-300 font-medium">
            {userRole === "admin"
              ? "Document an alternate gharana or book text for this composition. Changes publish immediately."
              : "Suggest an alternate gharana or book text. Your version will be queued for editorial review."}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 p-3.5 rounded-2xl bg-m3-error/10 dark:bg-m3-error-dark/15 border border-m3-error/30 dark:border-m3-error-dark/35 text-m3-error dark:text-m3-error-dark text-sm font-semibold flex items-start gap-2"
          >
            <span className="material-symbols-rounded text-lg shrink-0 mt-0.5" aria-hidden="true">
              error
            </span>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-3">
              <label
                htmlFor={`${idPrefix}-label`}
                className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5"
              >
                Version Label *
              </label>
              <input
                id={`${idPrefix}-label`}
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Agra Gharana, Kramik Pustak Malika, Pt. Bhimsen Joshi"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor={`${idPrefix}-book`}
                className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5"
              >
                Source Book / Tradition (Optional)
              </label>
              <input
                id={`${idPrefix}-book`}
                type="text"
                value={sourceBook}
                onChange={(e) => setSourceBook(e.target.value)}
                placeholder="e.g. Kramik Pustak Malika"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
              />
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-page`}
                className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5"
              >
                Page (Optional)
              </label>
              <input
                id={`${idPrefix}-page`}
                type="text"
                value={sourcePage}
                onChange={(e) => setSourcePage(e.target.value)}
                placeholder="e.g. Vol. 2, p. 81"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor={`${idPrefix}-dev`}
                className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5"
              >
                Devanagari Lyrics
              </label>
              <textarea
                id={`${idPrefix}-dev`}
                rows={6}
                value={devanagari}
                onChange={(e) => handleDevanagariChange(e.target.value)}
                placeholder="स्थायी और अन्तरा (दो पंक्तियों के बीच खाली पंक्ति रखें)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor={`${idPrefix}-eng`}
                  className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300"
                >
                  English Transliteration
                </label>
                {devanagari.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setEnglish(transliterateDevanagari(devanagari));
                      setEnglishEditedManually(false);
                    }}
                    className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:underline cursor-pointer"
                  >
                    Auto-sync
                  </button>
                )}
              </div>
              <textarea
                id={`${idPrefix}-eng`}
                rows={6}
                value={english}
                onChange={(e) => {
                  setEnglish(e.target.value);
                  setEnglishEditedManually(true);
                }}
                placeholder="Auto-filled from Devanagari or enter lowercase transliteration"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-notes`}
              className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5"
            >
              Notes on Differences (Optional)
            </label>
            <input
              id={`${idPrefix}-notes`}
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Different antara sung in Jaipur-Atrauli recitals"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleRequestClose}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 font-bold text-sm hover:opacity-85 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-6 py-2.5 rounded-full bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 font-bold text-sm transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-2"
            >
              <span className="material-symbols-rounded text-lg" aria-hidden="true">
                {isEdit ? "save" : "add_circle"}
              </span>
              <span>
                {submitting
                  ? "Saving..."
                  : isEdit
                  ? "Save Version"
                  : userRole === "admin"
                  ? "Add Lyric Version"
                  : "Submit Version for Review"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
