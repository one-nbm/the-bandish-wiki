"use client";

import React, { useState, useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import CopyButton from "@/components/CopyButton";
import { ProvenanceBadge, type BandishSourceType } from "@/components/ProvenanceBadge";
import { BandishScanViewer } from "@/components/BandishScanViewer";
import { motion, useIsPresent } from "framer-motion";
import { ReactLenis } from "lenis/react";
import { LENIS_OPTIONS } from "./SmoothScrolling";
import { type BandishLyricVersion, UserRole } from "@/app/actions";
import { formatGharanaDisplay } from "@/utils/traditionFormatters";

export interface BandishModalRecord {
  id: string;
  title: string;
  raag: string;
  raag_ang?: string | null;
  taal?: string | null;
  lay?: string[] | null;
  composer?: string | null;
  tradition?: string | null;
  book?: string | null;
  contributor?: string | null;
  is_published?: boolean | null;
  source_type?: BandishSourceType;
  scan_image_url?: string | null;
  source_page?: string | null;
  lyrics?: {
    devanagari?: string | null;
    english?: string | null;
  } | null;
  lyric_versions?: BandishLyricVersion[] | null;
}

interface BandishModalProps {
  bandish: BandishModalRecord;
  sourceRect: DOMRect | null;
  isAdmin: boolean;
  userRole?: UserRole;
  onClose: () => void;
  onEdit: (bandish: BandishModalRecord, versionId?: string) => void;
}

const emptySubscribe = () => () => {};

function slugifyRaagName(name: string): string {
  return (name || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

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

export function BandishModal({
  bandish,
  sourceRect,
  isAdmin,
  userRole,
  onClose,
  onEdit,
}: BandishModalProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isPresent = useIsPresent();
  const effectiveRole: UserRole = userRole || (isAdmin ? "admin" : "viewer");
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [activeVersionId, setActiveVersionId] = useState<string>("primary");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const timer = setTimeout(() => closeBtnRef.current?.focus(), 60);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearTimeout(timer);
    };
  }, [onClose]);

  if (!isClient) return null;

  const versions: BandishLyricVersion[] = Array.isArray(bandish.lyric_versions)
    ? bandish.lyric_versions
    : [];
  const activeAltVersion =
    activeVersionId === "primary"
      ? null
      : versions.find((v) => v.id === activeVersionId) || null;

  const activeDevanagari = activeAltVersion
    ? activeAltVersion.devanagari
    : bandish.lyrics?.devanagari;
  const activeEnglish = activeAltVersion
    ? activeAltVersion.english
    : bandish.lyrics?.english;
  const activeTaal = activeAltVersion?.taal || bandish.taal;
  const activeBook = activeAltVersion
    ? activeAltVersion.source_book || null
    : bandish.book;
  const activeSourcePage = activeAltVersion
    ? activeAltVersion.source_page || null
    : bandish.source_page;
  const activeScanUrl = activeAltVersion
    ? activeAltVersion.scan_image_url || null
    : bandish.scan_image_url;
  const activeSourceType: BandishSourceType = activeAltVersion
    ? activeAltVersion.source_type || (activeAltVersion.scan_image_url ? "ocr" : "human")
    : bandish.source_type;
  const activeTradition = activeAltVersion?.tradition || bandish.tradition;
  const activeVersionSubtitle = activeAltVersion
    ? formatVersionSubtitle(activeAltVersion)
    : null;

  const primaryLabel =
    bandish.book && bandish.book.trim() && bandish.book !== "N/A"
      ? `Primary · ${bandish.book.trim()}`
      : "Primary Version";

  const initialOffset =
    sourceRect && typeof window !== "undefined"
      ? {
          x: sourceRect.left + sourceRect.width / 2 - window.innerWidth / 2,
          y: sourceRect.top + sourceRect.height / 2 - window.innerHeight / 2,
          scale: Math.max(
            0.45,
            Math.min(
              0.92,
              sourceRect.width / Math.min(768, window.innerWidth - 32)
            )
          ),
        }
      : { x: 0, y: 20, scale: 0.95 };

  const raagSlug = slugifyRaagName(bandish.raag);

  return createPortal(
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      onClick={onClose}
      aria-modal="true"
      role="dialog"
      aria-label={bandish.title || "Bandish details"}
    >
      {/* Backdrop — no transform on blur container */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: isPresent ? 0.3 : 0.2, ease: "easeInOut" }}
        className="fixed inset-0 bg-gray-900/30 dark:bg-black/65 backdrop-blur-sm"
      />

      {/* Morphing Modal Card */}
      <motion.div
        initial={{
          opacity: 0,
          scale: initialOffset.scale,
          x: initialOffset.x,
          y: initialOffset.y,
        }}
        animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
        exit={{
          opacity: 0,
          scale: initialOffset.scale,
          x: initialOffset.x,
          y: initialOffset.y,
        }}
        transition={{
          duration: isPresent ? 0.32 : 0.2,
          ease: isPresent ? [0.16, 1, 0.3, 1] : "easeInOut",
        }}
        className="relative z-10 w-full max-w-3xl max-h-[90vh] bg-white dark:bg-m3-surface-container-dark rounded-[2.25rem] border border-m3-surface-high dark:border-m3-surface-high-dark overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <ReactLenis
          options={LENIS_OPTIONS}
          data-lenis-prevent="true"
          className="w-full max-h-[90vh] overflow-y-auto m3-scrollbar overscroll-contain"
          onWheel={(e: React.WheelEvent) => e.stopPropagation()}
          onTouchMove={(e: React.TouchEvent) => e.stopPropagation()}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.1, delay: 0 } }}
            transition={{ duration: 0.22, delay: 0.08 }}
            className="p-6 sm:p-8 md:p-12"
          >
            <div className="absolute top-5 right-5 md:top-7 md:right-7 flex flex-col gap-2">
              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Close bandish preview"
                className="w-11 h-11 flex items-center justify-center bg-m3-surface-container dark:bg-m3-surface-high-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-container-dark text-gray-900 dark:text-white rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
              >
                <span
                  className="material-symbols-rounded text-[1.35rem]"
                  aria-hidden="true"
                >
                  close
                </span>
              </button>
              {effectiveRole === "admin" ? (
                <button
                  type="button"
                  onClick={() => onEdit(bandish, activeVersionId)}
                  aria-label="Edit bandish"
                  className="w-11 h-11 flex items-center justify-center bg-m3-surface-container dark:bg-m3-surface-high-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-container-dark text-m3-primary dark:text-m3-primary-dark rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                  title={
                    activeAltVersion
                      ? `Edit "${activeAltVersion.label}"`
                      : "Edit Bandish"
                  }
                >
                  <span
                    className="material-symbols-rounded text-[1.35rem]"
                    aria-hidden="true"
                  >
                    edit
                  </span>
                </button>
              ) : effectiveRole === "contributor" ? (
                <button
                  type="button"
                  onClick={() => onEdit(bandish, activeVersionId)}
                  aria-label="Suggest edits to bandish"
                  className="w-11 h-11 flex items-center justify-center bg-m3-surface-container dark:bg-m3-surface-high-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-container-dark text-m3-tertiary dark:text-m3-tertiary-dark rounded-full border border-m3-tertiary/30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-tertiary"
                  title="Suggest Edits to Bandish"
                >
                  <span
                    className="material-symbols-rounded text-[1.35rem]"
                    aria-hidden="true"
                  >
                    edit_note
                  </span>
                </button>
              ) : null}
            </div>

            <div className="pr-14 mb-6 mt-1">
              <h2
                className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white mb-5 tracking-tight text-balance"
                style={{
                  fontVariationSettings: '"wght" 900, "wdth" 141, "ROND" 50',
                }}
              >
                {bandish.title}
              </h2>
              <div className="flex flex-wrap gap-2.5">
                <Link
                  href={`/raag/${raagSlug}`}
                  className="group inline-flex items-center gap-1.5 bg-m3-secondary/10 hover:bg-m3-secondary/20 dark:bg-m3-secondary-dark/15 dark:hover:bg-m3-secondary-dark/25 text-m3-secondary dark:text-m3-secondary-dark px-4 py-2 rounded-full text-sm font-bold tracking-wide transition-colors"
                >
                  <span>{bandish.raag}</span>
                  <span
                    className="material-symbols-rounded text-[1rem] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  >
                    arrow_outward
                  </span>
                </Link>
                {bandish.raag_ang && (
                  <span className="bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/20 dark:border-m3-primary-dark/25 px-3.5 py-2 rounded-full text-sm font-bold tracking-wide">
                    {bandish.raag_ang}
                  </span>
                )}
                {activeTaal && (
                  <span className="bg-m3-secondary/10 dark:bg-m3-secondary-dark/15 text-m3-secondary dark:text-m3-secondary-dark px-4 py-2 rounded-full text-sm font-bold tracking-wide">
                    {activeTaal}
                  </span>
                )}
                {bandish.lay?.map((l: string, i: number) => (
                  <span
                    key={`modal-lay-${i}`}
                    className="bg-m3-secondary/10 dark:bg-m3-secondary-dark/15 text-m3-secondary dark:text-m3-secondary-dark px-4 py-2 rounded-full text-sm font-bold tracking-wide"
                  >
                    {l}
                  </span>
                ))}
                {bandish.composer &&
                  bandish.composer.toLowerCase() !== "unknown" && (
                    <span className="bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 text-m3-tertiary dark:text-m3-tertiary-dark px-4 py-2 rounded-full text-sm font-bold tracking-wide">
                      {bandish.composer}
                    </span>
                  )}
                {formatGharanaDisplay(activeTradition).map((g, i) => (
                  <span
                    key={`modal-tradition-${i}`}
                    className="bg-m3-surface-high dark:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 px-4 py-2 rounded-full text-sm font-bold tracking-wide"
                  >
                    {g}
                  </span>
                ))}
                {activeBook && activeBook.trim() && activeBook !== "N/A" && (
                  <span className="bg-amber-500/10 dark:bg-amber-400/10 text-amber-800 dark:text-amber-300 px-4 py-2 rounded-full text-sm font-bold tracking-wide flex items-center gap-1.5 border border-amber-500/20 dark:border-amber-400/20">
                    <span
                      className="material-symbols-rounded text-sm"
                      aria-hidden="true"
                    >
                      menu_book
                    </span>
                    <span>{activeBook}</span>
                  </span>
                )}
                {bandish.is_published === false && (
                  <span className="bg-amber-500/10 dark:bg-amber-400/10 text-amber-800 dark:text-amber-300 px-4 py-2 rounded-full text-sm font-bold tracking-wide flex items-center gap-1.5 border border-amber-500/20 dark:border-amber-400/20 uppercase">
                    <span
                      className="material-symbols-rounded text-sm"
                      aria-hidden="true"
                    >
                      lock
                    </span>
                    <span>Admin Only</span>
                  </span>
                )}
                <ProvenanceBadge sourceType={activeSourceType} size="sm" />
              </div>
            </div>

            {/* Version Switcher — ONLY rendered when alternate lyric versions exist */}
            {versions.length > 0 && (
              <div className="mb-6 pb-5 border-b border-m3-surface-high dark:border-m3-surface-high-dark">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-bold uppercase tracking-widest text-gray-600 dark:text-gray-400">
                    Lyric Versions ({versions.length + 1})
                  </span>
                  {(effectiveRole === "admin" || effectiveRole === "contributor") && (
                    <button
                      type="button"
                      onClick={() => onEdit(bandish, "__new__")}
                      className="inline-flex items-center gap-1 text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:underline cursor-pointer"
                    >
                      <span
                        className="material-symbols-rounded text-sm"
                        aria-hidden="true"
                      >
                        add
                      </span>
                      <span>Add Version</span>
                    </button>
                  )}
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
                    className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                      activeVersionId === "primary"
                        ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-900 border-transparent"
                        : "bg-m3-surface dark:bg-m3-surface-dark text-gray-800 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50"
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
                        className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                          selected
                            ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-900 border-transparent"
                            : "bg-m3-surface dark:bg-m3-surface-dark text-gray-800 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50"
                        }`}
                      >
                        {ver.label}
                      </button>
                    );
                  })}
                </div>

                {activeAltVersion && (activeVersionSubtitle || activeAltVersion.notes) && (
                  <p className="mt-3 text-xs text-gray-600 dark:text-gray-400 font-medium">
                    {[activeVersionSubtitle, activeAltVersion.notes]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-8 md:space-y-10">
              {activeDevanagari && (
                <div className="relative bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark p-6 md:p-8 rounded-3xl">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-m3-primary dark:text-m3-primary-dark">
                      Devanagari
                    </h3>
                    <CopyButton
                      textToCopy={activeDevanagari}
                      label="Copy Devanagari lyrics"
                    />
                  </div>
                  <p className="text-xl md:text-2xl text-gray-900 dark:text-white leading-relaxed whitespace-pre-line font-medium">
                    {activeDevanagari}
                  </p>
                </div>
              )}

              {activeEnglish && (
                <div className="relative bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark p-6 md:p-8 rounded-3xl">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-m3-secondary dark:text-m3-secondary-dark">
                      Transliteration
                    </h3>
                    <CopyButton
                      textToCopy={activeEnglish}
                      label="Copy English transliteration"
                    />
                  </div>
                  <p className="text-lg md:text-xl text-gray-800 dark:text-gray-200 leading-relaxed whitespace-pre-line">
                    {activeEnglish}
                  </p>
                </div>
              )}

              {/* Original Book Scan (shown for whichever version has a scan attached) */}
              {activeScanUrl && (
                <div className="pt-2">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-amber-300 mb-3 flex items-center gap-1.5">
                    <span
                      className="material-symbols-rounded text-base"
                      aria-hidden="true"
                    >
                      document_scanner
                    </span>
                    <span>Original Book Scan</span>
                  </h3>
                  <BandishScanViewer
                    scanImageUrl={activeScanUrl}
                    bookTitle={activeBook}
                    sourcePage={activeSourcePage}
                    bandishTitle={bandish.title}
                    lyrics={{
                      devanagari: activeDevanagari,
                      english: activeEnglish,
                    }}
                  />
                </div>
              )}
            </div>

            <div className="mt-8 pt-6 border-t border-m3-surface-high dark:border-m3-surface-high-dark flex flex-wrap items-center justify-between gap-4">
              <span className="text-xs font-semibold text-gray-600 dark:text-gray-400">
                {activeAltVersion?.contributor
                  ? `Version contributed by ${activeAltVersion.contributor}`
                  : bandish.contributor
                  ? `Contributed by ${bandish.contributor}`
                  : "Bandish Wiki Archive"}
              </span>
              <Link
                href={`/bandish/${bandish.id}`}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 font-bold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
              >
                <span>Open Full Page &amp; Renditions</span>
                <span
                  className="material-symbols-rounded text-lg"
                  aria-hidden="true"
                >
                  arrow_forward
                </span>
              </Link>
            </div>
          </motion.div>
        </ReactLenis>
      </motion.div>
    </motion.div>,
    document.body
  );
}
