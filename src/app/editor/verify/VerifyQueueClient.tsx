"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  StagingBandishRecord,
  approveStagingBandish,
  updateStagingBandish,
  markStagingBandishStatus,
  deleteStagingBandish,
  dismissAllDuplicateStagingBandishes,
  approveAllStagingBandishes,
} from "@/app/actions";
import {
  transliterateDevanagari,
  deriveTitleFromDevanagari,
  cleanDevanagariLyrics,
  computeWordDiff,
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

type StatusFilter = "actionable" | "needs_review" | "pending" | "duplicates" | "approved" | "dismissed" | "all";
type ZoomMode = "fit" | "100" | "150" | "200";

export default function VerifyQueueClient({
  initialItems,
  existingBandishes,
  canonicalRaags,
}: VerifyQueueClientProps) {
  const router = useRouter();
  const [items, setItems] = useState<StagingBandishRecord[]>(initialItems);
  const [bookFilter, setBookFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("actionable");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Scan viewer controls
  const [zoomMode, setZoomMode] = useState<ZoomMode>("fit");
  const [invertScan, setInvertScan] = useState<boolean>(false);
  const [highContrast, setHighContrast] = useState<boolean>(false);

  // Editable form state for currently selected staging item
  const [title, setTitle] = useState("");
  const [raag, setRaag] = useState("");
  const [taal, setTaal] = useState("Tintaal");
  const [lay, setLay] = useState<string[]>(["Madhyalay"]);
  const [composer, setComposer] = useState("");
  const [tradition, setTradition] = useState("");
  const [book, setBook] = useState("");
  const [devanagari, setDevanagari] = useState("");
  const [english, setEnglish] = useState("");
  const [reviewerNotes, setReviewerNotes] = useState("");

  // Action feedback & bulk confirmation state
  const [isBusy, setIsBusy] = useState(false);
  const [bulkPanel, setBulkPanel] = useState<"none" | "dismiss_dups" | "accept_all">("none");
  const [bulkScope, setBulkScope] = useState<"pending" | "actionable">("actionable");
  const [bulkPublishLive, setBulkPublishLive] = useState<boolean>(false);
  const [toast, setToast] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  const showToast = useCallback((type: "success" | "error" | "info", text: string) => {
    setToast({ type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  // Distinct books present in staging
  const distinctBooks = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.book) set.add(item.book);
    }
    return Array.from(set).sort();
  }, [items]);

  // Fast lookup map for existing bandishes by ID
  const existingById = useMemo(() => {
    const map = new Map<string, ExistingBandishRef>();
    for (const b of existingBandishes) {
      map.set(String(b.id), b);
    }
    return map;
  }, [existingBandishes]);

  // Aggregate counters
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

  // Filtered queue list
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (bookFilter !== "all" && item.book !== bookFilter) return false;
      if (statusFilter === "actionable" && item.status !== "pending" && item.status !== "needs_review") return false;
      if (statusFilter === "needs_review" && item.status !== "needs_review") return false;
      if (statusFilter === "pending" && item.status !== "pending") return false;
      if (statusFilter === "duplicates" && !(item.matched_bandish_id && (item.status === "pending" || item.status === "needs_review"))) return false;
      if (statusFilter === "approved" && item.status !== "approved") return false;
      if (statusFilter === "dismissed" && item.status !== "rejected" && item.status !== "duplicate") return false;
      if (q) {
        const hay = `${item.title} ${item.raag} ${item.taal} ${item.book_page ?? ""} ${item.lyrics?.devanagari ?? ""} ${item.lyrics?.english ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, bookFilter, statusFilter, searchQuery]);

  // Keep a valid item selected whenever filter changes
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

  // Hydrate form whenever activeItem changes
  useEffect(() => {
    if (!activeItem) return;
    setTitle(activeItem.title || "");
    setRaag(activeItem.raag || "");
    setTaal(activeItem.taal || "Tintaal");
    setLay(Array.isArray(activeItem.lay) && activeItem.lay.length > 0 ? activeItem.lay : ["Madhyalay"]);
    setComposer(activeItem.composer || "unknown");
    setTradition(activeItem.tradition || "N/A");
    setBook(activeItem.book || "");
    setDevanagari(activeItem.lyrics?.devanagari || "");
    setEnglish(activeItem.lyrics?.english || "");
    setReviewerNotes(activeItem.reviewer_notes || "");
  }, [activeItem?.id]);

  // Word-level diff between Pass A and Pass B
  const diffChunks = useMemo(() => {
    if (!activeItem?.ocr_pass_a && !activeItem?.ocr_pass_b) return [];
    return computeWordDiff(activeItem.ocr_pass_a || "", activeItem.ocr_pass_b || "");
  }, [activeItem?.ocr_pass_a, activeItem?.ocr_pass_b]);

  const hasDiffDisagreements = useMemo(
    () => diffChunks.some((c) => c.type === "diff"),
    [diffChunks]
  );

  // Matched published bandish (either from pipeline or live match by raag + title)
  const matchedExisting = useMemo(() => {
    if (!activeItem) return null;
    if (activeItem.matched_bandish_id && existingById.has(activeItem.matched_bandish_id)) {
      return existingById.get(activeItem.matched_bandish_id) || null;
    }
    const normTitle = (activeItem.title || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    const normRaag = (activeItem.raag || "").toLowerCase().trim();
    if (!normTitle) return null;
    return (
      existingBandishes.find((b) => {
        const bRaag = (b.raag || "").toLowerCase().trim();
        const bTitle = (b.title || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        if (!bTitle) return false;
        const prefixMatch = bTitle.slice(0, 12) === normTitle.slice(0, 12);
        return bRaag === normRaag && (bTitle === normTitle || (normTitle.length >= 10 && prefixMatch));
      }) || null
    );
  }, [activeItem, existingById, existingBandishes]);

  const goToRelative = useCallback(
    (delta: number) => {
      if (filteredItems.length === 0) return;
      const nextIdx = Math.max(0, Math.min(filteredItems.length - 1, activeIndex + delta));
      setSelectedId(filteredItems[nextIdx].id);
    },
    [filteredItems, activeIndex]
  );

  const toggleLay = (option: string) => {
    setLay((prev) => {
      if (prev.includes(option)) {
        const next = prev.filter((l) => l !== option);
        return next.length > 0 ? next : prev;
      }
      return [...prev, option];
    });
  };

  const handleSyncEnglishFromDevanagari = () => {
    const cleaned = cleanDevanagariLyrics(devanagari);
    const syncedEng = transliterateDevanagari(cleaned);
    setDevanagari(cleaned);
    setEnglish(syncedEng);
    showToast("info", "Synced English transliteration from Devanagari.");
  };

  const handleSyncTitleFromDevanagari = () => {
    const derived = deriveTitleFromDevanagari(devanagari, 5);
    if (derived) {
      setTitle(derived);
      showToast("info", `Updated title to "${derived}".`);
    }
  };

  const handleUseOcrPass = (which: "a" | "b") => {
    if (!activeItem) return;
    const raw = which === "a" ? activeItem.ocr_pass_a : activeItem.ocr_pass_b;
    if (!raw) return;
    const cleaned = cleanDevanagariLyrics(raw);
    setDevanagari(cleaned);
    setEnglish(transliterateDevanagari(cleaned));
    showToast("info", `Loaded OCR Pass ${which.toUpperCase()} and synced English.`);
  };

  const handleReplaceDiffWord = (oldToken: string, newToken: string) => {
    if (!newToken) return;
    if (!oldToken) {
      setDevanagari((prev) => `${prev} ${newToken}`.trim());
      return;
    }
    setDevanagari((prev) => {
      const updated = prev.includes(oldToken) ? prev.replace(oldToken, newToken) : prev;
      setEnglish(transliterateDevanagari(updated));
      return updated;
    });
  };

  const advanceAfterResolution = useCallback(
    (resolvedId: string) => {
      const idx = filteredItems.findIndex((i) => i.id === resolvedId);
      const nextItem = filteredItems[idx + 1] || filteredItems[idx - 1] || null;
      setSelectedId(nextItem ? nextItem.id : null);
    },
    [filteredItems]
  );

  const handleSaveDraft = async () => {
    if (!activeItem || isBusy) return;
    setIsBusy(true);
    try {
      const res = await updateStagingBandish(activeItem.id, {
        title,
        raag,
        taal,
        lay,
        composer,
        tradition,
        book,
        lyrics: { devanagari, english },
        reviewer_notes: reviewerNotes || null,
      });
      if (!res.success) {
        showToast("error", res.error || "Failed to save staging edits.");
        return;
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === activeItem.id
            ? {
                ...item,
                title: title.trim(),
                raag: raag.trim(),
                taal: taal.trim(),
                lay,
                composer: composer.trim() || "unknown",
                tradition: tradition.trim() || "N/A",
                book: book.trim(),
                lyrics: { devanagari: devanagari.trim(), english: english.trim() },
                reviewer_notes: reviewerNotes || null,
              }
            : item
        )
      );
      showToast("success", "Staging edits saved.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleApprove = useCallback(
    async (mode: "publish" | "private_draft" | "update_matched") => {
      if (!activeItem || isBusy) return;
      if (mode === "update_matched" && !matchedExisting) return;

      setIsBusy(true);
      try {
        const res = await approveStagingBandish(
          activeItem.id,
          {
            title,
            raag,
            taal,
            lay,
            composer,
            tradition,
            book,
            lyrics: { devanagari, english },
            reviewer_notes: reviewerNotes || null,
          },
          mode,
          matchedExisting?.id ?? null
        );
        if (!res.success) {
          showToast("error", res.error || "Approval failed.");
          return;
        }
        const resolvedId = activeItem.id;
        setItems((prev) =>
          prev.map((item) =>
            item.id === resolvedId
              ? {
                  ...item,
                  title: title.trim(),
                  raag: raag.trim(),
                  taal: taal.trim(),
                  lay,
                  composer: composer.trim() || "unknown",
                  tradition: tradition.trim() || "N/A",
                  book: book.trim(),
                  lyrics: { devanagari: devanagari.trim(), english: english.trim() },
                  status: "approved",
                  approved_bandish_id: res.bandishId ?? null,
                  reviewed_at: new Date().toISOString(),
                }
              : item
          )
        );
        if (statusFilter === "actionable" || statusFilter === "needs_review" || statusFilter === "pending") {
          advanceAfterResolution(resolvedId);
        }
        const label =
          mode === "publish"
            ? "Verified & published live!"
            : mode === "update_matched"
            ? "Updated existing published bandish!"
            : "Verified & saved as private draft!";
        showToast("success", label);
        router.refresh();
      } finally {
        setIsBusy(false);
      }
    },
    [
      activeItem,
      isBusy,
      matchedExisting,
      title,
      raag,
      taal,
      lay,
      composer,
      tradition,
      book,
      devanagari,
      english,
      reviewerNotes,
      statusFilter,
      advanceAfterResolution,
      showToast,
      router,
    ]
  );

  const handleMarkStatus = async (status: "duplicate" | "rejected" | "needs_review" | "pending") => {
    if (!activeItem || isBusy) return;
    setIsBusy(true);
    try {
      const res = await markStagingBandishStatus(activeItem.id, status, reviewerNotes || null);
      if (!res.success) {
        showToast("error", res.error || "Failed to update status.");
        return;
      }
      const resolvedId = activeItem.id;
      setItems((prev) =>
        prev.map((item) =>
          item.id === resolvedId
            ? {
                ...item,
                status,
                reviewer_notes: reviewerNotes || null,
                reviewed_at: status === "rejected" || status === "duplicate" ? new Date().toISOString() : null,
              }
            : item
        )
      );
      if (status === "duplicate" || status === "rejected") {
        advanceAfterResolution(resolvedId);
      }
      showToast("info", `Marked as ${status.replace("_", " ")}.`);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteStaging = async () => {
    if (!activeItem || isBusy) return;
    if (!window.confirm(`Permanently delete staging entry "${activeItem.title}"?`)) return;
    setIsBusy(true);
    try {
      const res = await deleteStagingBandish(activeItem.id);
      if (!res.success) {
        showToast("error", res.error || "Delete failed.");
        return;
      }
      const resolvedId = activeItem.id;
      advanceAfterResolution(resolvedId);
      setItems((prev) => prev.filter((item) => item.id !== resolvedId));
      showToast("info", "Removed staging item.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleDismissAllDuplicates = async () => {
    if (isBusy || stats.actionableDuplicates === 0) return;
    setIsBusy(true);
    try {
      const res = await dismissAllDuplicateStagingBandishes(bookFilter);
      if (!res.success) {
        showToast("error", res.error || "Failed to dismiss duplicates.");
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
      showToast("success", `Dismissed ${res.dismissedIds.length} matched duplicate(s).`);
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
        showToast("error", res.error || "Bulk approval failed.");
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
      showToast(
        "success",
        `Accepted ${res.approvedCount} OCR bandish${res.approvedCount === 1 ? "" : "es"} (${dest}, tagged OCR with scan PNGs).`
      );
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  };

  // Keyboard shortcuts for rapid verification
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (e.shiftKey) {
          handleApprove("private_draft");
        } else {
          handleApprove("publish");
        }
      } else if (e.altKey && e.key === "ArrowRight") {
        e.preventDefault();
        goToRelative(1);
      } else if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        goToRelative(-1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleApprove, goToRelative]);

  const agreementPct = activeItem
    ? Math.round((activeItem.diff_summary?.agreement_ratio ?? 1) * 100)
    : 100;

  return (
    <div className="space-y-6">
      {/* Top Header & Navigation */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Link
              href="/editor"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200 hover:border-m3-primary dark:hover:border-m3-primary-dark transition-colors"
            >
              <span className="material-symbols-rounded text-sm">arrow_back</span>
              <span>Editor Dashboard</span>
            </Link>
            <span className="px-2.5 py-1 text-xs font-bold rounded-full uppercase tracking-wider bg-m3-primary/10 text-m3-primary dark:bg-m3-primary-dark/20 dark:text-m3-primary-dark border border-m3-primary/20 dark:border-m3-primary-dark/20">
              Admin Staging Gate
            </span>
          </div>
          <h1
            className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white tracking-tight"
            style={{ fontVariationSettings: '"wght" 900, "wdth" 130, "ROND" 50' }}
          >
            OCR Verification Queue
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Verify dual-pass Devanagari extractions side-by-side against 300 DPI book scans before anything enters the live database.
          </p>
        </div>

        {/* Summary Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3.5 py-2 rounded-2xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-xs font-bold text-gray-700 dark:text-gray-200">
            <span className="text-m3-tertiary dark:text-m3-tertiary-dark">{stats.needsReview}</span> Needs Review
          </div>
          <div className="px-3.5 py-2 rounded-2xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-xs font-bold text-gray-700 dark:text-gray-200">
            <span className="text-m3-primary dark:text-m3-primary-dark">{stats.pending}</span> High-Confidence
          </div>
          <div className="px-3.5 py-2 rounded-2xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-xs font-bold text-gray-700 dark:text-gray-200">
            <span className="text-emerald-600 dark:text-emerald-400">{stats.approved}</span> / {stats.total} Verified
          </div>
        </div>
      </div>

      {/* Toast Feedback Banner */}
      {toast && (
        <div
          className={`p-3.5 rounded-2xl border text-sm font-semibold flex items-center justify-between gap-3 ${
            toast.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
              : toast.type === "error"
              ? "bg-m3-error/10 border-m3-error/30 text-m3-error dark:text-m3-error-dark"
              : "bg-m3-surface-container dark:bg-m3-surface-container-dark border-m3-primary/30 text-m3-primary dark:text-m3-primary-dark"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-rounded text-lg">
              {toast.type === "success" ? "check_circle" : toast.type === "error" ? "error" : "info"}
            </span>
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs font-bold opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter & Queue Controls Bar */}
      <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {/* Book Selector */}
          <select
            value={bookFilter}
            onChange={(e) => {
              setBookFilter(e.target.value);
              setSelectedId(null);
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-m3-surface-container dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark focus:outline-none focus:border-m3-primary"
          >
            <option value="all">All Books ({items.length})</option>
            {distinctBooks.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          {/* Status Filter Pills */}
          {(
            [
              ["actionable", `To Verify (${stats.actionable})`],
              ["needs_review", `Diff Flagged (${stats.needsReview})`],
              ["pending", `Clean Match (${stats.pending})`],
              ["duplicates", `Duplicates (${stats.actionableDuplicates})`],
              ["approved", `Approved (${stats.approved})`],
              ["dismissed", `Dismissed (${stats.dismissed})`],
              ["all", `All (${stats.total})`],
            ] as Array<[StatusFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setStatusFilter(key);
                setSelectedId(null);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                statusFilter === key
                  ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950 border-m3-primary dark:border-m3-primary-dark"
                  : "bg-transparent text-gray-600 dark:text-gray-300 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Search + Prev/Next */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 lg:w-60">
            <span className="material-symbols-rounded text-base text-gray-400 absolute left-3 top-1/2 -translate-y-1/2">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter title, raag, page..."
              className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-m3-surface-container dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark focus:outline-none focus:border-m3-primary"
            />
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={activeIndex <= 0}
              onClick={() => goToRelative(-1)}
              title="Previous (Alt + Left)"
              className="p-2 rounded-xl border border-m3-surface-high dark:border-m3-surface-high-dark disabled:opacity-35 hover:border-m3-primary transition-colors"
            >
              <span className="material-symbols-rounded text-base block">chevron_left</span>
            </button>
            <span className="text-xs font-bold text-gray-600 dark:text-gray-300 px-2 tabular-nums">
              {filteredItems.length > 0 ? `${activeIndex + 1} / ${filteredItems.length}` : "0 / 0"}
            </span>
            <button
              type="button"
              disabled={activeIndex < 0 || activeIndex >= filteredItems.length - 1}
              onClick={() => goToRelative(1)}
              title="Next (Alt + Right)"
              className="p-2 rounded-xl border border-m3-surface-high dark:border-m3-surface-high-dark disabled:opacity-35 hover:border-m3-primary transition-colors"
            >
              <span className="material-symbols-rounded text-base block">chevron_right</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Queue Actions Bar (Dismiss All Duplicates & Accept All) */}
      {(stats.actionableDuplicates > 0 || stats.allNonDuplicates > 0) && (
        <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-gray-600 dark:text-gray-300">
              <span className="material-symbols-rounded text-lg text-m3-primary dark:text-m3-primary-dark">
                checklist
              </span>
              <span>
                Bulk Queue Actions
                {bookFilter !== "all" ? ` · ${bookFilter}` : " · All Books"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy || stats.actionableDuplicates === 0}
                onClick={() =>
                  setBulkPanel((p) => (p === "dismiss_dups" ? "none" : "dismiss_dups"))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30 disabled:opacity-40 transition-colors"
              >
                <span className="material-symbols-rounded text-base">layers_clear</span>
                <span>Dismiss All Duplicates ({stats.actionableDuplicates})</span>
              </button>

              <button
                type="button"
                disabled={isBusy || stats.allNonDuplicates === 0}
                onClick={() =>
                  setBulkPanel((p) => (p === "accept_all" ? "none" : "accept_all"))
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-m3-primary/10 hover:bg-m3-primary/20 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/30 disabled:opacity-40 transition-colors"
              >
                <span className="material-symbols-rounded text-base">done_all</span>
                <span>Accept All Bandishes ({stats.allNonDuplicates})</span>
              </button>
            </div>
          </div>

          {/* Inline Confirm: Dismiss All Duplicates */}
          {bulkPanel === "dismiss_dups" && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
                <p className="font-bold">
                  Dismiss all {stats.actionableDuplicates} matched duplicate{stats.actionableDuplicates === 1 ? "" : "s"}?
                </p>
                <p className="opacity-85">
                  This marks staged items that already exist in your live database as Duplicate. Existing live bandishes are not modified.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setBulkPanel("none")}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold border border-amber-500/40 text-amber-900 dark:text-amber-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleDismissAllDuplicates}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50"
                >
                  {isBusy ? "Dismissing..." : `Confirm Dismiss (${stats.actionableDuplicates})`}
                </button>
              </div>
            </div>
          )}

          {/* Inline Confirm: Accept All Bandishes */}
          {bulkPanel === "accept_all" && (
            <div className="p-4 rounded-2xl bg-m3-surface-container/70 dark:bg-m3-surface-dark border border-m3-primary/30 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-gray-900 dark:text-white">
                    Configure Bulk Acceptance (Duplicates automatically excluded: {stats.actionableDuplicates} skipped)
                  </p>
                  <p className="text-[11px] text-gray-600 dark:text-gray-400">
                    Every accepted bandish will be labeled <strong>&ldquo;Scanned using OCR · May not be accurate&rdquo;</strong> with its 300 DPI book scan PNG attached.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {/* Scope Selection */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Scope:
                  </span>
                  <button
                    type="button"
                    onClick={() => setBulkScope("pending")}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                      bulkScope === "pending"
                        ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950 border-m3-primary dark:border-m3-primary-dark"
                        : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300"
                    }`}
                  >
                    Clean Matches Only ({stats.cleanNonDuplicates})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkScope("actionable")}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                      bulkScope === "actionable"
                        ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950 border-m3-primary dark:border-m3-primary-dark"
                        : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300"
                    }`}
                  >
                    All Non-Duplicates ({stats.allNonDuplicates})
                  </button>
                </div>

                {/* Visibility Selection */}
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Visibility:
                  </span>
                  <button
                    type="button"
                    onClick={() => setBulkPublishLive(false)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                      !bulkPublishLive
                        ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950 border-m3-primary dark:border-m3-primary-dark"
                        : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300"
                    }`}
                  >
                    Private Drafts (Admin Only)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkPublishLive(true)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                      bulkPublishLive
                        ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950 border-m3-primary dark:border-m3-primary-dark"
                        : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300"
                    }`}
                  >
                    Publish Live (Public)
                  </button>
                </div>

                {/* Confirm / Cancel */}
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setBulkPanel("none")}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={
                      isBusy ||
                      (bulkScope === "pending" ? stats.cleanNonDuplicates : stats.allNonDuplicates) === 0
                    }
                    onClick={handleAcceptAll}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-m3-primary hover:opacity-95 dark:bg-m3-primary-dark text-white dark:text-gray-950 disabled:opacity-50"
                  >
                    {isBusy
                      ? "Accepting..."
                      : `Confirm: ${bulkPublishLive ? "Publish" : "Save Private"} (${
                          bulkScope === "pending" ? stats.cleanNonDuplicates : stats.allNonDuplicates
                        })`}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Empty Queue State */}
      {!activeItem ? (
        <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2.5rem] p-12 text-center space-y-4">
          <span className="material-symbols-rounded text-5xl text-m3-primary dark:text-m3-primary-dark">
            fact_check
          </span>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">
            {items.length === 0 ? "No Staged Bandishes Yet" : "No Items Match Current Filters"}
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 max-w-xl mx-auto">
            {items.length === 0 ? (
              <>
                Run the dual-pass extraction pipeline from <code className="px-1.5 py-0.5 rounded bg-m3-surface-container dark:bg-m3-surface-dark font-mono text-xs">bandish_files/pipeline/extract_raag_sarita.py --pilot 5 --upload</code> with your funded Gemini / Cloud Vision API key to populate this queue with 300 DPI scan crops.
              </>
            ) : (
              "Try switching the status filter or clearing your search query."
            )}
          </p>
        </div>
      ) : (
        /* Main Split-Screen Verification Workspace */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN (6 cols): Sticky 300 DPI Source Scan Viewer */}
          <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-4">
            <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] overflow-hidden">
              {/* Scan Toolbar */}
              <div className="px-4 py-3 border-b border-m3-surface-high dark:border-m3-surface-high-dark flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="material-symbols-rounded text-lg text-m3-primary dark:text-m3-primary-dark">
                    menu_book
                  </span>
                  <span className="text-xs font-bold text-gray-900 dark:text-white truncate">
                    {activeItem.book}
                  </span>
                  {activeItem.book_page && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-m3-surface-container dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200">
                      Book p. {activeItem.book_page}
                    </span>
                  )}
                  {activeItem.pdf_page && (
                    <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                      (PDF p. {activeItem.pdf_page})
                    </span>
                  )}
                </div>

                {/* Zoom & Visual Toggles */}
                <div className="flex items-center gap-1">
                  {(["fit", "100", "150", "200"] as ZoomMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setZoomMode(mode)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        zoomMode === mode
                          ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950 border-m3-primary dark:border-m3-primary-dark"
                          : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300"
                      }`}
                    >
                      {mode === "fit" ? "Fit" : `${mode}%`}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setHighContrast((v) => !v)}
                    title="Toggle High Contrast"
                    className={`p-1.5 rounded-lg border transition-colors ${
                      highContrast
                        ? "bg-m3-primary/15 border-m3-primary text-m3-primary dark:text-m3-primary-dark"
                        : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-500"
                    }`}
                  >
                    <span className="material-symbols-rounded text-sm block">contrast</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInvertScan((v) => !v)}
                    title="Invert Scan Colors (Dark Mode Reading)"
                    className={`p-1.5 rounded-lg border transition-colors ${
                      invertScan
                        ? "bg-m3-primary/15 border-m3-primary text-m3-primary dark:text-m3-primary-dark"
                        : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-500"
                    }`}
                  >
                    <span className="material-symbols-rounded text-sm block">invert_colors</span>
                  </button>
                  {activeItem.scan_image_url && (
                    <a
                      href={activeItem.scan_image_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open original scan in new tab"
                      className="p-1.5 rounded-lg border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-500 hover:border-m3-primary"
                    >
                      <span className="material-symbols-rounded text-sm block">open_in_new</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Scan Canvas */}
              <div className="p-4 bg-m3-surface-container/60 dark:bg-m3-surface-dark max-h-[62vh] overflow-auto">
                {activeItem.scan_image_url ? (
                  <img
                    src={activeItem.scan_image_url}
                    alt={`${activeItem.book} page ${activeItem.book_page || activeItem.pdf_page}`}
                    style={{
                      width:
                        zoomMode === "fit"
                          ? "100%"
                          : zoomMode === "100"
                          ? "auto"
                          : `${zoomMode}%`,
                      maxWidth: zoomMode === "fit" ? "100%" : "none",
                      filter: `${invertScan ? "invert(1) hue-rotate(180deg) " : ""}${
                        highContrast ? "contrast(1.45) brightness(1.05)" : ""
                      }`.trim() || undefined,
                    }}
                    className="rounded-xl border border-m3-surface-high dark:border-m3-surface-high-dark block mx-auto"
                  />
                ) : (
                  <div className="py-16 text-center text-sm text-gray-500 dark:text-gray-400">
                    No scan crop URL stored for this item.
                  </div>
                )}
              </div>

              {/* Dual-OCR Diff Audit Panel */}
              <div className="p-4 border-t border-m3-surface-high dark:border-m3-surface-high-dark space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      Dual-OCR Cross-Check
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        agreementPct >= 97 && !activeItem.diff_summary?.has_uncertain_markers
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                          : "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30"
                      }`}
                    >
                      {agreementPct}% Agreement
                    </span>
                    {activeItem.diff_summary?.has_uncertain_markers && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-m3-error/10 text-m3-error dark:text-m3-error-dark border border-m3-error/30">
                        Contains [?]
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {activeItem.ocr_pass_a && (
                      <button
                        type="button"
                        onClick={() => handleUseOcrPass("a")}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary text-gray-700 dark:text-gray-200"
                      >
                        Use Pass A ({activeItem.ocr_model_a || "Primary"})
                      </button>
                    )}
                    {activeItem.ocr_pass_b && (
                      <button
                        type="button"
                        onClick={() => handleUseOcrPass("b")}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary text-gray-700 dark:text-gray-200"
                      >
                        Use Pass B ({activeItem.ocr_model_b || "Secondary"})
                      </button>
                    )}
                  </div>
                </div>

                {hasDiffDisagreements ? (
                  <div className="p-3 rounded-2xl bg-m3-surface-container/70 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-sm leading-relaxed flex flex-wrap gap-1.5 items-center">
                    {diffChunks.map((chunk, idx) =>
                      chunk.type === "equal" ? (
                        <span key={idx} className="text-gray-600 dark:text-gray-400">
                          {chunk.textA}
                        </span>
                      ) : (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-xs font-semibold"
                        >
                          <button
                            type="button"
                            onClick={() => handleReplaceDiffWord(chunk.textB, chunk.textA)}
                            title="Click to apply Pass A wording"
                            className="text-m3-primary dark:text-m3-primary-dark hover:underline"
                          >
                            A: {chunk.textA || "∅"}
                          </button>
                          <span className="opacity-40">|</span>
                          <button
                            type="button"
                            onClick={() => handleReplaceDiffWord(chunk.textA, chunk.textB)}
                            title="Click to apply Pass B wording"
                            className="text-amber-800 dark:text-amber-300 hover:underline"
                          >
                            B: {chunk.textB || "∅"}
                          </button>
                        </span>
                      )
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                    Both OCR readers produced identical Devanagari text. Still verify visually against the scan above!
                  </p>
                )}
              </div>
            </div>

            {/* Compact Queue Strip for Quick Jumping */}
            <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 px-2 mb-2">
                Queue ({filteredItems.length})
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                {filteredItems.map((item) => {
                  const isCurrent = item.id === activeItem.id;
                  const pct = Math.round((item.diff_summary?.agreement_ratio ?? 1) * 100);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`w-full text-left px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 transition-colors ${
                        isCurrent
                          ? "bg-m3-primary/10 dark:bg-m3-primary-dark/15 border-m3-primary dark:border-m3-primary-dark text-gray-900 dark:text-white font-bold"
                          : "border-transparent hover:border-m3-surface-high dark:hover:border-m3-surface-high-dark text-gray-700 dark:text-gray-300"
                      }`}
                    >
                      <span className="truncate">
                        {item.book_page ? `p.${item.book_page} · ` : ""}
                        {item.title} <span className="opacity-60">({item.raag})</span>
                      </span>
                      <span className="shrink-0 flex items-center gap-1.5">
                        {item.matched_bandish_id && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                            DUP?
                          </span>
                        )}
                        <span
                          className={`text-[10px] font-bold ${
                            item.status === "approved"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : item.status === "needs_review"
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-gray-500"
                          }`}
                        >
                          {item.status === "approved" ? "✓" : `${pct}%`}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN (6 cols): Editable Bandish Verification Form */}
          <div className="lg:col-span-6 space-y-4">
            {/* Duplicate Alert Banner */}
            {matchedExisting && (
              <div className="p-4 rounded-[2rem] bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <span className="material-symbols-rounded text-amber-700 dark:text-amber-300 text-xl mt-0.5">
                      warning
                    </span>
                    <div>
                      <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                        Possible Duplicate of Existing Bandish
                      </p>
                      <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                        Already in database:{" "}
                        <Link
                          href={`/bandish/${matchedExisting.id}`}
                          target="_blank"
                          className="underline font-bold"
                        >
                          {matchedExisting.title} ({matchedExisting.raag}, {matchedExisting.taal})
                        </Link>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleMarkStatus("duplicate")}
                    className="shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-600 text-white hover:bg-amber-700 transition-colors"
                  >
                    Mark Duplicate
                  </button>
                </div>
                {matchedExisting.lyrics?.devanagari && (
                  <details className="text-xs text-amber-900 dark:text-amber-200 pt-1">
                    <summary className="cursor-pointer font-bold">
                      Compare with existing published Devanagari lyrics
                    </summary>
                    <pre className="mt-2 p-3 rounded-xl bg-white/70 dark:bg-black/25 border border-amber-300/60 dark:border-amber-800 whitespace-pre-wrap font-sans text-sm leading-relaxed">
                      {matchedExisting.lyrics.devanagari}
                    </pre>
                  </details>
                )}
              </div>
            )}

            {/* Main Editor Card */}
            <div className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] p-5 sm:p-6 space-y-5">
              {/* Status Badge Row */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-m3-surface-high dark:border-m3-surface-high-dark">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider border ${
                      activeItem.status === "approved"
                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                        : activeItem.status === "needs_review"
                        ? "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30"
                        : activeItem.status === "duplicate" || activeItem.status === "rejected"
                        ? "bg-gray-500/10 text-gray-600 dark:text-gray-400 border-gray-400/30"
                        : "bg-m3-primary/10 text-m3-primary dark:text-m3-primary-dark border-m3-primary/25"
                    }`}
                  >
                    {activeItem.status.replace("_", " ")}
                  </span>
                  {activeItem.approved_bandish_id && (
                    <Link
                      href={`/bandish/${activeItem.approved_bandish_id}`}
                      target="_blank"
                      className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:underline inline-flex items-center gap-1"
                    >
                      <span>View Live Entry</span>
                      <span className="material-symbols-rounded text-sm">open_in_new</span>
                    </Link>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleDeleteStaging}
                  className="text-xs font-bold text-m3-error dark:text-m3-error-dark hover:underline"
                >
                  Delete Staging Row
                </button>
              </div>

              {/* Devanagari Lyrics (Primary Source of Truth) */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200">
                    Devanagari Lyrics (Source of Truth)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleSyncEnglishFromDevanagari}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold bg-m3-primary/10 hover:bg-m3-primary/20 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/25 transition-colors"
                    >
                      <span className="material-symbols-rounded text-sm">sync</span>
                      <span>Sync English</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSyncTitleFromDevanagari}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary text-gray-700 dark:text-gray-200 transition-colors"
                    >
                      <span className="material-symbols-rounded text-sm">title</span>
                      <span>Sync Title</span>
                    </button>
                  </div>
                </div>
                <textarea
                  value={devanagari}
                  onChange={(e) => setDevanagari(e.target.value)}
                  rows={7}
                  spellCheck={false}
                  className="w-full p-4 rounded-2xl bg-m3-surface-container/60 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark focus:outline-none focus:border-m3-primary text-lg leading-relaxed font-medium"
                  placeholder="स्थायी और अंतरा देवनागरी में..."
                />
              </div>

              {/* English Phonetic Transliteration */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 block">
                  English Transliteration (Lowercase Phonetic)
                </label>
                <textarea
                  value={english}
                  onChange={(e) => setEnglish(e.target.value)}
                  rows={6}
                  className="w-full p-4 rounded-2xl bg-m3-surface-container/60 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark focus:outline-none focus:border-m3-primary text-sm leading-relaxed font-mono"
                  placeholder="sthayi and antara transliteration..."
                />
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 block mb-1.5">
                    Title
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-m3-surface-container/60 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark focus:outline-none focus:border-m3-primary"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 block mb-1.5">
                    Raag
                  </label>
                  <input
                    type="text"
                    list="canonical-raags-datalist"
                    value={raag}
                    onChange={(e) => setRaag(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-m3-surface-container/60 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark focus:outline-none focus:border-m3-primary"
                  />
                  <datalist id="canonical-raags-datalist">
                    {canonicalRaags.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 block mb-1.5">
                    Taal
                  </label>
                  <input
                    type="text"
                    list="common-taals-datalist"
                    value={taal}
                    onChange={(e) => setTaal(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-m3-surface-container/60 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark focus:outline-none focus:border-m3-primary"
                  />
                  <datalist id="common-taals-datalist">
                    {COMMON_TAALS.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 block mb-1.5">
                    Composer
                  </label>
                  <input
                    type="text"
                    value={composer}
                    onChange={(e) => setComposer(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-m3-surface-container/60 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark focus:outline-none focus:border-m3-primary"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 block mb-1.5">
                    Tradition / Gharana
                  </label>
                  <input
                    type="text"
                    value={tradition}
                    onChange={(e) => setTradition(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-m3-surface-container/60 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark focus:outline-none focus:border-m3-primary"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 block mb-1.5">
                    Lay
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {LAY_OPTIONS.map((opt) => {
                      const active = lay.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => toggleLay(opt)}
                          className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                            active
                              ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950 border-m3-primary dark:border-m3-primary-dark"
                              : "border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 block mb-1.5">
                    Book Source
                  </label>
                  <input
                    type="text"
                    value={book}
                    onChange={(e) => setBook(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-m3-surface-container/60 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark focus:outline-none focus:border-m3-primary"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300 block mb-1.5">
                    Reviewer Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={reviewerNotes}
                    onChange={(e) => setReviewerNotes(e.target.value)}
                    placeholder="e.g., Confirmed syllable with book / guru..."
                    className="w-full px-3.5 py-2 rounded-xl text-xs bg-m3-surface-container/60 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark focus:outline-none focus:border-m3-primary"
                  />
                </div>
              </div>

              {/* Action Buttons Bar */}
              <div className="pt-4 border-t border-m3-surface-high dark:border-m3-surface-high-dark space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleApprove("publish")}
                    className="py-3 px-4 rounded-2xl bg-m3-primary hover:opacity-95 dark:bg-m3-primary-dark text-white dark:text-gray-950 font-bold text-sm flex items-center justify-center gap-2 transition-transform active:scale-98 disabled:opacity-50"
                  >
                    <span className="material-symbols-rounded text-lg">verified</span>
                    <span>Approve &amp; Publish Live</span>
                    <span className="text-[10px] opacity-75 font-mono hidden sm:inline">Ctrl+↵</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleApprove("private_draft")}
                    className="py-3 px-4 rounded-2xl bg-m3-primary/10 hover:bg-m3-primary/20 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/25 font-bold text-sm flex items-center justify-center gap-2 transition-transform active:scale-98 disabled:opacity-50"
                  >
                    <span className="material-symbols-rounded text-lg">lock_open_right</span>
                    <span>Approve as Verified Private</span>
                  </button>
                </div>

                {matchedExisting && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleApprove("update_matched")}
                    className="w-full py-2.5 px-4 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-200 border border-amber-500/40 font-bold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                  >
                    <span className="material-symbols-rounded text-base">published_with_changes</span>
                    <span>Overwrite Existing Published Bandish (&ldquo;{matchedExisting.title}&rdquo;)</span>
                  </button>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={handleSaveDraft}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary text-gray-700 dark:text-gray-200"
                    >
                      Save Progress
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleMarkStatus("duplicate")}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-amber-500 text-gray-700 dark:text-gray-200"
                    >
                      Duplicate
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleMarkStatus("rejected")}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-error text-m3-error dark:text-m3-error-dark"
                    >
                      Reject
                    </button>
                  </div>
                  <span className="text-[11px] text-gray-400">
                    Shortcuts: Alt+←/→ navigate · Ctrl+↵ publish · Ctrl+Shift+↵ private
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
