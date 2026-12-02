"use client";

import React, { useState } from "react";
import CopyButton from "@/components/CopyButton";
import {
  deleteBandishLyricVersion,
  type BandishLyricVersion,
  type UserRole,
} from "@/app/actions";
import LyricVersionFormModal from "./LyricVersionFormModal";

type ScriptMode = "both" | "devanagari" | "english";

interface BandishLyricsViewerProps {
  bandishId: string;
  bandishTitle: string;
  primarySourceLabel?: string | null;
  devanagari?: string | null;
  english?: string | null;
  initialVersions?: BandishLyricVersion[];
  userRole?: UserRole;
}

const FONT_STEPS = [
  "text-xl md:text-2xl",
  "text-2xl md:text-3xl",
  "text-3xl md:text-4xl",
  "text-4xl md:text-5xl",
] as const;

export default function BandishLyricsViewer({
  bandishId,
  bandishTitle,
  primarySourceLabel,
  devanagari,
  english,
  initialVersions = [],
  userRole = "viewer",
}: BandishLyricsViewerProps) {
  const [versions, setVersions] = useState<BandishLyricVersion[]>(initialVersions);
  const [activeVersionId, setActiveVersionId] = useState<string>("primary");
  const [scriptMode, setScriptMode] = useState<ScriptMode>("both");
  const [fontStep, setFontStep] = useState<number>(1);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVersion, setEditingVersion] = useState<BandishLyricVersion | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const canManageVersions = userRole === "admin" || userRole === "contributor";
  const isAdmin = userRole === "admin";

  const activeAltVersion =
    activeVersionId === "primary"
      ? null
      : versions.find((v) => v.id === activeVersionId) || null;

  const activeDevanagari = activeAltVersion ? activeAltVersion.devanagari : devanagari;
  const activeEnglish = activeAltVersion ? activeAltVersion.english : english;

  const hasDevanagari = Boolean(activeDevanagari && activeDevanagari.trim().length > 0);
  const hasEnglish = Boolean(activeEnglish && activeEnglish.trim().length > 0);
  const hasBoth = hasDevanagari && hasEnglish;

  const primaryLabel =
    primarySourceLabel && primarySourceLabel.trim().length > 0
      ? `Primary · ${primarySourceLabel.trim()}`
      : "Primary Version";

  const handleSavedVersion = (
    saved: BandishLyricVersion,
    queued: boolean,
    isEdit: boolean
  ) => {
    if (queued) {
      setStatusNotice(
        `Submitted "${saved.label}" to the editorial review queue.`
      );
      return;
    }
    if (isEdit) {
      setVersions((prev) => prev.map((v) => (v.id === saved.id ? saved : v)));
      setStatusNotice(`Updated lyric version "${saved.label}".`);
    } else {
      setVersions((prev) => [...prev, saved]);
      setActiveVersionId(saved.id);
      setStatusNotice(`Added lyric version "${saved.label}".`);
    }
  };

  const handleDeleteVersion = async (ver: BandishLyricVersion) => {
    if (!window.confirm(`Remove lyric version "${ver.label}"?`)) return;
    setDeletingId(ver.id);
    const res = await deleteBandishLyricVersion(bandishId, ver.id);
    setDeletingId(null);
    if (!res.success) {
      setStatusNotice(res.error || "Could not remove lyric version.");
      return;
    }
    setVersions((prev) => prev.filter((v) => v.id !== ver.id));
    setActiveVersionId("primary");
    setStatusNotice(`Removed lyric version "${ver.label}".`);
  };

  if (!hasDevanagari && !hasEnglish && versions.length === 0) {
    return (
      <section className="max-w-4xl mt-10 p-6 rounded-[2rem] border border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface-container/60 dark:bg-m3-surface-container-dark">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <h2 className="text-sm font-bold uppercase tracking-widest text-m3-primary dark:text-m3-primary-dark">
            Lyrics
          </h2>
          {canManageVersions && (
            <button
              type="button"
              onClick={() => {
                setEditingVersion(null);
                setIsModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-dark text-m3-primary dark:text-m3-primary-dark hover:border-m3-primary transition-colors cursor-pointer"
            >
              <span className="material-symbols-rounded text-base" aria-hidden="true">
                add
              </span>
              <span>Add Version</span>
            </button>
          )}
        </div>
        <p className="text-gray-600 dark:text-gray-400">
          Lyrics have not been added for this composition yet.
        </p>

        {isModalOpen && (
          <LyricVersionFormModal
            key={editingVersion?.id || "new"}
            isOpen={isModalOpen}
            onClose={() => {
              setIsModalOpen(false);
              setEditingVersion(null);
            }}
            bandishId={bandishId}
            bandishTitle={bandishTitle}
            userRole={userRole}
            editingVersion={editingVersion}
            onSaved={handleSavedVersion}
          />
        )}
      </section>
    );
  }

  const showDevanagari =
    hasDevanagari && (!hasBoth || scriptMode === "both" || scriptMode === "devanagari");
  const showEnglish =
    hasEnglish && (!hasBoth || scriptMode === "both" || scriptMode === "english");

  const fontSizeClass = FONT_STEPS[fontStep];

  return (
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
            <button
              type="button"
              onClick={() => {
                setEditingVersion(null);
                setIsModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-container-dark text-gray-800 dark:text-gray-200 hover:border-m3-primary dark:hover:border-m3-primary-dark hover:text-m3-primary dark:hover:text-m3-primary-dark text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
            >
              <span className="material-symbols-rounded text-base" aria-hidden="true">
                add
              </span>
              <span>Add Version</span>
            </button>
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
          <div className="space-y-0.5 text-xs text-gray-700 dark:text-gray-300">
            <p className="font-bold text-gray-900 dark:text-white">
              {activeAltVersion.label}
              {activeAltVersion.source_book && (
                <span className="font-medium text-gray-600 dark:text-gray-400">
                  {" "}
                  · {activeAltVersion.source_book}
                  {activeAltVersion.source_page ? `, ${activeAltVersion.source_page}` : ""}
                </span>
              )}
            </p>
            {activeAltVersion.notes && (
              <p className="text-gray-600 dark:text-gray-400">{activeAltVersion.notes}</p>
            )}
          </div>

          {isAdmin && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditingVersion(activeAltVersion);
                  setIsModalOpen(true);
                }}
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

      {isModalOpen && (
        <LyricVersionFormModal
          key={editingVersion?.id || "new"}
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setEditingVersion(null);
          }}
          bandishId={bandishId}
          bandishTitle={bandishTitle}
          userRole={userRole}
          editingVersion={editingVersion}
          onSaved={handleSavedVersion}
        />
      )}
    </section>
  );
}
