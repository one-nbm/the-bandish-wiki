"use client";

import React, { useState, useRef, useMemo } from "react";
import { SegmentedControl } from "@/components/SegmentedControl";
import type { StagingBandishRecord } from "@/app/actions";
import type { DiffChunk } from "@/utils/devanagariTransliterator";
import {
  formatPageCitation,
  formatScanAlt,
  formatOcrModelShort,
  isSwarlipiNoisyPass,
} from "./verifyHelpers";

export type ZoomMode = "fit" | "100" | "150" | "200";

const ZOOM_STEPS: ZoomMode[] = ["fit", "100", "150", "200"];

export const VERIFY_SPRING_PILL =
  "rounded-full transition-[transform,color,background-color,border-color] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-95 focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark focus-visible:outline-offset-2";

interface ScanAuditPaneProps {
  item: StagingBandishRecord;
  diffChunks: DiffChunk[];
  totalDiffCount: number;
  resolvedDiffs: Record<number, "a" | "b">;
  hasUncertainMarker: boolean;
  zoomMode: ZoomMode;
  onZoomChange: (mode: ZoomMode) => void;
  invertScan: boolean;
  onToggleInvert: () => void;
  highContrast: boolean;
  onToggleContrast: () => void;
  onLoadPass: (which: "a" | "b") => void;
  onApplyDiffChunk: (chunkIndex: number, choice: "a" | "b") => void;
  compactSplitHeight?: boolean;
  isDesktopSplit?: boolean;
  className?: string;
}

export default function ScanAuditPane({
  item,
  diffChunks,
  totalDiffCount,
  resolvedDiffs,
  hasUncertainMarker,
  zoomMode,
  onZoomChange,
  invertScan,
  onToggleInvert,
  highContrast,
  onToggleContrast,
  onLoadPass,
  onApplyDiffChunk,
  compactSplitHeight = false,
  isDesktopSplit = false,
  className = "",
}: ScanAuditPaneProps) {
  const isPassBNoisy = useMemo(
    () => isSwarlipiNoisyPass(item.ocr_pass_b, diffChunks),
    [item.ocr_pass_b, diffChunks]
  );

  // Collapsible OCR Cross-Check: auto-collapsed when 100% matched or when Pass B is raw swarlipi noise
  const [showCrossCheck, setShowCrossCheck] = useState<boolean>(
    () => totalDiffCount > 0 && !isPassBNoisy
  );
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);

  // Pointer click-and-drag pan state when zoomed
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  }>({ dragging: false, startX: 0, startY: 0, scrollLeft: 0, scrollTop: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const agreementPct = Math.round((item.diff_summary?.agreement_ratio ?? 1) * 100);
  const pageCitation = formatPageCitation(item.book_page, item.pdf_page);
  const scanAlt = formatScanAlt(item.book, item.book_page, item.pdf_page, item.title);
  const passALabel = formatOcrModelShort(item.ocr_model_a, "Pass A");
  const passBLabel = formatOcrModelShort(item.ocr_model_b, "Pass B");
  const resolvedCount = Object.keys(resolvedDiffs).length;

  const useStackedCards = useMemo(() => {
    if (isPassBNoisy) return true;
    return diffChunks.some(
      (c) =>
        c.type === "diff" &&
        (c.textA.trim().split(/\s+/).filter(Boolean).length > 3 ||
          c.textB.trim().split(/\s+/).filter(Boolean).length > 3)
    );
  }, [isPassBNoisy, diffChunks]);

  const handleCanvasWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const curIdx = ZOOM_STEPS.indexOf(zoomMode);
    if (e.deltaY < 0 && curIdx < ZOOM_STEPS.length - 1) {
      onZoomChange(ZOOM_STEPS[curIdx + 1]);
    } else if (e.deltaY > 0 && curIdx > 0) {
      onZoomChange(ZOOM_STEPS[curIdx - 1]);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only use pointer-capture drag-pan for mouse; let touch & pen use native inertial scrolling + pinch-zoom
    if (e.pointerType !== "mouse" || zoomMode === "fit" || e.button !== 0 || !canvasRef.current) {
      return;
    }
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      scrollLeft: canvasRef.current.scrollLeft,
      scrollTop: canvasRef.current.scrollTop,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleToggleQuickZoom = () => {
    onZoomChange(zoomMode === "fit" ? "150" : "fit");
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.dragging || !canvasRef.current) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    canvasRef.current.scrollLeft = dragStateRef.current.scrollLeft - dx;
    canvasRef.current.scrollTop = dragStateRef.current.scrollTop - dy;
  };

  const endDrag = () => {
    if (dragStateRef.current.dragging) {
      dragStateRef.current.dragging = false;
      setIsDragging(false);
    }
  };

  return (
    <section
      aria-label="Source scan and dual-OCR audit"
      className={`bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] overflow-hidden flex flex-col ${
        compactSplitHeight
          ? "min-h-[320px] max-h-[48dvh] lg:max-h-none lg:min-h-0"
          : "min-h-[60dvh] sm:min-h-[66dvh] lg:min-h-0"
      } ${className}`}
    >
      {/* Scan Header Toolbar */}
      <div className="px-3.5 sm:px-4 py-2 border-b border-m3-surface-high/70 dark:border-m3-surface-high-dark/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span
            aria-hidden="true"
            className="material-symbols-rounded text-base text-m3-primary dark:text-m3-primary-dark shrink-0"
          >
            menu_book
          </span>
          <h2 className="text-xs font-bold text-gray-900 dark:text-white truncate min-w-0">
            {item.book || "Source Book"}
            <span className="font-medium text-gray-500 dark:text-gray-400">
              {" · "}
              {pageCitation}
            </span>
          </h2>
        </div>

        {/* Zoom & Reading Aids (persisted across items; borderless ghost icon group) */}
        <div
          role="group"
          aria-label="Scan zoom and reading aids"
          className="flex items-center gap-1.5 max-w-full overflow-x-auto no-scrollbar shrink-0"
        >
          <SegmentedControl<ZoomMode>
            ariaLabel="Scan zoom level"
            size="xs"
            surface="container"
            className="shrink-0"
            buttonClassName="px-2 sm:px-2.5 py-1 text-xs min-h-8 verify-touch-row"
            value={zoomMode}
            onChange={onZoomChange}
            options={[
              { value: "fit", label: "Fit" },
              { value: "100", label: "100%" },
              { value: "150", label: "150%" },
              { value: "200", label: "200%" },
            ]}
          />
          <div className="flex items-center gap-0.5 shrink-0 pl-0.5">
            <button
              type="button"
              aria-label="Toggle high contrast scan"
              aria-pressed={highContrast}
              onClick={onToggleContrast}
              title="High contrast (persisted)"
              className={`min-h-8 min-w-8 verify-touch-target px-2 shrink-0 inline-flex items-center justify-center gap-1 text-xs font-semibold cursor-pointer ${VERIFY_SPRING_PILL} ${
                highContrast
                  ? "bg-m3-primary/15 dark:bg-m3-primary-dark/20 text-m3-primary dark:text-m3-primary-dark"
                  : "text-gray-600 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white"
              }`}
            >
              <span aria-hidden="true" className="material-symbols-rounded text-[18px] block">
                contrast
              </span>
              <span className="hidden 2xl:inline">Contrast</span>
            </button>
            <button
              type="button"
              aria-label="Invert scan colors for dark mode"
              aria-pressed={invertScan}
              onClick={onToggleInvert}
              title="Invert scan colors (persisted)"
              className={`min-h-8 min-w-8 verify-touch-target px-2 shrink-0 inline-flex items-center justify-center gap-1 text-xs font-semibold cursor-pointer ${VERIFY_SPRING_PILL} ${
                invertScan
                  ? "bg-m3-primary/15 dark:bg-m3-primary-dark/20 text-m3-primary dark:text-m3-primary-dark"
                  : "text-gray-600 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white"
              }`}
            >
              <span aria-hidden="true" className="material-symbols-rounded text-[18px] block">
                invert_colors
              </span>
              <span className="hidden 2xl:inline">Invert</span>
            </button>
            <button
              type="button"
              aria-label={`Rotate scan 90 degrees (currently ${rotation} degrees)`}
              onClick={() => setRotation((r) => (((r + 90) % 360) as 0 | 90 | 180 | 270))}
              title="Rotate scan 90°"
              className={`min-h-8 min-w-8 verify-touch-target shrink-0 inline-flex items-center justify-center cursor-pointer ${VERIFY_SPRING_PILL} ${
                rotation !== 0
                  ? "bg-m3-primary/15 dark:bg-m3-primary-dark/20 text-m3-primary dark:text-m3-primary-dark"
                  : "text-gray-600 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white"
              }`}
            >
              <span aria-hidden="true" className="material-symbols-rounded text-[18px] block">
                rotate_90_degrees_cw
              </span>
            </button>
            {item.scan_image_url && (
              <a
                href={item.scan_image_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open full-resolution book scan in a new tab"
                title="Open original scan"
                className={`min-h-8 min-w-8 verify-touch-target shrink-0 inline-flex items-center justify-center text-gray-600 dark:text-gray-300 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white ${VERIFY_SPRING_PILL}`}
              >
                <span aria-hidden="true" className="material-symbols-rounded text-[18px] block">
                  open_in_new
                </span>
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Scrollable + Drag-Pannable 300 DPI Scan Canvas (native touch scroll/pinch, mouse drag-pan, Lenis-safe) */}
      <div
        ref={canvasRef}
        data-lenis-prevent={isDesktopSplit || compactSplitHeight || zoomMode !== "fit" ? "true" : undefined}
        onWheel={handleCanvasWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        style={{
          touchAction: zoomMode === "fit" ? "pan-y pinch-zoom" : "pan-x pan-y pinch-zoom",
        }}
        className={`flex-1 min-h-[200px] p-2.5 sm:p-4 bg-m3-surface-container/60 dark:bg-m3-surface-dark m3-scrollbar ${
          isDesktopSplit || compactSplitHeight || zoomMode !== "fit"
            ? "overflow-auto overscroll-contain"
            : "overflow-visible"
        } ${
          zoomMode !== "fit"
            ? isDragging
              ? "cursor-grabbing select-none"
              : "cursor-grab"
            : ""
        }`}
      >
        {item.scan_image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.scan_image_url}
            alt={scanAlt}
            draggable={false}
            onDoubleClick={handleToggleQuickZoom}
            title="Double-click or double-tap to toggle 150% zoom"
            style={{
              width:
                zoomMode === "fit"
                  ? "100%"
                  : zoomMode === "100"
                  ? "auto"
                  : `${zoomMode}%`,
              maxWidth: zoomMode === "fit" ? "100%" : "none",
              transform: rotation !== 0 ? `rotate(${rotation}deg)` : undefined,
              filter:
                `${invertScan ? "invert(1) hue-rotate(180deg) " : ""}${
                  highContrast ? "contrast(1.45) brightness(1.05)" : ""
                }`.trim() || undefined,
            }}
            className="rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark block mx-auto bg-white transition-transform duration-200"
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

      {/* Collapsible Dual-OCR Audit Strip (Single clean bar when collapsed; Load buttons tucked inside) */}
      <div
        className={`border-t border-m3-surface-high/70 dark:border-m3-surface-high-dark/70 shrink-0 flex flex-col ${
          showCrossCheck ? "max-h-[42%]" : ""
        }`}
      >
        <div className="px-3.5 sm:px-4 py-1.5 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            aria-expanded={showCrossCheck}
            aria-controls="ocr-crosscheck-panel"
            onClick={() => setShowCrossCheck((v) => !v)}
            className="w-full inline-flex flex-wrap items-center justify-between gap-2 text-left min-h-9 verify-touch-row px-1 -mx-1 rounded-xl cursor-pointer hover:text-m3-primary dark:hover:text-m3-primary-dark focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
          >
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
              <span aria-hidden="true" className="material-symbols-rounded text-base text-gray-500 dark:text-gray-400">
                {showCrossCheck ? "expand_more" : "chevron_right"}
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-gray-800 dark:text-gray-200">
                OCR Cross-Check
              </span>
              <span
                className={`text-xs font-semibold tabular-nums ${
                  agreementPct >= 97 && !hasUncertainMarker
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-m3-tertiary dark:text-m3-tertiary-dark"
                }`}
              >
                {agreementPct}% match
              </span>
              {totalDiffCount > 0 && (
                <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                  · {resolvedCount}/{totalDiffCount} resolved
                </span>
              )}
              {isPassBNoisy && (
                <span className="text-xs text-gray-500 dark:text-gray-400 hidden sm:inline">
                  · Pass B noisy
                </span>
              )}
            </span>
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400 shrink-0">
              {showCrossCheck ? "Hide" : "Compare"}
            </span>
          </button>
        </div>

        {showCrossCheck && (
          <div
            id="ocr-crosscheck-panel"
            data-lenis-prevent={isDesktopSplit ? "true" : undefined}
            lang="hi"
            className="px-3.5 sm:px-4 pb-3.5 space-y-2.5 lg:overflow-y-auto lg:overscroll-contain m3-scrollbar font-[family-name:var(--font-devanagari)]"
          >
            {(item.ocr_pass_a || item.ocr_pass_b) && (
              <div className="flex flex-wrap items-center gap-1.5 font-sans">
                {item.ocr_pass_a && (
                  <button
                    type="button"
                    onClick={() => onLoadPass("a")}
                    title={`Replace Devanagari with ${passALabel}`}
                    className={`min-h-8 verify-touch-row px-2.5 py-1 text-xs font-semibold bg-m3-surface-container dark:bg-m3-surface-dark hover:bg-m3-primary/10 dark:hover:bg-m3-primary-dark/15 text-gray-800 dark:text-gray-200 cursor-pointer ${VERIFY_SPRING_PILL}`}
                  >
                    Load {passALabel}
                  </button>
                )}
                {item.ocr_pass_b && (
                  <button
                    type="button"
                    onClick={() => onLoadPass("b")}
                    title={`Replace Devanagari with ${passBLabel}`}
                    className={`min-h-8 verify-touch-row px-2.5 py-1 text-xs font-semibold bg-m3-surface-container dark:bg-m3-surface-dark hover:bg-m3-primary/10 dark:hover:bg-m3-primary-dark/15 text-gray-800 dark:text-gray-200 cursor-pointer ${VERIFY_SPRING_PILL}`}
                  >
                    Load {passBLabel}
                  </button>
                )}
              </div>
            )}
            {totalDiffCount === 0 ? (
              <p className="text-xs text-emerald-800 dark:text-emerald-300 font-medium font-sans">
                Both OCR engines produced identical Devanagari text — confirm visually against the scan above.
              </p>
            ) : useStackedCards ? (
              <div className="space-y-2.5">
                {isPassBNoisy && (
                  <p className="text-xs text-gray-700 dark:text-gray-300 font-sans">
                    {passBLabel} picked up printed swarlipi notation. Compare Pass A lines cleanly below or collapse this strip for more scan space.
                  </p>
                )}
                {diffChunks.map((chunk, idx) => {
                  if (chunk.type !== "diff") return null;
                  const resolved = resolvedDiffs[idx];
                  const isResolved = Boolean(resolved);
                  return (
                    <div
                      key={idx}
                      className={`p-2.5 rounded-2xl border space-y-1.5 ${
                        isResolved
                          ? "bg-emerald-500/10 border-emerald-500/30"
                          : "bg-m3-surface-container/70 dark:bg-m3-surface-dark border-m3-surface-high dark:border-m3-surface-high-dark"
                      }`}
                    >
                      <button
                        type="button"
                        aria-pressed={resolved === "a"}
                        onClick={() => onApplyDiffChunk(idx, "a")}
                        className={`w-full text-left min-h-9 verify-touch-row px-3 py-2 rounded-2xl text-sm leading-[1.7] transition-colors flex items-start gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark ${
                          resolved === "a"
                            ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950 font-semibold"
                            : "bg-white dark:bg-m3-surface-container-dark text-gray-900 dark:text-white hover:bg-m3-primary/10 dark:hover:bg-m3-primary-dark/15"
                        }`}
                      >
                        <span className="font-sans text-xs font-bold shrink-0 mt-0.5 opacity-80">
                          {resolved === "a" ? "✓ A" : "A"}
                        </span>
                        <span className="break-words min-w-0">
                          {chunk.textA || "(Remove phrase)"}
                        </span>
                      </button>

                      <button
                        type="button"
                        aria-pressed={resolved === "b"}
                        onClick={() => onApplyDiffChunk(idx, "b")}
                        className={`w-full text-left min-h-9 verify-touch-row px-3 py-2 rounded-2xl text-sm leading-[1.7] transition-colors flex items-start gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark ${
                          resolved === "b"
                            ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950 font-semibold"
                            : "bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 text-gray-900 dark:text-gray-100 hover:bg-m3-tertiary/20 dark:hover:bg-m3-tertiary-dark/25"
                        }`}
                      >
                        <span className="font-sans text-xs font-bold shrink-0 mt-0.5 text-m3-tertiary dark:text-m3-tertiary-dark">
                          {resolved === "b" ? "✓ B" : "B"}
                        </span>
                        <span className="break-words min-w-0">
                          {chunk.textB || "(Remove phrase)"}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-3 rounded-2xl bg-m3-surface-container/70 dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-sm leading-[1.85] flex flex-wrap gap-2 items-center">
                {diffChunks.map((chunk, idx) => {
                  if (chunk.type === "equal") {
                    return (
                      <span key={idx} className="text-gray-700 dark:text-gray-300">
                        {chunk.textA}
                      </span>
                    );
                  }
                  const resolved = resolvedDiffs[idx];
                  const isResolved = Boolean(resolved);
                  return (
                    <span
                      key={idx}
                      className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl border text-xs font-semibold ${
                        isResolved
                          ? "bg-emerald-500/10 border-emerald-500/30"
                          : "bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 border-m3-tertiary/35 dark:border-m3-tertiary-dark/35"
                      }`}
                    >
                      {isResolved && (
                        <span
                          aria-hidden="true"
                          className="material-symbols-rounded text-sm text-emerald-700 dark:text-emerald-300 pl-1"
                        >
                          check
                        </span>
                      )}
                      <button
                        type="button"
                        aria-pressed={resolved === "a"}
                        onClick={() => onApplyDiffChunk(idx, "a")}
                        className={`min-h-9 verify-touch-row px-2.5 py-1 rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark ${
                          resolved === "a"
                            ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950"
                            : "text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/10 dark:hover:bg-m3-primary-dark/15"
                        }`}
                      >
                        A: {chunk.textA || "Remove"}
                      </button>
                      <span aria-hidden="true" className="opacity-40 font-sans">
                        /
                      </span>
                      <button
                        type="button"
                        aria-pressed={resolved === "b"}
                        onClick={() => onApplyDiffChunk(idx, "b")}
                        className={`min-h-9 verify-touch-row px-2.5 py-1 rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark ${
                          resolved === "b"
                            ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-950"
                            : "text-m3-tertiary dark:text-m3-tertiary-dark hover:bg-m3-tertiary/15 dark:hover:bg-m3-tertiary-dark/20"
                        }`}
                      >
                        B: {chunk.textB || "Remove"}
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
