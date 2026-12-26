"use client";

import React, { useEffect, useCallback, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { UserRole } from "@/app/actions";
import { useGlobalPlayer } from "@/components/GlobalPlayerProvider";
import AddRenditionModal from "./AddRenditionModal";
import EditRenditionModal from "./EditRenditionModal";
import { BandishRendition, BandishSummary } from "./RenditionFormModal";
import {
  extractYouTubeId,
  getYouTubeThumbnailUrl,
} from "@/utils/youtube";

interface RenditionsSectionClientProps {
  bandish: BandishSummary;
  renditions: BandishRendition[];
  titleToIdMap: Record<string, string>;
  role: UserRole;
}

const MAX_INLINE_BANDISHES = 2;

function partitionRenditionBandishes(
  rawBandishes: string[] | undefined,
  currentBandishId: string,
  currentBandishTitle: string,
  titleToIdMap: Record<string, string>
): {
  inlineBandishes: string[];
  overflowBandishes: string[];
  featuredIsCurrent: boolean;
} {
  if (!rawBandishes || rawBandishes.length === 0) {
    return {
      inlineBandishes: [],
      overflowBandishes: [],
      featuredIsCurrent: false,
    };
  }

  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of rawBandishes) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const normalized = trimmed.toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    cleaned.push(trimmed);
  }

  if (cleaned.length <= MAX_INLINE_BANDISHES) {
    return {
      inlineBandishes: cleaned,
      overflowBandishes: [],
      featuredIsCurrent: false,
    };
  }

  const normalizedCurrentTitle = currentBandishTitle.trim().toLowerCase();
  const currentIdx = cleaned.findIndex(
    (b) =>
      titleToIdMap[b] === currentBandishId ||
      b.toLowerCase() === normalizedCurrentTitle
  );

  const featuredIdx = currentIdx >= 0 ? currentIdx : 0;
  return {
    inlineBandishes: [cleaned[featuredIdx]],
    overflowBandishes: cleaned.filter((_, idx) => idx !== featuredIdx),
    featuredIsCurrent: currentIdx >= 0,
  };
}

export default function RenditionsSectionClient({
  bandish,
  renditions,
  titleToIdMap,
  role,
}: RenditionsSectionClientProps) {
  const isAdmin = role === "admin";
  const canContribute = role === "admin" || role === "contributor";
  const { activeBandish, activeIndex, playQueue } =
    useGlobalPlayer();
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});

  const toggleExpandedCard = useCallback((cardKey: string) => {
    setExpandedCards((prev) => ({
      ...prev,
      [cardKey]: !prev[cardKey],
    }));
  }, []);

  const playRendition = useCallback(
    (index: number) => {
      playQueue(
        { id: bandish.id, title: bandish.title },
        renditions,
        index
      );
    },
    [playQueue, bandish.id, bandish.title, renditions]
  );

  // Listen for Hero "Listen" trigger so users can start listening without leaving the lyrics
  useEffect(() => {
    const handlePlayFirst = () => {
      if (renditions.length === 0) return;
      const firstEmbeddable = renditions.findIndex((r) => Boolean(extractYouTubeId(r.url)));
      playRendition(firstEmbeddable >= 0 ? firstEmbeddable : 0);
    };
    window.addEventListener("bandish:play-first-rendition", handlePlayFirst);
    return () =>
      window.removeEventListener("bandish:play-first-rendition", handlePlayFirst);
  }, [renditions, playRendition]);

  const isThisBandishPlaying = activeBandish?.id === bandish.id;

  const renderBandishChip = (title: string, key: string) => {
    const relatedId = titleToIdMap[title];
    if (relatedId && relatedId !== bandish.id) {
      return (
        <Link
          key={key}
          href={`/bandish/${relatedId}`}
          className="dir-touch-pill bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-secondary dark:hover:border-m3-secondary-dark text-m3-secondary dark:text-m3-secondary-dark px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center gap-1 max-w-full min-w-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-secondary"
        >
          <span className="truncate">{title}</span>
          <span className="material-symbols-rounded text-[0.8rem] shrink-0" aria-hidden="true">
            arrow_outward
          </span>
        </Link>
      );
    }
    return (
      <span
        key={key}
        className="bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300 px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center max-w-full min-w-0"
      >
        <span className="truncate">{title}</span>
      </span>
    );
  };

  return (
    <section
      id="renditions"
      className="mt-16 pt-12 border-t border-m3-surface-high dark:border-m3-surface-high-dark animate-page-enter animate-page-delay-3 scroll-mt-28"
    >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
            <span
              className="material-symbols-rounded text-m3-primary dark:text-m3-primary-dark text-[1.8rem]"
              aria-hidden="true"
            >
              play_circle
            </span>
            <span>Notable Renditions</span>
            {renditions.length > 0 && (
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300">
                {renditions.length}
              </span>
            )}
          </h2>
          {canContribute && (
            <AddRenditionModal bandish={bandish} userRole={role} />
          )}
        </div>

        {renditions.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            {renditions.map((video, index) => {
              const videoId = extractYouTubeId(video.url);
              const thumbUrl = videoId ? getYouTubeThumbnailUrl(videoId) : null;
              const isPlaying = isThisBandishPlaying && activeIndex === index;
              const cardKey = `${video.url}-${index}`;
              const medleyPanelId = `rendition-medley-${index}`;
              const { inlineBandishes, overflowBandishes, featuredIsCurrent } =
                partitionRenditionBandishes(
                  video.bandishes,
                  bandish.id,
                  bandish.title,
                  titleToIdMap
                );
              const isMedleyExpanded = Boolean(expandedCards[cardKey]);
              const hasFallbackTitle =
                inlineBandishes.length === 0 && Boolean(video.title?.trim());
              const hasMetaChips =
                Boolean(video.year) ||
                Boolean(video.isVideo) ||
                inlineBandishes.length > 0 ||
                overflowBandishes.length > 0 ||
                hasFallbackTitle;

              return (
                <article
                  key={cardKey}
                  className={`group relative rounded-[1.75rem] overflow-hidden border transition-all duration-300 ease-[cubic-bezier(0.2,0,0,1)] [@media(hover:hover)]:hover:-translate-y-0.5 flex flex-col ${
                    isPlaying
                      ? "bg-m3-primary/[0.06] dark:bg-m3-primary-dark/[0.10] border-m3-primary dark:border-m3-primary-dark"
                      : "bg-white dark:bg-m3-surface-container-dark border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50"
                  }`}
                >
                  {/* Main Bounded Media + Summary Row (Keeps 16:9 thumbnail cleanly framed even for large recitals) */}
                  <div className="flex flex-col sm:flex-row sm:items-stretch">
                    {/* Split 16:9 Thumbnail / Inline Play Button */}
                    <button
                      type="button"
                      onClick={() => playRendition(index)}
                      aria-label={`Play ${video.artist} performance inline`}
                      aria-pressed={isPlaying}
                      className="relative w-full sm:w-44 aspect-video sm:aspect-auto sm:min-h-[8.75rem] shrink-0 overflow-hidden bg-m3-surface-container dark:bg-m3-surface-dark border-b sm:border-b-0 sm:border-r border-m3-surface-high dark:border-m3-surface-high-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark cursor-pointer"
                    >
                      {thumbUrl ? (
                        <Image
                          src={thumbUrl}
                          alt=""
                          aria-hidden="true"
                          fill
                          className="object-cover transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)] [@media(hover:hover)]:group-hover:scale-105"
                          sizes="(max-width: 640px) 100vw, 176px"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-m3-surface-high/40 dark:bg-m3-surface-high-dark/50">
                          <span
                            className="material-symbols-rounded text-3xl text-m3-primary dark:text-m3-primary-dark"
                            aria-hidden="true"
                          >
                            music_note
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gray-950/25 group-hover:bg-gray-950/35 transition-colors flex items-center justify-center">
                        <span
                          className={`inline-flex items-center justify-center w-11 h-11 rounded-full border transition-transform duration-200 [@media(hover:hover)]:group-hover:scale-105 ${
                            isPlaying
                              ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 border-white/40"
                              : "bg-gray-950/75 text-white border-white/30"
                          }`}
                        >
                          <span
                            className="material-symbols-rounded text-[1.5rem]"
                            style={{ fontVariationSettings: '"FILL" 1' }}
                            aria-hidden="true"
                          >
                            {isPlaying ? "equalizer" : "play_arrow"}
                          </span>
                        </span>
                      </div>
                    </button>

                    {/* Solid High-Contrast Content Panel */}
                    <div className="flex-1 min-w-0 p-4 sm:p-5 flex flex-col justify-between gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => playRendition(index)}
                          className="text-left min-w-0 flex-1 min-h-[44px] flex flex-col justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark cursor-pointer"
                        >
                          <h3 className="font-bold text-gray-900 dark:text-white text-base sm:text-lg leading-snug line-clamp-2 break-words group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors">
                            {video.artist}
                          </h3>
                          {isPlaying && (
                            <span className="inline-flex items-center gap-1 mt-1 text-xs font-bold text-m3-primary dark:text-m3-primary-dark">
                              <span className="material-symbols-rounded text-sm" aria-hidden="true">
                                graphic_eq
                              </span>
                              Now playing
                            </span>
                          )}
                        </button>

                        {/* Always-accessible Action Rail (44×44 touch targets) */}
                        <div className="flex items-center gap-0.5 shrink-0 -mt-1.5 -mr-1.5">
                          {isAdmin && (
                            <EditRenditionModal
                              bandish={bandish}
                              rendition={video}
                              index={index}
                            />
                          )}
                          <a
                            href={video.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${video.artist} rendition on YouTube in a new tab`}
                            title="Open on YouTube"
                            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full text-gray-600 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark hover:bg-m3-primary/10 dark:hover:bg-m3-primary-dark/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                          >
                            <span
                              className="material-symbols-rounded text-[1.15rem]"
                              aria-hidden="true"
                            >
                              open_in_new
                            </span>
                          </a>
                        </div>
                      </div>

                      {/* Metadata & Compact Medley Summary Chips */}
                      {hasMetaChips && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {video.year && (
                            <span className="bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-200 px-2.5 py-0.5 rounded-full text-xs font-bold">
                              {video.year}
                            </span>
                          )}
                          {video.isVideo && (
                            <span className="bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center gap-1">
                              <span className="material-symbols-rounded text-[0.95rem]" aria-hidden="true">
                                videocam
                              </span>
                              Video
                            </span>
                          )}
                          {inlineBandishes.length > 0
                            ? inlineBandishes.map((b, idx) =>
                                renderBandishChip(b, `inline-${b}-${idx}`)
                              )
                            : hasFallbackTitle &&
                              video.title && (
                                <span className="bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300 px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center max-w-full min-w-0">
                                  <span className="truncate">{video.title.trim()}</span>
                                </span>
                              )}
                          {overflowBandishes.length > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleExpandedCard(cardKey)}
                              aria-expanded={isMedleyExpanded}
                              aria-controls={medleyPanelId}
                              aria-label={
                                isMedleyExpanded
                                  ? `Hide ${overflowBandishes.length} extra bandishes in ${video.artist}'s recording`
                                  : `Show ${overflowBandishes.length} more bandishes in ${video.artist}'s recording`
                              }
                              className="dir-touch-pill inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-m3-primary/10 dark:bg-m3-primary-dark/15 border border-m3-primary/25 dark:border-m3-primary-dark/30 text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/18 dark:hover:bg-m3-primary-dark/25 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                            >
                              <span>
                                {isMedleyExpanded
                                  ? "Show less"
                                  : `+${overflowBandishes.length} more`}
                              </span>
                              <span
                                className="material-symbols-rounded text-[0.95rem] leading-none"
                                aria-hidden="true"
                              >
                                {isMedleyExpanded ? "expand_less" : "expand_more"}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Full-Width Expandable Medley Tray (Never distorts thumbnail or sibling cards) */}
                  {overflowBandishes.length > 0 && isMedleyExpanded && (
                    <div
                      id={medleyPanelId}
                      className="border-t border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface-container/45 dark:bg-m3-surface-dark/45 px-4 sm:px-5 py-3.5 space-y-2.5"
                    >
                      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400">
                        {featuredIsCurrent
                          ? `Also in this recording (${overflowBandishes.length})`
                          : `More in this recording (${overflowBandishes.length})`}
                      </p>
                      <div
                        className={`flex flex-wrap gap-1.5 ${
                          overflowBandishes.length > 20
                            ? "max-h-80 overflow-y-auto pr-1"
                            : ""
                        }`}
                      >
                        {overflowBandishes.map((b, idx) =>
                          renderBandishChip(b, `overflow-${b}-${idx}`)
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="p-6 rounded-[1.75rem] border border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface-container/60 dark:bg-m3-surface-container-dark flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-gray-700 dark:text-gray-300">
              No notable renditions have been linked to this composition yet.
            </p>
            {canContribute ? (
              <AddRenditionModal
                bandish={bandish}
                userRole={role}
                triggerVariant="pill"
              />
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-full text-sm font-bold bg-white dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-m3-primary dark:text-m3-primary-dark hover:border-m3-primary dark:hover:border-m3-primary-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
              >
                <span className="material-symbols-rounded text-base" aria-hidden="true">
                  login
                </span>
                <span>Sign in to contribute</span>
              </Link>
            )}
          </div>
        )}
      </section>
  );
}
