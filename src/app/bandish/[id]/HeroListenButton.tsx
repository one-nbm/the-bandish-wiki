"use client";

import React from "react";

interface HeroListenButtonProps {
  renditionCount: number;
  firstArtist?: string;
}

export default function HeroListenButton({
  renditionCount,
  firstArtist,
}: HeroListenButtonProps) {
  if (renditionCount <= 0) return null;

  const handlePlayFirst = () => {
    window.dispatchEvent(new CustomEvent("bandish:play-first-rendition"));
  };

  return (
    <button
      type="button"
      onClick={handlePlayFirst}
      className="touch-hit-expand inline-flex items-center gap-2 max-w-full min-w-0 bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 px-4 sm:px-5 min-h-[40px] sm:min-h-[44px] rounded-full text-xs sm:text-sm font-bold tracking-wide transition-transform duration-200 [@media(hover:hover)]:hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
    >
      <span
        className="material-symbols-rounded text-[1.2rem] shrink-0"
        style={{ fontVariationSettings: '"FILL" 1' }}
        aria-hidden="true"
      >
        play_circle
      </span>
      <span className="truncate">
        Listen
        {firstArtist ? ` · ${firstArtist}` : ""}
      </span>
      {renditionCount > 1 && (
        <span className="px-2 py-0.5 rounded-full text-xs bg-black/20 dark:bg-gray-900/15 shrink-0 tabular-nums">
          +{renditionCount - 1}
        </span>
      )}
    </button>
  );
}
