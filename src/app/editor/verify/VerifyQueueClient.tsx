"use client";

import React, {
  useState,
  useMemo,
  useEffect,
  useCallback,
  useRef,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ToastProvider";
import { SegmentedControl } from "@/components/SegmentedControl";
import {
  StagingBandishRecord,
  BandishOverwriteSnapshot,
  approveStagingBandish,
  updateStagingBandish,
  markStagingBandishStatus,
  deleteStagingBandish,
  undoApproveStagingBandish,
  undoAddLyricVersionStagingBandish,
  undoOverwriteStagingBandish,
  dismissAllDuplicateStagingBandishes,
  undoBulkDismissDuplicateStagingBandishes,
  approveAllStagingBandishes,
  undoBulkApproveStagingBandishes,
  getStagingOcrPasses,
} from "@/app/actions";
import {
  transliterateDevanagari,
  deriveTitleFromDevanagari,
  cleanDevanagariLyrics,
  computeWordDiff,
} from "@/utils/devanagariTransliterator";
import { normalizeSingleTaal } from "@/utils/traditionFormatters";
import ScanAuditPane, {
  ZoomMode,
  VERIFY_SPRING_PILL,
} from "./ScanAuditPane";
import {
  ExistingBandishRef,
  LAY_OPTIONS,
  COMMON_TAALS,
  formatCanonicalStatus,
  formatPageCitation,
  applyIndexedWordReplacement,
  checkCanonicalTerm,
  findMatchedExistingBandish,
} from "./verifyHelpers";

interface VerifyQueueClientProps {
  initialItems: StagingBandishRecord[];
  existingBandishes: ExistingBandishRef[];
  canonicalRaags: string[];
}

interface ToastPayload {
  type: "success" | "error" | "info";
  text: string;
  actionLabel?: string;
  onAction?: () => Promise<void>;
}

type PrimaryBucket = "needs_review" | "pending" | "duplicates" | "archive";
type ArchiveSubFilter = "approved" | "dismissed" | "all";
type QueueSort = "page" | "lowest_match" | "raag";
type MobilePaneMode = "split" | "scan" | "edit";

type ActiveAction =
  | "idle"
  | "save"
  | "publish"
  | "private_draft"
  | "update_matched"
  | "add_lyric_version"
  | "delete";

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

const emptySubscribe = () => () => {};

function subscribeCompactPhone(listener: () => void) {
  const mql = window.matchMedia("(max-width: 767px)");
  mql.addEventListener("change", listener);
  return () => mql.removeEventListener("change", listener);
}

function getCompactPhoneSnapshot(): boolean {
  return window.matchMedia("(max-width: 767px)").matches;
}

function subscribeNarrowSheet(listener: () => void) {
  const mql = window.matchMedia("(max-width: 639px)");
  mql.addEventListener("change", listener);
  return () => mql.removeEventListener("change", listener);
}

function getNarrowSheetSnapshot(): boolean {
  return window.matchMedia("(max-width: 639px)").matches;
}

const VIEWER_PREFS_KEY = "bandish_verify_viewer_prefs_v1";

interface ViewerPrefs {
  zoomMode: ZoomMode;
  invertScan: boolean;
  highContrast: boolean;
  showSecondaryMeta: boolean;
}

const DEFAULT_VIEWER_PREFS: ViewerPrefs = {
  zoomMode: "fit",
  invertScan: false,
  highContrast: false,
  showSecondaryMeta: false,
};

let cachedViewerPrefsRaw: string | null = null;
let cachedViewerPrefsSnapshot: ViewerPrefs = DEFAULT_VIEWER_PREFS;
const viewerPrefsListeners = new Set<() => void>();

function subscribeViewerPrefs(listener: () => void) {
  viewerPrefsListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === VIEWER_PREFS_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    viewerPrefsListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getViewerPrefsSnapshot(): ViewerPrefs {
  try {
    const raw = window.localStorage.getItem(VIEWER_PREFS_KEY);
    if (raw === cachedViewerPrefsRaw) return cachedViewerPrefsSnapshot;
    cachedViewerPrefsRaw = raw;
    if (!raw) {
      cachedViewerPrefsSnapshot = DEFAULT_VIEWER_PREFS;
      return cachedViewerPrefsSnapshot;
    }
    const parsed = JSON.parse(raw) as Partial<ViewerPrefs>;
    cachedViewerPrefsSnapshot = {
      zoomMode:
        parsed.zoomMode && ZOOM_STEPS.includes(parsed.zoomMode)
          ? parsed.zoomMode
          : "fit",
      invertScan:
        typeof parsed.invertScan === "boolean" ? parsed.invertScan : false,
      highContrast:
        typeof parsed.highContrast === "boolean" ? parsed.highContrast : false,
      showSecondaryMeta:
        typeof parsed.showSecondaryMeta === "boolean"
          ? parsed.showSecondaryMeta
          : false,
    };
    return cachedViewerPrefsSnapshot;
  } catch {
    return DEFAULT_VIEWER_PREFS;
  }
}

function getServerViewerPrefsSnapshot(): ViewerPrefs {
  return DEFAULT_VIEWER_PREFS;
}

function updateViewerPrefs(updater: (prev: ViewerPrefs) => ViewerPrefs) {
  const next = updater(getViewerPrefsSnapshot());
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(VIEWER_PREFS_KEY, raw);
    cachedViewerPrefsRaw = raw;
    cachedViewerPrefsSnapshot = next;
  } catch {
    cachedViewerPrefsSnapshot = next;
  }
  viewerPrefsListeners.forEach((listener) => listener());
}

const INPUT_CLASS =
  "w-full px-3.5 py-2 rounded-2xl text-base sm:text-sm bg-m3-surface-container/70 dark:bg-m3-surface-dark border border-m3-surface-high/80 dark:border-m3-surface-high-dark/80 text-gray-900 dark:text-white placeholder:text-gray-600 dark:placeholder:text-gray-400 focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark focus-visible:outline-offset-2 focus:border-m3-primary dark:focus:border-m3-primary-dark";

const INPUT_ERROR_CLASS =
  "border-m3-error dark:border-m3-error-dark focus:border-m3-error dark:focus:border-m3-error-dark";

const DEVANAGARI_FONT_CLASS = "font-[family-name:var(--font-devanagari)]";

const ZOOM_STEPS: ZoomMode[] = ["fit", "100", "150", "200"];

interface BandishReviewPaneProps {
  item: StagingBandishRecord;
  matchedExisting: ExistingBandishRef | null;
  existingBandishes: ExistingBandishRef[];
  canonicalRaags: string[];
  isBusy: boolean;
  hasOpenOverlay: boolean;
  zoomMode: ZoomMode;
  onZoomChange: (mode: ZoomMode) => void;
  invertScan: boolean;
  onToggleInvert: () => void;
  highContrast: boolean;
  onToggleContrast: () => void;
  showSecondaryMeta: boolean;
  onToggleSecondaryMeta: () => void;
  mobilePane: MobilePaneMode;
  onChangeMobilePane: (mode: MobilePaneMode) => void;
  onDirtyChange: (dirty: boolean) => void;
  onSaveProgress: (payload: ReviewFormData) => Promise<boolean>;
  onApprove: (
    payload: ReviewFormData,
    mode: "publish" | "private_draft" | "update_matched" | "add_lyric_version",
    targetBandishIdOverride?: string | null
  ) => Promise<boolean>;
  onMarkStatus: (
    status: "duplicate" | "rejected" | "needs_review" | "pending",
    notes: string | null
  ) => Promise<void>;
  onDelete: () => Promise<boolean>;
  onNavigateRelative: (delta: number) => void;
  onOpenQueueSearch: () => void;
  onToggleHelp: () => void;
  onShowToast: (toast: ToastPayload) => void;
  registerSaveHandler: (fn: (() => Promise<boolean>) | null) => void;
}

const ocrPassesCache = new Map<
  string,
  { ocr_pass_a: string | null; ocr_pass_b: string | null }
>();

function BandishReviewPane({
  item,
  matchedExisting,
  existingBandishes,
  canonicalRaags,
  isBusy,
  hasOpenOverlay,
  zoomMode,
  onZoomChange,
  invertScan,
  onToggleInvert,
  highContrast,
  onToggleContrast,
  showSecondaryMeta,
  onToggleSecondaryMeta,
  mobilePane,
  onChangeMobilePane,
  onDirtyChange,
  onSaveProgress,
  onApprove,
  onMarkStatus,
  onDelete,
  onNavigateRelative,
  onOpenQueueSearch,
  onToggleHelp,
  onShowToast,
  registerSaveHandler,
}: BandishReviewPaneProps) {
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isNarrowSheet = useSyncExternalStore(
    subscribeNarrowSheet,
    getNarrowSheetSnapshot,
    () => false
  );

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

  // Honest English divergence tracking (never silently clobbers manual English edits)
  const [lastSyncedDev, setLastSyncedDev] = useState(item.lyrics?.devanagari || "");
  const isEnglishOutOfSync = devanagari.trim() !== lastSyncedDev.trim();

  const [resolvedDiffs, setResolvedDiffs] = useState<Record<number, "a" | "b">>({});
  const [showCompareDuplicate, setShowCompareDuplicate] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [moreMenuPos, setMoreMenuPos] = useState<{ bottom: number; right: number } | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    "none" | "add_version" | "overwrite" | "delete" | "pick_target_version"
  >("none");
  const [targetVersionQuery, setTargetVersionQuery] = useState("");
  const [sameRaagOnly, setSameRaagOnly] = useState(true);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<ActiveAction>("idle");
  const [isDesktopSplit, setIsDesktopSplit] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsDesktopSplit(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const moreBtnRef = useRef<HTMLButtonElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const raagInputRef = useRef<HTMLInputElement | null>(null);
  const taalInputRef = useRef<HTMLInputElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const devTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const engTextareaRef = useRef<HTMLTextAreaElement | null>(null);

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

  const [lazyOcrPasses, setLazyOcrPasses] = useState<{
    id: string;
    ocr_pass_a: string | null;
    ocr_pass_b: string | null;
  } | null>(() => {
    const cached = ocrPassesCache.get(item.id);
    return cached ? { id: item.id, ...cached } : null;
  });

  // Lazy-load heavy dual-OCR pass text only for the currently open item (saves ~55-65% DB egress on queue load)
  useEffect(() => {
    if (item.ocr_pass_a !== undefined || item.ocr_pass_b !== undefined) return;
    if (ocrPassesCache.has(item.id)) return;
    let cancelled = false;
    getStagingOcrPasses(item.id).then((res) => {
      if (cancelled || !res.success) return;
      const entry = { ocr_pass_a: res.ocr_pass_a, ocr_pass_b: res.ocr_pass_b };
      ocrPassesCache.set(item.id, entry);
      setLazyOcrPasses({ id: item.id, ...entry });
    });
    return () => {
      cancelled = true;
    };
  }, [item.id, item.ocr_pass_a, item.ocr_pass_b]);

  const effectivePassA =
    item.ocr_pass_a !== undefined
      ? item.ocr_pass_a
      : lazyOcrPasses?.id === item.id
        ? lazyOcrPasses.ocr_pass_a
        : null;
  const effectivePassB =
    item.ocr_pass_b !== undefined
      ? item.ocr_pass_b
      : lazyOcrPasses?.id === item.id
        ? lazyOcrPasses.ocr_pass_b
        : null;

  const diffChunks = useMemo(() => {
    if (!effectivePassA && !effectivePassB) return [];
    return computeWordDiff(effectivePassA || "", effectivePassB || "");
  }, [effectivePassA, effectivePassB]);

  const totalDiffCount = useMemo(
    () => diffChunks.filter((c) => c.type === "diff").length,
    [diffChunks]
  );

  // Canonical Raag & Taal advisory checks (catches OCR typos like "Shuddha Kalyaan", "Jhapa Taala")
  const raagCheck = useMemo(
    () => checkCanonicalTerm(raag, canonicalRaags),
    [raag, canonicalRaags]
  );
  const taalCheck = useMemo(() => {
    const trimmed = taal.trim();
    if (!trimmed) return { isCanonical: true, suggestion: null as string | null };
    const rawTokens = trimmed
      .split(/[,;/&]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawTokens.length === 0) return { isCanonical: true, suggestion: null as string | null };

    let allCanonical = true;
    const suggestedTokens: string[] = [];
    for (const token of rawTokens) {
      const normalized = normalizeSingleTaal(token);
      const check = checkCanonicalTerm(normalized, COMMON_TAALS);
      if (normalized.toLowerCase() !== token.toLowerCase() && COMMON_TAALS.includes(normalized)) {
        allCanonical = false;
        suggestedTokens.push(normalized);
      } else if (!check.isCanonical) {
        allCanonical = false;
        suggestedTokens.push(check.suggestion || normalized);
      } else {
        suggestedTokens.push(normalized);
      }
    }
    const deduped = Array.from(new Set(suggestedTokens.filter((t) => t && t !== "unknown")));
    const suggestion = !allCanonical && deduped.length > 0 ? deduped.join(", ") : null;
    return { isCanonical: allCanonical, suggestion };
  }, [taal]);

  // Field-level validation guards
  const fieldErrors = useMemo(() => {
    return {
      raag: !raag.trim() ? "Raag is required." : null,
      taal: !taal.trim() ? "Taal is required." : null,
      title: !title.trim() ? "Title is required." : null,
      devanagari: !devanagari.trim()
        ? "Devanagari lyrics are required."
        : devanagari.includes("[?]")
        ? "Resolve [?] OCR uncertainty markers in Devanagari before approving."
        : null,
      english: !english.trim() ? "English transliteration is required." : null,
    };
  }, [raag, taal, title, devanagari, english]);

  const validationIssues = useMemo(
    () => Object.values(fieldErrors).filter((msg): msg is string => Boolean(msg)),
    [fieldErrors]
  );

  const hasUncertainMarker = devanagari.includes("[?]");
  const canSubmit = validationIssues.length === 0;

  const focusFirstInvalidField = useCallback(() => {
    if (fieldErrors.raag) {
      raagInputRef.current?.focus();
      raagInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (fieldErrors.taal) {
      taalInputRef.current?.focus();
      taalInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (fieldErrors.title) {
      titleInputRef.current?.focus();
      titleInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (fieldErrors.devanagari) {
      devTextareaRef.current?.focus();
      devTextareaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (fieldErrors.english) {
      engTextareaRef.current?.focus();
      engTextareaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [fieldErrors]);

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
    setActiveAction("save");
    try {
      return await onSaveProgress(buildPayload());
    } finally {
      setActiveAction("idle");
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
        focusFirstInvalidField();
        onShowToast({
          type: "error",
          text: `Resolve before approving: ${validationIssues[0]}`,
        });
        return;
      }
      setActiveAction(mode);
      try {
        const ok = await onApprove(buildPayload(), mode, targetBandishIdOverride);
        if (ok) {
          setConfirmAction("none");
        }
      } finally {
        setActiveAction("idle");
      }
    },
    [canSubmit, focusFirstInvalidField, validationIssues, onShowToast, onApprove, buildPayload]
  );

  const handleConfirmDelete = useCallback(async () => {
    setActiveAction("delete");
    try {
      const ok = await onDelete();
      if (ok) {
        setConfirmAction("none");
      }
    } finally {
      setActiveAction("idle");
    }
  }, [onDelete]);

  // Portaled More menu positioning + outside-click dismiss + ARIA roving keyboard navigation
  const openMoreMenu = useCallback(() => {
    const btn = moreBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 248;
    const clampedRight = Math.max(
      12,
      Math.min(window.innerWidth - rect.right, window.innerWidth - menuWidth - 12)
    );
    const bottomOffset = Math.max(12, window.innerHeight - rect.top + 8);
    setMoreMenuPos({ bottom: bottomOffset, right: clampedRight });
    setShowMoreMenu(true);
  }, []);

  const closeMoreMenu = useCallback((returnFocus = false) => {
    setShowMoreMenu(false);
    if (returnFocus) {
      requestAnimationFrame(() => moreBtnRef.current?.focus());
    }
  }, []);

  useEffect(() => {
    if (!showMoreMenu) return;

    // Focus first enabled menuitem
    requestAnimationFrame(() => {
      const firstItem = moreMenuRef.current?.querySelector<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)'
      );
      firstItem?.focus();
    });

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        moreMenuRef.current?.contains(target) ||
        moreBtnRef.current?.contains(target)
      ) {
        return;
      }
      closeMoreMenu(false);
    };

    const handleReposition = () => closeMoreMenu(false);

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("resize", handleReposition);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("resize", handleReposition);
    };
  }, [showMoreMenu, closeMoreMenu]);

  const handleMoreMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      moreMenuRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)'
      ) || []
    );
    if (items.length === 0) return;
    const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);

    if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(currentIdx + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(currentIdx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeMoreMenu(true);
    } else if (e.key === "Tab") {
      closeMoreMenu(false);
    }
  };

  const handleSyncEnglish = useCallback(() => {
    const cleaned = cleanDevanagariLyrics(devanagari);
    setDevanagari(cleaned);
    setEnglish(transliterateDevanagari(cleaned));
    setLastSyncedDev(cleaned);
    onShowToast({ type: "info", text: "Synced English transliteration from Devanagari." });
  }, [devanagari, onShowToast]);

  const handleFormatDandas = useCallback(() => {
    const cleaned = cleanDevanagariLyrics(devanagari);
    if (cleaned === devanagari) {
      onShowToast({ type: "info", text: "Devanagari spacing and dandas are already clean." });
      return;
    }
    setDevanagari(cleaned);
    onShowToast({ type: "info", text: "Formatted Devanagari spacing and । / ॥ bars." });
  }, [devanagari, onShowToast]);

  const handleSyncTitle = useCallback(() => {
    const derived = deriveTitleFromDevanagari(devanagari, 5);
    if (derived) {
      setTitle(derived);
      onShowToast({ type: "info", text: `Updated title to "${derived}".` });
    }
  }, [devanagari, onShowToast]);

  // Safe cross-platform keyboard shortcuts (replaces Windows Browser-Back Alt+Left)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showMoreMenu) {
          e.preventDefault();
          closeMoreMenu(true);
          return;
        }
        if (confirmAction !== "none") {
          e.preventDefault();
          setConfirmAction("none");
          return;
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!isBusy) void handleSave();
        return;
      }

      if (hasOpenOverlay || confirmAction !== "none" || showMoreMenu) return;

      // Safe Prev / Next everywhere: Ctrl+Shift+ArrowLeft / ArrowRight
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
        e.preventDefault();
        onNavigateRelative(e.key === "ArrowRight" ? 1 : -1);
        return;
      }

      // Sync English: Ctrl+Shift+E
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        handleSyncEnglish();
        return;
      }

      // Mark Duplicate: Ctrl+Shift+D
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        if (!isBusy) void onMarkStatus("duplicate", reviewerNotes || null);
        return;
      }

      // Primary action / Private draft: Ctrl+Enter / Ctrl+Shift+Enter
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (isBusy) return;
        if (e.shiftKey) {
          void triggerApprove("private_draft");
          return;
        }
        if (matchedExisting) {
          if (!canSubmit) {
            focusFirstInvalidField();
            onShowToast({
              type: "error",
              text: `Resolve before approving: ${validationIssues[0]}`,
            });
            return;
          }
          setConfirmAction("add_version");
          return;
        }
        void triggerApprove("publish");
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTextControl =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;

      if (isTextControl) return;

      if (e.key === "[") {
        e.preventDefault();
        onNavigateRelative(-1);
      } else if (e.key === "]") {
        e.preventDefault();
        onNavigateRelative(1);
      } else if (e.key === "/") {
        e.preventDefault();
        onOpenQueueSearch();
      } else if (e.key === "?") {
        e.preventDefault();
        onToggleHelp();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        const idx = ZOOM_STEPS.indexOf(zoomMode);
        if (idx < ZOOM_STEPS.length - 1) onZoomChange(ZOOM_STEPS[idx + 1]);
      } else if (e.key === "-") {
        e.preventDefault();
        const idx = ZOOM_STEPS.indexOf(zoomMode);
        if (idx > 0) onZoomChange(ZOOM_STEPS[idx - 1]);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    confirmAction,
    showMoreMenu,
    closeMoreMenu,
    hasOpenOverlay,
    isBusy,
    matchedExisting,
    canSubmit,
    focusFirstInvalidField,
    validationIssues,
    handleSave,
    handleSyncEnglish,
    onMarkStatus,
    reviewerNotes,
    onNavigateRelative,
    onOpenQueueSearch,
    onToggleHelp,
    onShowToast,
    triggerApprove,
    zoomMode,
    onZoomChange,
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

  const handleLoadPass = (which: "a" | "b") => {
    const raw = which === "a" ? effectivePassA : effectivePassB;
    if (!raw) return;
    const cleaned = cleanDevanagariLyrics(raw);
    setDevanagari(cleaned);
    const resolvedAll: Record<number, "a" | "b"> = {};
    diffChunks.forEach((c, idx) => {
      if (c.type === "diff") resolvedAll[idx] = which;
    });
    setResolvedDiffs(resolvedAll);
    onShowToast({
      type: "info",
      text: `Loaded OCR Pass ${which.toUpperCase()} into Devanagari. Click "Sync English" when ready.`,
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

    const { text: updatedDev, applied } = applyIndexedWordReplacement(
      devanagari,
      diffChunks,
      chunkIndex,
      oldToken,
      newToken
    );

    if (!applied) {
      onShowToast({
        type: "info",
        text: "Could not match that phrase in the editor (it may already have been edited manually).",
      });
      return;
    }

    setDevanagari(updatedDev);
    setResolvedDiffs((prev) => ({ ...prev, [chunkIndex]: choice }));
  };

  const hideScanOnMobile = mobilePane === "edit";
  const hideEditOnMobile = mobilePane === "scan";

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-stretch">
      {/* LEFT PANE: Source Scan + Collapsible Dual-OCR Audit */}
      <ScanAuditPane
        item={item}
        diffChunks={diffChunks}
        totalDiffCount={totalDiffCount}
        resolvedDiffs={resolvedDiffs}
        hasUncertainMarker={hasUncertainMarker}
        zoomMode={zoomMode}
        onZoomChange={onZoomChange}
        invertScan={invertScan}
        onToggleInvert={onToggleInvert}
        highContrast={highContrast}
        onToggleContrast={onToggleContrast}
        onLoadPass={handleLoadPass}
        onApplyDiffChunk={handleApplyDiffChunk}
        compactSplitHeight={mobilePane === "split"}
        isDesktopSplit={isDesktopSplit}
        className={`lg:col-span-6 ${hideScanOnMobile ? "hidden lg:flex" : "flex"}`}
      />

      {/* MOBILE SCAN-ONLY STICKY THUMB BAR (< lg when viewing Scan alone) */}
      {hideEditOnMobile && (
        <div
          style={{ bottom: "var(--global-player-height, 0px)" }}
          className="lg:hidden sticky z-20 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] rounded-full bg-white/95 dark:bg-m3-surface-container-dark/95 backdrop-blur-md border border-m3-surface-high dark:border-m3-surface-high-dark flex items-center justify-between gap-2"
        >
          <button
            type="button"
            onClick={() => onChangeMobilePane("edit")}
            className={`flex-1 min-h-11 px-4 py-2 bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer ${VERIFY_SPRING_PILL}`}
          >
            <span aria-hidden="true" className="material-symbols-rounded text-base">
              edit_note
            </span>
            <span>Flip to Editor</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeMobilePane("split")}
            className={`min-h-11 px-3.5 py-2 border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer ${VERIFY_SPRING_PILL}`}
          >
            <span aria-hidden="true" className="material-symbols-rounded text-base">
              view_agenda
            </span>
            <span>Split</span>
          </button>
        </div>
      )}

      {/* RIGHT PANE: Scan-Ordered Bandish Proofreading Editor + Sticky Thumb-Zone Footer */}
      <section
        aria-label="Bandish editor"
        className={`lg:col-span-6 bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] overflow-x-clip lg:overflow-hidden flex-col lg:min-h-0 ${
          hideEditOnMobile ? "hidden lg:flex" : "flex"
        }`}
      >
        {/* Editor Scrollable Body (independent inner scroll on lg+ split pane; native page scroll below lg) */}
        <div
          data-lenis-prevent={isDesktopSplit ? "true" : undefined}
          className="flex-1 lg:overflow-y-auto lg:overscroll-contain p-4 sm:p-5 pb-6 space-y-5 m3-scrollbar"
        >
          <h2 className="sr-only">Bandish Details and Lyrics</h2>

          {/* Only render a lean inline status line when actionable or archived — no redundant bucket pill */}
          {(isDirty ||
            Boolean(item.approved_bandish_id) ||
            isEnglishOutOfSync ||
            item.status === "approved" ||
            item.status === "rejected" ||
            item.status === "duplicate") && (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-m3-surface-high/70 dark:border-m3-surface-high-dark/70 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {(item.status === "approved" ||
                  item.status === "rejected" ||
                  item.status === "duplicate") && (
                  <span
                    className={`font-bold ${
                      item.status === "approved"
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-gray-600 dark:text-gray-300"
                    }`}
                  >
                    {formatCanonicalStatus(item.status)}
                  </span>
                )}

                {isDirty && (
                  <span className="font-semibold text-m3-secondary dark:text-m3-secondary-dark inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-m3-secondary dark:bg-m3-secondary-dark"
                    />
                    Unsaved edits
                  </span>
                )}

                {item.approved_bandish_id && (
                  <Link
                    href={`/bandish/${item.approved_bandish_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group font-bold text-m3-primary dark:text-m3-primary-dark inline-flex items-center gap-1"
                  >
                    <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">View Live Entry</span>
                    <span aria-hidden="true" className="material-symbols-rounded text-sm">
                      open_in_new
                    </span>
                  </Link>
                )}
              </div>

              {isEnglishOutOfSync && (
                <button
                  type="button"
                  onClick={handleSyncEnglish}
                  className="group inline-flex items-center gap-1 font-semibold text-m3-secondary dark:text-m3-secondary-dark cursor-pointer"
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-sm">
                    sync_problem
                  </span>
                  <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">English out of sync · Sync</span>
                </button>
              )}
            </div>
          )}

          {/* Duplicate Alert with Side-by-Side Lyrics Compare (Neutral Mark Duplicate avoids Overwrite amber collision) */}
          {matchedExisting && (
            <div className="p-4 rounded-3xl bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 border border-m3-tertiary/30 dark:border-m3-tertiary-dark/30 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div className="flex items-start gap-2 min-w-0 flex-1">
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
                    <p className="text-xs text-gray-700 dark:text-gray-300 mt-0.5">
                      Compare lyrics to attach as a Lyric Version, dismiss as Duplicate, or overwrite the live entry via More.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {matchedExisting.lyrics?.devanagari && (
                    <button
                      type="button"
                      aria-expanded={showCompareDuplicate}
                      onClick={() => setShowCompareDuplicate((v) => !v)}
                      className={`min-h-9 px-3 py-1.5 text-xs font-bold border border-m3-tertiary/35 dark:border-m3-tertiary-dark/35 text-m3-tertiary dark:text-m3-tertiary-dark cursor-pointer ${VERIFY_SPRING_PILL}`}
                    >
                      {showCompareDuplicate ? "Hide Diff" : "Compare Lyrics"}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onMarkStatus("duplicate", reviewerNotes || null)}
                    className={`min-h-9 px-3.5 py-1.5 text-xs font-bold bg-white dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark text-gray-900 dark:text-white disabled:opacity-50 cursor-pointer ${VERIFY_SPRING_PILL}`}
                  >
                    Mark Duplicate
                  </button>
                </div>
              </div>

              {showCompareDuplicate && matchedExisting.lyrics?.devanagari && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-3 rounded-2xl bg-white/90 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 block mb-1.5">
                      Existing Live Bandish
                    </span>
                    <p
                      lang="hi"
                      className={`whitespace-pre-wrap text-sm leading-[1.85] text-gray-900 dark:text-gray-100 ${DEVANAGARI_FONT_CLASS}`}
                    >
                      {matchedExisting.lyrics.devanagari}
                    </p>
                  </div>
                  <div className="p-3 rounded-2xl bg-white/90 dark:bg-m3-surface-dark border border-m3-primary/35 dark:border-m3-primary-dark/35">
                    <span className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark block mb-1.5">
                      New OCR Scan
                    </span>
                    <p
                      lang="hi"
                      className={`whitespace-pre-wrap text-sm leading-[1.85] text-gray-900 dark:text-gray-100 ${DEVANAGARI_FONT_CLASS}`}
                    >
                      {devanagari}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SCAN-ALIGNED TOP METADATA STRIP: Raag, Taal, Title, Lay */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3.5 gap-y-3.5">
            <div>
              <label
                htmlFor="verify-raag"
                className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 block mb-1.5"
              >
                Raag
              </label>
              <input
                ref={raagInputRef}
                id="verify-raag"
                type="text"
                list="canonical-raags-datalist"
                value={raag}
                aria-invalid={Boolean(fieldErrors.raag)}
                onChange={(e) => setRaag(e.target.value)}
                className={`${INPUT_CLASS} font-semibold ${
                  fieldErrors.raag ? INPUT_ERROR_CLASS : ""
                }`}
              />
              <datalist id="canonical-raags-datalist">
                {canonicalRaags.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
              {fieldErrors.raag ? (
                <p className="text-xs font-semibold text-m3-error dark:text-m3-error-dark mt-1">
                  {fieldErrors.raag}
                </p>
              ) : !raagCheck.isCanonical ? (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-m3-tertiary dark:text-m3-tertiary-dark font-semibold">
                  <span>Non-canonical spelling</span>
                  {raagCheck.suggestion && (
                    <button
                      type="button"
                      onClick={() => setRaag(raagCheck.suggestion!)}
                      className={`px-2.5 py-0.5 text-xs font-bold bg-m3-tertiary/15 dark:bg-m3-tertiary-dark/15 border border-m3-tertiary/35 dark:border-m3-tertiary-dark/35 cursor-pointer ${VERIFY_SPRING_PILL}`}
                    >
                      Use &ldquo;{raagCheck.suggestion}&rdquo;
                    </button>
                  )}
                </div>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="verify-taal"
                className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 block mb-1.5"
              >
                Taal (Comma Separated)
              </label>
              <input
                ref={taalInputRef}
                id="verify-taal"
                type="text"
                list="common-taals-datalist"
                placeholder="e.g. Tintaal, Ektaal"
                value={taal}
                aria-invalid={Boolean(fieldErrors.taal)}
                onChange={(e) => setTaal(e.target.value)}
                className={`${INPUT_CLASS} font-semibold ${
                  fieldErrors.taal ? INPUT_ERROR_CLASS : ""
                }`}
              />
              <datalist id="common-taals-datalist">
                {COMMON_TAALS.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
              {fieldErrors.taal ? (
                <p className="text-xs font-semibold text-m3-error dark:text-m3-error-dark mt-1">
                  {fieldErrors.taal}
                </p>
              ) : !taalCheck.isCanonical ? (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-m3-tertiary dark:text-m3-tertiary-dark font-semibold">
                  <span>Non-standard taal</span>
                  {taalCheck.suggestion && (
                    <button
                      type="button"
                      onClick={() => setTaal(taalCheck.suggestion!)}
                      className={`px-2.5 py-0.5 text-xs font-bold bg-m3-tertiary/15 dark:bg-m3-tertiary-dark/15 border border-m3-tertiary/35 dark:border-m3-tertiary-dark/35 cursor-pointer ${VERIFY_SPRING_PILL}`}
                    >
                      Use &ldquo;{taalCheck.suggestion}&rdquo;
                    </button>
                  )}
                </div>
              ) : null}
            </div>

            <div className="sm:col-span-2 grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
              <div className="md:col-span-7">
                <label
                  htmlFor="verify-title"
                  className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 block mb-1.5"
                >
                  Title
                </label>
                <input
                  ref={titleInputRef}
                  id="verify-title"
                  type="text"
                  value={title}
                  aria-invalid={Boolean(fieldErrors.title)}
                  onChange={(e) => setTitle(e.target.value)}
                  className={`${INPUT_CLASS} font-semibold ${
                    fieldErrors.title ? INPUT_ERROR_CLASS : ""
                  }`}
                />
                {fieldErrors.title && (
                  <p className="text-xs font-semibold text-m3-error dark:text-m3-error-dark mt-1">
                    {fieldErrors.title}
                  </p>
                )}
              </div>

              <fieldset className="md:col-span-5">
                <legend className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 mb-2">
                  Lay
                </legend>
                <div className="flex flex-wrap items-center gap-1.5">
                  {LAY_OPTIONS.map((opt) => {
                    const active = lay.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleLay(opt)}
                        className={`touch-hit-expand min-h-[34px] px-3.5 py-1.5 text-xs font-bold border cursor-pointer ${VERIFY_SPRING_PILL} ${
                          active
                            ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950 border-transparent"
                            : "bg-m3-surface-container/75 dark:bg-m3-surface-dark border-m3-surface-high/80 dark:border-m3-surface-high-dark/80 text-gray-700 dark:text-gray-200 hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </div>
          </div>

          {/* LYRICS GROUP: Tightly paired Devanagari + Transliteration */}
          <div className="space-y-4">
            {/* Devanagari Lyrics (Noto Sans Devanagari + lang="hi", no silent onBlur mutation) */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="verify-devanagari"
                  className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300"
                >
                  Devanagari Lyrics
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSyncEnglish}
                    title="Regenerate English transliteration from Devanagari (Ctrl+Shift+E)"
                    className={`touch-hit-expand inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 text-xs font-semibold cursor-pointer ${VERIFY_SPRING_PILL} ${
                      isEnglishOutOfSync
                        ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950"
                        : "bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/18 dark:hover:bg-m3-primary-dark/25"
                    }`}
                  >
                    <span aria-hidden="true" className="material-symbols-rounded text-sm">
                      sync
                    </span>
                    <span>Sync English</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSyncTitle}
                    className={`touch-hit-expand inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 text-xs font-semibold bg-m3-surface-container/75 dark:bg-m3-surface-dark text-gray-700 dark:text-gray-200 hover:bg-m3-surface-high/60 dark:hover:bg-m3-surface-high-dark cursor-pointer ${VERIFY_SPRING_PILL}`}
                  >
                    <span aria-hidden="true" className="material-symbols-rounded text-sm">
                      title
                    </span>
                    <span>Sync Title</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFormatDandas}
                    title="Clean stanza spacing and add । / ॥ verse bars"
                    className={`touch-hit-expand inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 text-xs font-semibold bg-m3-surface-container/75 dark:bg-m3-surface-dark text-gray-700 dark:text-gray-200 hover:bg-m3-surface-high/60 dark:hover:bg-m3-surface-high-dark cursor-pointer ${VERIFY_SPRING_PILL}`}
                  >
                    <span>। / ॥</span>
                  </button>
                </div>
              </div>
              <textarea
                ref={devTextareaRef}
                id="verify-devanagari"
                lang="hi"
                value={devanagari}
                aria-invalid={Boolean(fieldErrors.devanagari)}
                onChange={(e) => setDevanagari(e.target.value)}
                rows={5}
                spellCheck={false}
                className={`${INPUT_CLASS} ${DEVANAGARI_FONT_CLASS} p-3 sm:p-3.5 text-base sm:text-lg leading-[1.8] font-medium ${
                  fieldErrors.devanagari ? INPUT_ERROR_CLASS : ""
                }`}
                placeholder="स्थायी और अंतरा देवनागरी में..."
              />
              {fieldErrors.devanagari && (
                <p role="alert" className="text-xs font-semibold text-m3-error dark:text-m3-error-dark">
                  {fieldErrors.devanagari}
                </p>
              )}
            </div>

            {/* English Phonetic Transliteration */}
            <div className="space-y-1.5">
              <label
                htmlFor="verify-english"
                className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 block"
              >
                Transliteration
              </label>
              <textarea
                ref={engTextareaRef}
                id="verify-english"
                value={english}
                aria-invalid={Boolean(fieldErrors.english)}
                onChange={(e) => setEnglish(e.target.value)}
                rows={4}
                className={`${INPUT_CLASS} p-3 sm:p-3.5 text-base leading-relaxed font-sans font-medium ${
                  fieldErrors.english ? INPUT_ERROR_CLASS : ""
                }`}
                placeholder="Sthayi and antara transliteration..."
              />
              {fieldErrors.english && (
                <p role="alert" className="text-xs font-semibold text-m3-error dark:text-m3-error-dark">
                  {fieldErrors.english}
                </p>
              )}
            </div>
          </div>

          {/* Collapsible Book & Attribution Metadata (persisted across items) */}
          <div className="border-t border-m3-surface-high dark:border-m3-surface-high-dark pt-2.5">
            <button
              type="button"
              aria-expanded={showSecondaryMeta}
              onClick={onToggleSecondaryMeta}
              className="w-full min-h-10 py-1.5 flex items-center justify-between gap-2 text-left text-xs font-bold text-gray-800 dark:text-gray-200 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark rounded-2xl cursor-pointer"
            >
              <span className="truncate">
                Book &amp; Attribution Details{" "}
                <span className="font-medium text-gray-600 dark:text-gray-300">
                  · {composer} · {tradition}
                </span>
              </span>
              <span aria-hidden="true" className="material-symbols-rounded text-base shrink-0">
                {showSecondaryMeta ? "expand_less" : "expand_more"}
              </span>
            </button>

            {showSecondaryMeta && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5">
                <div>
                  <label
                    htmlFor="verify-composer"
                    className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 block mb-1"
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
                    className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 block mb-1"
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
                    className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 block mb-1"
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
                    className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 block mb-1"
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

        {/* INLINE CONFIRMATION: Add as Lyric Version (Auto-Matched Duplicate) */}
        {confirmAction === "add_version" && matchedExisting && (
          <div
            role="region"
            aria-label="Confirm adding as lyric version"
            className="px-4 sm:px-5 py-3.5 border-t border-m3-primary/35 dark:border-m3-primary-dark/35 bg-m3-primary/5 dark:bg-m3-primary-dark/10 space-y-2.5 shrink-0"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
              <div className="text-xs text-gray-900 dark:text-gray-100 space-y-1 min-w-0">
                <p className="font-bold">
                  Attach as alternate lyric version on &ldquo;{matchedExisting.title}&rdquo;?
                </p>
                <p className="text-gray-700 dark:text-gray-300">
                  Target: {matchedExisting.raag} · {matchedExisting.taal}
                  {matchedExisting.book ? ` · ${matchedExisting.book}` : ""}. Existing lyrics and YouTube renditions remain untouched (undoable).
                </p>
                {matchedExisting.lyrics?.devanagari && (
                  <p
                    lang="hi"
                    className={`text-xs text-gray-800 dark:text-gray-200 line-clamp-2 pt-0.5 ${DEVANAGARI_FONT_CLASS}`}
                  >
                    {matchedExisting.lyrics.devanagari}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmAction("none")}
                  className={`min-h-10 px-3.5 py-2 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 cursor-pointer ${VERIFY_SPRING_PILL}`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void triggerApprove("add_lyric_version")}
                  className={`min-h-10 px-4 py-2 text-xs font-bold bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 disabled:opacity-50 cursor-pointer ${VERIFY_SPRING_PILL}`}
                >
                  {activeAction === "add_lyric_version"
                    ? "Adding Version..."
                    : "Confirm Add Version"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* INLINE PICKER: Manual Target Lyric Version Picker */}
        {confirmAction === "pick_target_version" && (
          <div
            role="region"
            aria-label="Attach as lyric version of an existing bandish"
            className="px-4 sm:px-5 py-3.5 border-t border-m3-primary/35 dark:border-m3-primary-dark/35 bg-m3-primary/5 dark:bg-m3-primary-dark/10 space-y-3 shrink-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-gray-900 dark:text-white">
                  Add as Lyric Version of an Existing Bandish
                </p>
                <p className="text-xs text-gray-700 dark:text-gray-300">
                  Pick the target composition below to attach this text &amp; scan as an alternate lyric version.
                </p>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setConfirmAction("none")}
                className={`min-h-9 verify-touch-row px-3 py-1.5 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 cursor-pointer ${VERIFY_SPRING_PILL}`}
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
                className={`${INPUT_CLASS} flex-1 min-w-[200px] !py-2 text-base sm:text-xs`}
              />
              {raag.trim() && (
                <button
                  type="button"
                  onClick={() => setSameRaagOnly((v) => !v)}
                  className={`min-h-9 verify-touch-row px-3 py-1.5 text-xs font-bold border cursor-pointer ${VERIFY_SPRING_PILL} ${
                    sameRaagOnly
                      ? "bg-m3-primary/15 dark:bg-m3-primary-dark/15 border-m3-primary/40 dark:border-m3-primary-dark/40 text-m3-primary dark:text-m3-primary-dark"
                      : "bg-white dark:bg-m3-surface-dark border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200"
                  }`}
                >
                  {sameRaagOnly ? `Raag: ${raag}` : "All Raags"}
                </button>
              )}
            </div>

            <div
              data-lenis-prevent="true"
              className="max-h-44 overflow-y-auto overscroll-contain m3-scrollbar rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-dark divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/60"
            >
              {candidateTargets.length === 0 ? (
                <div className="px-3.5 py-4 text-xs text-gray-700 dark:text-gray-300 text-center">
                  No matching bandishes found.
                  {sameRaagOnly && raag.trim() && (
                    <button
                      type="button"
                      onClick={() => setSameRaagOnly(false)}
                      className="ml-1.5 font-bold text-m3-primary dark:text-m3-primary-dark underline cursor-pointer"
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
                  const isPreviewDev = Boolean(b.lyrics?.devanagari);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedTargetId(String(b.id))}
                      className={`w-full min-h-10 verify-touch-row text-left px-3.5 py-2.5 transition-colors flex items-start justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark ${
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
                          <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
                            · {b.raag} · {b.taal}
                          </span>
                          {b.is_published === false && (
                            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-m3-surface-high dark:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200">
                              Draft
                            </span>
                          )}
                        </div>
                        {previewLine && (
                          <p
                            lang={isPreviewDev ? "hi" : undefined}
                            className={`text-xs text-gray-700 dark:text-gray-300 truncate ${
                              isPreviewDev ? DEVANAGARI_FONT_CLASS : ""
                            }`}
                          >
                            {previewLine}
                          </p>
                        )}
                      </div>
                      {b.book && (
                        <span className="text-xs font-medium text-gray-700 dark:text-gray-300 shrink-0">
                          {b.book}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {selectedTargetBandish && (
              <div className="rounded-2xl border border-m3-primary/30 dark:border-m3-primary-dark/30 bg-white dark:bg-m3-surface-dark p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 space-y-1 text-xs">
                  <p className="font-bold text-gray-900 dark:text-white truncate">
                    Target: &ldquo;{selectedTargetBandish.title}&rdquo; ({selectedTargetBandish.raag}, {selectedTargetBandish.taal})
                  </p>
                  {selectedTargetBandish.lyrics?.devanagari && (
                    <p
                      lang="hi"
                      className={`text-xs text-gray-800 dark:text-gray-200 line-clamp-2 whitespace-pre-line ${DEVANAGARI_FONT_CLASS}`}
                    >
                      {selectedTargetBandish.lyrics.devanagari}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void triggerApprove("add_lyric_version", String(selectedTargetBandish.id))
                  }
                  className={`min-h-10 px-4 py-2 text-xs font-bold bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 shrink-0 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer ${VERIFY_SPRING_PILL}`}
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-base">
                    library_add
                  </span>
                  <span>
                    {activeAction === "add_lyric_version"
                      ? "Adding Version..."
                      : "Confirm Add Version"}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* INLINE CONFIRMATION: Overwrite Published (includes compact lyric diff preview + Undo support) */}
        {confirmAction === "overwrite" && matchedExisting && (
          <div
            role="region"
            aria-label="Confirm overwrite published bandish"
            className="px-4 sm:px-5 py-3.5 border-t border-m3-tertiary/35 dark:border-m3-tertiary-dark/35 bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 space-y-3 shrink-0"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs text-gray-900 dark:text-gray-100 space-y-0.5">
                <p className="font-bold">
                  Overwrite live bandish &ldquo;{matchedExisting.title}&rdquo;?
                </p>
                <p className="text-gray-700 dark:text-gray-300">
                  Replaces title, lyrics, and metadata and attaches this scan. Existing YouTube renditions stay untouched (undoable via toast).
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmAction("none")}
                  className={`min-h-10 px-3.5 py-2 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 cursor-pointer ${VERIFY_SPRING_PILL}`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void triggerApprove("update_matched")}
                  className={`min-h-10 px-4 py-2 text-xs font-bold bg-m3-tertiary dark:bg-m3-tertiary-dark text-white dark:text-gray-950 disabled:opacity-50 cursor-pointer ${VERIFY_SPRING_PILL}`}
                >
                  {activeAction === "update_matched"
                    ? "Overwriting..."
                    : "Confirm Overwrite"}
                </button>
              </div>
            </div>

            {matchedExisting.lyrics?.devanagari && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-2xl bg-white/90 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark">
                  <span className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Current Live Opening
                  </span>
                  <p
                    lang="hi"
                    className={`text-xs leading-[1.7] text-gray-900 dark:text-gray-100 line-clamp-3 whitespace-pre-wrap ${DEVANAGARI_FONT_CLASS}`}
                  >
                    {matchedExisting.lyrics.devanagari}
                  </p>
                </div>
                <div className="p-2.5 rounded-2xl bg-white/90 dark:bg-m3-surface-dark border border-m3-tertiary/35 dark:border-m3-tertiary-dark/35">
                  <span className="text-xs font-bold text-m3-tertiary dark:text-m3-tertiary-dark block mb-1">
                    New Scan Opening
                  </span>
                  <p
                    lang="hi"
                    className={`text-xs leading-[1.7] text-gray-900 dark:text-gray-100 line-clamp-3 whitespace-pre-wrap ${DEVANAGARI_FONT_CLASS}`}
                  >
                    {devanagari}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* INLINE CONFIRMATION: Delete Staging Row (awaits async completion) */}
        {confirmAction === "delete" && (
          <div
            role="region"
            aria-label="Confirm delete staging item"
            className="px-4 sm:px-5 py-3.5 border-t border-m3-error/35 bg-m3-error/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0"
          >
            <p className="text-xs font-bold text-m3-error dark:text-m3-error-dark">
              Permanently remove &ldquo;{item.title}&rdquo; from the staging queue?
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setConfirmAction("none")}
                className={`min-h-10 px-3.5 py-2 text-xs font-bold border border-m3-error/35 text-m3-error dark:text-m3-error-dark cursor-pointer ${VERIFY_SPRING_PILL}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleConfirmDelete()}
                className={`min-h-10 px-4 py-2 text-xs font-bold bg-m3-error text-white disabled:opacity-50 cursor-pointer ${VERIFY_SPRING_PILL}`}
              >
                {activeAction === "delete" ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        )}

        {/* COMPACT PINNED STICKY FOOTER: Strictly 1 Primary + 1 Secondary (Save Draft) + More (thumb-reachable sticky dock on < lg) */}
        <div
          style={{ bottom: "var(--global-player-height, 0px)" }}
          className="sticky z-20 lg:static px-4 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:pb-3 rounded-b-[2rem] border-t border-m3-surface-high dark:border-m3-surface-high-dark bg-white/95 dark:bg-m3-surface-container-dark/95 lg:bg-white lg:dark:bg-m3-surface-container-dark backdrop-blur-md lg:backdrop-blur-none flex flex-wrap items-center justify-between gap-2 shrink-0"
        >
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 flex-1 sm:flex-initial min-w-0">
            {matchedExisting ? (
              <button
                type="button"
                disabled={isBusy}
                aria-disabled={!canSubmit}
                onClick={() => {
                  if (!canSubmit) {
                    focusFirstInvalidField();
                    onShowToast({
                      type: "error",
                      text: `Resolve before approving: ${validationIssues[0]}`,
                    });
                    return;
                  }
                  setConfirmAction("add_version");
                }}
                className={`min-h-10 verify-touch-row px-3.5 sm:px-5 py-2 bg-m3-primary hover:opacity-95 dark:bg-m3-primary-dark text-white dark:text-gray-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  !canSubmit ? "opacity-60" : ""
                } disabled:opacity-50 ${VERIFY_SPRING_PILL}`}
              >
                <span aria-hidden="true" className="material-symbols-rounded text-lg">
                  library_add
                </span>
                <span>
                  {activeAction === "add_lyric_version"
                    ? "Adding Version..."
                    : "Add as Lyric Version"}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                aria-disabled={!canSubmit}
                onClick={() => void triggerApprove("publish")}
                className={`min-h-10 verify-touch-row px-3.5 sm:px-5 py-2 bg-m3-primary hover:opacity-95 dark:bg-m3-primary-dark text-white dark:text-gray-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  !canSubmit ? "opacity-60" : ""
                } disabled:opacity-50 ${VERIFY_SPRING_PILL}`}
              >
                <span aria-hidden="true" className="material-symbols-rounded text-lg">
                  verified
                </span>
                <span>
                  {activeAction === "publish" ? "Publishing..." : "Approve & Publish"}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={isBusy || !isDirty}
              onClick={() => void handleSave()}
              className={`min-h-10 verify-touch-row px-3.5 py-2 bg-m3-surface-container dark:bg-m3-surface-dark hover:bg-m3-surface-high/60 dark:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer ${VERIFY_SPRING_PILL}`}
              title="Save edits to staging without publishing (Ctrl+S)"
            >
              <span aria-hidden="true" className="material-symbols-rounded text-base">
                save
              </span>
              <span className="hidden sm:inline">{activeAction === "save" ? "Saving..." : "Save Draft"}</span>
              <span className="sm:hidden">{activeAction === "save" ? "Saving..." : "Save"}</span>
            </button>

            {validationIssues.length > 0 && (
              <button
                type="button"
                onClick={focusFirstInvalidField}
                className={`min-h-9 verify-touch-row px-2.5 sm:px-3 py-1 text-xs font-bold bg-m3-error/10 border border-m3-error/30 text-m3-error dark:text-m3-error-dark inline-flex items-center gap-1 cursor-pointer ${VERIFY_SPRING_PILL}`}
              >
                <span aria-hidden="true" className="material-symbols-rounded text-sm">
                  error
                </span>
                <span>
                  {validationIssues.length} blocker{validationIssues.length === 1 ? "" : "s"}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="verify-kb-hint text-xs font-medium text-gray-600 dark:text-gray-300 hidden xl:inline">
              Ctrl+S save · Ctrl+Enter {matchedExisting ? "add version" : "publish"}
            </span>
            <button
              ref={moreBtnRef}
              type="button"
              aria-expanded={showMoreMenu}
              aria-haspopup="menu"
              onClick={() => (showMoreMenu ? closeMoreMenu(false) : openMoreMenu())}
              className={`min-h-10 verify-touch-target px-3 py-2 text-gray-700 dark:text-gray-200 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark font-semibold text-xs inline-flex items-center justify-center gap-1 cursor-pointer ${VERIFY_SPRING_PILL}`}
            >
              <span>More</span>
              <span aria-hidden="true" className="material-symbols-rounded text-base">
                {showMoreMenu ? "expand_less" : "expand_more"}
              </span>
            </button>
          </div>
        </div>

        {/* PORTALED MORE MENU: Bottom sheet on phones (< sm), clamped popover on sm+ (z-40 per AGENTS.md) */}
        {isMounted &&
          showMoreMenu &&
          moreMenuPos &&
          createPortal(
            <>
              {isNarrowSheet && (
                <div
                  aria-hidden="true"
                  onClick={() => closeMoreMenu(true)}
                  className="fixed inset-0 bg-black/40 z-30"
                />
              )}
              <div
                ref={moreMenuRef}
                role="menu"
                aria-label="Additional verification actions"
                onKeyDown={handleMoreMenuKeyDown}
                style={
                  isNarrowSheet
                    ? undefined
                    : {
                        position: "fixed",
                        bottom: moreMenuPos.bottom,
                        right: moreMenuPos.right,
                      }
                }
                className={
                  isNarrowSheet
                    ? "fixed inset-x-2.5 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 max-h-[75dvh] overflow-y-auto overscroll-contain p-3 rounded-[2rem] bg-white dark:bg-m3-surface-container-dark border-2 border-m3-surface-high dark:border-m3-surface-high-dark space-y-1.5"
                    : "w-60 max-h-[70dvh] overflow-y-auto overscroll-contain p-1.5 rounded-2xl bg-white dark:bg-m3-surface-container-dark border-2 border-m3-surface-high dark:border-m3-surface-high-dark z-40 space-y-1"
                }
              >
                {isNarrowSheet && (
                  <div className="flex items-center justify-between px-2 pb-1.5 mb-1 border-b border-m3-surface-high dark:border-m3-surface-high-dark">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                      More Actions
                    </span>
                    <button
                      type="button"
                      onClick={() => closeMoreMenu(true)}
                      className={`min-h-9 verify-touch-row px-3 py-1 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 cursor-pointer ${VERIFY_SPRING_PILL}`}
                    >
                      Close
                    </button>
                  </div>
                )}
              <button
                type="button"
                role="menuitem"
                disabled={isBusy}
                onClick={() => {
                  closeMoreMenu(false);
                  void triggerApprove("private_draft");
                }}
                className="w-full min-h-10 verify-touch-row text-left px-3 py-2 rounded-2xl text-xs font-bold text-gray-800 dark:text-gray-200 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark flex items-center gap-2 disabled:opacity-40 cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
              >
                <span aria-hidden="true" className="material-symbols-rounded text-base text-m3-primary dark:text-m3-primary-dark">
                  lock
                </span>
                <span>
                  {activeAction === "private_draft"
                    ? "Approving Private Draft..."
                    : "Approve as Private Draft"}
                </span>
              </button>

              {matchedExisting && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={isBusy}
                  onClick={() => {
                    closeMoreMenu(false);
                    if (!canSubmit) {
                      focusFirstInvalidField();
                      onShowToast({
                        type: "error",
                        text: `Resolve before overwriting: ${validationIssues[0]}`,
                      });
                      return;
                    }
                    setConfirmAction("overwrite");
                  }}
                  className="w-full min-h-10 verify-touch-row text-left px-3 py-2 rounded-2xl text-xs font-bold text-m3-tertiary dark:text-m3-tertiary-dark hover:bg-m3-tertiary/10 dark:hover:bg-m3-tertiary-dark/15 flex items-center gap-2 disabled:opacity-40 cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-base">
                    published_with_changes
                  </span>
                  <span>Overwrite Published…</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                disabled={isBusy}
                onClick={() => {
                  closeMoreMenu(false);
                  setSelectedTargetId(matchedExisting ? String(matchedExisting.id) : null);
                  setTargetVersionQuery("");
                  setSameRaagOnly(Boolean(raag.trim()));
                  setConfirmAction("pick_target_version");
                }}
                className="w-full min-h-10 verify-touch-row text-left px-3 py-2 rounded-2xl text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/10 dark:hover:bg-m3-primary-dark/15 flex items-center gap-2 disabled:opacity-40 cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
              >
                <span aria-hidden="true" className="material-symbols-rounded text-base">
                  library_add
                </span>
                <span>Add as Lyric Version of…</span>
              </button>

              {matchedExisting && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={isBusy}
                  onClick={() => {
                    closeMoreMenu(false);
                    void triggerApprove("publish");
                  }}
                  className="w-full min-h-10 verify-touch-row text-left px-3 py-2 rounded-2xl text-xs font-bold text-gray-800 dark:text-gray-200 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark flex items-center gap-2 disabled:opacity-40 cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-base">
                    add_circle
                  </span>
                  <span>Publish as New Anyway</span>
                </button>
              )}

              {!matchedExisting && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={isBusy}
                  onClick={() => {
                    closeMoreMenu(false);
                    void onMarkStatus("duplicate", reviewerNotes || null);
                  }}
                  className="w-full min-h-10 verify-touch-row text-left px-3 py-2 rounded-2xl text-xs font-bold text-gray-800 dark:text-gray-200 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark flex items-center gap-2 disabled:opacity-40 cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-base">
                    content_copy
                  </span>
                  <span>Mark Duplicate</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                disabled={isBusy}
                onClick={() => {
                  closeMoreMenu(false);
                  void onMarkStatus("rejected", reviewerNotes || null);
                }}
                className="w-full min-h-10 verify-touch-row text-left px-3 py-2 rounded-2xl text-xs font-bold text-gray-800 dark:text-gray-200 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark flex items-center gap-2 disabled:opacity-40 cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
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
                  closeMoreMenu(false);
                  setConfirmAction("delete");
                }}
                className="w-full min-h-10 verify-touch-row text-left px-3 py-2 rounded-2xl text-xs font-bold text-m3-error dark:text-m3-error-dark hover:bg-m3-error/10 flex items-center gap-2 disabled:opacity-40 cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
              >
                <span aria-hidden="true" className="material-symbols-rounded text-base">
                  delete
                </span>
                <span>Delete Entry</span>
              </button>
            </div>
            </>,
            document.body
          )}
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
  const [localExisting, setLocalExisting] =
    useState<ExistingBandishRef[]>(existingBandishes);

  const [bookFilter, setBookFilter] = useState<string>("all");
  const [primaryBucket, setPrimaryBucket] = useState<PrimaryBucket>("needs_review");
  const [archiveSubFilter, setArchiveSubFilter] = useState<ArchiveSubFilter>("approved");
  const [queueRaagFilter, setQueueRaagFilter] = useState<string>("all");
  const [queueSort, setQueueSort] = useState<QueueSort>("page");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Persisted scan viewer & disclosure preferences (never reset on bandish switch)
  const viewerPrefs = useSyncExternalStore(
    subscribeViewerPrefs,
    getViewerPrefsSnapshot,
    getServerViewerPrefsSnapshot
  );
  const { zoomMode, invertScan, highContrast, showSecondaryMeta } = viewerPrefs;
  const setZoomMode = useCallback((mode: ZoomMode) => {
    updateViewerPrefs((prev) => ({ ...prev, zoomMode: mode }));
  }, []);
  const toggleInvertScan = useCallback(() => {
    updateViewerPrefs((prev) => ({ ...prev, invertScan: !prev.invertScan }));
  }, []);
  const toggleHighContrast = useCallback(() => {
    updateViewerPrefs((prev) => ({ ...prev, highContrast: !prev.highContrast }));
  }, []);
  const toggleSecondaryMeta = useCallback(() => {
    updateViewerPrefs((prev) => ({
      ...prev,
      showSecondaryMeta: !prev.showSecondaryMeta,
    }));
  }, []);
  const isCompactPhone = useSyncExternalStore(
    subscribeCompactPhone,
    getCompactPhoneSnapshot,
    () => false
  );
  const [mobilePaneOverride, setMobilePaneOverride] = useState<MobilePaneMode | null>(null);
  const mobilePane: MobilePaneMode =
    mobilePaneOverride ?? (isCompactPhone ? "edit" : "split");

  // Cockpit overlay states (floating overlays so they never push sticky footer below 100dvh)
  const [activeOverlay, setActiveOverlay] = useState<
    "none" | "queue" | "bulk" | "help"
  >("none");
  const [bulkPanel, setBulkPanel] = useState<"menu" | "dismiss_dups" | "accept_all">("menu");
  const [bulkScope, setBulkScope] = useState<"pending" | "actionable">("actionable");
  const [bulkPublishLive, setBulkPublishLive] = useState<boolean>(false);
  const [bulkLiveConfirmed, setBulkLiveConfirmed] = useState<boolean>(false);

  // Unsaved-edits guard (protects refresh, Back link, filters, stepper, queue clicks, and bulk)
  const [isActiveDirty, setIsActiveDirty] = useState(false);
  const [pendingNavAction, setPendingNavAction] = useState<(() => void) | null>(null);
  const saveCurrentRef = useRef<(() => Promise<boolean>) | null>(null);
  const activeQueueBtnRef = useRef<HTMLButtonElement | null>(null);
  const queueSearchInputRef = useRef<HTMLInputElement | null>(null);
  const stayHereBtnRef = useRef<HTMLButtonElement | null>(null);
  const cockpitWrapperRef = useRef<HTMLDivElement | null>(null);

  const [isBusy, setIsBusy] = useState(false);
  const { showToast: pushGlobalToast } = useToast();

  const showToast = useCallback(
    (payload: ToastPayload) => {
      pushGlobalToast({
        type: payload.type,
        message: payload.text,
        actionLabel: payload.actionLabel,
        onAction: payload.onAction
          ? () => {
              void payload.onAction?.();
            }
          : undefined,
        duration: payload.onAction ? 7000 : undefined,
      });
    },
    [pushGlobalToast]
  );

  // Browser refresh / tab close guard when dirty
  useEffect(() => {
    if (!isActiveDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isActiveDirty]);

  // Focus unsaved-edits alertdialog when triggered
  useEffect(() => {
    if (pendingNavAction) {
      requestAnimationFrame(() => stayHereBtnRef.current?.focus());
    }
  }, [pendingNavAction]);

  // Escape & click-outside dismiss for floating cockpit overlays
  useEffect(() => {
    if (activeOverlay === "none" && !pendingNavAction) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (pendingNavAction) {
        setPendingNavAction(null);
      } else if (activeOverlay !== "none") {
        setActiveOverlay("none");
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (activeOverlay === "none") return;
      if (!cockpitWrapperRef.current?.contains(e.target as Node | null)) {
        setActiveOverlay("none");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [pendingNavAction, activeOverlay]);

  useEffect(() => {
    if (activeOverlay === "queue" && activeQueueBtnRef.current) {
      activeQueueBtnRef.current.scrollIntoView({ block: "nearest" });
    }
  }, [activeOverlay, selectedId]);

  const distinctBooks = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.book) set.add(item.book);
    }
    return Array.from(set).sort();
  }, [items]);

  const distinctQueueRaags = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (bookFilter !== "all" && item.book !== bookFilter) continue;
      if (item.raag?.trim()) set.add(item.raag.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items, bookFilter]);

  const existingById = useMemo(() => {
    const map = new Map<string, ExistingBandishRef>();
    for (const b of localExisting) {
      map.set(String(b.id), b);
    }
    return map;
  }, [localExisting]);

  // Consistent duplicate map across ALL staged items (DB matched_bandish_id OR canonical fuzzy match)
  const matchedByStagingId = useMemo(() => {
    const map = new Map<string, ExistingBandishRef>();
    for (const item of items) {
      const m = findMatchedExistingBandish(item, existingById, localExisting);
      if (m) map.set(item.id, m);
    }
    return map;
  }, [items, existingById, localExisting]);

  const stats = useMemo(() => {
    const scoped = bookFilter === "all" ? items : items.filter((i) => i.book === bookFilter);
    let needsReview = 0;
    let pending = 0;
    let approved = 0;
    let dismissed = 0;
    let actionableDuplicates = 0;
    const duplicateStagingIds: string[] = [];

    for (const i of scoped) {
      const isActionable = i.status === "pending" || i.status === "needs_review";
      if (i.status === "needs_review") needsReview++;
      else if (i.status === "pending") pending++;
      else if (i.status === "approved") approved++;
      else if (i.status === "rejected" || i.status === "duplicate") dismissed++;

      if (isActionable && matchedByStagingId.has(i.id)) {
        actionableDuplicates++;
        duplicateStagingIds.push(i.id);
      }
    }

    return {
      total: scoped.length,
      actionable: needsReview + pending,
      needsReview,
      pending,
      approved,
      dismissed,
      archiveTotal: approved + dismissed,
      actionableDuplicates,
      duplicateStagingIds,
    };
  }, [items, bookFilter, matchedByStagingId]);

  // Exact preview candidates for Bulk Accept (mirrors server rules: skips DB + fuzzy dupes & [?] when live)
  const bulkAcceptCandidates = useMemo(() => {
    const scoped = bookFilter === "all" ? items : items.filter((i) => i.book === bookFilter);
    const eligible: StagingBandishRecord[] = [];
    let skippedUncertain = 0;
    let needsReviewIncluded = 0;

    for (const row of scoped) {
      const inScope =
        bulkScope === "pending"
          ? row.status === "pending"
          : row.status === "pending" || row.status === "needs_review";
      if (!inScope) continue;
      if (matchedByStagingId.has(row.id)) continue;

      const complete =
        Boolean(row.title?.trim()) &&
        Boolean(row.raag?.trim()) &&
        Boolean(row.taal?.trim()) &&
        Boolean(row.lyrics?.devanagari?.trim()) &&
        Boolean(row.lyrics?.english?.trim());
      if (!complete) continue;

      if (bulkPublishLive && (row.lyrics?.devanagari || "").includes("[?]")) {
        skippedUncertain++;
        continue;
      }

      if (row.status === "needs_review") needsReviewIncluded++;
      eligible.push(row);
    }

    return { eligible, skippedUncertain, needsReviewIncluded };
  }, [items, bookFilter, bulkScope, bulkPublishLive, matchedByStagingId]);

  // Bucket-filtered list (NOT filtered by Queue Search so typing search never unmounts activeItem!)
  const bucketItems = useMemo(() => {
    const base = items.filter((item) => {
      if (bookFilter !== "all" && item.book !== bookFilter) return false;
      if (queueRaagFilter !== "all" && (item.raag || "").trim() !== queueRaagFilter) {
        return false;
      }
      if (primaryBucket === "needs_review") return item.status === "needs_review";
      if (primaryBucket === "pending") return item.status === "pending";
      if (primaryBucket === "duplicates") {
        return (
          matchedByStagingId.has(item.id) &&
          (item.status === "pending" || item.status === "needs_review")
        );
      }
      // Archive bucket
      if (archiveSubFilter === "approved") return item.status === "approved";
      if (archiveSubFilter === "dismissed") {
        return item.status === "rejected" || item.status === "duplicate";
      }
      return true;
    });

    if (queueSort === "lowest_match") {
      return [...base].sort(
        (a, b) =>
          (a.diff_summary?.agreement_ratio ?? 1) - (b.diff_summary?.agreement_ratio ?? 1)
      );
    }
    if (queueSort === "raag") {
      return [...base].sort(
        (a, b) =>
          (a.raag || "").localeCompare(b.raag || "") ||
          (a.title || "").localeCompare(b.title || "")
      );
    }
    return base;
  }, [items, bookFilter, queueRaagFilter, primaryBucket, archiveSubFilter, queueSort, matchedByStagingId]);

  // Search-filtered list used ONLY inside the Queue Switcher overlay
  const searchableQueueItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return bucketItems;
    return bucketItems.filter((item) => {
      const hay = `${item.title} ${item.raag} ${item.taal} ${item.book_page ?? ""} ${
        item.lyrics?.devanagari ?? ""
      } ${item.lyrics?.english ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [bucketItems, searchQuery]);

  // Active item stays safely pinned to `selectedId` even if Queue Search filters it out
  const activeItem = useMemo(() => {
    if (selectedId) {
      const inBucket = bucketItems.find((i) => i.id === selectedId);
      if (inBucket) return inBucket;
      if (isActiveDirty) {
        const pinned = items.find((i) => i.id === selectedId);
        if (pinned) return pinned;
      }
    }
    return bucketItems[0] || null;
  }, [bucketItems, items, selectedId, isActiveDirty]);

  const activeIndex = useMemo(() => {
    if (!activeItem) return -1;
    return bucketItems.findIndex((i) => i.id === activeItem.id);
  }, [bucketItems, activeItem]);

  const matchedExisting = useMemo(
    () => (activeItem ? matchedByStagingId.get(activeItem.id) || null : null),
    [activeItem, matchedByStagingId]
  );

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
      if (bucketItems.length === 0) return;
      const nextIdx = Math.max(0, Math.min(bucketItems.length - 1, activeIndex + delta));
      if (nextIdx === activeIndex) return;
      const nextId = bucketItems[nextIdx].id;
      runWithDirtyGuard(() => setSelectedId(nextId));
    },
    [bucketItems, activeIndex, runWithDirtyGuard]
  );

  const advanceAfterResolution = useCallback(
    (resolvedId: string) => {
      const idx = bucketItems.findIndex((i) => i.id === resolvedId);
      const nextItem = bucketItems[idx + 1] || bucketItems[idx - 1] || null;
      setSelectedId(nextItem ? nextItem.id : null);
    },
    [bucketItems]
  );

  const handleOpenQueueSearch = useCallback(() => {
    setActiveOverlay("queue");
    requestAnimationFrame(() => queueSearchInputRef.current?.focus());
  }, []);

  const handleSaveProgress = useCallback(
    async (payload: ReviewFormData): Promise<boolean> => {
      if (!activeItem || isBusy) return false;
      setIsBusy(true);
      try {
        const res = await updateStagingBandish(activeItem.id, payload);
        if (!res.success) {
          showToast({
            type: "error",
            text: res.error || "Couldn't save draft edits — your text is still in the form.",
            actionLabel: "Retry",
            onAction: async () => {
              await handleSaveProgress(payload);
            },
          });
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
        showToast({ type: "success", text: "Staging draft saved." });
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
    ): Promise<boolean> => {
      if (!activeItem || isBusy) return false;
      const targetId = targetBandishIdOverride ?? matchedExisting?.id ?? null;
      if ((mode === "update_matched" || mode === "add_lyric_version") && !targetId) {
        return false;
      }
      const targetRef = targetId
        ? existingById.get(String(targetId)) || matchedExisting
        : matchedExisting;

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
          showToast({
            type: "error",
            text: res.error || "Couldn't complete approval — your edits are still in the form.",
            actionLabel: "Retry",
            onAction: async () => {
              await handleApprove(payload, mode, targetBandishIdOverride);
            },
          });
          return false;
        }

        const createdBandishId = res.bandishId ?? null;
        const addedVersionId = res.addedVersionId;
        const previousSnapshot: BandishOverwriteSnapshot | undefined = res.previousSnapshot;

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

        // Incremental client sync of live bandishes (avoids expensive full-wiki router.refresh() on every item)
        if (createdBandishId) {
          if (mode === "publish" || mode === "private_draft") {
            setLocalExisting((prev) => [
              ...prev,
              {
                id: createdBandishId,
                title: payload.title.trim(),
                raag: payload.raag.trim(),
                taal: payload.taal.trim(),
                book: payload.book.trim() || null,
                lyrics: {
                  devanagari: payload.lyrics.devanagari.trim(),
                  english: payload.lyrics.english.trim(),
                },
                is_published: mode === "publish",
              },
            ]);
          } else if (mode === "update_matched") {
            setLocalExisting((prev) =>
              prev.map((b) =>
                String(b.id) === String(createdBandishId)
                  ? {
                      ...b,
                      title: payload.title.trim(),
                      raag: payload.raag.trim(),
                      taal: payload.taal.trim(),
                      book: payload.book.trim() || null,
                      lyrics: {
                        devanagari: payload.lyrics.devanagari.trim(),
                        english: payload.lyrics.english.trim(),
                      },
                    }
                  : b
              )
            );
          }
        }

        setIsActiveDirty(false);
        if (primaryBucket !== "archive") {
          advanceAfterResolution(resolvedId);
        }

        const label =
          mode === "publish"
            ? "Verified & published live."
            : mode === "update_matched"
            ? `Overwrote "${targetRef?.title || payload.title}".`
            : mode === "add_lyric_version"
            ? `Added lyric version on "${targetRef?.title || "existing bandish"}".`
            : "Verified & approved as private draft.";

        const restoreItemLocally = () => {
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
        };

        let onUndo: (() => Promise<void>) | undefined;
        if (createdBandishId) {
          if (mode === "publish" || mode === "private_draft") {
            onUndo = async () => {
              const undoRes = await undoApproveStagingBandish(
                resolvedId,
                createdBandishId,
                prevStatus
              );
              if (undoRes.success) {
                restoreItemLocally();
                setLocalExisting((prev) =>
                  prev.filter((b) => String(b.id) !== String(createdBandishId))
                );
                showToast({ type: "info", text: "Publication undone and returned to queue." });
              } else {
                showToast({ type: "error", text: undoRes.error || "Undo failed." });
              }
            };
          } else if (mode === "add_lyric_version" && addedVersionId) {
            onUndo = async () => {
              const undoRes = await undoAddLyricVersionStagingBandish(
                resolvedId,
                createdBandishId,
                addedVersionId,
                prevStatus
              );
              if (undoRes.success) {
                restoreItemLocally();
                showToast({ type: "info", text: "Lyric version removed and returned to queue." });
              } else {
                showToast({ type: "error", text: undoRes.error || "Undo failed." });
              }
            };
          } else if (mode === "update_matched" && previousSnapshot) {
            onUndo = async () => {
              const undoRes = await undoOverwriteStagingBandish(
                resolvedId,
                createdBandishId,
                previousSnapshot,
                prevStatus
              );
              if (undoRes.success) {
                restoreItemLocally();
                setLocalExisting((prev) =>
                  prev.map((b) =>
                    String(b.id) === String(createdBandishId)
                      ? {
                          ...b,
                          title: previousSnapshot.title,
                          raag: previousSnapshot.raag,
                          taal: previousSnapshot.taal,
                          book: previousSnapshot.book,
                          lyrics: previousSnapshot.lyrics,
                        }
                      : b
                  )
                );
                showToast({ type: "info", text: "Overwrite undone and previous bandish restored." });
              } else {
                showToast({ type: "error", text: undoRes.error || "Undo failed." });
              }
            };
          }
        }

        showToast({
          type: "success",
          text: label,
          actionLabel: onUndo ? "Undo" : undefined,
          onAction: onUndo,
        });
        return true;
      } finally {
        setIsBusy(false);
      }
    },
    [activeItem, isBusy, matchedExisting, existingById, primaryBucket, advanceAfterResolution, showToast]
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
          showToast({
            type: "error",
            text: res.error || "Couldn't update status right now.",
            actionLabel: "Retry",
            onAction: async () => {
              await handleMarkStatus(status, notes);
            },
          });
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
          actionLabel: canRestore ? "Undo" : undefined,
          onAction: canRestore
            ? async () => {
                const undoRes = await markStagingBandishStatus(resolvedId, prevStatus, null);
                if (undoRes.success) {
                  setItems((prev) =>
                    prev.map((it) =>
                      it.id === resolvedId
                        ? { ...it, status: prevStatus, reviewed_at: null }
                        : it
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

  const handleDeleteStaging = useCallback(async (): Promise<boolean> => {
    if (!activeItem || isBusy) return false;
    setIsBusy(true);
    try {
      const res = await deleteStagingBandish(activeItem.id);
      if (!res.success) {
        showToast({
          type: "error",
          text: res.error || "Couldn't remove this entry right now.",
        });
        return false;
      }
      const resolvedId = activeItem.id;
      setIsActiveDirty(false);
      advanceAfterResolution(resolvedId);
      setItems((prev) => prev.filter((item) => item.id !== resolvedId));
      showToast({ type: "info", text: "Removed entry from staging queue." });
      return true;
    } finally {
      setIsBusy(false);
    }
  }, [activeItem, isBusy, advanceAfterResolution, showToast]);

  const handleDismissAllDuplicates = async () => {
    if (isBusy || stats.actionableDuplicates === 0) return;
    setIsBusy(true);
    try {
      const res = await dismissAllDuplicateStagingBandishes(
        bookFilter,
        stats.duplicateStagingIds
      );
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
      setActiveOverlay("none");
      setBulkPanel("menu");
      setSelectedId(null);

      const undoEntries = res.dismissedEntries;
      showToast({
        type: "success",
        text: `Dismissed ${res.dismissedIds.length} matched duplicate${
          res.dismissedIds.length === 1 ? "" : "s"
        }.`,
        actionLabel: undoEntries.length > 0 ? "Undo Batch" : undefined,
        onAction:
          undoEntries.length > 0
            ? async () => {
                const undoRes = await undoBulkDismissDuplicateStagingBandishes(undoEntries);
                if (undoRes.success) {
                  const statusMap = new Map(
                    undoEntries.map((e) => [e.stagingId, e.previousStatus])
                  );
                  setItems((prev) =>
                    prev.map((it) =>
                      statusMap.has(it.id)
                        ? {
                            ...it,
                            status: statusMap.get(it.id)!,
                            reviewer_notes: null,
                            reviewed_at: null,
                          }
                        : it
                    )
                  );
                  showToast({
                    type: "info",
                    text: `Restored ${undoRes.restoredCount} duplicate entries to queue.`,
                  });
                } else {
                  showToast({ type: "error", text: undoRes.error || "Undo batch failed." });
                }
              }
            : undefined,
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleAcceptAll = async () => {
    if (isBusy || bulkAcceptCandidates.eligible.length === 0) return;
    setIsBusy(true);
    try {
      const res = await approveAllStagingBandishes({
        bookFilter,
        statusScope: bulkScope,
        publishImmediately: bulkPublishLive,
        excludeDuplicates: true,
      });
      if (!res.success) {
        showToast({ type: "error", text: res.error || "Bulk acceptance failed." });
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
      // Sync newly added live entries locally
      const approvedStagingIds = new Set(Object.keys(res.approvedMap));
      const newlyAddedLive: ExistingBandishRef[] = items
        .filter((it) => approvedStagingIds.has(it.id))
        .map((it) => ({
          id: res.approvedMap[it.id],
          title: it.title,
          raag: it.raag,
          taal: it.taal,
          book: it.book || null,
          lyrics: it.lyrics,
          is_published: bulkPublishLive,
        }));
      if (newlyAddedLive.length > 0) {
        setLocalExisting((prev) => [...prev, ...newlyAddedLive]);
      }

      setActiveOverlay("none");
      setBulkPanel("menu");
      setBulkLiveConfirmed(false);
      setSelectedId(null);

      const dest = bulkPublishLive ? "published live" : "saved as private drafts";
      const skippedParts: string[] = [];
      if (res.skippedDuplicates > 0) skippedParts.push(`${res.skippedDuplicates} duplicates`);
      if (res.skippedUncertain > 0) skippedParts.push(`${res.skippedUncertain} with [?]`);
      const otherSkipped = res.skippedCount - res.skippedDuplicates - res.skippedUncertain;
      if (otherSkipped > 0) skippedParts.push(`${otherSkipped} incomplete`);
      const skippedNote =
        res.skippedCount > 0 ? ` · Skipped ${res.skippedCount} (${skippedParts.join(", ")})` : "";

      const undoEntries = res.batchUndoEntries;
      showToast({
        type: "success",
        text: `Accepted ${res.approvedCount} bandish${
          res.approvedCount === 1 ? "" : "es"
        } (${dest})${skippedNote}.`,
        actionLabel: undoEntries.length > 0 ? "Undo Batch" : undefined,
        onAction:
          undoEntries.length > 0
            ? async () => {
                const undoRes = await undoBulkApproveStagingBandishes(undoEntries);
                if (undoRes.success) {
                  const statusMap = new Map(
                    undoEntries.map((e) => [e.stagingId, e.previousStatus])
                  );
                  const deletedBandishIds = new Set(undoEntries.map((e) => e.bandishId));
                  setItems((prev) =>
                    prev.map((it) =>
                      statusMap.has(it.id)
                        ? {
                            ...it,
                            status: statusMap.get(it.id)!,
                            approved_bandish_id: null,
                            reviewed_at: null,
                          }
                        : it
                    )
                  );
                  setLocalExisting((prev) =>
                    prev.filter((b) => !deletedBandishIds.has(String(b.id)))
                  );
                  showToast({
                    type: "info",
                    text: `Undid batch acceptance (${undoRes.restoredCount} returned to queue).`,
                  });
                } else {
                  showToast({ type: "error", text: undoRes.error || "Undo batch failed." });
                }
              }
            : undefined,
      });
    } finally {
      setIsBusy(false);
    }
  };

  const requiresLiveBulkAck =
    bulkPublishLive && bulkAcceptCandidates.needsReviewIncluded > 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 lg:gap-4">
      {/* Screen-reader live region announcing active item transitions */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {activeItem
          ? `Reviewing item ${activeIndex >= 0 ? activeIndex + 1 : 1} of ${bucketItems.length}: ${
              activeItem.title
            } in Raag ${activeItem.raag}`
          : "No bandish selected in current queue view"}
      </div>

      {/* SINGLE-ROW STUDIO COCKPIT BAR + ANCHORED FLOATING OVERLAYS (Clean 2-zone mobile stacking without truncation or clipping) */}
      <div ref={cockpitWrapperRef} className="relative shrink-0 z-20">
        <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] px-3.5 sm:px-4 py-2.5 sm:py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-2 gap-y-2.5">
          {/* Left: Borderless Ghost Back + Title + Progress */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink-0 order-1">
            <button
              type="button"
              onClick={() => runWithDirtyGuard(() => router.push("/editor"))}
              aria-label="Back to Editor Dashboard"
              className={`touch-hit-expand inline-flex items-center justify-center gap-1 w-9 h-9 xl:w-auto xl:px-2.5 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white shrink-0 cursor-pointer ${VERIFY_SPRING_PILL}`}
            >
              <span aria-hidden="true" className="material-symbols-rounded text-base">
                arrow_back
              </span>
              <span className="hidden xl:inline">Editor</span>
            </button>

            <div className="flex items-baseline gap-2 min-w-0">
              <h1
                className="text-sm sm:text-base font-bold text-gray-900 dark:text-white tracking-tight truncate"
                style={{ fontVariationSettings: '"wght" 700, "wdth" 100, "ROND" 50' }}
              >
                <span className="sm:hidden">Verify</span>
                <span className="hidden sm:inline">Verification Queue</span>
              </h1>
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400 tabular-nums shrink-0 hidden 2xl:inline">
                {stats.approved}/{stats.total} verified
              </span>
            </div>
          </div>

          {/* Center: Book Filter (full-width on < sm so count never truncates) + Scrollable 4-Bucket SegmentedControl */}
          <div className="w-full lg:w-auto order-3 lg:order-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 min-w-0">
            {distinctBooks.length > 1 && (
              <select
                aria-label="Filter queue by book"
                value={bookFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  runWithDirtyGuard(() => {
                    setBookFilter(val);
                    setQueueRaagFilter("all");
                    setSelectedId(null);
                  });
                }}
                className="w-full sm:w-auto sm:max-w-[175px] min-h-[38px] sm:min-h-8 px-3.5 sm:px-3 py-1.5 sm:py-1 rounded-full text-sm sm:text-xs font-semibold bg-m3-surface-container/80 dark:bg-m3-surface-dark border border-m3-surface-high/60 dark:border-m3-surface-high-dark/60 text-gray-800 dark:text-gray-200 shrink-0 truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
              >
                <option value="all">All Books ({items.length})</option>
                {distinctBooks.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            )}

            <div className="min-w-0 max-w-full">
              <SegmentedControl<PrimaryBucket>
                ariaLabel="Queue status bucket"
                size="xs"
                surface="container"
                scrollable
                className="shrink-0"
                buttonClassName="px-2.5 xl:px-3 py-1.5 sm:py-1 text-xs min-h-[34px] sm:min-h-8"
                value={primaryBucket}
                onChange={(bucket) =>
                  runWithDirtyGuard(() => {
                    setPrimaryBucket(bucket);
                    setSelectedId(null);
                  })
                }
                options={[
                  {
                    value: "needs_review",
                    label: (
                      <>
                        <span className="hidden sm:inline lg:hidden xl:inline">Needs </span>Review ({stats.needsReview})
                      </>
                    ),
                  },
                  {
                    value: "pending",
                    label: (
                      <>
                        <span className="sm:hidden">Pending</span>
                        <span className="hidden sm:inline">Unreviewed</span> ({stats.pending})
                      </>
                    ),
                  },
                  {
                    value: "duplicates",
                    label: (
                      <>
                        <span className="sm:hidden lg:inline xl:hidden">Dups</span>
                        <span className="hidden sm:inline lg:hidden xl:inline">Duplicates</span> ({stats.actionableDuplicates})
                      </>
                    ),
                  },
                  { value: "archive", label: `Archive (${stats.archiveTotal})` },
                ]}
              />
            </div>
          </div>

          {/* Right: Cohesive Borderless Stepper + Bulk + Ghost Help (fits on Row 1 next to Verify on mobile) */}
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 order-2 lg:order-3">
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                aria-label="Previous bandish"
                disabled={activeIndex <= 0}
                onClick={() => goToRelative(-1)}
                title="Previous (Ctrl+Shift+Left or [)"
                className={`touch-hit-expand w-8 h-8 sm:w-9 sm:h-9 inline-flex items-center justify-center text-gray-600 dark:text-gray-300 disabled:opacity-35 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white cursor-pointer ${VERIFY_SPRING_PILL}`}
              >
                <span aria-hidden="true" className="material-symbols-rounded text-lg block">
                  chevron_left
                </span>
              </button>

              <button
                type="button"
                aria-expanded={activeOverlay === "queue"}
                onClick={() =>
                  setActiveOverlay((cur) => (cur === "queue" ? "none" : "queue"))
                }
                title="Open queue list & search (/)"
                className={`touch-hit-expand inline-flex items-center justify-center gap-1 min-h-8 sm:min-h-9 px-2 sm:px-2.5 py-1 text-xs font-semibold tabular-nums cursor-pointer ${VERIFY_SPRING_PILL} ${
                  activeOverlay === "queue"
                    ? "bg-m3-primary/15 dark:bg-m3-primary-dark/20 text-m3-primary dark:text-m3-primary-dark"
                    : "text-gray-800 dark:text-gray-200 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark"
                }`}
              >
                <span aria-hidden="true" className="material-symbols-rounded text-base">
                  format_list_bulleted
                </span>
                <span>
                  {bucketItems.length > 0 && activeIndex >= 0
                    ? `${activeIndex + 1}/${bucketItems.length}`
                    : `0/${bucketItems.length}`}
                </span>
              </button>

              <button
                type="button"
                aria-label="Next bandish"
                disabled={activeIndex < 0 || activeIndex >= bucketItems.length - 1}
                onClick={() => goToRelative(1)}
                title="Next (Ctrl+Shift+Right or ])"
                className={`touch-hit-expand w-8 h-8 sm:w-9 sm:h-9 inline-flex items-center justify-center text-gray-600 dark:text-gray-300 disabled:opacity-35 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white cursor-pointer ${VERIFY_SPRING_PILL}`}
              >
                <span aria-hidden="true" className="material-symbols-rounded text-lg block">
                  chevron_right
                </span>
              </button>
            </div>

            {(stats.actionableDuplicates > 0 || stats.actionable > 0) && (
              <button
                type="button"
                aria-label="Bulk queue actions"
                aria-expanded={activeOverlay === "bulk"}
                onClick={() => {
                  if (activeOverlay === "bulk") {
                    setActiveOverlay("none");
                    return;
                  }
                  runWithDirtyGuard(() => {
                    setBulkPanel("menu");
                    setBulkLiveConfirmed(false);
                    setActiveOverlay("bulk");
                  });
                }}
                className={`touch-hit-expand inline-flex items-center justify-center gap-1 w-9 h-9 md:w-auto md:px-3 py-1 text-xs font-semibold cursor-pointer ${VERIFY_SPRING_PILL} ${
                  activeOverlay === "bulk"
                    ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950"
                    : "bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/20 dark:hover:bg-m3-primary-dark/25"
                }`}
              >
                <span aria-hidden="true" className="material-symbols-rounded text-base">
                  checklist
                </span>
                <span className="hidden md:inline">Bulk</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Keyboard shortcuts and verification guide"
              aria-expanded={activeOverlay === "help"}
              onClick={() =>
                setActiveOverlay((cur) => (cur === "help" ? "none" : "help"))
              }
              title="Verification Guide & Shortcuts (?)"
              className={`touch-hit-expand w-9 h-9 inline-flex items-center justify-center cursor-pointer ${VERIFY_SPRING_PILL} ${
                activeOverlay === "help"
                  ? "bg-m3-primary/15 dark:bg-m3-primary-dark/20 text-m3-primary dark:text-m3-primary-dark"
                  : "text-gray-600 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white"
              }`}
            >
              <span aria-hidden="true" className="material-symbols-rounded text-base block">
                help
              </span>
            </button>
          </div>
        </div>

        {/* ARCHIVE SUB-FILTER BAR (Compact inline disclosure only when Archive bucket is active) */}
        {primaryBucket === "archive" && (
          <div className="mt-2 px-3 py-1.5 rounded-full bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark inline-flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-gray-700 dark:text-gray-300 pl-1">
              Archive view:
            </span>
            <SegmentedControl<ArchiveSubFilter>
              ariaLabel="Archive status filter"
              size="xs"
              surface="container"
              buttonClassName="px-3 py-1 text-xs min-h-8"
              value={archiveSubFilter}
              onChange={(sub) =>
                runWithDirtyGuard(() => {
                  setArchiveSubFilter(sub);
                  setSelectedId(null);
                })
              }
              options={[
                { value: "approved", label: `Verified (${stats.approved})` },
                { value: "dismissed", label: `Dismissed (${stats.dismissed})` },
                { value: "all", label: `All Entries (${stats.total})` },
              ]}
            />
          </div>
        )}

        {/* FLOATING OVERLAY: Queue Switcher with Search, Raag Filter & Sort (never clips footer or wipes edits) */}
        {activeOverlay === "queue" && (
          <div
            role="region"
            aria-label="Queue switcher"
            className="absolute top-full inset-x-0 mt-2 z-30 max-h-[75dvh] overflow-y-auto overscroll-contain m3-scrollbar bg-white dark:bg-m3-surface-container-dark border-2 border-m3-surface-high dark:border-m3-surface-high-dark rounded-[1.5rem] sm:rounded-[2rem] p-3.5 sm:p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <span
                  aria-hidden="true"
                  className="material-symbols-rounded text-base text-gray-600 dark:text-gray-300 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                >
                  search
                </span>
                <input
                  ref={queueSearchInputRef}
                  type="text"
                  aria-label="Search queue by title, raag, page, or lyrics"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, raag, page, or lyrics..."
                  className="w-full min-h-10 verify-touch-row pl-10 pr-10 py-2 rounded-full text-base sm:text-xs bg-m3-surface-container dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-600 dark:placeholder:text-gray-400 focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery("")}
                    className="min-w-9 min-h-9 verify-touch-target inline-flex items-center justify-center rounded-full absolute right-0.5 top-1/2 -translate-y-1/2 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white cursor-pointer"
                  >
                    <span aria-hidden="true" className="material-symbols-rounded text-base block">
                      close
                    </span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 max-w-full">
                {distinctQueueRaags.length > 1 && (
                  <select
                    aria-label="Filter queue by raag"
                    value={queueRaagFilter}
                    onChange={(e) => setQueueRaagFilter(e.target.value)}
                    className="min-h-9 verify-touch-row px-3 py-1.5 rounded-full text-base sm:text-xs font-bold bg-m3-surface-container dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 max-w-[180px] focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                  >
                    <option value="all">All Raags ({distinctQueueRaags.length})</option>
                    {distinctQueueRaags.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                )}

                <SegmentedControl<QueueSort>
                  ariaLabel="Sort queue items"
                  size="xs"
                  surface="container"
                  buttonClassName="px-2.5 py-1.5 text-xs min-h-9"
                  value={queueSort}
                  onChange={setQueueSort}
                  options={[
                    { value: "page", label: "Page Order" },
                    { value: "lowest_match", label: "Lowest Match" },
                    { value: "raag", label: "Raag A–Z" },
                  ]}
                />

                <button
                  type="button"
                  onClick={() => setActiveOverlay("none")}
                  className={`min-h-9 verify-touch-row px-3 py-1.5 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 cursor-pointer ${VERIFY_SPRING_PILL}`}
                >
                  Close
                </button>
              </div>
            </div>

            <div
              data-lenis-prevent="true"
              className="max-h-64 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pr-1 m3-scrollbar overscroll-contain"
            >
              {searchableQueueItems.length === 0 ? (
                <p className="col-span-full py-6 text-center text-xs text-gray-600 dark:text-gray-300">
                  No queue items match &ldquo;{searchQuery}&rdquo;.
                </p>
              ) : (
                searchableQueueItems.map((item) => {
                  const isCurrent = activeItem?.id === item.id;
                  const pct = Math.round((item.diff_summary?.agreement_ratio ?? 1) * 100);
                  const isDup = matchedByStagingId.has(item.id);
                  const cite = formatPageCitation(item.book_page, item.pdf_page);
                  return (
                    <button
                      key={item.id}
                      ref={isCurrent ? activeQueueBtnRef : null}
                      type="button"
                      aria-current={isCurrent ? "true" : undefined}
                      onClick={() =>
                        runWithDirtyGuard(() => {
                          setSelectedId(item.id);
                          setActiveOverlay("none");
                        })
                      }
                      className={`w-full min-h-10 text-left px-3.5 py-2 rounded-2xl border text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark ${
                        isCurrent
                          ? "bg-m3-primary/10 dark:bg-m3-primary-dark/15 border-m3-primary dark:border-m3-primary-dark text-gray-900 dark:text-white font-bold"
                          : "border-m3-surface-high/70 dark:border-m3-surface-high-dark/70 hover:border-m3-primary dark:hover:border-m3-primary-dark text-gray-800 dark:text-gray-200"
                      }`}
                    >
                      <span className="truncate">
                        {cite !== "Source Scan" ? `${cite} · ` : ""}
                        {item.title}{" "}
                        <span className="text-gray-600 dark:text-gray-300">({item.raag})</span>
                      </span>
                      <span className="shrink-0 flex items-center gap-1.5">
                        {isDup && (
                          <span className="px-2 py-0.5 rounded-full bg-m3-tertiary/15 dark:bg-m3-tertiary-dark/15 text-m3-tertiary dark:text-m3-tertiary-dark text-xs font-bold">
                            Dup
                          </span>
                        )}
                        <span className="text-xs font-bold text-gray-700 dark:text-gray-300 tabular-nums">
                          {item.status === "approved" ? "Verified" : `${pct}%`}
                        </span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* FLOATING OVERLAY: Bulk Actions Drawer (Preview list, [?] & fuzzy duplicate exclusion, Batch Undo) */}
        {activeOverlay === "bulk" && (
          <div
            role="region"
            aria-label="Bulk queue actions"
            className="absolute top-full inset-x-0 mt-2 z-30 max-h-[75dvh] overflow-y-auto overscroll-contain m3-scrollbar bg-white dark:bg-m3-surface-container-dark border-2 border-m3-surface-high dark:border-m3-surface-high-dark rounded-[1.5rem] sm:rounded-[2rem] p-3.5 sm:p-4 space-y-3"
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
                  className={`inline-flex items-center gap-1.5 min-h-10 px-4 py-2 text-xs font-bold bg-m3-tertiary/10 hover:bg-m3-tertiary/20 dark:bg-m3-tertiary-dark/15 text-m3-tertiary dark:text-m3-tertiary-dark border border-m3-tertiary/30 dark:border-m3-tertiary-dark/30 disabled:opacity-40 cursor-pointer ${VERIFY_SPRING_PILL}`}
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-base">
                    layers_clear
                  </span>
                  <span>Dismiss All Duplicates ({stats.actionableDuplicates})</span>
                </button>

                <button
                  type="button"
                  aria-expanded={bulkPanel === "accept_all"}
                  disabled={isBusy || stats.actionable === 0}
                  onClick={() => {
                    setBulkLiveConfirmed(false);
                    setBulkPanel((p) => (p === "accept_all" ? "menu" : "accept_all"));
                  }}
                  className={`inline-flex items-center gap-1.5 min-h-10 px-4 py-2 text-xs font-bold bg-m3-primary/10 hover:bg-m3-primary/20 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/30 dark:border-m3-primary-dark/30 disabled:opacity-40 cursor-pointer ${VERIFY_SPRING_PILL}`}
                >
                  <span aria-hidden="true" className="material-symbols-rounded text-base">
                    done_all
                  </span>
                  <span>Accept Non-Duplicates</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setActiveOverlay("none")}
                className={`min-h-9 verify-touch-row px-3 py-1.5 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 cursor-pointer ${VERIFY_SPRING_PILL}`}
              >
                Close
              </button>
            </div>

            {bulkPanel === "dismiss_dups" && (
              <div className="p-4 rounded-2xl bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 border border-m3-tertiary/30 dark:border-m3-tertiary-dark/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-gray-900 dark:text-gray-100 space-y-0.5">
                  <p className="font-bold">
                    Dismiss all {stats.actionableDuplicates} matched duplicate
                    {stats.actionableDuplicates === 1 ? "" : "s"}?
                  </p>
                  <p className="text-gray-700 dark:text-gray-300">
                    Marks both DB-matched and fuzzy-matched duplicates as Duplicate (undoable via batch toast). Live bandishes stay untouched.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setBulkPanel("menu")}
                    className={`min-h-10 px-3.5 py-2 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 cursor-pointer ${VERIFY_SPRING_PILL}`}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleDismissAllDuplicates}
                    className={`min-h-10 px-4 py-2 text-xs font-bold bg-m3-tertiary dark:bg-m3-tertiary-dark text-white dark:text-gray-950 disabled:opacity-50 cursor-pointer ${VERIFY_SPRING_PILL}`}
                  >
                    {isBusy ? "Dismissing..." : `Confirm Dismiss (${stats.actionableDuplicates})`}
                  </button>
                </div>
              </div>
            )}

            {bulkPanel === "accept_all" && (
              <div className="p-4 rounded-2xl bg-m3-surface-container/70 dark:bg-m3-surface-dark border border-m3-primary/30 dark:border-m3-primary-dark/30 space-y-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-gray-900 dark:text-white">
                    Configure Bulk Acceptance ({stats.actionableDuplicates} matched duplicates excluded server-side
                    {bulkAcceptCandidates.skippedUncertain > 0
                      ? ` · ${bulkAcceptCandidates.skippedUncertain} with [?] skipped for Live`
                      : ""}
                    )
                  </p>
                  <p className="text-xs text-gray-700 dark:text-gray-300">
                    Every accepted entry is tagged <strong>OCR</strong> with its 300 DPI scan attached and supports <strong>Undo Batch</strong>.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                      Scope:
                    </span>
                    <SegmentedControl<"pending" | "actionable">
                      ariaLabel="Bulk acceptance scope"
                      size="xs"
                      surface="white"
                      buttonClassName="px-3 py-1.5 text-xs min-h-9"
                      value={bulkScope}
                      onChange={(next) => {
                        setBulkScope(next);
                        setBulkLiveConfirmed(false);
                      }}
                      options={[
                        { value: "pending", label: "Unreviewed Only" },
                        { value: "actionable", label: "All Open" },
                      ]}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
                      Visibility:
                    </span>
                    <SegmentedControl<"private" | "live">
                      ariaLabel="Bulk acceptance visibility"
                      size="xs"
                      surface="white"
                      buttonClassName="px-3 py-1.5 text-xs min-h-9"
                      value={bulkPublishLive ? "live" : "private"}
                      onChange={(next) => {
                        setBulkPublishLive(next === "live");
                        setBulkLiveConfirmed(false);
                      }}
                      options={[
                        { value: "private", label: "Private Drafts" },
                        { value: "live", label: "Publish Live" },
                      ]}
                    />
                  </div>
                </div>

                {/* Scrollable preview of items affected by this bulk batch */}
                <div
                  data-lenis-prevent="true"
                  className="max-h-32 overflow-y-auto overscroll-contain m3-scrollbar rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-container-dark px-3 py-2 space-y-1 text-xs"
                >
                  {bulkAcceptCandidates.eligible.length === 0 ? (
                    <p className="text-gray-600 dark:text-gray-300 py-2 text-center">
                      No eligible non-duplicate entries in this scope.
                    </p>
                  ) : (
                    <>
                      <p className="font-bold text-gray-700 dark:text-gray-300 pb-1">
                        Preview ({bulkAcceptCandidates.eligible.length} eligible):
                      </p>
                      {bulkAcceptCandidates.eligible.slice(0, 30).map((row) => (
                        <div
                          key={row.id}
                          className="flex items-center justify-between gap-2 text-gray-800 dark:text-gray-200"
                        >
                          <span className="truncate">
                            {row.title} · <span className="text-gray-600 dark:text-gray-400">{row.raag}</span>
                          </span>
                          <span className="shrink-0 text-gray-600 dark:text-gray-400">
                            {formatCanonicalStatus(row.status)}
                          </span>
                        </div>
                      ))}
                      {bulkAcceptCandidates.eligible.length > 30 && (
                        <p className="text-gray-600 dark:text-gray-400 pt-1">
                          …and {bulkAcceptCandidates.eligible.length - 30} more
                        </p>
                      )}
                    </>
                  )}
                </div>

                {requiresLiveBulkAck && (
                  <label className="flex items-start gap-2 text-xs font-semibold text-m3-tertiary dark:text-m3-tertiary-dark cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkLiveConfirmed}
                      onChange={(e) => setBulkLiveConfirmed(e.target.checked)}
                      className="mt-0.5 accent-m3-tertiary"
                    />
                    <span>
                      I confirm publishing {bulkAcceptCandidates.needsReviewIncluded} &ldquo;Needs Review&rdquo; OCR entries directly to the live Bandish Wiki.
                    </span>
                  </label>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setBulkPanel("menu")}
                    className={`min-h-10 px-3.5 py-2 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 cursor-pointer ${VERIFY_SPRING_PILL}`}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={
                      isBusy ||
                      bulkAcceptCandidates.eligible.length === 0 ||
                      (requiresLiveBulkAck && !bulkLiveConfirmed)
                    }
                    onClick={handleAcceptAll}
                    className={`min-h-10 px-4 py-2 text-xs font-bold disabled:opacity-50 cursor-pointer ${VERIFY_SPRING_PILL} ${
                      bulkPublishLive
                        ? "bg-m3-tertiary dark:bg-m3-tertiary-dark text-white dark:text-gray-950"
                        : "bg-m3-primary hover:opacity-95 dark:bg-m3-primary-dark text-white dark:text-gray-950"
                    }`}
                  >
                    {isBusy
                      ? "Accepting..."
                      : `Confirm: ${bulkPublishLive ? "Publish Live" : "Save Private Drafts"} (${
                          bulkAcceptCandidates.eligible.length
                        })`}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* FLOATING OVERLAY: Inline Help & Keyboard Shortcuts Guide */}
        {activeOverlay === "help" && (
          <div
            role="region"
            aria-label="Verification guide and keyboard shortcuts"
            className="absolute top-full right-0 mt-2 z-30 w-full max-w-2xl max-h-[75dvh] overflow-y-auto overscroll-contain m3-scrollbar bg-white dark:bg-m3-surface-container-dark border-2 border-m3-surface-high dark:border-m3-surface-high-dark rounded-[1.5rem] sm:rounded-[2rem] p-4 sm:p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-m3-surface-high dark:border-m3-surface-high-dark">
              <h2 className="text-sm font-bold text-gray-900 dark:text-white">
                OCR Verification Guide &amp; Shortcuts
              </h2>
              <button
                type="button"
                onClick={() => setActiveOverlay("none")}
                className={`min-h-9 px-3 py-1 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 cursor-pointer ${VERIFY_SPRING_PILL}`}
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2 text-gray-700 dark:text-gray-300">
                <p className="font-bold text-gray-900 dark:text-white">Keyboard Shortcuts</p>
                <ul className="space-y-1.5">
                  <li><strong className="text-gray-900 dark:text-white">Ctrl + S</strong> — Save staging draft (WIP)</li>
                  <li><strong className="text-gray-900 dark:text-white">Ctrl + Enter</strong> — Trigger primary action (Publish or Add Lyric Version)</li>
                  <li><strong className="text-gray-900 dark:text-white">Ctrl + Shift + Enter</strong> — Approve as Private Draft</li>
                  <li><strong className="text-gray-900 dark:text-white">Ctrl + Shift + ← / →</strong> (or <strong>[ / ]</strong>) — Prev / Next bandish</li>
                  <li><strong className="text-gray-900 dark:text-white">Ctrl + Shift + E</strong> — Sync English from Devanagari</li>
                  <li><strong className="text-gray-900 dark:text-white">Ctrl + Shift + D</strong> — Mark as Duplicate</li>
                  <li><strong className="text-gray-900 dark:text-white">/</strong> — Open Queue Search · <strong className="text-gray-900 dark:text-white">+ / -</strong> or <strong className="text-gray-900 dark:text-white">Ctrl+Wheel</strong> — Zoom scan</li>
                </ul>
              </div>

              <div className="space-y-2 text-gray-700 dark:text-gray-300">
                <p className="font-bold text-gray-900 dark:text-white">Workflow Reference</p>
                <ul className="space-y-1.5">
                  <li><strong className="text-gray-900 dark:text-white">[?] Markers:</strong> OCR flagged an illegible syllable — verify against the 300 DPI scan and remove <code>[?]</code> before publishing.</li>
                  <li><strong className="text-gray-900 dark:text-white">Needs Review vs Unreviewed:</strong> <em>Needs Review</em> had lower OCR agreement or flags; <em>Unreviewed</em> still requires human visual confirmation.</li>
                  <li><strong className="text-gray-900 dark:text-white">Duplicate Paths:</strong> Use <em>Add as Lyric Version</em> to preserve alternate book readings alongside existing recordings; use <em>Overwrite Published</em> in More to replace lyrics; all live mutations include Undo.</li>
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* UNSAVED EDITS GUARD BANNER (auto-focused alertdialog) */}
      {pendingNavAction && (
        <div
          role="alertdialog"
          aria-label="Unsaved edits confirmation"
          className="shrink-0 p-3.5 rounded-3xl bg-m3-secondary/10 dark:bg-m3-secondary-dark/15 border border-m3-secondary/35 dark:border-m3-secondary-dark/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="text-xs text-gray-900 dark:text-white space-y-0.5">
            <p className="font-bold">You have unsaved edits on this bandish.</p>
            <p className="text-gray-700 dark:text-gray-300">
              Save your changes to staging before moving on, or discard them.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              ref={stayHereBtnRef}
              type="button"
              disabled={isBusy}
              onClick={() => setPendingNavAction(null)}
              className={`min-h-9 px-3.5 py-1.5 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 cursor-pointer ${VERIFY_SPRING_PILL}`}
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
              className={`min-h-9 px-3.5 py-1.5 text-xs font-bold border border-m3-error/40 text-m3-error dark:text-m3-error-dark cursor-pointer ${VERIFY_SPRING_PILL}`}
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
              className={`min-h-9 px-4 py-1.5 text-xs font-bold bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 cursor-pointer ${VERIFY_SPRING_PILL}`}
            >
              Save &amp; Continue
            </button>
          </div>
        </div>
      )}

      {/* STICKY TABLET & MOBILE PANE SWITCHER (< lg only; zero transform on backdrop-filter container) */}
      {activeItem && (
        <div className="lg:hidden sticky top-1 z-10 px-2.5 py-1.5 rounded-full bg-m3-surface/95 dark:bg-m3-surface-dark/95 backdrop-blur-md border border-m3-surface-high dark:border-m3-surface-high-dark flex items-center justify-between gap-3 shrink-0">
          <SegmentedControl<MobilePaneMode>
            ariaLabel="Switch scan and editor view"
            size="xs"
            surface="white"
            className="shrink-0"
            buttonClassName="px-3 py-1.5 text-xs min-h-[34px]"
            value={mobilePane}
            onChange={setMobilePaneOverride}
            options={[
              { value: "edit", label: "Editor" },
              { value: "scan", label: "Scan" },
              { value: "split", label: "Split" },
            ]}
          />
          <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 truncate pr-2.5 min-w-0">
            {activeItem.title}
          </span>
        </div>
      )}

      {/* MAIN WORKSPACE OR CLEAN EMPTY STATE */}
      {!activeItem ? (
        <div className="flex-1 bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2.5rem] p-12 flex flex-col items-center justify-center text-center space-y-4">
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
          <p className="text-sm text-gray-600 dark:text-gray-300 max-w-md mx-auto">
            {items.length === 0
              ? "New book scans uploaded through the OCR extraction pipeline will appear here for side-by-side verification."
              : stats.actionable === 0
              ? `${stats.approved} verified bandish${
                  stats.approved === 1 ? "" : "es"
                } are ready in the archive.`
              : "Switch to another status bucket or clear your book/raag filter to keep reviewing."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {(searchQuery || queueRaagFilter !== "all" || bookFilter !== "all" || primaryBucket !== "needs_review") && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setQueueRaagFilter("all");
                  setBookFilter("all");
                  setPrimaryBucket(
                    stats.needsReview > 0
                      ? "needs_review"
                      : stats.pending > 0
                      ? "pending"
                      : "archive"
                  );
                }}
                className={`min-h-10 px-4 py-2 text-xs font-bold bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/25 dark:border-m3-primary-dark/30 cursor-pointer ${VERIFY_SPRING_PILL}`}
              >
                {stats.actionable > 0
                  ? `Show Open Queue (${stats.actionable})`
                  : `View Verified (${stats.approved})`}
              </button>
            )}
            <Link
              href="/editor"
              className={`min-h-10 inline-flex items-center px-4 py-2 text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 ${VERIFY_SPRING_PILL}`}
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
          existingBandishes={localExisting}
          canonicalRaags={canonicalRaags}
          isBusy={isBusy}
          hasOpenOverlay={activeOverlay !== "none" || Boolean(pendingNavAction)}
          zoomMode={zoomMode}
          onZoomChange={setZoomMode}
          invertScan={invertScan}
          onToggleInvert={toggleInvertScan}
          highContrast={highContrast}
          onToggleContrast={toggleHighContrast}
          showSecondaryMeta={showSecondaryMeta}
          onToggleSecondaryMeta={toggleSecondaryMeta}
          mobilePane={mobilePane}
          onChangeMobilePane={setMobilePaneOverride}
          onDirtyChange={setIsActiveDirty}
          onSaveProgress={handleSaveProgress}
          onApprove={handleApprove}
          onMarkStatus={handleMarkStatus}
          onDelete={handleDeleteStaging}
          onNavigateRelative={goToRelative}
          onOpenQueueSearch={handleOpenQueueSearch}
          onToggleHelp={() =>
            setActiveOverlay((cur) => (cur === "help" ? "none" : "help"))
          }
          onShowToast={showToast}
          registerSaveHandler={(fn) => {
            saveCurrentRef.current = fn;
          }}
        />
      )}
    </div>
  );
}
