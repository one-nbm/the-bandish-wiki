"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import CopyButton from "@/components/CopyButton";
import { SegmentedControl } from "@/components/SegmentedControl";
import { usePreferences } from "@/components/PreferencesProvider";
import { useToast } from "@/components/ToastProvider";
import { BandishScanViewer } from "@/components/BandishScanViewer";
import { BookLinkButton } from "@/components/BookLinkButton";
import { ProvenanceBadge, type BandishSourceType } from "@/components/ProvenanceBadge";
import BandishFormModal, { type BandishFormRecord } from "@/components/BandishFormModal";
import MergeBandishModal from "@/components/MergeBandishModal";
import OcrCorrectionModal from "./OcrCorrectionModal";
import {
  deleteBandishLyricVersion,
  type BandishLyricVersion,
  type UserRole,
} from "@/app/actions";
import {
  canViewBookScan,
  getBookBySlug,
  isBookPublicDomain,
  slugifyBookTitle,
} from "@/data/books";

type ScriptMode = "both" | "devanagari" | "english";

interface BandishLyricsViewerProps {
  bandish: BandishFormRecord;
  contributorName?: string;
  allRaags?: string[];
  userRole?: UserRole;
  /** Sections rendered between Lyrics and Original Book Scan (e.g. Notable Renditions, Source Book). */
  children?: React.ReactNode;
}

const FONT_STEPS = [
  "text-base sm:text-xl md:text-2xl",
  "text-[1.15rem] sm:text-2xl md:text-3xl",
  "text-xl sm:text-3xl md:text-4xl",
  "text-2xl sm:text-4xl md:text-5xl",
] as const;

function formatVersionSubtitle(ver: BandishLyricVersion): string | null {
  const parts: string[] = [];
  const labelLower = (ver.label || "").toLowerCase();
  if (ver.source_book && !labelLower.includes(ver.source_book.toLowerCase())) {
    parts.push(ver.source_book);
  }
  if (ver.source_page && !labelLower.includes(ver.source_page.toLowerCase())) {
    parts.push(ver.source_page);
  }
  return parts.length > 0 ? parts.join(", ") : null;
}

export default function BandishLyricsViewer({
  bandish: initialBandish,
  contributorName = "Editor",
  allRaags = [],
  userRole = "viewer",
  children,
}: BandishLyricsViewerProps) {
  const router = useRouter();
  const { language, showUnpublished } = usePreferences();
  const [bandishState, setBandishState] = useState<BandishFormRecord>(initialBandish);
  const [activeVersionId, setActiveVersionId] = useState<string>("primary");
  const [scriptMode, setScriptMode] = useState<ScriptMode>("both");
  const prevGlobalLanguageRef = useRef(language);
  const [fontStep, setFontStep] = useState<number>(1);
  const [editModalVersionId, setEditModalVersionId] = useState<string | null>(null);
  const [isMergeOpen, setIsMergeOpen] = useState<boolean>(false);
  const { showToast } = useToast();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Keep local state synced when server props refresh (e.g. after editing from Browse or router.refresh)
  useEffect(() => {
    setBandishState(initialBandish);
  }, [initialBandish]);

  // Sync live changes from global Reading Script preference into the lyrics viewer
  useEffect(() => {
    if (prevGlobalLanguageRef.current !== language) {
      prevGlobalLanguageRef.current = language;
      setScriptMode(language);
    }
  }, [language]);

  const canManageVersions = userRole === "admin" || userRole === "contributor";
  const isAdmin = userRole === "admin";

  const allVersions: BandishLyricVersion[] = Array.isArray(bandishState.lyric_versions)
    ? bandishState.lyric_versions
    : [];
  const versions = allVersions.filter(
    (v) => v.is_published !== false || (isAdmin && showUnpublished)
  );

  const activeAltVersion =
    activeVersionId === "primary"
      ? null
      : versions.find((v) => v.id === activeVersionId) || null;
  const resolvedVersionId = activeAltVersion ? activeAltVersion.id : "primary";

  const activeAltLegacyLyrics = activeAltVersion
    ? (activeAltVersion as BandishLyricVersion & {
        lyrics?: { devanagari?: string | null; english?: string | null; roman?: string | null };
      }).lyrics
    : undefined;

  const activeDevanagari = activeAltVersion
    ? activeAltVersion.devanagari ?? activeAltLegacyLyrics?.devanagari
    : bandishState.lyrics?.devanagari;
  const activeEnglish = activeAltVersion
    ? activeAltVersion.english ?? activeAltLegacyLyrics?.english ?? activeAltLegacyLyrics?.roman
    : bandishState.lyrics?.english;
  const rawScanUrl = activeAltVersion
    ? activeAltVersion.scan_image_url || null
    : bandishState.scan_image_url || null;
  const activeBookTitle = activeAltVersion
    ? activeAltVersion.source_book || activeAltVersion.label
    : bandishState.book || null;
  const activeBookMetadata =
    activeBookTitle && activeBookTitle.trim()
      ? getBookBySlug(slugifyBookTitle(activeBookTitle), activeBookTitle)
      : null;
  const scanPolicyBookTitle = activeAltVersion
    ? activeAltVersion.source_book || activeAltVersion.label || bandishState.book
    : bandishState.book;
  const activeScanUrl =
    rawScanUrl && canViewBookScan(scanPolicyBookTitle, isAdmin) ? rawScanUrl : null;
  const isScanAdminOnly = Boolean(
    activeScanUrl && !isBookPublicDomain(scanPolicyBookTitle)
  );
  const activeSourcePage = activeAltVersion
    ? activeAltVersion.source_page || null
    : bandishState.source_page || null;
  const activeSourceType: BandishSourceType = activeAltVersion
    ? activeAltVersion.source_type || (activeAltVersion.scan_image_url ? "ocr" : "human")
    : bandishState.source_type;

  const hasDevanagari = Boolean(activeDevanagari && activeDevanagari.trim().length > 0);
  const hasEnglish = Boolean(activeEnglish && activeEnglish.trim().length > 0);
  const hasBoth = hasDevanagari && hasEnglish;

  const primaryLabel =
    bandishState.book &&
    bandishState.book.trim().length > 0 &&
    bandishState.book.trim() !== "N/A"
      ? `Primary · ${bandishState.book.trim()}`
      : "Primary Version";

  const activeVersionSubtitle = activeAltVersion
    ? formatVersionSubtitle(activeAltVersion)
    : null;

  const handleFormSuccess = (
    action: "add" | "edit" | "delete",
    updated?: BandishFormRecord | null
  ) => {
    if (action === "delete") {
      setEditModalVersionId(null);
      showToast({ type: "success", message: "Bandish deleted." });
      router.push("/");
      return;
    }
    if (userRole === "contributor") {
      setEditModalVersionId(null);
      showToast({
        type: "success",
        message: "Your edits were submitted to the editorial review queue.",
      });
      return;
    }
    setEditModalVersionId(null);
    if (updated) {
      setBandishState(updated);
      const nextVersions = Array.isArray(updated.lyric_versions)
        ? updated.lyric_versions
        : [];
      if (
        activeVersionId !== "primary" &&
        !nextVersions.some((v) => v.id === activeVersionId)
      ) {
        setActiveVersionId("primary");
      } else if (
        editModalVersionId === "__new__" &&
        nextVersions.length > allVersions.length
      ) {
        const newest = nextVersions[nextVersions.length - 1];
        if (newest.is_published !== false || (isAdmin && showUnpublished)) {
          setActiveVersionId(newest.id);
        }
      }
      showToast({ type: "success", message: "Saved bandish changes." });
      router.refresh();
    }
  };

  const handleMergeSuccess = ({
    targetBandish,
    addedVersionId,
    deletedSourceId,
  }: {
    targetBandish: Record<string, unknown>;
    addedVersionId: string;
    deletedSourceId: string;
  }) => {
    setIsMergeOpen(false);
    const targetId = String(targetBandish.id);
    const targetTitle = String(targetBandish.title || "bandish");
    if (deletedSourceId === bandishState.id) {
      showToast({
        type: "success",
        message: `Combined into "${targetTitle}". Redirecting…`,
      });
      router.replace(`/bandish/${targetId}`);
      return;
    }
    setBandishState(targetBandish as unknown as BandishFormRecord);
    const nextVersions = Array.isArray(targetBandish.lyric_versions)
      ? (targetBandish.lyric_versions as BandishLyricVersion[])
      : [];
    const added = nextVersions.find((v) => v.id === addedVersionId);
    if (added && (added.is_published !== false || (isAdmin && showUnpublished))) {
      setActiveVersionId(added.id);
    }
    showToast({
      type: "success",
      message: `Combined bandish as "${added?.label || "alternate version"}".`,
    });
    router.refresh();
  };

  const handleDeleteVersion = async (ver: BandishLyricVersion) => {
    if (!window.confirm(`Remove lyric version "${ver.label}"?`)) return;
    setDeletingId(ver.id);
    const res = await deleteBandishLyricVersion(bandishState.id, ver.id);
    setDeletingId(null);
    if (!res.success) {
      showToast({
        type: "error",
        message: res.error || "Could not remove lyric version.",
      });
      return;
    }
    setBandishState((prev) => ({
      ...prev,
      lyric_versions: (prev.lyric_versions || []).filter((v) => v.id !== ver.id),
    }));
    setActiveVersionId("primary");
    showToast({ type: "info", message: `Removed lyric version "${ver.label}".` });
    router.refresh();
  };

  const showDevanagari =
    hasDevanagari && (!hasBoth || scriptMode === "both" || scriptMode === "devanagari");
  const showEnglish =
    hasEnglish && (!hasBoth || scriptMode === "both" || scriptMode === "english");

  const fontSizeClass = FONT_STEPS[fontStep];

  return (
    <>
      <section
        aria-label="Composition lyrics"
        className="w-full mt-5 sm:mt-10 animate-page-enter animate-page-delay-2"
      >
        {/* Version Switcher — wraps cleanly into independent M3 pills so long book labels never clip mid-word */}
        {versions.length > 0 && (
          <div className="mb-4 sm:mb-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-gray-600 dark:text-gray-400">
                Lyric Versions ({versions.length + 1})
              </span>
            </div>
            <SegmentedControl<string>
              role="tablist"
              ariaLabel="Lyric versions"
              wrap
              size="sm"
              surface="white"
              buttonClassName="min-h-[36px] sm:min-h-[38px] px-3.5 sm:px-4"
              value={resolvedVersionId}
              onChange={setActiveVersionId}
              options={[
                { value: "primary", label: primaryLabel },
                ...versions.map((ver) => ({
                  value: ver.id,
                  label: ver.label,
                  icon: ver.is_published === false ? "lock" : undefined,
                })),
              ]}
            />
          </div>
        )}

        {/* Riyaz Reading Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 mb-5 sm:mb-8 pb-3 sm:pb-4 border-b border-m3-surface-high dark:border-m3-surface-high-dark">
          {hasBoth ? (
            <SegmentedControl<ScriptMode>
              ariaLabel="Script display mode"
              size="sm"
              surface="container"
              scrollable
              buttonClassName="min-h-[34px] !px-2.5 sm:!px-3.5"
              value={scriptMode}
              onChange={setScriptMode}
              options={[
                { value: "both", label: "Both" },
                { value: "devanagari", label: "Devanagari" },
                { value: "english", label: "Transliteration" },
              ]}
            />
          ) : (
            <span className="text-xs font-bold uppercase tracking-widest text-m3-primary dark:text-m3-primary-dark">
              Riyaz Reading View
            </span>
          )}

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {canManageVersions && (
              <>
                <button
                  type="button"
                  onClick={() => setEditModalVersionId(resolvedVersionId)}
                  className="touch-hit-expand inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[42px] px-3.5 sm:px-4 rounded-full bg-white hover:bg-m3-surface-container dark:bg-m3-surface-container-dark dark:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:text-m3-primary dark:hover:text-m3-primary-dark text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                >
                  <span className="material-symbols-rounded text-base" aria-hidden="true">
                    edit
                  </span>
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditModalVersionId("__new__")}
                  className="touch-hit-expand inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[42px] px-3.5 sm:px-4 rounded-full bg-white hover:bg-m3-surface-container dark:bg-m3-surface-container-dark dark:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:text-m3-primary dark:hover:text-m3-primary-dark text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                >
                  <span className="material-symbols-rounded text-base" aria-hidden="true">
                    add
                  </span>
                  <span>Add Version</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsMergeOpen(true)}
                    title="Combine this bandish with another entry"
                    className="touch-hit-expand inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-[42px] px-3.5 sm:px-4 rounded-full bg-white hover:bg-m3-surface-container dark:bg-m3-surface-container-dark dark:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:text-m3-secondary dark:hover:text-m3-secondary-dark text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                  >
                    <span className="material-symbols-rounded text-base" aria-hidden="true">
                      merge
                    </span>
                    <span>Merge</span>
                  </button>
                )}
              </>
            )}

            <div
              role="group"
              aria-label="Lyrics font size"
              className="inline-flex items-center gap-1"
            >
              <button
                type="button"
                onClick={() => setFontStep((s) => Math.max(0, s - 1))}
                disabled={fontStep === 0}
                aria-label="Decrease lyrics font size"
                title="Decrease font size"
                className="touch-hit-expand inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white hover:bg-m3-surface-container dark:bg-m3-surface-container-dark dark:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 text-xs font-bold hover:text-m3-primary dark:hover:text-m3-primary-dark disabled:opacity-40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
              >
                A−
              </button>
              <button
                type="button"
                onClick={() => setFontStep((s) => Math.min(FONT_STEPS.length - 1, s + 1))}
                disabled={fontStep === FONT_STEPS.length - 1}
                aria-label="Increase lyrics font size"
                title="Increase font size"
                className="touch-hit-expand inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white hover:bg-m3-surface-container dark:bg-m3-surface-container-dark dark:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 text-xs font-bold hover:text-m3-primary dark:hover:text-m3-primary-dark disabled:opacity-40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
              >
                A+
              </button>
            </div>
          </div>
        </div>

        {/* Primary Bandish Notes — open, unboxed editorial prose (only shown on Primary version when notes exist) */}
        {!activeAltVersion && bandishState.notes && bandishState.notes.trim().length > 0 && (
          <div className="mb-7 sm:mb-9 pb-6 sm:pb-7 border-b border-m3-surface-high/70 dark:border-m3-surface-high-dark space-y-1.5">
            <h2 className="text-[11px] sm:text-xs font-bold uppercase tracking-widest text-gray-600 dark:text-gray-400">
              Notes on this bandish
            </h2>
            <p className="max-w-[65ch] text-sm sm:text-[0.98rem] text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-line text-pretty">
              {bandishState.notes.trim()}
            </p>
          </div>
        )}

        {/* Alternate Version Metadata Bar (only shown when viewing an alternate version) */}
        {activeAltVersion && (
          <div className="mb-8 px-5 py-3.5 rounded-[1.75rem] bg-white dark:bg-m3-surface-container-dark flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-gray-700 dark:text-gray-300">
              <span className="font-bold text-gray-900 dark:text-white">
                {activeAltVersion.label}
              </span>
              {activeAltVersion.is_published === false && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-m3-tertiary/15 dark:bg-m3-tertiary-dark/20 text-m3-tertiary dark:text-m3-tertiary-dark font-bold">
                  <span className="material-symbols-rounded text-xs" aria-hidden="true">
                    lock
                  </span>
                  <span>Admin Draft</span>
                </span>
              )}
              {activeVersionSubtitle && (
                <span className="text-gray-600 dark:text-gray-400">
                  · {activeVersionSubtitle}
                </span>
              )}
              {activeAltVersion.taal && (
                <span className="px-2.5 py-0.5 rounded-full bg-m3-secondary/10 dark:bg-m3-secondary-dark/15 text-m3-secondary dark:text-m3-secondary-dark font-bold">
                  {activeAltVersion.taal}
                </span>
              )}
              {activeAltVersion.tradition && activeAltVersion.tradition !== "N/A" && (
                <span className="px-2.5 py-0.5 rounded-full bg-m3-surface-high dark:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 font-semibold">
                  {activeAltVersion.tradition}
                </span>
              )}
              <ProvenanceBadge
                sourceType={activeSourceType}
                scanAnchorHref={activeScanUrl ? "#source-scan" : undefined}
                size="sm"
              />
              {activeAltVersion.notes && (
                <p className="w-full text-gray-600 dark:text-gray-400 mt-0.5">
                  {activeAltVersion.notes}
                </p>
              )}
            </div>

            {isAdmin && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditModalVersionId(activeAltVersion.id)}
                  className="dir-touch-pill inline-flex items-center gap-1 min-h-[36px] px-3.5 rounded-full text-xs font-bold bg-m3-surface-container hover:bg-m3-surface-high/70 dark:bg-m3-surface-high-dark/75 dark:hover:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-rounded text-sm" aria-hidden="true">
                    edit
                  </span>
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  disabled={deletingId === activeAltVersion.id}
                  onClick={() => void handleDeleteVersion(activeAltVersion)}
                  className="dir-touch-pill inline-flex items-center gap-1 min-h-[36px] px-3.5 rounded-full text-xs font-bold bg-m3-error/12 hover:bg-m3-error/20 dark:bg-m3-error-dark/16 dark:hover:bg-m3-error-dark/25 text-m3-error dark:text-m3-error-dark disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-rounded text-sm" aria-hidden="true">
                    delete
                  </span>
                  <span>{deletingId === activeAltVersion.id ? "Removing..." : "Remove"}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Lyrics Blocks */}
        {!hasDevanagari && !hasEnglish ? (
          <div className="p-6 rounded-[1.75rem] bg-white dark:bg-m3-surface-container-dark">
            <p className="text-gray-600 dark:text-gray-400">
              Lyrics have not been added for this version yet.
            </p>
          </div>
        ) : (
          <div className="space-y-8 sm:space-y-12">
            {showDevanagari && activeDevanagari && (
              <div>
                <div className="flex items-center justify-between mb-2.5 sm:mb-4">
                  <h2 className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-widest">
                    Devanagari
                  </h2>
                  <CopyButton textToCopy={activeDevanagari} label="Copy Devanagari lyrics" />
                </div>
                <p
                  lang="hi"
                  className={`text-gray-900 dark:text-white ${fontSizeClass} leading-[1.8] whitespace-pre-wrap font-medium break-words [overflow-wrap:anywhere] transition-[font-size] duration-150`}
                >
                  {activeDevanagari}
                </p>
              </div>
            )}

            {showEnglish && activeEnglish && (
              <div>
                <div className="flex items-center justify-between mb-2.5 sm:mb-4">
                  <h2 className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-widest">
                    Transliteration
                  </h2>
                  <CopyButton textToCopy={activeEnglish} label="Copy transliterated lyrics" />
                </div>
                <p
                  className={`text-gray-900 dark:text-white ${fontSizeClass} leading-[1.8] whitespace-pre-wrap font-medium break-words [overflow-wrap:anywhere] transition-[font-size] duration-150`}
                >
                  {activeEnglish}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {children}

      {/* Unified Source Book & Original Book Scan Section — synced to active lyric version */}
      {(activeBookMetadata || activeScanUrl) && (
        <section
          id="source-book"
          className="mt-12 sm:mt-16 pt-10 sm:pt-12 border-t border-m3-surface-high dark:border-m3-surface-high-dark animate-page-enter animate-page-delay-3 scroll-mt-28"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xs font-bold uppercase tracking-widest text-amber-800 dark:text-amber-300 flex items-center gap-2">
                <span className="material-symbols-rounded text-base" aria-hidden="true">
                  menu_book
                </span>
                <span>
                  Source Book
                  {activeAltVersion ? ` — ${activeAltVersion.label}` : ""}
                </span>
              </h2>
              {isScanAdminOnly && (
                <span
                  title="This book is still under copyright. This scan is visible only to admins and hidden from public visitors."
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 text-m3-tertiary dark:text-m3-tertiary-dark"
                >
                  <span className="material-symbols-rounded text-sm leading-none" aria-hidden="true">
                    lock
                  </span>
                  <span>Admin only · Copyrighted source</span>
                </span>
              )}
            </div>

            {(activeScanUrl || activeSourceType === "ocr") && (
              <OcrCorrectionModal
                bandishId={bandishState.id}
                bandishTitle={bandishState.title}
                initialDevanagari={activeDevanagari || ""}
                initialEnglish={activeEnglish || ""}
                userRole={userRole}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {activeBookTitle && activeBookMetadata && (
              <BookLinkButton
                bookTitle={activeBookTitle}
                book={activeBookMetadata}
                sourcePage={activeSourcePage}
              />
            )}

            {activeScanUrl && (
              <BandishScanViewer
                triggerOnly
                scanImageUrl={activeScanUrl}
                bookTitle={activeBookTitle}
                sourcePage={activeSourcePage}
                bandishTitle={bandishState.title}
                lyrics={{
                  devanagari: activeDevanagari,
                  english: activeEnglish,
                }}
              />
            )}
          </div>
        </section>
      )}

      {/* Unified BandishFormModal — identical edit menu for primary & every alternate version */}
      {canManageVersions && (
        <BandishFormModal
          isOpen={editModalVersionId !== null}
          isEdit={true}
          bandish={bandishState}
          initialVersionId={editModalVersionId || "primary"}
          userRole={userRole}
          contributorName={contributorName}
          allRaags={allRaags}
          onClose={() => setEditModalVersionId(null)}
          onSuccess={handleFormSuccess}
        />
      )}

      {/* Admin Merge Bandish Modal */}
      {isAdmin && (
        <MergeBandishModal
          isOpen={isMergeOpen}
          bandish={{
            ...bandishState,
            lyric_versions_count: allVersions.length,
          }}
          onClose={() => setIsMergeOpen(false)}
          onMerged={handleMergeSuccess}
        />
      )}
    </>
  );
}
