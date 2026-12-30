"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  getBandishMergeCandidates,
  mergeBandishes,
  type BandishMergeCandidate,
} from "@/app/actions";
import { usePreferences } from "@/components/PreferencesProvider";
import { useToast } from "@/components/ToastProvider";
import { acquireScrollLock } from "@/utils/scrollLock";

export interface MergeBandishSummary {
  id: string;
  title: string;
  raag: string;
  taal?: string | null;
  lay?: string[] | string | null;
  composer?: string | null;
  tradition?: string | string[] | null;
  book?: string | null;
  source_page?: string | null;
  source_type?: "human" | "ocr" | null;
  scan_image_url?: string | null;
  is_published?: boolean | null;
  contributor?: string | null;
  notes?: string | null;
  lyrics?: {
    devanagari?: string | null;
    english?: string | null;
  } | null;
  lyric_versions_count?: number;
  renditions_count?: number;
}

interface MergeBandishModalProps {
  isOpen: boolean;
  bandish: MergeBandishSummary | null;
  onClose: () => void;
  onMerged: (result: {
    targetBandish: Record<string, unknown>;
    addedVersionId: string;
    deletedSourceId: string;
  }) => void;
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

function deriveDefaultVersionLabel(source: MergeBandishSummary): string {
  const book = (source.book || "").trim();
  const page = (source.source_page || "").trim();
  if (book && book.toLowerCase() !== "n/a" && book.toLowerCase() !== "unknown") {
    if (page) {
      const normalizedPage = /^(vol\.|p\.|pp\.|page\b)/i.test(page) ? page : `p. ${page}`;
      return `${book} (${normalizedPage})`;
    }
    return book;
  }
  const rawTradition = Array.isArray(source.tradition)
    ? source.tradition.filter(Boolean).join(", ")
    : source.tradition || "";
  const tradition = rawTradition.trim();
  if (
    tradition &&
    tradition.toLowerCase() !== "traditional" &&
    tradition.toLowerCase() !== "n/a" &&
    tradition.toLowerCase() !== "unknown"
  ) {
    return `${tradition} Version`;
  }
  const taal = (source.taal || "").trim();
  if (taal) {
    return `${source.title} (${taal})`;
  }
  return source.title || "Alternate Version";
}

function getLyricSnippet(
  lyrics: { devanagari?: string | null; english?: string | null } | null | undefined,
  preferredLang: "english" | "devanagari"
): string {
  const dev = (lyrics?.devanagari || "").trim();
  const eng = (lyrics?.english || "").trim();
  const primary = preferredLang === "devanagari" ? dev || eng : eng || dev;
  if (!primary) return "No lyrics recorded";
  return primary
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(" / ");
}

function formatMetaLine(item: MergeBandishSummary): string {
  const parts: string[] = [];
  if (item.raag) parts.push(item.raag);
  if (item.taal) parts.push(item.taal);
  const layList = Array.isArray(item.lay)
    ? item.lay.filter(Boolean)
    : typeof item.lay === "string" && item.lay.trim()
      ? [item.lay.trim()]
      : [];
  if (layList.length > 0) parts.push(layList.join(" / "));
  if (item.book && item.book.trim().toLowerCase() !== "n/a") {
    parts.push(
      item.source_page ? `${item.book.trim()} (${item.source_page.trim()})` : item.book.trim()
    );
  }
  return parts.join(" · ");
}

export default function MergeBandishModal({
  isOpen,
  bandish,
  onClose,
  onMerged,
}: MergeBandishModalProps) {
  const { language } = usePreferences();
  const { showToast } = useToast();
  const titleId = useId();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [candidates, setCandidates] = useState<BandishMergeCandidate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedPartner, setSelectedPartner] = useState<BandishMergeCandidate | null>(null);
  const [keepCurrentAsPrimary, setKeepCurrentAsPrimary] = useState(true);
  const [versionLabel, setVersionLabel] = useState("");
  const [labelEditedManually, setLabelEditedManually] = useState(false);
  const [mergeNotes, setMergeNotes] = useState("");
  const [publishVersion, setPublishVersion] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Scroll lock while modal is open
  useEffect(() => {
    if (!isOpen) return;
    return acquireScrollLock();
  }, [isOpen]);

  // Reset modal state whenever opened for a bandish
  useEffect(() => {
    if (!isOpen || !bandish) return;
    setSearchQuery("");
    setSelectedPartner(null);
    setKeepCurrentAsPrimary(true);
    setVersionLabel("");
    setLabelEditedManually(false);
    setMergeNotes("");
    setPublishVersion(true);
    setSubmitError(null);
    setLoadError(null);
  }, [isOpen, bandish]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isOpen, isSubmitting, onClose]);

  // Fetch same-raag candidates immediately, and cross-archive results on debounced search
  useEffect(() => {
    if (!isOpen || !bandish) return;
    let cancelled = false;
    const trimmed = searchQuery.trim();
    const delay = trimmed.length >= 2 ? 220 : 0;

    const timer = setTimeout(async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const res = await getBandishMergeCandidates(
          bandish.id,
          trimmed.length >= 2 ? trimmed : undefined
        );
        if (cancelled) return;
        if (!res.success) {
          setLoadError(res.error || "Failed to load bandishes.");
          setCandidates([]);
        } else {
          setCandidates(res.candidates || []);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError((err as Error).message || "Failed to load bandishes.");
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }, delay);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, bandish, searchQuery]);

  // Focus search input when picking candidate
  useEffect(() => {
    if (isOpen && !selectedPartner) {
      const t = setTimeout(() => searchInputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [isOpen, selectedPartner]);

  const handleSelectCandidate = useCallback(
    (cand: BandishMergeCandidate) => {
      if (!bandish) return;
      setSelectedPartner(cand);
      setSubmitError(null);
      setLabelEditedManually(false);

      // Smart default: if one is published and one is a draft, keep the published one as primary
      const currPublished = bandish.is_published !== false;
      const candPublished = cand.is_published !== false;
      const keepCurrent = currPublished === candPublished ? true : currPublished;

      setKeepCurrentAsPrimary(keepCurrent);
      const absorbed: MergeBandishSummary = keepCurrent ? cand : bandish;
      setVersionLabel(deriveDefaultVersionLabel(absorbed));
      setMergeNotes((absorbed.notes || "").trim());

      const absorbedHasLyrics = Boolean(
        (absorbed.lyrics?.devanagari || "").trim() || (absorbed.lyrics?.english || "").trim()
      );
      setPublishVersion(absorbedHasLyrics);
    },
    [bandish]
  );

  const primaryBandish: MergeBandishSummary | null = useMemo(() => {
    if (!bandish || !selectedPartner) return bandish;
    return keepCurrentAsPrimary ? bandish : selectedPartner;
  }, [bandish, selectedPartner, keepCurrentAsPrimary]);

  const absorbedBandish: MergeBandishSummary | null = useMemo(() => {
    if (!bandish || !selectedPartner) return null;
    return keepCurrentAsPrimary ? selectedPartner : bandish;
  }, [bandish, selectedPartner, keepCurrentAsPrimary]);

  const absorbedHasLyrics = Boolean(
    (absorbedBandish?.lyrics?.devanagari || "").trim() ||
      (absorbedBandish?.lyrics?.english || "").trim()
  );

  const handleSwapDirection = () => {
    if (!bandish || !selectedPartner) return;
    const nextKeepCurrent = !keepCurrentAsPrimary;
    setKeepCurrentAsPrimary(nextKeepCurrent);
    const nextAbsorbed: MergeBandishSummary = nextKeepCurrent ? selectedPartner : bandish;
    if (!labelEditedManually) {
      setVersionLabel(deriveDefaultVersionLabel(nextAbsorbed));
    }
    const nextHasLyrics = Boolean(
      (nextAbsorbed.lyrics?.devanagari || "").trim() ||
        (nextAbsorbed.lyrics?.english || "").trim()
    );
    if (!nextHasLyrics) setPublishVersion(false);
    else setPublishVersion(true);
  };

  const handleConfirmMerge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!primaryBandish || !absorbedBandish || isSubmitting) return;

    const cleanLabel = versionLabel.trim();
    if (cleanLabel.length < 2) {
      setSubmitError("Please enter a label for the merged lyric version.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await mergeBandishes({
        targetId: primaryBandish.id,
        sourceId: absorbedBandish.id,
        versionLabel: cleanLabel,
        notes: mergeNotes.trim() || undefined,
        publishVersion: absorbedHasLyrics ? publishVersion : false,
      });

      if (!res.success || !res.targetBandish || !res.addedVersionId || !res.deletedSourceId) {
        setSubmitError(res.error || "Failed to combine bandishes.");
        setIsSubmitting(false);
        return;
      }

      onMerged({
        targetBandish: res.targetBandish,
        addedVersionId: res.addedVersionId,
        deletedSourceId: res.deletedSourceId,
      });
      onClose();
    } catch (err) {
      const msg = (err as Error).message || "Unexpected error while merging.";
      setSubmitError(msg);
      showToast({ message: msg, type: "error" });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen || !bandish || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-6"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      {/* Flat Blurred Backdrop */}
      <div className="absolute inset-0 bg-gray-950/45 dark:bg-black/70 backdrop-blur-sm animate-backdrop-enter" />

      {/* M3E Flat Modal Shell (zero shadows, crisp border separation) */}
      <div
        className="relative w-full sm:max-w-2xl max-h-[92dvh] sm:max-h-[86dvh] flex flex-col rounded-t-[2rem] sm:rounded-[2.25rem] bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark overflow-hidden animate-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="flex items-start justify-between gap-3 px-5 sm:px-7 pt-5 sm:pt-6 pb-4 border-b border-m3-surface-high/80 dark:border-m3-surface-high-dark shrink-0">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <span
                className="w-8 h-8 rounded-full bg-m3-primary/12 dark:bg-m3-primary-dark/18 text-m3-primary dark:text-m3-primary-dark inline-flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <span className="material-symbols-rounded text-[1.15rem]">merge</span>
              </span>
              <h2
                id={titleId}
                className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white tracking-tight truncate"
              >
                Combine Bandishes
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 leading-snug">
              {selectedPartner
                ? "Verify which entry stays primary and how the merged version should be labeled."
                : `Pick another bandish to combine with "${bandish.title}" as an alternate lyric version.`}
            </p>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close combine dialog"
            className={`w-10 h-10 rounded-full inline-flex items-center justify-center bg-m3-surface-container hover:bg-m3-surface-high dark:bg-m3-surface-high-dark dark:hover:bg-m3-surface-container-dark text-gray-700 dark:text-gray-200 transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${FOCUS_RING}`}
          >
            <span className="material-symbols-rounded text-xl" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Scrollable Body */}
        {!selectedPartner ? (
          <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-4 sm:py-5 space-y-4">
            {/* Current Bandish Context Strip */}
            <div className="rounded-[1.35rem] bg-m3-surface-container/60 dark:bg-m3-surface-container-dark p-3.5 sm:p-4 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                  Selected Bandish
                </span>
                {bandish.is_published === false && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300">
                    <span className="material-symbols-rounded text-xs" aria-hidden="true">
                      lock
                    </span>
                    Draft
                  </span>
                )}
              </div>
              <p className="text-sm sm:text-base font-bold text-gray-900 dark:text-white leading-snug">
                {bandish.title}
              </p>
              <p className="text-xs text-gray-600 dark:text-gray-400">
                {formatMetaLine(bandish)}
              </p>
            </div>

            {/* Search Input */}
            <div className="relative">
              <span
                className="material-symbols-rounded text-lg text-gray-500 dark:text-gray-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search Raag ${bandish.raag} or any bandish across the archive…`}
                className={`w-full min-h-[44px] pl-11 pr-10 py-2.5 rounded-full bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-sm text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 transition-colors ${FOCUS_RING}`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full inline-flex items-center justify-center text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark cursor-pointer"
                >
                  <span className="material-symbols-rounded text-base" aria-hidden="true">
                    close
                  </span>
                </button>
              )}
            </div>

            {/* Candidates Header */}
            <div className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400">
              <span>
                {searchQuery.trim().length >= 2
                  ? `Search results (${candidates.length})`
                  : `Other bandishes in Raag ${bandish.raag} (${candidates.length})`}
              </span>
              {!searchQuery.trim() && candidates.length > 0 && (
                <span className="normal-case font-medium text-[11px] tracking-normal">
                  Sorted by lyric similarity
                </span>
              )}
            </div>

            {loadError && (
              <div
                role="alert"
                className="rounded-2xl bg-m3-error/10 dark:bg-m3-error-dark/15 text-m3-error dark:text-m3-error-dark px-4 py-3 text-xs font-semibold"
              >
                {loadError}
              </div>
            )}

            {isLoading ? (
              <div className="space-y-2.5 py-2" aria-busy="true">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-20 rounded-[1.35rem] bg-m3-surface-container/70 dark:bg-m3-surface-container-dark animate-pulse"
                  />
                ))}
              </div>
            ) : candidates.length === 0 ? (
              <div className="rounded-[1.5rem] bg-m3-surface-container/50 dark:bg-m3-surface-container-dark/70 px-5 py-8 text-center space-y-1.5">
                <p className="text-sm font-bold text-gray-900 dark:text-white">
                  No matching bandishes found
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  Try searching by title, book name, or composer to find a bandish filed under another raag.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5 pb-2">
                {candidates.map((cand) => {
                  const isLikelyMatch = cand.similarityScore >= 0.25;
                  return (
                    <li key={cand.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectCandidate(cand)}
                        className={`group w-full text-left rounded-[1.35rem] p-3.5 sm:p-4 bg-white hover:bg-m3-surface-container/75 dark:bg-m3-surface-container-dark dark:hover:bg-m3-surface-high-dark/80 border border-transparent hover:border-m3-primary/35 dark:hover:border-m3-primary-dark/40 transition-colors cursor-pointer space-y-1.5 ${FOCUS_RING}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="text-sm sm:text-[0.95rem] font-bold text-gray-900 dark:text-white group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors leading-snug">
                              {cand.title}
                            </span>
                            {isLikelyMatch && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-m3-primary/14 dark:bg-m3-primary-dark/20 text-m3-primary dark:text-m3-primary-dark">
                                Likely match
                              </span>
                            )}
                            {cand.is_published === false ? (
                              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300">
                                <span className="material-symbols-rounded text-[12px]" aria-hidden="true">
                                  lock
                                </span>
                                Draft
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/12 text-emerald-800 dark:text-emerald-300">
                                Public
                              </span>
                            )}
                          </div>
                          <span
                            aria-hidden="true"
                            className="text-sm font-bold text-gray-400 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                          >
                            →
                          </span>
                        </div>

                        <p className="text-xs font-medium text-gray-600 dark:text-gray-400">
                          {formatMetaLine(cand)}
                          {cand.renditions_count > 0
                            ? ` · ${cand.renditions_count} ${
                                cand.renditions_count === 1 ? "recording" : "recordings"
                              }`
                            : ""}
                          {cand.lyric_versions_count > 0
                            ? ` · +${cand.lyric_versions_count} alt ${
                                cand.lyric_versions_count === 1 ? "version" : "versions"
                              }`
                            : ""}
                        </p>

                        <p className="text-xs text-gray-700 dark:text-gray-300 line-clamp-2 leading-relaxed">
                          {getLyricSnippet(cand.lyrics, language)}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <form onSubmit={handleConfirmMerge} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-4 sm:py-5 space-y-5">
              {/* Back + Swap Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setSelectedPartner(null);
                    setSubmitError(null);
                  }}
                  className={`inline-flex items-center gap-1 min-h-[36px] px-3 rounded-full bg-m3-surface-container hover:bg-m3-surface-high dark:bg-m3-surface-high-dark text-xs font-bold text-gray-800 dark:text-gray-200 cursor-pointer ${FOCUS_RING}`}
                >
                  <span className="material-symbols-rounded text-base" aria-hidden="true">
                    arrow_back
                  </span>
                  <span>Choose different bandish</span>
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleSwapDirection}
                  className={`inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full bg-m3-primary/12 hover:bg-m3-primary/20 dark:bg-m3-primary-dark/18 dark:hover:bg-m3-primary-dark/26 text-xs font-bold text-m3-primary dark:text-m3-primary-dark cursor-pointer ${FOCUS_RING}`}
                >
                  <span className="material-symbols-rounded text-base" aria-hidden="true">
                    swap_horiz
                  </span>
                  <span>Swap Primary ⇄ Merged</span>
                </button>
              </div>

              {/* Keep vs Absorb Preview Cards */}
              {primaryBandish && absorbedBandish && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* KEEP */}
                  <div className="rounded-[1.5rem] bg-emerald-500/8 dark:bg-emerald-400/10 border border-emerald-600/25 dark:border-emerald-400/25 p-4 space-y-2 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                        <span className="material-symbols-rounded text-sm" aria-hidden="true">
                          check_circle
                        </span>
                        Keep as Primary
                      </span>
                      <span className="text-[11px] font-bold text-gray-600 dark:text-gray-400">
                        {primaryBandish.is_published === false ? "Draft" : "Public"}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-gray-900 dark:text-white leading-snug break-words">
                      {primaryBandish.title}
                    </p>
                    <p className="text-xs text-gray-600 dark:text-gray-400 leading-snug">
                      {formatMetaLine(primaryBandish)}
                    </p>
                    <p className="text-xs text-gray-700 dark:text-gray-300 line-clamp-2 pt-1 border-t border-emerald-600/15 dark:border-emerald-400/15">
                      {getLyricSnippet(primaryBandish.lyrics, language)}
                    </p>
                  </div>

                  {/* ABSORB */}
                  <div className="rounded-[1.5rem] bg-m3-secondary/10 dark:bg-m3-secondary-dark/12 border border-m3-secondary/25 dark:border-m3-secondary-dark/25 p-4 space-y-2 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-m3-secondary dark:text-m3-secondary-dark">
                        <span className="material-symbols-rounded text-sm" aria-hidden="true">
                          merge
                        </span>
                        Add as Version &amp; Remove
                      </span>
                      <span className="text-[11px] font-bold text-gray-600 dark:text-gray-400">
                        {absorbedBandish.is_published === false ? "Draft" : "Public"}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-gray-900 dark:text-white leading-snug break-words">
                      {absorbedBandish.title}
                    </p>
                    <p className="text-xs text-gray-600 dark:text-gray-400 leading-snug">
                      {formatMetaLine(absorbedBandish)}
                    </p>
                    <p className="text-xs text-gray-700 dark:text-gray-300 line-clamp-2 pt-1 border-t border-m3-secondary/15 dark:border-m3-secondary-dark/15">
                      {getLyricSnippet(absorbedBandish.lyrics, language)}
                    </p>
                  </div>
                </div>
              )}

              {/* Version Label Input */}
              <div className="space-y-1.5">
                <label
                  htmlFor="merge-version-label"
                  className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300"
                >
                  Alternate Version Label *
                </label>
                <input
                  id="merge-version-label"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={versionLabel}
                  onChange={(e) => {
                    setVersionLabel(e.target.value);
                    setLabelEditedManually(true);
                  }}
                  placeholder="e.g., Kramik Pustak Malika (Vol. 2, p. 461)"
                  className={`w-full min-h-[44px] px-4 py-2.5 rounded-full bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-sm font-medium text-gray-900 dark:text-white placeholder:text-gray-500 ${FOCUS_RING}`}
                />
              </div>

              {/* Optional Notes Input */}
              <div className="space-y-1.5">
                <label
                  htmlFor="merge-version-notes"
                  className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300"
                >
                  Notes on Differences{" "}
                  <span className="font-medium normal-case tracking-normal text-gray-500 dark:text-gray-400">
                    (optional)
                  </span>
                </label>
                <textarea
                  id="merge-version-notes"
                  rows={2}
                  value={mergeNotes}
                  onChange={(e) => setMergeNotes(e.target.value)}
                  placeholder="Note any taal, lyric, or gharana differences…"
                  className={`w-full px-4 py-3 rounded-[1.25rem] bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-sm text-gray-900 dark:text-white placeholder:text-gray-500 resize-y ${FOCUS_RING}`}
                />
              </div>

              {/* Visibility Toggle */}
              <div className="rounded-[1.35rem] bg-m3-surface-container/65 dark:bg-m3-surface-container-dark p-3.5 sm:p-4 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-bold text-gray-900 dark:text-white">
                    Publish merged version publicly
                  </p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    {absorbedHasLyrics
                      ? "Turn off to keep the merged version visible only to admins (when Drafts are enabled)."
                      : "This entry has no lyrics yet, so it will be saved as an Admin Draft."}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={absorbedHasLyrics ? publishVersion : false}
                  disabled={!absorbedHasLyrics || isSubmitting}
                  onClick={() => setPublishVersion((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${FOCUS_RING} ${
                    absorbedHasLyrics && publishVersion
                      ? "bg-m3-primary dark:bg-m3-primary-dark"
                      : "bg-gray-300 dark:bg-m3-surface-high-dark"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white dark:bg-gray-950 transition-transform ${
                      absorbedHasLyrics && publishVersion ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {/* Carry-over Notice */}
              {absorbedBandish && (
                <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
                  All lyrics, taal, lay, source book/page, original scan image
                  {(absorbedBandish.renditions_count || 0) > 0
                    ? `, ${absorbedBandish.renditions_count} audio rendition(s)`
                    : ""}
                  {(absorbedBandish.lyric_versions_count || 0) > 0
                    ? `, and ${absorbedBandish.lyric_versions_count} existing alternate version(s)`
                    : ""}{" "}
                  from <strong>{absorbedBandish.title}</strong> will be preserved on{" "}
                  <strong>{primaryBandish?.title}</strong> before removing the duplicate entry.
                </p>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="rounded-2xl bg-m3-error/10 dark:bg-m3-error-dark/15 text-m3-error dark:text-m3-error-dark px-4 py-3 text-xs font-semibold"
                >
                  {submitError}
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <footer className="flex flex-wrap items-center justify-end gap-2.5 px-5 sm:px-7 py-4 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark bg-m3-surface/90 dark:bg-m3-surface-dark/90 shrink-0">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className={`min-h-[44px] px-5 py-2.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-high dark:bg-m3-surface-high-dark text-sm font-bold text-gray-800 dark:text-gray-200 transition-colors cursor-pointer disabled:opacity-50 ${FOCUS_RING}`}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || versionLabel.trim().length < 2}
                className={`inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 rounded-full bg-m3-primary hover:opacity-92 dark:bg-m3-primary-dark text-white dark:text-gray-950 text-sm font-bold transition-opacity cursor-pointer disabled:opacity-50 ${FOCUS_RING}`}
              >
                <span className="material-symbols-rounded text-lg" aria-hidden="true">
                  {isSubmitting ? "progress_activity" : "merge"}
                </span>
                <span>{isSubmitting ? "Combining…" : "Combine Bandishes"}</span>
              </button>
            </footer>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
