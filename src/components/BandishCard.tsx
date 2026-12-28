import React, { memo, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { parseTaalList } from "@/utils/traditionFormatters";
import { getSummaryComposer } from "@/utils/composerVisibility";
import { useRouter } from "next/navigation";

export const BandishCard = memo(({
  bandish,
  index,
  isSelected = false,
  isFavorited,
  language,
  isSearching,
  disableEntranceAnimation,
  linkDirectly = false,
  onSelect,
  onToggleFavorite,
  onToggleFilter,
}: {
  bandish: any;
  index: number;
  isSelected?: boolean;
  isFavorited: boolean;
  language: string;
  isSearching?: boolean;
  disableEntranceAnimation?: boolean;
  linkDirectly?: boolean;
  onSelect?: (bandish: any, rect: DOMRect) => void;
  onToggleFavorite: (e: React.MouseEvent, id: string) => void;
  onToggleFilter: (key: string, value: string) => void;
}) => {
  const router = useRouter();
  const cardRef = useRef<HTMLDivElement>(null);
  const renditionCount = bandish.youtube_renditions?.length ?? 0;
  const bandishUrl = `/bandish/${bandish.id}`;

  const handleClick = useCallback((e?: React.MouseEvent) => {
    if (linkDirectly) {
      if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0)) {
        return;
      }
      router.push(bandishUrl);
      return;
    }
    if (cardRef.current && onSelect) {
      const rect = cardRef.current.getBoundingClientRect();
      onSelect(bandish, rect);
    }
  }, [bandish, bandishUrl, linkDirectly, onSelect, router]);

  const cardInner = (
      <div
        ref={cardRef}
        onClick={handleClick}
        data-bandish-id={bandish.id}
        aria-hidden={isSelected || undefined}
        className={`bandish-card group relative bg-white dark:bg-m3-surface-container-dark p-4 sm:p-6 rounded-[1.75rem] border border-transparent [@media(hover:hover)]:hover:border-m3-primary/35 dark:[@media(hover:hover)]:hover:border-m3-primary-dark/40 flex flex-col cursor-pointer overflow-hidden min-w-0 transition-opacity duration-200 ${
          isSelected ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
      >
        {/* Adaptive Flex Header: Title + Action Icons never collide at any viewport */}
        <div className="flex items-start justify-between gap-2.5 mb-3 min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white leading-tight flex-1 min-w-0 break-words [overflow-wrap:anywhere] line-clamp-3">
            <Link
              href={bandishUrl}
              onClick={(e) => {
                if (!linkDirectly) {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
                    e.preventDefault();
                    handleClick();
                  }
                }
              }}
              className="block min-w-0 break-words [overflow-wrap:anywhere] [@media(hover:hover)]:hover:text-m3-primary dark:[@media(hover:hover)]:hover:text-m3-primary-dark transition-colors focus:outline-none"
            >
              {bandish.title}
            </Link>
          </h2>

          {/* Top Right Action Icons */}
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0 -mt-1.5 -mr-1.5 z-10" onClick={(e) => e.stopPropagation()}>
            {/* Admin Only Badge with Tooltip */}
            {bandish.is_published === false && (
              <div className="group/admin relative flex items-center">
                <div
                  className="flex items-center text-gray-400 dark:text-gray-500 px-1.5 h-8 rounded-full transition-all duration-200 cursor-default"
                  aria-label="Admin Only (Unpublished Draft)"
                >
                  <span className="material-symbols-rounded text-[1.1rem]">lock</span>
                </div>
                {/* Tooltip */}
                <div className="pointer-events-none absolute top-full right-0 mt-2 opacity-0 group-hover/admin:opacity-100 transition-opacity duration-200 z-20">
                  <div className="bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 text-xs font-bold px-3 py-1.5 rounded-lg whitespace-nowrap border border-gray-800 dark:border-gray-200">
                    Admin Only Draft
                  </div>
                </div>
              </div>
            )}

            {/* Renditions Badge */}
            {renditionCount > 0 && (
              <div className="group/rendition relative flex items-center">
                <div className="flex items-center gap-1 text-gray-600 dark:text-gray-400 px-1.5 h-8 rounded-full transition-all duration-200 cursor-default tabular-nums">
                  <span className="material-symbols-rounded text-[1.1rem]" style={{ fontVariationSettings: '"FILL" 1' }}>play_circle</span>
                  <span className="text-xs font-semibold leading-none">{renditionCount}</span>
                </div>
                {/* Tooltip */}
                <div className="pointer-events-none absolute top-full right-0 mt-2 opacity-0 group-hover/rendition:opacity-100 transition-opacity duration-200 z-20">
                  <div className="bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 text-xs font-bold px-3 py-1.5 rounded-lg whitespace-nowrap border border-gray-800 dark:border-gray-200">
                    This bandish has {renditionCount} rendition{renditionCount !== 1 ? "s" : ""}
                  </div>
                </div>
              </div>
            )}

            {/* Favorite Button */}
            <button
              type="button"
              onClick={(e) => onToggleFavorite(e, bandish.id)}
              aria-pressed={isFavorited}
              className={`w-11 h-11 flex items-center justify-center rounded-full transition duration-200 [@media(hover:hover)]:hover:scale-105 active:scale-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                isFavorited
                  ? "text-m3-error dark:text-m3-error-dark bg-m3-error/10 dark:bg-m3-error-dark/20"
                  : "text-gray-500 dark:text-gray-400 [@media(hover:hover)]:hover:bg-m3-surface-container dark:[@media(hover:hover)]:hover:bg-m3-surface-high-dark"
              }`}
              aria-label={isFavorited ? "Remove from favorites" : "Add to favorites"}
            >
              <span
                className="material-symbols-rounded text-[1.35rem] transition"
                style={{ fontVariationSettings: isFavorited ? '"FILL" 1' : '"FILL" 0' }}
              >
                favorite
              </span>
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 sm:gap-2 mb-3.5 sm:mb-5">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onToggleFilter("raag", bandish.raag); }}
            className="touch-hit-expand inline-flex items-center bg-m3-secondary/10 dark:bg-m3-secondary-dark/12 [@media(hover:hover)]:hover:bg-m3-secondary/20 dark:[@media(hover:hover)]:hover:bg-m3-secondary-dark/22 text-m3-secondary dark:text-m3-secondary-dark px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs sm:text-[13px] font-bold tracking-wide transition duration-200 text-left [@media(hover:hover)]:hover:scale-105 active:scale-95 cursor-pointer"
          >
            <span>{bandish.raag}</span>
            {bandish.raag_ang && (
              <span className="ml-1 font-semibold opacity-80">· {bandish.raag_ang}</span>
            )}
          </button>
          {parseTaalList(bandish.taal).map((taalItem, i) => (
            <button
              key={`taal-${i}`}
              type="button"
              onClick={(e) => { e.stopPropagation(); onToggleFilter("taal", taalItem); }}
              className="touch-hit-expand inline-flex items-center bg-m3-secondary/10 dark:bg-m3-secondary-dark/12 [@media(hover:hover)]:hover:bg-m3-secondary/20 dark:[@media(hover:hover)]:hover:bg-m3-secondary-dark/22 text-m3-secondary dark:text-m3-secondary-dark px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs sm:text-[13px] font-bold tracking-wide transition duration-200 text-left [@media(hover:hover)]:hover:scale-105 active:scale-95 cursor-pointer"
            >
              {taalItem}
            </button>
          ))}
          {bandish.lay?.map((l: string, i: number) => (
            <button
              key={`lay-${i}`}
              type="button"
              onClick={(e) => { e.stopPropagation(); onToggleFilter("lay", l); }}
              className="touch-hit-expand inline-flex items-center bg-m3-secondary/10 dark:bg-m3-secondary-dark/12 [@media(hover:hover)]:hover:bg-m3-secondary/20 dark:[@media(hover:hover)]:hover:bg-m3-secondary-dark/22 text-m3-secondary dark:text-m3-secondary-dark px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs sm:text-[13px] font-bold tracking-wide transition duration-200 text-left [@media(hover:hover)]:hover:scale-105 active:scale-95 cursor-pointer"
            >
              {l}
            </button>
          ))}
          {(() => {
            const visibleComposer = getSummaryComposer(bandish.composer);
            if (!visibleComposer) return null;
            return (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onToggleFilter("composer", visibleComposer); }}
                className="touch-hit-expand inline-flex items-center bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/12 [@media(hover:hover)]:hover:bg-m3-tertiary/20 dark:[@media(hover:hover)]:hover:bg-m3-tertiary-dark/22 text-m3-tertiary dark:text-m3-tertiary-dark px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs sm:text-[13px] font-bold tracking-wide transition duration-200 text-left [@media(hover:hover)]:hover:scale-105 active:scale-95 cursor-pointer max-w-full"
              >
                <span className="truncate">{visibleComposer}</span>
              </button>
            );
          })()}
        </div>
        <p className="text-gray-700 dark:text-gray-300 leading-relaxed mb-3 sm:mb-4 whitespace-pre-wrap text-[0.95rem] sm:text-[1.02rem] transition-colors duration-300 line-clamp-4 min-w-0 break-words [overflow-wrap:anywhere]">
          {language === "english" ? bandish.lyrics.english : (bandish.lyrics.devanagari || "Devanagari lyrics not available")}
        </p>
        <Link
          href={bandishUrl}
          onClick={(e) => {
            if (!linkDirectly) {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
                e.preventDefault();
                handleClick();
              }
            }
          }}
          className="dir-cta-reveal touch-hit-expand group/link mt-0.5 py-1.5 inline-flex items-center text-m3-primary dark:text-m3-primary-dark text-sm font-bold transition-opacity duration-200 w-fit"
        >
          <span className="[@media(hover:hover)]:group-hover/link:underline">Read Full Bandish</span>
          <span className="material-symbols-rounded text-[1.15rem] ml-1 transition-transform duration-200 [@media(hover:hover)]:group-hover/link:translate-x-1 motion-reduce:transition-none motion-reduce:transform-none">arrow_forward</span>
        </Link>
      </div>
  );

  if (disableEntranceAnimation) {
    return <div className="break-inside-avoid mb-4">{cardInner}</div>;
  }

  return (
    <motion.div
      initial={false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.1 } }}
      transition={{ duration: 0.15, ease: "easeOut" }}
      className="break-inside-avoid mb-4 animate-card"
      style={{ animationDelay: `${Math.min(index * 40, 400)}ms` }}
    >
      {cardInner}
    </motion.div>
  );
}, (prevProps, nextProps) => {
  return (
    prevProps.bandish.id === nextProps.bandish.id &&
    prevProps.bandish.is_published === nextProps.bandish.is_published &&
    prevProps.bandish.source_type === nextProps.bandish.source_type &&
    prevProps.bandish.scan_image_url === nextProps.bandish.scan_image_url &&
    prevProps.isSelected === nextProps.isSelected &&
    prevProps.isFavorited === nextProps.isFavorited &&
    prevProps.language === nextProps.language &&
    prevProps.isSearching === nextProps.isSearching &&
    prevProps.disableEntranceAnimation === nextProps.disableEntranceAnimation &&
    prevProps.linkDirectly === nextProps.linkDirectly
  );
});
