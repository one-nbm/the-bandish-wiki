"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import CopyButton from "@/components/CopyButton";
import { BandishScanViewer } from "@/components/BandishScanViewer";
import { ProvenanceBadge, type BandishSourceType } from "@/components/ProvenanceBadge";
import BandishFormModal, { type BandishFormRecord } from "@/components/BandishFormModal";
import OcrCorrectionModal from "./OcrCorrectionModal";
import {
  deleteBandishLyricVersion,
  type BandishLyricVersion,
  type UserRole,
} from "@/app/actions";

type ScriptMode = "both" | "devanagari" | "english";

interface BandishLyricsViewerProps {
  bandish: BandishFormRecord;
  contributorName?: string;
  allRaags?: string[];
  userRole?: UserRole;
}

const FONT_STEPS = [
  "text-xl md:text-2xl",
  "text-2xl md:text-3xl",
  "text-3xl md:text-4xl",
  "text-4xl md:text-5xl",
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
}: BandishLyricsViewerProps) {
  const router = useRouter();
  const [bandishState, setBandishState] = useState<BandishFormRecord>(initialBandish);
  const [activeVersionId, setActiveVersionId] = useState<string>("primary");
  const [scriptMode, setScriptMode] = useState<ScriptMode>("both");
  const [fontStep, setFontStep] = useState<number>(1);
  const [editModalVersionId, setEditModalVersionId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const canManageVersions = userRole === "admin" || userRole === "contributor";
  const isAdmin = userRole === "admin";

  const versions: BandishLyricVersion[] = Array.isArray(bandishState.lyric_versions)
    ? bandishState.lyric_versions
    : [];

  const activeAltVersion =
    activeVersionId === "primary"
      ? null
      : versions.find((v) => v.id === activeVersionId) || null;

  const activeDevanagari = activeAltVersion
    ? activeAltVersion.devanagari
    : bandishState.lyrics?.devanagari;
  const activeEnglish = activeAltVersion
    ? activeAltVersion.english
    : bandishState.lyrics?.english;
  const activeScanUrl = activeAltVersion
    ? activeAltVersion.scan_image_url || null
    : bandishState.scan_image_url || null;
  const activeBookTitle = activeAltVersion
    ? activeAltVersion.source_book || activeAltVersion.label
    : bandishState.book || null;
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
      router.push("/");
      return;
    }
    if (userRole === "contributor") {
      setStatusNotice("Your edits were submitted to the editorial review queue.");
      return;
    }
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
        nextVersions.length > versions.length
      ) {
        setActiveVersionId(nextVersions[nextVersions.length - 1].id);
      }
      setStatusNotice("Saved bandish changes.");
      router.refresh();
    }
  };

  const handleDeleteVersion = async (ver: BandishLyricVersion) => {
    if (!window.confirm(`Remove lyric version "${ver.label}"?`)) return;
    setDeletingId(ver.id);
    const res = await deleteBandishLyricVersion(bandishState.id, ver.id);
    setDeletingId(null);
    if (!res.success) {
      setStatusNotice(res.error || "Could not remove lyric version.");
      return;
    }
    setBandishState((prev) => ({
      ...prev,
      lyric_versions: (prev.lyric_versions || []).filter((v) => v.id !== ver.id),
    }));
    setActiveVersionId("primary");
    setStatusNotice(`Removed lyric version "${ver.label}".`);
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
        className="max-w-4xl mt-10 animate-page-enter animate-page-delay-2"
      >
        {/* Version Switcher — ONLY rendered when alternate lyric versions exist */}
        {versions.length > 0 && (
          <div className="mb-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-bold uppercase tracking-widest text-gray-600 dark:text-gray-400">
                Lyric Versions ({versions.length + 1})
              </span>
            </div>
            <div
              role="tablist"
              aria-label="Lyric versions"
              className="flex flex-wrap items-center gap-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeVersionId === "primary"}
                onClick={() => setActiveVersionId("primary")}
                className={`min-h-[40px] px-4 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                  activeVersionId === "primary"
                    ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-900 border-transparent"
                    : "bg-white dark:bg-m3-surface-container-dark text-gray-800 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50"
                }`}
              >
                {primaryLabel}
              </button>

              {versions.map((ver) => {
                const selected = activeVersionId === ver.id;
                return (
                  <button
                    key={ver.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveVersionId(ver.id)}
                    className={`min-h-[40px] px-4 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                      selected
                        ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-900 border-transparent"
                        : "bg-white dark:bg-m3-surface-container-dark text-gray-800 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50"
                    }`}
                  >
                    {ver.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {statusNotice && (
          <div
            role="status"
            className="mb-5 px-4 py-3 rounded-2xl bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark flex items-center justify-between gap-3 text-xs font-semibold text-gray-800 dark:text-gray-200"
          >
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-m3-primary dark:text-m3-primary-dark font-bold hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Riyaz Reading Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8 pb-4 border-b border-m3-surface-high dark:border-m3-surface-high-dark">
          {hasBoth ? (
            <div
              role="group"
              aria-label="Script display mode"
              className="inline-flex items-center p-1 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark"
            >
              {(
                [
                  { id: "both", label: "Both" },
                  { id: "devanagari", label: "Devanagari" },
                  { id: "english", label: "Transliteration" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={scriptMode === opt.id}
                  onClick={() => setScriptMode(opt.id)}
                  className={`px-3.5 min-h-[36px] rounded-full text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                    scriptMode === opt.id
                      ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-900"
                      : "text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-xs font-bold uppercase tracking-widest text-m3-primary dark:text-m3-primary-dark">
              Riyaz Reading View
            </span>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {canManageVersions && (
              <>
                <button
                  type="button"
                  onClick={() => setEditModalVersionId(activeVersionId)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-container-dark text-gray-800 dark:text-gray-200 hover:border-m3-primary dark:hover:border-m3-primary-dark hover:text-m3-primary dark:hover:text-m3-primary-dark text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                >
                  <span className="material-symbols-rounded text-base" aria-hidden="true">
                    edit
                  </span>
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditModalVersionId("__new__")}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-container-dark text-gray-800 dark:text-gray-200 hover:border-m3-primary dark:hover:border-m3-primary-dark hover:text-m3-primary dark:hover:text-m3-primary-dark text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                >
                  <span className="material-symbols-rounded text-base" aria-hidden="true">
                    add
                  </span>
                  <span>Add Version</span>
                </button>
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
                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-container-dark text-gray-800 dark:text-gray-200 text-xs font-bold hover:border-m3-primary disabled:opacity-40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
              >
                A−
              </button>
              <button
                type="button"
                onClick={() => setFontStep((s) => Math.min(FONT_STEPS.length - 1, s + 1))}
                disabled={fontStep === FONT_STEPS.length - 1}
                aria-label="Increase lyrics font size"
                title="Increase font size"
                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-container-dark text-gray-800 dark:text-gray-200 text-xs font-bold hover:border-m3-primary disabled:opacity-40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
              >
                A+
              </button>
            </div>
          </div>
        </div>

        {/* Alternate Version Metadata Bar (only shown when viewing an alternate version) */}
        {activeAltVersion && (
          <div className="mb-8 px-5 py-3.5 rounded-2xl bg-m3-surface-container/70 dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-gray-700 dark:text-gray-300">
              <span className="font-bold text-gray-900 dark:text-white">
                {activeAltVersion.label}
              </span>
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
                  className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-full text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-dark text-gray-800 dark:text-gray-200 hover:border-m3-primary transition-colors cursor-pointer"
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
                  className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-full text-xs font-bold border border-m3-error/30 dark:border-m3-error-dark/30 bg-m3-error/10 dark:bg-m3-error-dark/15 text-m3-error dark:text-m3-error-dark hover:opacity-85 disabled:opacity-50 transition-opacity cursor-pointer"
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
          <div className="p-6 rounded-[2rem] border border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface-container/60 dark:bg-m3-surface-container-dark">
            <p className="text-gray-600 dark:text-gray-400">
              Lyrics have not been added for this version yet.
            </p>
          </div>
        ) : (
          <div className="space-y-12">
            {showDevanagari && activeDevanagari && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-widest">
                    Devanagari
                  </h2>
                  <CopyButton textToCopy={activeDevanagari} label="Copy Devanagari lyrics" />
                </div>
                <p
                  lang="hi"
                  className={`text-gray-900 dark:text-white ${fontSizeClass} leading-[1.8] whitespace-pre-wrap font-medium transition-[font-size] duration-150`}
                >
                  {activeDevanagari}
                </p>
              </div>
            )}

            {showEnglish && activeEnglish && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-widest">
                    Transliteration
                  </h2>
                  <CopyButton textToCopy={activeEnglish} label="Copy transliterated lyrics" />
                </div>
                <p
                  className={`text-gray-900 dark:text-white ${fontSizeClass} leading-[1.8] whitespace-pre-wrap font-medium transition-[font-size] duration-150`}
                >
                  {activeEnglish}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Original Book Scan Section — dynamically synced to whichever version is active */}
      {activeScanUrl && (
        <section
          id="source-scan"
          className="mt-16 pt-12 border-t border-m3-surface-high dark:border-m3-surface-high-dark animate-page-enter animate-page-delay-3 scroll-mt-28"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
              <span
                className="material-symbols-rounded text-amber-600 dark:text-amber-400 text-[1.8rem]"
                aria-hidden="true"
              >
                document_scanner
              </span>
              <span>
                Original Book Scan
                {activeAltVersion ? ` — ${activeAltVersion.label}` : ""}
              </span>
            </h2>

            <OcrCorrectionModal
              bandishId={bandishState.id}
              bandishTitle={bandishState.title}
              initialDevanagari={activeDevanagari || ""}
              initialEnglish={activeEnglish || ""}
              userRole={userRole}
            />
          </div>

          <BandishScanViewer
            scanImageUrl={activeScanUrl}
            bookTitle={activeBookTitle}
            sourcePage={activeSourcePage}
            bandishTitle={bandishState.title}
            lyrics={{
              devanagari: activeDevanagari,
              english: activeEnglish,
            }}
          />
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
    </>
  );
}
