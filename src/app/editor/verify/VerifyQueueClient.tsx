"use client";

import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ToastProvider";
import { SegmentedControl } from "@/components/SegmentedControl";
import {
  StagingBandishRecord,
  approveStagingBandish,
  updateStagingBandish,
  markStagingBandishStatus,
  deleteStagingBandish,
  undoApproveStagingBandish,
  dismissAllDuplicateStagingBandishes,
  approveAllStagingBandishes,
} from "@/app/actions";
import {
  transliterateDevanagari,
  deriveTitleFromDevanagari,
  cleanDevanagariLyrics,
  computeWordDiff,
  DiffChunk,
} from "@/utils/devanagariTransliterator";

interface ExistingBandishRef {
  id: string;
  title: string;
  raag: string;
  taal: string;
  book?: string | null;
  lyrics?: { devanagari?: string; english?: string } | null;
  is_published?: boolean;
}

interface VerifyQueueClientProps {
  initialItems: StagingBandishRecord[];
  existingBandishes: ExistingBandishRef[];
  canonicalRaags: string[];
}

interface ToastPayload {
  type: "success" | "error" | "info";
  text: string;
  undoLabel?: string;
  onUndo?: () => Promise<void>;
}

const LAY_OPTIONS = ["Vilambit", "Madhyalay", "Drut"] as const;
const COMMON_TAALS = [
  "Tintaal",
  "Ektaal",
  "Jhaptaal",
  "Rupak",
  "Ada Chautaal",
  "Chautaal",
  "Tilwada",
  "Jhoomra",
  "Dhamar",
  "Dadra",
  "Keherwa",
  "Deepchandi",
  "Sooltaal",
  "Teevra",
];

type StatusFilter =
  | "needs_review"
  | "pending"
  | "duplicates"
  | "actionable"
  | "approved"
  | "dismissed"
  | "all";

type ZoomMode = "fit" | "100" | "150" | "200";

const SPRING_PILL =
  "rounded-full transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-95 focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark focus-visible:outline-offset-2";

const INPUT_CLASS =
  "w-full px-3.5 py-2.5 rounded-2xl text-sm bg-m3-surface-container/70 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark focus-visible:outline-offset-2 focus:border-m3-primary dark:focus:border-m3-primary-dark";

function formatCanonicalStatus(status: StagingBandishRecord["status"]): string {
  switch (status) {
    case "needs_review":
      return "Needs Review";
    case "pending":
      return "Ready";
    case "approved":
      return "Verified";
    case "duplicate":
      return "Duplicate";
    case "rejected":
      return "Dismissed";
  }
}

/**
 * Replaces the exact occurrence of `oldToken` corresponding to `chunkIndex`
 * inside `currentText` (counting prior occurrences in earlier chunks so repeated
 * mukhra words are never corrupted). Handles pure insertions and deletions cleanly.
 */
function applyIndexedWordReplacement(
  currentText: string,
  chunks: DiffChunk[],
  chunkIndex: number,
  oldToken: string,
  newToken: string
): string {
  const cleanOld = oldToken.trim();
  const cleanNew = newToken.trim();

  // Pure deletion (e.g. clicking "Remove" when the chosen pass omits an extra OCR word)
  if (!cleanNew && cleanOld) {
    let priorOccurrences = 0;
    for (let i = 0; i < chunkIndex; i++) {
      const seg = chunks[i].textA || chunks[i].textB;
      if (seg) {
        const matches = seg.split(cleanOld).length - 1;
        priorOccurrences += matches;
      }
    }
    let searchFrom = 0;
    let foundIdx = -1;
    for (let occ = 0; occ <= priorOccurrences; occ++) {
      foundIdx = currentText.indexOf(cleanOld, searchFrom);
      if (foundIdx === -1) break;
      searchFrom = foundIdx + cleanOld.length;
    }
    if (foundIdx === -1) return currentText;
    const before = currentText.slice(0, foundIdx);
    const after = currentText.slice(foundIdx + cleanOld.length);
    return `${before}${after}`.replace(/[ \t]{2,}/g, " ").replace(/ \n/g, "\n").trim();
  }

  // Pure insertion (chosen pass has a word omitted by the other pass): insert right after the preceding equal anchor
  if (!cleanOld && cleanNew) {
    const prevChunk = chunkIndex > 0 ? chunks[chunkIndex - 1] : null;
    const anchorWords = prevChunk?.textA?.trim().split(/\s+/).filter(Boolean) || [];
    const anchor = anchorWords.slice(-2).join(" ");
    if (anchor) {
      const idx = currentText.indexOf(anchor);
      if (idx !== -1) {
        const insertAt = idx + anchor.length;
        return `${currentText.slice(0, insertAt)} ${cleanNew}${currentText.slice(insertAt)}`;
      }
    }
    return `${currentText} ${cleanNew}`.trim();
  }

  // Exact nth-occurrence substitution
  let priorOccurrences = 0;
  for (let i = 0; i < chunkIndex; i++) {
    const seg = chunks[i].textA || "";
    if (seg) {
      priorOccurrences += seg.split(cleanOld).length - 1;
    }
  }

  let searchFrom = 0;
  let foundIdx = -1;
  for (let occ = 0; occ <= priorOccurrences; occ++) {
    foundIdx = currentText.indexOf(cleanOld, searchFrom);
    if (foundIdx === -1) break;
    searchFrom = foundIdx + cleanOld.length;
  }

  // Fallback to first match if user edited surrounding words
  if (foundIdx === -1) {
    foundIdx = currentText.indexOf(cleanOld);
  }
  if (foundIdx === -1) return currentText;

  return (
    currentText.slice(0, foundIdx) +
    cleanNew +
    currentText.slice(foundIdx + cleanOld.length)
  );
}

interface BandishReviewPaneProps {
  item: StagingBandishRecord;
  matchedExisting: ExistingBandishRef | null;
  existingBandishes: ExistingBandishRef[];
  canonicalRaags: string[];
  isBusy: boolean;
  hasOpenOverlay: boolean;
  onDirtyChange: (dirty: boolean) => void;
  onSaveProgress: (payload: ReviewFormData) => Promise<boolean>;
  onApprove: (
    payload: ReviewFormData,
    mode: "publish" | "private_draft" | "update_matched" | "add_lyric_version",
    targetBandishIdOverride?: string | null
  ) => Promise<void>;
  onMarkStatus: (
    status: "duplicate" | "rejected" | "needs_review" | "pending",
    notes: string | null
  ) => Promise<void>;
  onDelete: () => Promise<void>;
  onNavigateRelative: (delta: number) => void;
  onShowToast: (toast: ToastPayload) => void;
  registerSaveHandler: (fn: (() => Promise<boolean>) | null) => void;
}

interface ReviewFormData {
  title: string;
  raag: string;
  taal: string;
  lay: string[];
  composer: string;
  tradition: string;
  book: string;
  lyrics: { devanagari: string; english: string };
  reviewer_notes: string | null;
}

function BandishReviewPane({
  item,
  matchedExisting,
  existingBandishes,
  canonicalRaags,
  isBusy,
  hasOpenOverlay,
  onDirtyChange,
  onSaveProgress,
  onApprove,
  onMarkStatus,
  onDelete,
  onNavigateRelative,
  onShowToast,
  registerSaveHandler,
}: BandishReviewPaneProps) {
  // Initialized directly from `item` (component is keyed by `item.id` -> zero useEffect setState cascade)
  const initialLayKey =
    Array.isArray(item.lay) && item.lay.length > 0 ? item.lay.join("|") : "Madhyalay";

  const [title, setTitle] = useState(item.title || "");
  const [raag, setRaag] = useState(item.raag || "");
  const [taal, setTaal] = useState(item.taal || "Tintaal");
  const [lay, setLay] = useState<string[]>(() => initialLayKey.split("|"));
  const [composer, setComposer] = useState(item.composer || "unknown");
  const [tradition, setTradition] = useState(item.tradition || "N/A");
  const [book, setBook] = useState(item.book || "");
  const [devanagari, setDevanagari] = useState(item.lyrics?.devanagari || "");
  const [english, setEnglish] = useState(item.lyrics?.english || "");
  const [reviewerNotes, setReviewerNotes] = useState(item.reviewer_notes || "");

  // Scan viewer controls
  const [zoomMode, setZoomMode] = useState<ZoomMode>("fit");
  const [invertScan, setInvertScan] = useState(false);
  const [highContrast, setHighContrast] = useState(false);

  // Proofreading helpers & drawers
  const [autoSyncEnglish, setAutoSyncEnglish] = useState(false);
  const [resolvedDiffs, setResolvedDiffs] = useState<Record<number, "a" | "b">>({});
  const [showSecondaryMeta, setShowSecondaryMeta] = useState(false);
  const [showCompareDuplicate, setShowCompareDuplicate] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [confirmAction, setConfirmAction] = useState<
    "none" | "overwrite" | "delete" | "pick_target_version"
  >("none");
  const [targetVersionQuery, setTargetVersionQuery] = useState("");
  const [sameRaagOnly, setSameRaagOnly] = useState(true);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [activeActionLabel, setActiveActionLabel] = useState<string | null>(null);

  const isDirty = useMemo(() => {
    return (
      title !== (item.title || "") ||
      raag !== (item.raag || "") ||
      taal !== (item.taal || "Tintaal") ||
      lay.join("|") !== initialLayKey ||
      composer !== (item.composer || "unknown") ||
      tradition !== (item.tradition || "N/A") ||
      book !== (item.book || "") ||
      devanagari !== (item.lyrics?.devanagari || "") ||
      english !== (item.lyrics?.english || "") ||
      reviewerNotes !== (item.reviewer_notes || "")
    );
  }, [
    title,
    raag,
    taal,
    lay,
    initialLayKey,
    composer,
    tradition,
    book,
    devanagari,
    english,
    reviewerNotes,
    item,
  ]);

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const diffChunks = useMemo(() => {
    if (!item.ocr_pass_a && !item.ocr_pass_b) return [];
    return computeWordDiff(item.ocr_pass_a || "", item.ocr_pass_b || "");
  }, [item.ocr_pass_a, item.ocr_pass_b]);

  const totalDiffCount = useMemo(
    () => diffChunks.filter((c) => c.type === "diff").length,
    [diffChunks]
  );

  // Validation guards for live publishing
  const validationIssues = useMemo(() => {
    const issues: string[] = [];
    if (!title.trim()) issues.push("Title is empty.");
    if (!raag.trim()) issues.push("Raag is empty.");
    if (!taal.trim()) issues.push("Taal is empty.");
    if (!devanagari.trim()) issues.push("Devanagari lyrics are empty.");
    if (!english.trim()) issues.push("English transliteration is empty.");
    if (devanagari.includes("[?]")) {
      issues.push("Unresolved [?] OCR uncertainty marker remains in Devanagari lyrics.");
    }
    return issues;
  }, [title, raag, taal, devanagari, english]);

  const hasUncertainMarker = devanagari.includes("[?]");
  const canSubmit = validationIssues.length === 0;

  const buildPayload = useCallback(
    (): ReviewFormData => ({
      title,
      raag,
      taal,
      lay,
      composer,
      tradition,
      book,
      lyrics: {
        devanagari: devanagari.trim() ? cleanDevanagariLyrics(devanagari) : "",
        english,
      },
      reviewer_notes: reviewerNotes || null,
    }),
    [title, raag, taal, lay, composer, tradition, book, devanagari, english, reviewerNotes]
  );

  const handleSave = useCallback(async () => {
    setActiveActionLabel("Saving...");
    try {
      return await onSaveProgress(buildPayload());
    } finally {
      setActiveActionLabel(null);
    }
  }, [buildPayload, onSaveProgress]);

  useEffect(() => {
    registerSaveHandler(handleSave);
    return () => registerSaveHandler(null);
  }, [handleSave, registerSaveHandler]);

  const candidateTargets = useMemo(() => {
    if (confirmAction !== "pick_target_version") return [];
    const q = targetVersionQuery.trim().toLowerCase();
    const currentRaag = raag.trim().toLowerCase();
    const filtered = existingBandishes.filter((b) => {
      if (sameRaagOnly && currentRaag && !q) {
        if ((b.raag || "").trim().toLowerCase() !== currentRaag) return false;
      }
      if (!q) return true;
      const hay = `${b.title} ${b.raag} ${b.taal} ${b.book ?? ""} ${
        b.lyrics?.devanagari ?? ""
      } ${b.lyrics?.english ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
    return [...filtered]
      .sort((a, b) => {
        const aSame = (a.raag || "").trim().toLowerCase() === currentRaag ? 0 : 1;
        const bSame = (b.raag || "").trim().toLowerCase() === currentRaag ? 0 : 1;
        if (aSame !== bSame) return aSame - bSame;
        return a.title.localeCompare(b.title);
      })
      .slice(0, 40);
  }, [confirmAction, existingBandishes, raag, sameRaagOnly, targetVersionQuery]);

  const selectedTargetBandish = useMemo(
    () => existingBandishes.find((b) => String(b.id) === selectedTargetId) || null,
    [existingBandishes, selectedTargetId]
  );

  const triggerApprove = useCallback(
    async (
      mode: "publish" | "private_draft" | "update_matched" | "add_lyric_version",
      targetBandishIdOverride?: string | null
    ) => {
      if (!canSubmit) {
        onShowToast({
          type: "error",
          text: `Cannot approve yet: ${validationIssues[0]}`,
        });
        return;
      }
      setActiveActionLabel(
        mode === "publish"
          ? "Publishing..."
          : mode === "update_matched"
          ? "Updating..."
          : mode === "add_lyric_version"
          ? "Adding Version..."
          : "Saving Private..."
      );
      try {
        await onApprove(buildPayload(), mode, targetBandishIdOverride);
        setConfirmAction("none");
      } finally {
        setActiveActionLabel(null);
      }
    },
    [canSubmit, validationIssues, onShowToast, onApprove, buildPayload]
  );

  // Scoped keyboard shortcuts (safe inside inputs/textareas and confirmation drawers)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (confirmAction !== "none") {
          setConfirmAction("none");
          return;
        }
        if (showMoreMenu) {
          setShowMoreMenu(false);
          return;
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!isBusy) void handleSave();
        return;
      }

      if (hasOpenOverlay || confirmAction !== "none") return;

      const target = e.target as HTMLElement | null;
      const isTextControl =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;

      if (e.altKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
        // Never hijack Option/Alt+Arrow word movement while editing text
        if (isTextControl) return;
        e.preventDefault();
        onNavigateRelative(e.key === "ArrowRight" ? 1 : -1);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (isBusy) return;
        if (matchedExisting && !e.shiftKey) {
          setConfirmAction("overwrite");
          onShowToast({
            type: "info",
            text: "Matched duplicate detected — confirm overwrite or mark as Duplicate.",
          });
          return;
        }
        void triggerApprove(e.shiftKey ? "private_draft" : "publish");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    confirmAction,
    showMoreMenu,
    hasOpenOverlay,
    isBusy,
    matchedExisting,
    handleSave,
    onNavigateRelative,
    onShowToast,
    triggerApprove,
  ]);

  const toggleLay = (option: string) => {
    setLay((prev) => {
      if (prev.includes(option)) {
        const next = prev.filter((l) => l !== option);
        return next.length > 0 ? next : prev;
      }
      return [...prev, option];
    });
  };

  const handleSyncEnglish = () => {
    const cleaned = cleanDevanagariLyrics(devanagari);
    setDevanagari(cleaned);
    setEnglish(transliterateDevanagari(cleaned));
    onShowToast({ type: "info", text: "Synced English transliteration from Devanagari." });
  };

  const handleSyncTitle = () => {
    const derived = deriveTitleFromDevanagari(devanagari, 5);
    if (derived) {
      setTitle(derived);
      onShowToast({ type: "info", text: `Updated title to "${derived}".` });
    }
  };

  const handleLoadPass = (which: "a" | "b") => {
    const raw = which === "a" ? item.ocr_pass_a : item.ocr_pass_b;
    if (!raw) return;
    const cleaned = cleanDevanagariLyrics(raw);
    setDevanagari(cleaned);
    if (autoSyncEnglish) {
      setEnglish(transliterateDevanagari(cleaned));
    }
    const resolvedAll: Record<number, "a" | "b"> = {};
    diffChunks.forEach((c, idx) => {
      if (c.type === "diff") resolvedAll[idx] = which;
    });
    setResolvedDiffs(resolvedAll);
    onShowToast({
      type: "info",
      text: `Loaded OCR Pass ${which.toUpperCase()}${autoSyncEnglish ? " and synced English" : ""}.`,
    });
  };

  const handleApplyDiffChunk = (chunkIndex: number, choice: "a" | "b") => {
    const chunk = diffChunks[chunkIndex];
    if (!chunk || chunk.type !== "diff") return;

    const prevChoice = resolvedDiffs[chunkIndex] ?? "a";
    const oldToken = prevChoice === "a" ? chunk.textA : chunk.textB;
    const newToken = choice === "a" ? chunk.textA : chunk.textB;

    if (oldToken === newToken) {
      setResolvedDiffs((prev) => ({ ...prev, [chunkIndex]: choice }));
      return;
    }

    const updatedDev = applyIndexedWordReplacement(
      devanagari,
      diffChunks,
      chunkIndex,
      oldToken,
      newToken
    );

    setDevanagari(updatedDev);
    if (autoSyncEnglish) {
      setEnglish(transliterateDevanagari(updatedDev));
    }
    setResolvedDiffs((prev) => ({ ...prev, [chunkIndex]: choice }));
  };

  const agreementPct = Math.round((item.diff_summary?.agreement_ratio ?? 1) * 100);
  const pageCitation = item.book_page
    ? `p. ${item.book_page}`
    : item.pdf_page
    ? `PDF p. ${item.pdf_page}`
    : "Source Scan";
  const scanAlt = `${item.book}${
    item.book_page ? `, book page ${item.book_page}` : item.pdf_page ? `, PDF page ${item.pdf_page}` : ""
  } — ${item.title}`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch lg:h-[calc(100vh-10.25rem)] lg:min-h-[580px]">
      {/* LEFT PANE: Source Scan + Synchronized Dual-OCR Audit */}
      <section
        aria-label="Source scan and dual-OCR audit"
        className="lg:col-span-6 bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] overflow-hidden flex flex-col min-h-[420px] lg:min-h-0"
      >
        {/* Scan Header Toolbar */}
        <div className="px-4 py-3 border-b border-m3-surface-high dark:border-m3-surface-high-dark flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              className="material-symbols-rounded text-lg text-m3-primary dark:text-m3-primary-dark shrink-0"
            >
              menu_book
            </span>
            <h2 className="text-xs font-bold text-gray-900 dark:text-white truncate">
              {item.book}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-m3-secondary/10 text-m3-secondary dark:bg-m3-secondary-dark/15 dark:text-m3-secondary-dark shrink-0">
              {pageCitation}
            </span>
          </div>

          {/* Zoom & Reading Aids */}
          <div
            role="group"
            aria-label="Scan zoom and contrast controls"
            className="flex flex-wrap items-center gap-1.5"
          >
            <SegmentedControl<ZoomMode>
              ariaLabel="Scan zoom level"
              size="xs"
              surface="container"
              buttonClassName="px-2.5 py-1 text-[11px]"
              value={zoomMode}
              onChange={setZoomMode}
              options={[
                { value: "fit", label: "Fit" },
                { value: "100", label: "100%" },
                { value: "150", label: "150%" },
                { value: "200", label: "200%" },
              ]}
            />
            <button
              type="button"
              aria-label="Toggle high contrast scan"
              aria-pressed={highContrast}
              onClick={() => setHighContrast((v) => !v)}
              title="High contrast"
              className={`p-1.5 border ${SPRING_PILL} ${
                highContrast
                  ? "bg-m3-primary/15 border-m3-primary dark:border-m3-primary-dark text-m3-primary dark:text-m3-primary-dark"
                  : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300 hover:border-m3-primary dark:hover:border-m3-primary-dark"
              }`}
            >
              <span aria-hidden="true" className="material-symbols-rounded text-sm block">
                contrast
              </span>
            </button>
            <button
              type="button"
              aria-label="Invert scan colors for dark mode"
              aria-pressed={invertScan}
              onClick={() => setInvertScan((v) => !v)}
              title="Invert scan colors"
              className={`p-1.5 border ${SPRING_PILL} ${
                invertScan
                  ? "bg-m3-primary/15 border-m3-primary dark:border-m3-primary-dark text-m3-primary dark:text-m3-primary-dark"
                  : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300 hover:border-m3-primary dark:hover:border-m3-primary-dark"
              }`}
            >
              <span aria-hidden="true" className="material-symbols-rounded text-sm block">
                invert_colors
              </span>
            </button>
            {item.scan_image_url && (
              <a
                href={item.scan_image_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open full-resolution book scan in a new tab"
                title="Open original scan"
                className={`p-1.5 border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300 hover:border-m3-primary dark:hover:border-m3-primary-dark ${SPRING_PILL}`}
              >
                <span aria-hidden="true" className="material-symbols-rounded text-sm block">
                  open_in_new
                </span>
              </a>
            )}
          </div>
        </div>

        {/* Scrollable 300 DPI Scan Canvas (Lenis-safe) */}
        <div
          data-lenis-prevent="true"
          className="flex-1 min-h-[240px] p-4 bg-m3-surface-container/60 dark:bg-m3-surface-dark overflow-auto m3-scrollbar overscroll-contain"
        >
          {item.scan_image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.scan_image_url}
              alt={scanAlt}
              style={{
                width:
                  zoomMode === "fit"
                    ? "100%"
                    : zoomMode === "100"
                    ? "auto"
                    : `${zoomMode}%`,
                maxWidth: zoomMode === "fit" ? "100%" : "none",
                filter:
                  `${invertScan ? "invert(1) hue-rotate(180deg) " : ""}${
                    highContrast ? "contrast(1.45) brightness(1.05)" : ""
                  }`.trim() || undefined,
              }}
              className="rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark block mx-auto bg-white"
            />
          ) : (
            <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-sm text-gray-600 dark:text-gray-400 gap-2">
              <span aria-hidden="true" className="material-symbols-rounded text-3xl opacity-50">
                image_not_supported
              </span>
              <span>No book scan attached to this entry.</span>
            </div>
          )}
        </div>

        {/* Dual-OCR Audit Strip */}
        <div className="p-4 border-t border-m3-surface-high dark:border-m3-surface-high-dark space-y-2.5 shrink-0 max-h-[34%] overflow-y-auto m3-scrollbar" data-lenis-prevent="true">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                OCR Cross-Check
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  agreementPct >= 97 && !hasUncertainMarker
                    ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
                    : "bg-m3-tertiary/10 text-m3-tertiary dark:bg-m3-tertiary-dark/15 dark:text-m3-tertiary-dark border-m3-tertiary/30 dark:border-m3-tertiary-dark/30"
                }`}
              >
                {agreementPct}% match
              </span>
              {totalDiffCount > 0 && (
                <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-400">
                  {Object.keys(resolvedDiffs).length}/{totalDiffCount} resolved
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {item.ocr_pass_a && (
                <button
                  type="button"
                  onClick={() => handleLoadPass("a")}
                  className={`px-2.5 py-1 text-[11px] font-bold border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark text-gray-700 dark:text-gray-200 ${SPRING_PILL}`}
                >
                  Load Pass A
                </button>
              )}
              {item.ocr_pass_b && (
                <button
                  type="button"
                  onClick={() => handleLoadPass("b")}
                  className={`px-2.5 py-1 text-[11px] font-bold border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark text-gray-700 dark:text-gray-200 ${SPRING_PILL}`}
                >
                  Load Pass B
                </button>
              )}
            </div>
          </div>

          {totalDiffCount > 0 ? (
            <div className="p-3 rounded-2xl bg-m3-surface-container/70 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-sm leading-relaxed flex flex-wrap gap-1.5 items-center">
              {diffChunks.map((chunk, idx) => {
                if (chunk.type === "equal") {
                  return (
                    <span key={idx} className="text-gray-600 dark:text-gray-400">
                      {chunk.textA}
                    </span>
                  );
                }
                const resolved = resolvedDiffs[idx];
                const isResolved = Boolean(resolved);
                return (
                  <span
                    key={idx}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-xs font-semibold ${
                      isResolved
                        ? "bg-emerald-500/10 border-emerald-500/30"
                        : "bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 border-m3-tertiary/35 dark:border-m3-tertiary-dark/35"
                    }`}
                  >
                    {isResolved && (
                      <span
                        aria-hidden="true"
                        className="material-symbols-rounded text-xs text-emerald-700 dark:text-emerald-300"
                      >
                        check
                      </span>
                    )}
                    <button
                      type="button"
                      aria-pressed={resolved === "a"}
                      onClick={() => handleApplyDiffChunk(idx, "a")}
                      className={`min-h-7 px-2 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-m3-primary ${
                        resolved === "a"
                          ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950"
                          : "text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/10"
                      }`}
                    >
                      A: {chunk.textA || "Remove"}
                    </button>
                    <span aria-hidden="true" className="opacity-35">
                      /
                    </span>
                    <button
                      type="button"
                      aria-pressed={resolved === "b"}
                      onClick={() => handleApplyDiffChunk(idx, "b")}
                      className={`min-h-7 px-2 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-m3-primary ${
                        resolved === "b"
                          ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950"
                          : "text-m3-tertiary dark:text-m3-tertiary-dark hover:bg-m3-tertiary/15"
                      }`}
                    >
                      B: {chunk.textB || "Remove"}
                    </button>
                  </span>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">
              Both OCR engines produced identical Devanagari text — confirm visually against the scan above.
            </p>
          )}
        </div>
      </section>

      {/* RIGHT PANE: Keyed Bandish Proofreading Editor + Sticky Footer */}
      <section
        aria-label="Bandish editor"
        className="lg:col-span-6 bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] overflow-hidden flex flex-col lg:min-h-0"
      >
        {/* Editor Scrollable Body */}
        <div
          data-lenis-prevent="true"
          className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 m3-scrollbar overscroll-contain"
        >
          {/* Compact Status + Dirty Indicator Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-m3-surface-high dark:border-m3-surface-high-dark">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="sr-only">Bandish Details and Lyrics</h2>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold border ${
                  item.status === "approved"
                    ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
                    : item.status === "needs_review"
                    ? "bg-m3-tertiary/10 text-m3-tertiary dark:bg-m3-tertiary-dark/15 dark:text-m3-tertiary-dark border-m3-tertiary/30"
                    : item.status === "duplicate" || item.status === "rejected"
                    ? "bg-m3-surface-container dark:bg-m3-surface-dark text-gray-700 dark:text-gray-300 border-m3-surface-high dark:border-m3-surface-high-dark"
                    : "bg-m3-primary/10 text-m3-primary dark:bg-m3-primary-dark/20 dark:text-m3-primary-dark border-m3-primary/25"
                }`}
              >
                {formatCanonicalStatus(item.status)}
              </span>

              {isDirty && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-m3-secondary/10 text-m3-secondary dark:bg-m3-secondary-dark/15 dark:text-m3-secondary-dark border border-m3-secondary/25">
                  Unsaved edits
                </span>
              )}

              {item.approved_bandish_id && (
                <Link
                  href={`/bandish/${item.approved_bandish_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:underline inline-flex items-center gap-1"
                >
                  <span>View Live Entry</span>
                  <span aria-hidden="true" className="material-symbols-rounded text-sm">
                    open_in_new
                  </span>
                </Link>
              )}
            </div>

            <button
              type="button"
              aria-pressed={autoSyncEnglish}
              onClick={() => setAutoSyncEnglish((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold border ${SPRING_PILL} ${
                autoSyncEnglish
                  ? "bg-m3-primary/10 text-m3-primary dark:bg-m3-primary-dark/15 dark:text-m3-primary-dark border-m3-primary/30"
                  : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300"
              }`}
              title="Automatically update English when clicking OCR diff chips"
            >
              <span aria-hidden="true" className="material-symbols-rounded text-sm">
                {autoSyncEnglish ? "sync" : "sync_disabled"}
              </span>
              <span>Auto-sync English</span>
            </button>
          </div>

          {/* Duplicate Alert with Side-by-Side Lyrics Compare */}
          {matchedExisting && (
            <div className="p-4 rounded-3xl bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 border border-m3-tertiary/30 dark:border-m3-tertiary-dark/30 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className="material-symbols-rounded text-m3-tertiary dark:text-m3-tertiary-dark text-xl mt-0.5 shrink-0"
                  >
                    warning
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-gray-900 dark:text-white">
                      Matches Existing Bandish:{" "}
                      <Link
                        href={`/bandish/${matchedExisting.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline text-m3-primary dark:text-m3-primary-dark"
                      >
                        {matchedExisting.title}
                      </Link>{" "}
                      ({matchedExisting.raag}, {matchedExisting.taal})
                    </p>
                    <p className="text-[11px] text-gray-700 dark:text-gray-300 mt-0.5">
                      Compare lyrics below before marking Duplicate or overwriting the live entry.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {matchedExisting.lyrics?.devanagari && (
                    <button
                      type="button"
                      aria-expanded={showCompareDuplicate}
                      onClick={() => setShowCompareDuplicate((v) => !v)}
                      className={`px-3 py-1.5 text-xs font-bold border border-m3-tertiary/35 dark:border-m3-tertiary-dark/35 text-m3-tertiary dark:text-m3-tertiary-dark ${SPRING_PILL}`}
                    >
                      {showCompareDuplicate ? "Hide Diff" : "Compare Lyrics"}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onMarkStatus("duplicate", reviewerNotes || null)}
                    className={`px-3.5 py-1.5 text-xs font-bold bg-m3-tertiary dark:bg-m3-tertiary-dark text-white dark:text-gray-950 disabled:opacity-50 ${SPRING_PILL}`}
                  >
                    Mark Duplicate
                  </button>
                </div>
              </div>

              {showCompareDuplicate && matchedExisting.lyrics?.devanagari && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-3 rounded-2xl bg-white/85 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 block mb-1.5">
                      Existing Live Bandish
                    </span>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-900 dark:text-gray-100">
                      {matchedExisting.lyrics.devanagari}
                    </p>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/85 dark:bg-m3-surface-dark border border-m3-primary/35">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark block mb-1.5">
                      New OCR Scan
                    </span>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-900 dark:text-gray-100">
                      {devanagari}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Validation Guard Banner */}
          {validationIssues.length > 0 && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-m3-error/10 border border-m3-error/30 text-xs font-semibold text-m3-error dark:text-m3-error-dark flex items-start gap-2"
            >
              <span aria-hidden="true" className="material-symbols-rounded text-base mt-0.5 shrink-0">
                error
              </span>
              <div className="space-y-0.5">
                <p className="font-bold">Resolve before approving:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {validationIssues.map((msg) => (
                    <li key={msg}>{msg}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Devanagari Lyrics (Primary Source of Truth) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="verify-devanagari"
                className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200"
              >
                Devanagari Lyrics
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSyncEnglish}
                  className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-bold bg-m3-primary/10 hover:bg-m3-primary/20 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/25 ${SPRING_PILL}`}
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-sm">
                    sync
                  </span>
                  <span>Sync English</span>
                </button>
                <button
                  type="button"
                  onClick={handleSyncTitle}
                  className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark text-gray-700 dark:text-gray-200 ${SPRING_PILL}`}
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-sm">
                    title
                  </span>
                  <span>Sync Title</span>
                </button>
              </div>
            </div>
            <textarea
              id="verify-devanagari"
              value={devanagari}
              onChange={(e) => setDevanagari(e.target.value)}
              onBlur={() => {
                if (/\n\s*\n/.test(devanagari)) {
                  const formatted = cleanDevanagariLyrics(devanagari);
                  if (formatted !== devanagari) {
                    setDevanagari(formatted);
                  }
                  if (autoSyncEnglish) {
                    setEnglish(transliterateDevanagari(formatted));
                  }
                }
              }}
              rows={6}
              spellCheck={false}
              className={`${INPUT_CLASS} p-4 text-lg leading-relaxed font-medium`}
              placeholder="स्थायी और अंतरा देवनागरी में..."
            />
          </div>

          {/* English Phonetic Transliteration (warm sans-serif, relaxed leading) */}
          <div className="space-y-2">
            <label
              htmlFor="verify-english"
              className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 block"
            >
              Transliteration
            </label>
            <textarea
              id="verify-english"
              value={english}
              onChange={(e) => setEnglish(e.target.value)}
              rows={5}
              className={`${INPUT_CLASS} p-4 text-base leading-relaxed font-sans font-medium`}
              placeholder="Sthayi and antara transliteration..."
            />
          </div>

          {/* Core Musical Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label
                htmlFor="verify-title"
                className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 block mb-1.5"
              >
                Title
              </label>
              <input
                id="verify-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={`${INPUT_CLASS} font-semibold`}
              />
            </div>

            <div>
              <label
                htmlFor="verify-raag"
                className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 block mb-1.5"
              >
                Raag
              </label>
              <input
                id="verify-raag"
                type="text"
                list="canonical-raags-datalist"
                value={raag}
                onChange={(e) => setRaag(e.target.value)}
                className={`${INPUT_CLASS} font-semibold`}
              />
              <datalist id="canonical-raags-datalist">
                {canonicalRaags.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="verify-taal"
                className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 block mb-1.5"
              >
                Taal
              </label>
              <input
                id="verify-taal"
                type="text"
                list="common-taals-datalist"
                value={taal}
                onChange={(e) => setTaal(e.target.value)}
                className={`${INPUT_CLASS} font-semibold`}
              />
              <datalist id="common-taals-datalist">
                {COMMON_TAALS.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>

            <fieldset className="sm:col-span-2">
              <legend className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 mb-1.5">
                Lay
              </legend>
              <div className="flex flex-wrap gap-2">
                {LAY_OPTIONS.map((opt) => {
                  const active = lay.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleLay(opt)}
                      className={`px-3.5 py-1.5 text-xs font-bold border ${SPRING_PILL} ${
                        active
                          ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950 border-m3-primary dark:border-m3-primary-dark"
                          : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200 hover:border-m3-primary dark:hover:border-m3-primary-dark"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>

          {/* Collapsible Book & Attribution Metadata (Progressive Disclosure) */}
          <div className="border-t border-m3-surface-high dark:border-m3-surface-high-dark pt-3">
            <button
              type="button"
              aria-expanded={showSecondaryMeta}
              onClick={() => setShowSecondaryMeta((v) => !v)}
              className="w-full py-2 flex items-center justify-between gap-2 text-left text-xs font-bold text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors focus-visible:outline-2 focus-visible:outline-m3-primary rounded-xl"
            >
              <span className="truncate">
                Book &amp; Attribution Details{" "}
                <span className="font-medium text-gray-600 dark:text-gray-400">
                  · {composer} · {tradition}
                </span>
              </span>
              <span aria-hidden="true" className="material-symbols-rounded text-base shrink-0">
                {showSecondaryMeta ? "expand_less" : "expand_more"}
              </span>
            </button>

            {showSecondaryMeta && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-3">
                <div>
                  <label
                    htmlFor="verify-composer"
                    className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 block mb-1.5"
                  >
                    Composer
                  </label>
                  <input
                    id="verify-composer"
                    type="text"
                    value={composer}
                    onChange={(e) => setComposer(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="verify-tradition"
                    className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 block mb-1.5"
                  >
                    Tradition / Gharana
                  </label>
                  <input
                    id="verify-tradition"
                    type="text"
                    value={tradition}
                    onChange={(e) => setTradition(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="verify-book"
                    className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 block mb-1.5"
                  >
                    Book Source
                  </label>
                  <input
                    id="verify-book"
                    type="text"
                    value={book}
                    onChange={(e) => setBook(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="verify-notes"
                    className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 block mb-1.5"
                  >
                    Reviewer Notes
                  </label>
                  <input
                    id="verify-notes"
                    type="text"
                    value={reviewerNotes}
                    onChange={(e) => setReviewerNotes(e.target.value)}
                    placeholder="Optional verification note..."
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {confirmAction === "pick_target_version" && (
          <div
            role="region"
            aria-label="Attach as lyric version of an existing bandish"
            className="px-5 py-3.5 border-t border-m3-primary/35 dark:border-m3-primary-dark/35 bg-m3-primary/5 dark:bg-m3-primary-dark/10 space-y-3 shrink-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-gray-900 dark:text-white">
                  Add as Lyric Version of an Existing Bandish
                </p>
                <p className="text-[11px] text-gray-600 dark:text-gray-300">
                  Pick the target composition below to attach this text &amp; scan as an alternate lyric version.
                </p>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setConfirmAction("none")}
                className={`px-3 py-1.5 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 ${SPRING_PILL}`}
              >
                Cancel
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={targetVersionQuery}
                onChange={(e) => setTargetVersionQuery(e.target.value)}
                placeholder="Search existing bandishes by title, lyrics, raag, or book..."
                aria-label="Search existing bandishes"
                autoFocus
                className="flex-1 min-w-[200px] px-3 py-2 rounded-xl text-xs bg-white dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 focus:outline-none focus:border-m3-primary dark:focus:border-m3-primary-dark"
              />
              {raag.trim() && (
                <button
                  type="button"
                  onClick={() => setSameRaagOnly((v) => !v)}
                  className={`px-3 py-2 text-xs font-bold border ${SPRING_PILL} ${
                    sameRaagOnly
                      ? "bg-m3-primary/15 border-m3-primary/40 text-m3-primary dark:text-m3-primary-dark"
                      : "bg-white dark:bg-m3-surface-dark border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300"
                  }`}
                >
                  {sameRaagOnly ? `Raag: ${raag}` : "All Raags"}
                </button>
              )}
            </div>

            <div className="max-h-44 overflow-y-auto rounded-xl border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-dark divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/60">
              {candidateTargets.length === 0 ? (
                <div className="px-3.5 py-4 text-xs text-gray-600 dark:text-gray-400 text-center">
                  No matching bandishes found.
                  {sameRaagOnly && raag.trim() && (
                    <button
                      type="button"
                      onClick={() => setSameRaagOnly(false)}
                      className="ml-1.5 font-bold text-m3-primary dark:text-m3-primary-dark underline"
                    >
                      Search all raags
                    </button>
                  )}
                </div>
              ) : (
                candidateTargets.map((b) => {
                  const isSelected = selectedTargetId === String(b.id);
                  const previewLine = (
                    b.lyrics?.devanagari ||
                    b.lyrics?.english ||
                    ""
                  )
                    .split("\n")[0]
                    ?.trim();
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedTargetId(String(b.id))}
                      className={`w-full text-left px-3.5 py-2.5 transition-colors flex items-start justify-between gap-3 ${
                        isSelected
                          ? "bg-m3-primary/15 dark:bg-m3-primary-dark/20"
                          : "hover:bg-m3-surface-container/70 dark:hover:bg-m3-surface-high-dark/40"
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-gray-900 dark:text-white truncate">
                            {b.title}
                          </span>
                          <span className="text-[11px] font-medium text-gray-600 dark:text-gray-300">
                            · {b.raag} · {b.taal}
                          </span>
                          {b.is_published === false && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-m3-surface-high dark:bg-m3-surface-high-dark text-gray-700 dark:text-gray-300">
                              Draft
                            </span>
                          )}
                        </div>
                        {previewLine && (
                          <p className="text-[11px] text-gray-600 dark:text-gray-400 truncate">
                            {previewLine}
                          </p>
                        )}
                      </div>
                      {b.book && (
                        <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400 shrink-0">
                          {b.book}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {selectedTargetBandish && (
              <div className="rounded-xl border border-m3-primary/30 dark:border-m3-primary-dark/30 bg-white dark:bg-m3-surface-dark p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 space-y-1 text-xs">
                  <p className="font-bold text-gray-900 dark:text-white truncate">
                    Target: &ldquo;{selectedTargetBandish.title}&rdquo; ({selectedTargetBandish.raag}, {selectedTargetBandish.taal})
                  </p>
                  {selectedTargetBandish.lyrics?.devanagari && (
                    <p className="text-[11px] text-gray-700 dark:text-gray-300 line-clamp-2 whitespace-pre-line">
                      {selectedTargetBandish.lyrics.devanagari}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isBusy || !canSubmit}
                  onClick={() =>
                    void triggerApprove("add_lyric_version", String(selectedTargetBandish.id))
                  }
                  className={`px-4 py-2 text-xs font-bold bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 shrink-0 inline-flex items-center gap-1.5 disabled:opacity-50 ${SPRING_PILL}`}
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-base">
                    library_add
                  </span>
                  <span>{activeActionLabel || "Confirm Add Lyric Version"}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Inline Confirmation Drawers (Overwrite Published / Delete Staging Row) */}
        {confirmAction === "overwrite" && matchedExisting && (
          <div
            role="region"
            aria-label="Confirm overwrite published bandish"
            className="px-5 py-3.5 border-t border-m3-tertiary/35 dark:border-m3-tertiary-dark/35 bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0"
          >
            <div className="text-xs text-gray-900 dark:text-gray-100 space-y-0.5">
              <p className="font-bold">
                Overwrite live bandish &ldquo;{matchedExisting.title}&rdquo;?
              </p>
              <p className="text-gray-700 dark:text-gray-300">
                Updates title, lyrics, and metadata and attaches this 300 DPI scan. Existing YouTube renditions stay untouched.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setConfirmAction("none")}
                className={`px-3.5 py-2 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 ${SPRING_PILL}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy || !canSubmit}
                onClick={() => void triggerApprove("update_matched")}
                className={`px-4 py-2 text-xs font-bold bg-m3-tertiary dark:bg-m3-tertiary-dark text-white dark:text-gray-950 disabled:opacity-50 ${SPRING_PILL}`}
              >
                {activeActionLabel || "Confirm Overwrite"}
              </button>
            </div>
          </div>
        )}

        {confirmAction === "delete" && (
          <div
            role="region"
            aria-label="Confirm delete staging item"
            className="px-5 py-3.5 border-t border-m3-error/35 bg-m3-error/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0"
          >
            <p className="text-xs font-bold text-m3-error dark:text-m3-error-dark">
              Permanently remove &ldquo;{item.title}&rdquo; from the staging queue?
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setConfirmAction("none")}
                className={`px-3.5 py-2 text-xs font-bold border border-m3-error/35 text-m3-error dark:text-m3-error-dark ${SPRING_PILL}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setConfirmAction("none");
                  void onDelete();
                }}
                className={`px-4 py-2 text-xs font-bold bg-m3-error text-white disabled:opacity-50 ${SPRING_PILL}`}
              >
                {isBusy ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        )}

        {/* Pinned Sticky Action Footer (<= 3 primary actions + More menu) */}
        <div className="px-5 py-3.5 border-t border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-container-dark flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {matchedExisting ? (
              <>
                <button
                  type="button"
                  disabled={isBusy || !canSubmit}
                  onClick={() => void triggerApprove("add_lyric_version")}
                  className={`px-4 py-2.5 bg-m3-primary hover:opacity-95 dark:bg-m3-primary-dark text-white dark:text-gray-950 font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 disabled:opacity-50 ${SPRING_PILL}`}
                  title={`Preserve both texts by adding this as an alternate lyric version on "${matchedExisting.title}"`}
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-lg">
                    library_add
                  </span>
                  <span>{activeActionLabel || "Add as Lyric Version"}</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy || !canSubmit}
                  onClick={() => setConfirmAction("overwrite")}
                  className={`px-4 py-2.5 bg-m3-tertiary dark:bg-m3-tertiary-dark text-white dark:text-gray-950 font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 disabled:opacity-50 ${SPRING_PILL}`}
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-lg">
                    published_with_changes
                  </span>
                  <span>Overwrite Published</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={isBusy || !canSubmit}
                onClick={() => void triggerApprove("publish")}
                className={`px-5 py-2.5 bg-m3-primary hover:opacity-95 dark:bg-m3-primary-dark text-white dark:text-gray-950 font-bold text-xs sm:text-sm inline-flex items-center gap-2 disabled:opacity-50 ${SPRING_PILL}`}
              >
                <span aria-hidden="true" className="material-symbols-rounded text-lg">
                  verified
                </span>
                <span>{activeActionLabel || "Approve & Publish"}</span>
              </button>
            )}

            <button
              type="button"
              disabled={isBusy || !canSubmit}
              onClick={() => void triggerApprove("private_draft")}
              className={`px-4 py-2.5 bg-m3-primary/10 hover:bg-m3-primary/20 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/25 font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 disabled:opacity-50 ${SPRING_PILL}`}
            >
              <span aria-hidden="true" className="material-symbols-rounded text-base">
                lock
              </span>
              <span>Save Private</span>
            </button>

            <button
              type="button"
              disabled={isBusy || !isDirty}
              onClick={() => void handleSave()}
              className={`px-3.5 py-2.5 border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark text-gray-800 dark:text-gray-200 font-bold text-xs inline-flex items-center gap-1 disabled:opacity-40 ${SPRING_PILL}`}
              title="Save draft edits (Ctrl+S)"
            >
              <span aria-hidden="true" className="material-symbols-rounded text-base">
                save
              </span>
              <span>Save</span>
            </button>
          </div>

          {/* More Actions Popover */}
          <div className="relative flex items-center gap-2">
            <span className="text-[11px] font-medium text-gray-600 dark:text-gray-400 hidden xl:inline">
              Ctrl+S save · Ctrl+Enter publish
            </span>
            <button
              type="button"
              aria-expanded={showMoreMenu}
              aria-haspopup="menu"
              onClick={() => setShowMoreMenu((v) => !v)}
              className={`px-3.5 py-2.5 border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark text-gray-800 dark:text-gray-200 font-bold text-xs inline-flex items-center gap-1 ${SPRING_PILL}`}
            >
              <span>More</span>
              <span aria-hidden="true" className="material-symbols-rounded text-base">
                {showMoreMenu ? "expand_less" : "expand_more"}
              </span>
            </button>

            {showMoreMenu && (
              <div
                role="menu"
                className="absolute right-0 bottom-full mb-2 w-56 p-1.5 rounded-2xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark z-40 space-y-1"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={isBusy}
                  onClick={() => {
                    setShowMoreMenu(false);
                    setSelectedTargetId(matchedExisting ? String(matchedExisting.id) : null);
                    setTargetVersionQuery("");
                    setSameRaagOnly(Boolean(raag.trim()));
                    setConfirmAction("pick_target_version");
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/10 dark:hover:bg-m3-primary-dark/15 flex items-center gap-2 disabled:opacity-40"
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-base">
                    library_add
                  </span>
                  <span>Add as Lyric Version of...</span>
                </button>
                {matchedExisting && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isBusy || !canSubmit}
                    onClick={() => {
                      setShowMoreMenu(false);
                      void triggerApprove("publish");
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-gray-800 dark:text-gray-200 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark flex items-center gap-2 disabled:opacity-40"
                  >
                    <span aria-hidden="true" className="material-symbols-rounded text-base">
                      add_circle
                    </span>
                    <span>Publish as New Anyway</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  disabled={isBusy}
                  onClick={() => {
                    setShowMoreMenu(false);
                    void onMarkStatus("duplicate", reviewerNotes || null);
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-gray-800 dark:text-gray-200 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark flex items-center gap-2 disabled:opacity-40"
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-base">
                    content_copy
                  </span>
                  <span>Mark Duplicate</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={isBusy}
                  onClick={() => {
                    setShowMoreMenu(false);
                    void onMarkStatus("rejected", reviewerNotes || null);
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-gray-800 dark:text-gray-200 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark flex items-center gap-2 disabled:opacity-40"
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-base">
                    block
                  </span>
                  <span>Dismiss Bandish</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={isBusy}
                  onClick={() => {
                    setShowMoreMenu(false);
                    setConfirmAction("delete");
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-m3-error dark:text-m3-error-dark hover:bg-m3-error/10 flex items-center gap-2 disabled:opacity-40"
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-base">
                    delete
                  </span>
                  <span>Delete Entry</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export default function VerifyQueueClient({
  initialItems,
  existingBandishes,
  canonicalRaags,
}: VerifyQueueClientProps) {
  const router = useRouter();
  const [items, setItems] = useState<StagingBandishRecord[]>(initialItems);
  const [bookFilter, setBookFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("needs_review");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Cockpit drawer states
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);
  const [bulkPanel, setBulkPanel] = useState<"none" | "menu" | "dismiss_dups" | "accept_all">("none");
  const [bulkScope, setBulkScope] = useState<"pending" | "actionable">("actionable");
  const [bulkPublishLive, setBulkPublishLive] = useState<boolean>(false);

  // Unsaved-edits navigation guard
  const [isActiveDirty, setIsActiveDirty] = useState(false);
  const [pendingNavAction, setPendingNavAction] = useState<(() => void) | null>(null);
  const saveCurrentRef = useRef<(() => Promise<boolean>) | null>(null);
  const activeQueueBtnRef = useRef<HTMLButtonElement | null>(null);

  // Busy state + global spring toast bridge (with pause-on-hover + Undo)
  const [isBusy, setIsBusy] = useState(false);
  const { showToast: pushGlobalToast } = useToast();

  const showToast = useCallback(
    (payload: ToastPayload) => {
      pushGlobalToast({
        type: payload.type,
        message: payload.text,
        actionLabel: payload.undoLabel,
        onAction: payload.onUndo
          ? () => {
              void payload.onUndo?.();
            }
          : undefined,
        duration: payload.onUndo ? 6500 : undefined,
      });
    },
    [pushGlobalToast]
  );

  // Close open cockpit overlays on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (pendingNavAction) {
        setPendingNavAction(null);
      } else if (showQueueDrawer) {
        setShowQueueDrawer(false);
      } else if (bulkPanel !== "none") {
        setBulkPanel("none");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pendingNavAction, showQueueDrawer, bulkPanel]);

  // Auto-scroll active item into view when Queue Switcher opens
  useEffect(() => {
    if (showQueueDrawer && activeQueueBtnRef.current) {
      activeQueueBtnRef.current.scrollIntoView({ block: "nearest" });
    }
  }, [showQueueDrawer, selectedId]);

  const distinctBooks = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.book) set.add(item.book);
    }
    return Array.from(set).sort();
  }, [items]);

  const existingById = useMemo(() => {
    const map = new Map<string, ExistingBandishRef>();
    for (const b of existingBandishes) {
      map.set(String(b.id), b);
    }
    return map;
  }, [existingBandishes]);

  const stats = useMemo(() => {
    const scoped = bookFilter === "all" ? items : items.filter((i) => i.book === bookFilter);
    let needsReview = 0;
    let pending = 0;
    let approved = 0;
    let dismissed = 0;
    let actionableDuplicates = 0;
    let cleanNonDuplicates = 0;
    let allNonDuplicates = 0;
    for (const i of scoped) {
      const isActionable = i.status === "pending" || i.status === "needs_review";
      if (i.status === "needs_review") needsReview++;
      else if (i.status === "pending") pending++;
      else if (i.status === "approved") approved++;
      else if (i.status === "rejected" || i.status === "duplicate") dismissed++;

      if (isActionable) {
        if (i.matched_bandish_id) {
          actionableDuplicates++;
        } else {
          allNonDuplicates++;
          if (i.status === "pending") cleanNonDuplicates++;
        }
      }
    }
    return {
      total: scoped.length,
      actionable: needsReview + pending,
      needsReview,
      pending,
      approved,
      dismissed,
      actionableDuplicates,
      cleanNonDuplicates,
      allNonDuplicates,
    };
  }, [items, bookFilter]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (bookFilter !== "all" && item.book !== bookFilter) return false;
      if (statusFilter === "actionable" && item.status !== "pending" && item.status !== "needs_review")
        return false;
      if (statusFilter === "needs_review" && item.status !== "needs_review") return false;
      if (statusFilter === "pending" && item.status !== "pending") return false;
      if (
        statusFilter === "duplicates" &&
        !(item.matched_bandish_id && (item.status === "pending" || item.status === "needs_review"))
      )
        return false;
      if (statusFilter === "approved" && item.status !== "approved") return false;
      if (statusFilter === "dismissed" && item.status !== "rejected" && item.status !== "duplicate")
        return false;
      if (q) {
        const hay = `${item.title} ${item.raag} ${item.taal} ${item.book_page ?? ""} ${
          item.lyrics?.devanagari ?? ""
        } ${item.lyrics?.english ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, bookFilter, statusFilter, searchQuery]);

  const activeItem = useMemo(() => {
    if (filteredItems.length === 0) return null;
    if (selectedId) {
      const found = filteredItems.find((i) => i.id === selectedId);
      if (found) return found;
    }
    return filteredItems[0];
  }, [filteredItems, selectedId]);

  const activeIndex = useMemo(() => {
    if (!activeItem) return -1;
    return filteredItems.findIndex((i) => i.id === activeItem.id);
  }, [filteredItems, activeItem]);

  const matchedExisting = useMemo(() => {
    if (!activeItem) return null;
    if (activeItem.matched_bandish_id && existingById.has(activeItem.matched_bandish_id)) {
      return existingById.get(activeItem.matched_bandish_id) || null;
    }
    const normTitle = (activeItem.title || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const raagKey = (r: string) =>
      r
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "")
        .replace(/aa+/g, "a")
        .replace(/ee/g, "i")
        .replace(/oo/g, "u")
        .replace(/^darbari$/, "darbarikanada")
        .replace(/^todi$/, "miyankitodi")
        .replace(/^gaurmalhar$/, "gaudmalhar")
        .replace(/^gaundmalhar$/, "gaudmalhar")
        .replace(/^vasant$/, "basant");
    const normRaag = (activeItem.raag || "").toLowerCase().trim();
    const normRaagKey = raagKey(normRaag);
    if (!normTitle) return null;
    return (
      existingBandishes.find((b) => {
        const bRaag = (b.raag || "").toLowerCase().trim();
        const raagMatches = bRaag === normRaag || (normRaagKey !== "" && raagKey(bRaag) === normRaagKey);
        if (!raagMatches) return false;
        const bTitle = (b.title || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        if (!bTitle) return false;
        const prefixMatch = bTitle.slice(0, 12) === normTitle.slice(0, 12);
        return bTitle === normTitle || (normTitle.length >= 10 && prefixMatch);
      }) || null
    );
  }, [activeItem, existingById, existingBandishes]);

  const runWithDirtyGuard = useCallback(
    (action: () => void) => {
      if (isActiveDirty) {
        setPendingNavAction(() => action);
        return;
      }
      action();
    },
    [isActiveDirty]
  );

  const goToRelative = useCallback(
    (delta: number) => {
      if (filteredItems.length === 0) return;
      const nextIdx = Math.max(0, Math.min(filteredItems.length - 1, activeIndex + delta));
      if (nextIdx === activeIndex) return;
      const nextId = filteredItems[nextIdx].id;
      runWithDirtyGuard(() => setSelectedId(nextId));
    },
    [filteredItems, activeIndex, runWithDirtyGuard]
  );

  const advanceAfterResolution = useCallback(
    (resolvedId: string) => {
      const idx = filteredItems.findIndex((i) => i.id === resolvedId);
      const nextItem = filteredItems[idx + 1] || filteredItems[idx - 1] || null;
      setSelectedId(nextItem ? nextItem.id : null);
    },
    [filteredItems]
  );

  const handleSaveProgress = useCallback(
    async (payload: ReviewFormData): Promise<boolean> => {
      if (!activeItem || isBusy) return false;
      setIsBusy(true);
      try {
        const res = await updateStagingBandish(activeItem.id, payload);
        if (!res.success) {
          showToast({ type: "error", text: res.error || "Failed to save staging edits." });
          return false;
        }
        setItems((prev) =>
          prev.map((item) =>
            item.id === activeItem.id
              ? {
                  ...item,
                  title: payload.title.trim(),
                  raag: payload.raag.trim(),
                  taal: payload.taal.trim(),
                  lay: payload.lay,
                  composer: payload.composer.trim() || "unknown",
                  tradition: payload.tradition.trim() || "N/A",
                  book: payload.book.trim(),
                  lyrics: {
                    devanagari: payload.lyrics.devanagari.trim(),
                    english: payload.lyrics.english.trim(),
                  },
                  reviewer_notes: payload.reviewer_notes,
                }
              : item
          )
        );
        setIsActiveDirty(false);
        showToast({ type: "success", text: "Draft edits saved." });
        return true;
      } finally {
        setIsBusy(false);
      }
    },
    [activeItem, isBusy, showToast]
  );

  const handleApprove = useCallback(
    async (
      payload: ReviewFormData,
      mode: "publish" | "private_draft" | "update_matched" | "add_lyric_version",
      targetBandishIdOverride?: string | null
    ) => {
      if (!activeItem || isBusy) return;
      const targetId = targetBandishIdOverride ?? matchedExisting?.id ?? null;
      if ((mode === "update_matched" || mode === "add_lyric_version") && !targetId) return;
      const targetRef = targetId ? existingById.get(String(targetId)) || matchedExisting : matchedExisting;

      const resolvedId = activeItem.id;
      const prevStatus: "pending" | "needs_review" =
        activeItem.status === "pending" ? "pending" : "needs_review";

      setIsBusy(true);
      try {
        const res = await approveStagingBandish(
          resolvedId,
          payload,
          mode,
          targetId
        );
        if (!res.success) {
          showToast({ type: "error", text: res.error || "Approval failed." });
          return;
        }

        const createdBandishId = res.bandishId ?? null;
        setItems((prev) =>
          prev.map((item) =>
            item.id === resolvedId
              ? {
                  ...item,
                  title: payload.title.trim(),
                  raag: payload.raag.trim(),
                  taal: payload.taal.trim(),
                  lay: payload.lay,
                  composer: payload.composer.trim() || "unknown",
                  tradition: payload.tradition.trim() || "N/A",
                  book: payload.book.trim(),
                  lyrics: {
                    devanagari: payload.lyrics.devanagari.trim(),
                    english: payload.lyrics.english.trim(),
                  },
                  status: "approved",
                  approved_bandish_id: createdBandishId,
                  reviewed_at: new Date().toISOString(),
                }
              : item
          )
        );
        setIsActiveDirty(false);

        if (
          statusFilter === "actionable" ||
          statusFilter === "needs_review" ||
          statusFilter === "pending" ||
          statusFilter === "duplicates"
        ) {
          advanceAfterResolution(resolvedId);
        }

        const label =
          mode === "publish"
            ? "Verified & published live."
            : mode === "update_matched"
            ? "Updated existing published bandish."
            : mode === "add_lyric_version"
            ? `Added as alternate lyric version${targetRef ? ` on "${targetRef.title}"` : ""}.`
            : "Verified & saved as private draft.";

        showToast({
          type: "success",
          text: label,
          undoLabel:
            mode !== "update_matched" && mode !== "add_lyric_version" && createdBandishId
              ? "Undo"
              : undefined,
          onUndo:
            mode !== "update_matched" && mode !== "add_lyric_version" && createdBandishId
              ? async () => {
                  const undoRes = await undoApproveStagingBandish(
                    resolvedId,
                    createdBandishId,
                    prevStatus
                  );
                  if (undoRes.success) {
                    setItems((prev) =>
                      prev.map((it) =>
                        it.id === resolvedId
                          ? {
                              ...it,
                              status: prevStatus,
                              approved_bandish_id: null,
                              reviewed_at: null,
                            }
                          : it
                      )
                    );
                    setSelectedId(resolvedId);
                    showToast({ type: "info", text: "Approval undone and returned to queue." });
                    router.refresh();
                  } else {
                    showToast({ type: "error", text: undoRes.error || "Undo failed." });
                  }
                }
              : undefined,
        });
        router.refresh();
      } finally {
        setIsBusy(false);
      }
    },
    [activeItem, isBusy, matchedExisting, existingById, statusFilter, advanceAfterResolution, showToast, router]
  );

  const handleMarkStatus = useCallback(
    async (
      status: "duplicate" | "rejected" | "needs_review" | "pending",
      notes: string | null
    ) => {
      if (!activeItem || isBusy) return;
      const resolvedId = activeItem.id;
      const prevStatus = activeItem.status;

      setIsBusy(true);
      try {
        const res = await markStagingBandishStatus(resolvedId, status, notes);
        if (!res.success) {
          showToast({ type: "error", text: res.error || "Failed to update status." });
          return;
        }
        setItems((prev) =>
          prev.map((item) =>
            item.id === resolvedId
              ? {
                  ...item,
                  status,
                  reviewer_notes: notes,
                  reviewed_at:
                    status === "rejected" || status === "duplicate"
                      ? new Date().toISOString()
                      : null,
                }
              : item
          )
        );
        setIsActiveDirty(false);
        if (status === "duplicate" || status === "rejected") {
          advanceAfterResolution(resolvedId);
        }
        const canRestore = prevStatus === "pending" || prevStatus === "needs_review";
        showToast({
          type: "info",
          text: `Marked as ${formatCanonicalStatus(status)}.`,
          undoLabel: canRestore ? "Undo" : undefined,
          onUndo: canRestore
            ? async () => {
                const undoRes = await markStagingBandishStatus(resolvedId, prevStatus, null);
                if (undoRes.success) {
                  setItems((prev) =>
                    prev.map((it) =>
                      it.id === resolvedId ? { ...it, status: prevStatus, reviewed_at: null } : it
                    )
                  );
                  setSelectedId(resolvedId);
                  showToast({ type: "info", text: "Restored item to queue." });
                }
              }
            : undefined,
        });
      } finally {
        setIsBusy(false);
      }
    },
    [activeItem, isBusy, advanceAfterResolution, showToast]
  );

  const handleDeleteStaging = useCallback(async () => {
    if (!activeItem || isBusy) return;
    setIsBusy(true);
    try {
      const res = await deleteStagingBandish(activeItem.id);
      if (!res.success) {
        showToast({ type: "error", text: res.error || "Delete failed." });
        return;
      }
      const resolvedId = activeItem.id;
      setIsActiveDirty(false);
      advanceAfterResolution(resolvedId);
      setItems((prev) => prev.filter((item) => item.id !== resolvedId));
      showToast({ type: "info", text: "Removed entry from staging queue." });
    } finally {
      setIsBusy(false);
    }
  }, [activeItem, isBusy, advanceAfterResolution, showToast]);

  const handleDismissAllDuplicates = async () => {
    if (isBusy || stats.actionableDuplicates === 0) return;
    setIsBusy(true);
    try {
      const res = await dismissAllDuplicateStagingBandishes(bookFilter);
      if (!res.success) {
        showToast({ type: "error", text: res.error || "Failed to dismiss duplicates." });
        return;
      }
      const dismissedSet = new Set(res.dismissedIds);
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((item) =>
          dismissedSet.has(item.id)
            ? {
                ...item,
                status: "duplicate",
                reviewer_notes: "Bulk dismissed matched duplicate",
                reviewed_at: nowIso,
              }
            : item
        )
      );
      setBulkPanel("none");
      setSelectedId(null);
      showToast({
        type: "success",
        text: `Dismissed ${res.dismissedIds.length} matched duplicate(s).`,
      });
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const handleAcceptAll = async () => {
    const targetCount = bulkScope === "pending" ? stats.cleanNonDuplicates : stats.allNonDuplicates;
    if (isBusy || targetCount === 0) return;
    setIsBusy(true);
    try {
      const res = await approveAllStagingBandishes({
        bookFilter,
        statusScope: bulkScope,
        publishImmediately: bulkPublishLive,
        excludeDuplicates: true,
      });
      if (!res.success) {
        showToast({ type: "error", text: res.error || "Bulk approval failed." });
        return;
      }
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((item) =>
          res.approvedMap[item.id]
            ? {
                ...item,
                status: "approved",
                approved_bandish_id: res.approvedMap[item.id],
                reviewed_at: nowIso,
              }
            : item
        )
      );
      setBulkPanel("none");
      setSelectedId(null);
      const dest = bulkPublishLive ? "published live" : "saved as private drafts";
      showToast({
        type: "success",
        text: `Accepted ${res.approvedCount} OCR bandish${
          res.approvedCount === 1 ? "" : "es"
        } (${dest}, tagged OCR with scan PNGs).`,
      });
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  const isSecondaryStatusFilter =
    statusFilter === "actionable" ||
    statusFilter === "approved" ||
    statusFilter === "dismissed" ||
    statusFilter === "all";

  return (
    <div className="space-y-3">
      {/* SINGLE COMPACT PROOFREADING COCKPIT BAR */}
      <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Back + Title + Progress */}
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/editor"
            aria-label="Back to Editor Dashboard"
            className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold bg-m3-surface-container dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:border-m3-primary dark:hover:border-m3-primary-dark shrink-0 ${SPRING_PILL}`}
          >
            <span aria-hidden="true" className="material-symbols-rounded text-base">
              arrow_back
            </span>
            <span className="hidden sm:inline">Editor</span>
          </Link>

          <div className="flex items-baseline gap-2.5 min-w-0">
            <h1
              className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white tracking-tight truncate"
              style={{ fontVariationSettings: '"wght" 900, "wdth" 125, "ROND" 50' }}
            >
              Verification Queue
            </h1>
            <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 tabular-nums shrink-0">
              {stats.approved}/{stats.total} verified
            </span>
          </div>
        </div>

        {/* Center: 4 Canonical Filter Buckets (+ optional Book filter if > 1 book) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {distinctBooks.length > 1 && (
            <select
              aria-label="Filter queue by book"
              value={bookFilter}
              onChange={(e) => {
                const val = e.target.value;
                runWithDirtyGuard(() => {
                  setBookFilter(val);
                  setSelectedId(null);
                });
              }}
              className="px-3 py-1.5 rounded-full text-xs font-bold bg-m3-surface-container dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
            >
              <option value="all">All Books ({items.length})</option>
              {distinctBooks.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          )}

          <SegmentedControl<"needs_review" | "pending" | "duplicates">
            ariaLabel="Primary queue status filter"
            size="xs"
            surface="container"
            buttonClassName="px-3 py-1.5"
            value={
              statusFilter === "needs_review" ||
              statusFilter === "pending" ||
              statusFilter === "duplicates"
                ? statusFilter
                : null
            }
            onChange={(key) =>
              runWithDirtyGuard(() => {
                setStatusFilter(key);
                setSelectedId(null);
              })
            }
            options={[
              { value: "needs_review", label: `Needs Review (${stats.needsReview})` },
              { value: "pending", label: `Ready (${stats.pending})` },
              { value: "duplicates", label: `Duplicates (${stats.actionableDuplicates})` },
            ]}
          />

          <select
            aria-label="Additional queue status views"
            value={isSecondaryStatusFilter ? statusFilter : ""}
            onChange={(e) => {
              const val = e.target.value as StatusFilter;
              if (!val) return;
              runWithDirtyGuard(() => {
                setStatusFilter(val);
                setSelectedId(null);
              });
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark ${
              isSecondaryStatusFilter
                ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950 border-m3-primary dark:border-m3-primary-dark"
                : "bg-m3-surface-container/70 dark:bg-m3-surface-dark text-gray-700 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark"
            }`}
          >
            <option value="" disabled>
              More Views...
            </option>
            <option value="actionable">All Open ({stats.actionable})</option>
            <option value="approved">Verified ({stats.approved})</option>
            <option value="dismissed">Dismissed ({stats.dismissed})</option>
            <option value="all">All Entries ({stats.total})</option>
          </select>
        </div>

        {/* Right: Queue Switcher + Stepper + Bulk Trigger */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Queue Drawer Trigger */}
          <button
            type="button"
            aria-expanded={showQueueDrawer}
            onClick={() => {
              setBulkPanel("none");
              setShowQueueDrawer((v) => !v);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border tabular-nums ${SPRING_PILL} ${
              showQueueDrawer
                ? "bg-m3-primary/15 border-m3-primary dark:border-m3-primary-dark text-m3-primary dark:text-m3-primary-dark"
                : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:border-m3-primary dark:hover:border-m3-primary-dark"
            }`}
          >
            <span aria-hidden="true" className="material-symbols-rounded text-base">
              format_list_bulleted
            </span>
            <span>
              {filteredItems.length > 0 ? `${activeIndex + 1} / ${filteredItems.length}` : "0 / 0"}
            </span>
          </button>

          <button
            type="button"
            aria-label="Previous bandish"
            disabled={activeIndex <= 0}
            onClick={() => goToRelative(-1)}
            title="Previous (Alt + Left)"
            className={`p-1.5 border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200 disabled:opacity-35 hover:border-m3-primary dark:hover:border-m3-primary-dark ${SPRING_PILL}`}
          >
            <span aria-hidden="true" className="material-symbols-rounded text-base block">
              chevron_left
            </span>
          </button>
          <button
            type="button"
            aria-label="Next bandish"
            disabled={activeIndex < 0 || activeIndex >= filteredItems.length - 1}
            onClick={() => goToRelative(1)}
            title="Next (Alt + Right)"
            className={`p-1.5 border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200 disabled:opacity-35 hover:border-m3-primary dark:hover:border-m3-primary-dark ${SPRING_PILL}`}
          >
            <span aria-hidden="true" className="material-symbols-rounded text-base block">
              chevron_right
            </span>
          </button>

          {/* On-Demand Bulk Drawer Trigger */}
          {(stats.actionableDuplicates > 0 || stats.allNonDuplicates > 0) && (
            <button
              type="button"
              aria-expanded={bulkPanel !== "none"}
              onClick={() => {
                setShowQueueDrawer(false);
                setBulkPanel((p) => (p === "none" ? "menu" : "none"));
              }}
              className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold border ${SPRING_PILL} ${
                bulkPanel !== "none"
                  ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950 border-m3-primary dark:border-m3-primary-dark"
                  : "bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border-m3-primary/30"
              }`}
            >
              <span aria-hidden="true" className="material-symbols-rounded text-base">
                checklist
              </span>
              <span>Bulk</span>
            </button>
          )}
        </div>
      </div>

      {/* UNSAVED EDITS GUARD BANNER */}
      {pendingNavAction && (
        <div
          role="alertdialog"
          aria-label="Unsaved edits confirmation"
          className="p-4 rounded-3xl bg-m3-secondary/10 dark:bg-m3-secondary-dark/15 border border-m3-secondary/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="text-xs text-gray-900 dark:text-white space-y-0.5">
            <p className="font-bold">You have unsaved edits on this bandish.</p>
            <p className="text-gray-700 dark:text-gray-300">
              Save your changes to staging before moving on, or discard them.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setPendingNavAction(null)}
              className={`px-3.5 py-1.5 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 ${SPRING_PILL}`}
            >
              Stay Here
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                const fn = pendingNavAction;
                setPendingNavAction(null);
                setIsActiveDirty(false);
                fn();
              }}
              className={`px-3.5 py-1.5 text-xs font-bold border border-m3-error/40 text-m3-error dark:text-m3-error-dark ${SPRING_PILL}`}
            >
              Discard &amp; Continue
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={async () => {
                const ok = saveCurrentRef.current ? await saveCurrentRef.current() : true;
                if (ok) {
                  const fn = pendingNavAction;
                  setPendingNavAction(null);
                  fn();
                }
              }}
              className={`px-4 py-1.5 text-xs font-bold bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 ${SPRING_PILL}`}
            >
              Save &amp; Continue
            </button>
          </div>
        </div>
      )}

      {/* ON-DEMAND QUEUE SWITCHER DRAWER */}
      {showQueueDrawer && (
        <div
          role="region"
          aria-label="Queue switcher"
          className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-0 max-w-md">
              <span
                aria-hidden="true"
                className="material-symbols-rounded text-base text-gray-500 dark:text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2"
              >
                search
              </span>
              <input
                type="text"
                aria-label="Search queue by title, raag, page, or lyrics"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, raag, page, or lyrics..."
                className="w-full pl-10 pr-8 py-2 rounded-full text-xs bg-m3-surface-container dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-900 dark:hover:text-white"
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-base block">
                    close
                  </span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowQueueDrawer(false)}
              className={`px-3 py-1.5 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200 ${SPRING_PILL}`}
            >
              Close List
            </button>
          </div>

          <div
            data-lenis-prevent="true"
            className="max-h-60 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pr-1 m3-scrollbar overscroll-contain"
          >
            {filteredItems.map((item) => {
              const isCurrent = activeItem?.id === item.id;
              const pct = Math.round((item.diff_summary?.agreement_ratio ?? 1) * 100);
              return (
                <button
                  key={item.id}
                  ref={isCurrent ? activeQueueBtnRef : null}
                  type="button"
                  aria-current={isCurrent ? "true" : undefined}
                  onClick={() =>
                    runWithDirtyGuard(() => {
                      setSelectedId(item.id);
                      setShowQueueDrawer(false);
                    })
                  }
                  className={`w-full text-left px-3.5 py-2 rounded-2xl border text-xs flex items-center justify-between gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-m3-primary ${
                    isCurrent
                      ? "bg-m3-primary/10 dark:bg-m3-primary-dark/15 border-m3-primary dark:border-m3-primary-dark text-gray-900 dark:text-white font-bold"
                      : "border-m3-surface-high/60 dark:border-m3-surface-high-dark/60 hover:border-m3-primary dark:hover:border-m3-primary-dark text-gray-700 dark:text-gray-200"
                  }`}
                >
                  <span className="truncate">
                    {item.book_page ? `p.${item.book_page} · ` : ""}
                    {item.title}{" "}
                    <span className="text-gray-600 dark:text-gray-400">({item.raag})</span>
                  </span>
                  <span className="shrink-0 flex items-center gap-1.5">
                    {item.matched_bandish_id && (
                      <span className="px-1.5 py-0.5 rounded-full bg-m3-tertiary/15 text-m3-tertiary dark:text-m3-tertiary-dark text-[10px] font-bold">
                        DUP
                      </span>
                    )}
                    <span className="text-[11px] font-bold text-gray-700 dark:text-gray-300 tabular-nums">
                      {item.status === "approved" ? "Verified" : `${pct}%`}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ON-DEMAND BULK ACTIONS DRAWER */}
      {bulkPanel !== "none" && (
        <div
          role="region"
          aria-label="Bulk queue actions"
          className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-expanded={bulkPanel === "dismiss_dups"}
                disabled={isBusy || stats.actionableDuplicates === 0}
                onClick={() =>
                  setBulkPanel((p) => (p === "dismiss_dups" ? "menu" : "dismiss_dups"))
                }
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-m3-tertiary/10 hover:bg-m3-tertiary/20 dark:bg-m3-tertiary-dark/15 text-m3-tertiary dark:text-m3-tertiary-dark border border-m3-tertiary/30 disabled:opacity-40 ${SPRING_PILL}`}
              >
                <span aria-hidden="true" className="material-symbols-rounded text-base">
                  layers_clear
                </span>
                <span>Dismiss All Duplicates ({stats.actionableDuplicates})</span>
              </button>

              <button
                type="button"
                aria-expanded={bulkPanel === "accept_all"}
                disabled={isBusy || stats.allNonDuplicates === 0}
                onClick={() =>
                  setBulkPanel((p) => (p === "accept_all" ? "menu" : "accept_all"))
                }
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-m3-primary/10 hover:bg-m3-primary/20 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/30 disabled:opacity-40 ${SPRING_PILL}`}
              >
                <span aria-hidden="true" className="material-symbols-rounded text-base">
                  done_all
                </span>
                <span>Accept All Bandishes ({stats.allNonDuplicates})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setBulkPanel("none")}
              className={`px-3 py-1.5 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200 ${SPRING_PILL}`}
            >
              Close
            </button>
          </div>

          {bulkPanel === "dismiss_dups" && (
            <div className="p-4 rounded-2xl bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 border border-m3-tertiary/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-gray-900 dark:text-gray-100 space-y-0.5">
                <p className="font-bold">
                  Dismiss all {stats.actionableDuplicates} matched duplicate
                  {stats.actionableDuplicates === 1 ? "" : "s"}?
                </p>
                <p className="text-gray-700 dark:text-gray-300">
                  Marks staged items that already exist in your live database as Duplicate. Live bandishes are untouched.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setBulkPanel("menu")}
                  className={`px-3.5 py-2 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 ${SPRING_PILL}`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleDismissAllDuplicates}
                  className={`px-4 py-2 text-xs font-bold bg-m3-tertiary dark:bg-m3-tertiary-dark text-white dark:text-gray-950 disabled:opacity-50 ${SPRING_PILL}`}
                >
                  {isBusy ? "Dismissing..." : `Confirm Dismiss (${stats.actionableDuplicates})`}
                </button>
              </div>
            </div>
          )}

          {bulkPanel === "accept_all" && (
            <div className="p-4 rounded-2xl bg-m3-surface-container/70 dark:bg-m3-surface-dark border border-m3-primary/30 space-y-3">
              <div className="space-y-1">
                <p className="text-xs font-bold text-gray-900 dark:text-white">
                  Configure Bulk Acceptance ({stats.actionableDuplicates} matched duplicates skipped automatically)
                </p>
                <p className="text-xs text-gray-700 dark:text-gray-300">
                  Every accepted entry is labeled{" "}
                  <strong>&ldquo;Scanned using OCR · May not be accurate&rdquo;</strong> with its 300 DPI scan attached.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                    Scope:
                  </span>
                  <SegmentedControl<"pending" | "actionable">
                    ariaLabel="Bulk acceptance scope"
                    size="xs"
                    surface="white"
                    buttonClassName="px-3 py-1.5"
                    value={bulkScope}
                    onChange={setBulkScope}
                    options={[
                      { value: "pending", label: `Ready Only (${stats.cleanNonDuplicates})` },
                      { value: "actionable", label: `All Non-Duplicates (${stats.allNonDuplicates})` },
                    ]}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300">
                    Visibility:
                  </span>
                  <SegmentedControl<"private" | "live">
                    ariaLabel="Bulk acceptance visibility"
                    size="xs"
                    surface="white"
                    buttonClassName="px-3 py-1.5"
                    value={bulkPublishLive ? "live" : "private"}
                    onChange={(next) => setBulkPublishLive(next === "live")}
                    options={[
                      { value: "private", label: "Private Drafts" },
                      { value: "live", label: "Publish Live" },
                    ]}
                  />
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setBulkPanel("menu")}
                    className={`px-3.5 py-2 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200 ${SPRING_PILL}`}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={
                      isBusy ||
                      (bulkScope === "pending"
                        ? stats.cleanNonDuplicates
                        : stats.allNonDuplicates) === 0
                    }
                    onClick={handleAcceptAll}
                    className={`px-4 py-2 text-xs font-bold bg-m3-primary hover:opacity-95 dark:bg-m3-primary-dark text-white dark:text-gray-950 disabled:opacity-50 ${SPRING_PILL}`}
                  >
                    {isBusy
                      ? "Accepting..."
                      : `Confirm: ${bulkPublishLive ? "Publish" : "Save Private"} (${
                          bulkScope === "pending"
                            ? stats.cleanNonDuplicates
                            : stats.allNonDuplicates
                        })`}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MAIN WORKSPACE OR CLEAN EMPTY STATE */}
      {!activeItem ? (
        <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2.5rem] p-12 text-center space-y-4">
          <span
            aria-hidden="true"
            className="material-symbols-rounded text-5xl text-m3-primary dark:text-m3-primary-dark"
          >
            {stats.actionable === 0 && items.length > 0 ? "task_alt" : "fact_check"}
          </span>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">
            {items.length === 0
              ? "Verification Queue is Empty"
              : stats.actionable === 0
              ? "All Staged Bandishes Reviewed"
              : "No Bandishes Match This View"}
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 max-w-md mx-auto">
            {items.length === 0
              ? "New book scans uploaded through the OCR extraction pipeline will appear here for side-by-side verification."
              : stats.actionable === 0
              ? `${stats.approved} verified bandish${stats.approved === 1 ? "" : "es"} are ready in the archive.`
              : "Switch to another status bucket or clear your search filter to keep reviewing."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {(searchQuery || statusFilter !== "actionable" || bookFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setBookFilter("all");
                  setStatusFilter(stats.actionable > 0 ? "actionable" : "approved");
                }}
                className={`px-4 py-2 text-xs font-bold bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/25 ${SPRING_PILL}`}
              >
                {stats.actionable > 0 ? `Show All Open (${stats.actionable})` : `View Verified (${stats.approved})`}
              </button>
            )}
            <Link
              href="/editor"
              className={`px-4 py-2 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 ${SPRING_PILL}`}
            >
              Return to Editor Dashboard
            </Link>
          </div>
        </div>
      ) : (
        <BandishReviewPane
          key={activeItem.id}
          item={activeItem}
          matchedExisting={matchedExisting}
          existingBandishes={existingBandishes}
          canonicalRaags={canonicalRaags}
          isBusy={isBusy}
          hasOpenOverlay={showQueueDrawer || bulkPanel !== "none" || Boolean(pendingNavAction)}
          onDirtyChange={setIsActiveDirty}
          onSaveProgress={handleSaveProgress}
          onApprove={handleApprove}
          onMarkStatus={handleMarkStatus}
          onDelete={handleDeleteStaging}
          onNavigateRelative={goToRelative}
          onShowToast={showToast}
          registerSaveHandler={(fn) => {
            saveCurrentRef.current = fn;
          }}
        />
      )}
    </div>
  );
}
