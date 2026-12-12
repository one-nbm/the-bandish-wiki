import React, { memo, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { parseTaalList } from "@/utils/traditionFormatters";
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
        className={`bandish-card group relative bg-white dark:bg-m3-surface-container-dark p-6 rounded-[1.5rem] border border-m3-surface-high/80 dark:border-m3-surface-high-dark flex flex-col cursor-pointer overflow-hidden min-w-0 transition-opacity duration-200 ${
          isSelected ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
      >
        {/* Top Right Action Icons */}
        <div className="absolute top-5 right-5 z-10 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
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
              <div className="flex items-center gap-1 text-gray-600 dark:text-gray-400 px-1.5 h-8 rounded-full transition-all duration-200 cursor-default">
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
            className={`w-11 h-11 flex items-center justify-center rounded-full transition duration-200 hover:scale-105 active:scale-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
              isFavorited
                ? "text-m3-error dark:text-m3-error-dark bg-m3-error/10 dark:bg-m3-error-dark/20"
                : "text-gray-500 dark:text-gray-400 hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark"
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

        <div className="flex justify-between items-start mb-3 pr-28 md:pr-36 min-w-0">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white leading-tight w-full min-w-0 break-words [overflow-wrap:anywhere] line-clamp-3">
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
              className="block min-w-0 break-words [overflow-wrap:anywhere] hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors focus:outline-none"
            >
              {bandish.title}
            </Link>
          </h2>
        </div>
        <div className="flex flex-wrap gap-2 mb-5">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onToggleFilter("raag", bandish.raag); }}
            className="bg-m3-secondary/10 dark:bg-m3-secondary-dark/10 hover:bg-m3-secondary/20 dark:hover:bg-m3-secondary-dark/20 text-m3-secondary dark:text-m3-secondary-dark px-3 py-1.5 rounded-2xl text-sm font-bold tracking-wide transition duration-200 text-left hover:scale-105 active:scale-95"
          >
            {bandish.raag}
            {bandish.raag_ang && (
              <span className="ml-1.5 font-semibold opacity-80">· {bandish.raag_ang}</span>
            )}
          </button>
          {parseTaalList(bandish.taal).map((taalItem, i) => (
            <button
              key={`taal-${i}`}
              type="button"
              onClick={(e) => { e.stopPropagation(); onToggleFilter("taal", taalItem); }}
              className="bg-m3-secondary/10 dark:bg-m3-secondary-dark/10 hover:bg-m3-secondary/20 dark:hover:bg-m3-secondary-dark/20 text-m3-secondary dark:text-m3-secondary-dark px-3 py-1.5 rounded-2xl text-sm font-bold tracking-wide transition duration-200 text-left hover:scale-105 active:scale-95"
            >
              {taalItem}
            </button>
          ))}
          {bandish.lay?.map((l: string, i: number) => (
            <button
              key={`lay-${i}`}
              onClick={(e) => { e.stopPropagation(); onToggleFilter("lay", l); }}
              className="bg-m3-secondary/10 dark:bg-m3-secondary-dark/10 hover:bg-m3-secondary/20 dark:hover:bg-m3-secondary-dark/20 text-m3-secondary dark:text-m3-secondary-dark px-3 py-1.5 rounded-2xl text-sm font-bold tracking-wide transition duration-200 text-left hover:scale-105 active:scale-95"
            >
              {l}
            </button>
          ))}
          <button
            onClick={(e) => { e.stopPropagation(); onToggleFilter("composer", bandish.composer); }}
            className="bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/10 hover:bg-m3-tertiary/20 dark:hover:bg-m3-tertiary-dark/20 text-m3-tertiary dark:text-m3-tertiary-dark px-3 py-1.5 rounded-2xl text-sm font-bold tracking-wide transition duration-200 text-left hover:scale-105 active:scale-95"
          >
            {bandish.composer}
          </button>
        </div>
        <p className="text-gray-700 dark:text-gray-300 leading-relaxed mb-4 whitespace-pre-wrap text-[1.05rem] transition-colors duration-300 line-clamp-4 min-w-0 break-words [overflow-wrap:anywhere]">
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
          className="group/link mt-2 pt-2 inline-flex items-center text-m3-primary dark:text-m3-primary-dark text-sm font-bold opacity-0 group-hover:opacity-100 transition-opacity duration-200"
        >
          <span className="group-hover/link:underline">Read Full Bandish</span>
          <span className="material-symbols-rounded text-[1.2rem] ml-1 transition-transform duration-200 group-hover/link:translate-x-1">arrow_forward</span>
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
