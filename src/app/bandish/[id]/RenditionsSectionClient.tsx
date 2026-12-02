"use client";

import React, { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { UserRole } from "@/app/actions";
import AddRenditionModal from "./AddRenditionModal";
import EditRenditionModal from "./EditRenditionModal";
import { BandishRendition, BandishSummary } from "./RenditionFormModal";
import {
  extractYouTubeId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
} from "@/utils/youtube";

interface RenditionsSectionClientProps {
  bandish: BandishSummary;
  renditions: BandishRendition[];
  titleToIdMap: Record<string, string>;
  role: UserRole;
}

export default function RenditionsSectionClient({
  bandish,
  renditions,
  titleToIdMap,
  role,
}: RenditionsSectionClientProps) {
  const isAdmin = role === "admin";
  const canContribute = role === "admin" || role === "contributor";

  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [isMinimized, setIsMinimized] = useState(false);

  const playRendition = useCallback(
    (index: number) => {
      if (index < 0 || index >= renditions.length) return;
      const target = renditions[index];
      if (!extractYouTubeId(target.url)) {
        window.open(target.url, "_blank", "noopener,noreferrer");
        return;
      }
      setActiveIndex(index);
      setIsMinimized(false);
    },
    [renditions]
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

  const activeRendition =
    activeIndex !== null && activeIndex < renditions.length
      ? renditions[activeIndex]
      : null;
  const activeEmbedUrl = activeRendition
    ? getYouTubeEmbedUrl(activeRendition.url, true)
    : null;

  return (
    <>
      <section
        id="renditions"
        className={`mt-16 pt-12 border-t border-m3-surface-high dark:border-m3-surface-high-dark animate-page-enter animate-page-delay-3 scroll-mt-28 ${
          activeRendition ? "pb-32 sm:pb-28" : ""
        }`}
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {renditions.map((video, index) => {
              const videoId = extractYouTubeId(video.url);
              const thumbUrl = videoId ? getYouTubeThumbnailUrl(videoId) : null;
              const isPlaying = activeIndex === index;
              const cardKey = `${video.url}-${index}`;

              return (
                <article
                  key={cardKey}
                  className={`group relative rounded-[1.75rem] overflow-hidden border transition-all duration-300 ease-[cubic-bezier(0.2,0,0,1)] hover:-translate-y-0.5 flex flex-col sm:flex-row items-stretch ${
                    isPlaying
                      ? "bg-m3-primary/[0.06] dark:bg-m3-primary-dark/[0.10] border-m3-primary dark:border-m3-primary-dark"
                      : "bg-white dark:bg-m3-surface-container-dark border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50"
                  }`}
                >
                  {/* Split 16:9 Thumbnail / Inline Play Button */}
                  <button
                    type="button"
                    onClick={() => playRendition(index)}
                    aria-label={`Play ${video.artist} performance inline`}
                    aria-pressed={isPlaying}
                    className="relative w-full sm:w-44 aspect-video sm:aspect-auto sm:min-h-[7.5rem] shrink-0 overflow-hidden bg-m3-surface-container dark:bg-m3-surface-dark border-b sm:border-b-0 sm:border-r border-m3-surface-high dark:border-m3-surface-high-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark cursor-pointer"
                  >
                    {thumbUrl ? (
                      <Image
                        src={thumbUrl}
                        alt=""
                        aria-hidden="true"
                        fill
                        className="object-cover transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)] group-hover:scale-105"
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
                        className={`inline-flex items-center justify-center w-11 h-11 rounded-full border transition-transform duration-200 group-hover:scale-105 ${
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
                        className="text-left min-w-0 flex-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark cursor-pointer"
                      >
                        <h3 className="font-bold text-gray-900 dark:text-white text-base sm:text-lg leading-snug line-clamp-2 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors">
                          {video.artist}
                        </h3>
                        {isPlaying && (
                          <span className="inline-flex items-center gap-1 mt-1 text-xs font-bold text-m3-primary dark:text-m3-primary-dark">
                            <span className="material-symbols-rounded text-sm" aria-hidden="true">
                              graphic_eq
                            </span>
                            Now playing in dock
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

                    {/* Metadata & Medley Chips (no click dead-zones) */}
                    <div className="flex flex-wrap gap-1.5">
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
                      {video.bandishes && video.bandishes.length > 0 ? (
                        video.bandishes.map((b, idx) => {
                          const relatedId = titleToIdMap[b];
                          if (relatedId && relatedId !== bandish.id) {
                            return (
                              <Link
                                key={`${b}-${idx}`}
                                href={`/bandish/${relatedId}`}
                                className="bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-secondary dark:hover:border-m3-secondary-dark text-m3-secondary dark:text-m3-secondary-dark px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center gap-1 max-w-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-secondary"
                              >
                                <span className="truncate">{b}</span>
                                <span className="material-symbols-rounded text-[0.8rem] shrink-0" aria-hidden="true">
                                  arrow_outward
                                </span>
                              </Link>
                            );
                          }
                          return (
                            <span
                              key={`${b}-${idx}`}
                              className="bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300 px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center max-w-full"
                            >
                              <span className="truncate">{b}</span>
                            </span>
                          );
                        })
                      ) : (
                        video.title && (
                          <span className="bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300 px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center max-w-full">
                            <span className="truncate">{video.title}</span>
                          </span>
                        )
                      )}
                    </div>
                  </div>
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

      {/* Docked Inline Audio/Video Player (z-30: above base z-10, below sticky z-40 header & z-50 modals) */}
      {activeRendition && activeEmbedUrl && (
        <aside
          aria-label={`Inline player: ${activeRendition.artist}`}
          data-lenis-prevent="true"
          className="bandish-audio-embed fixed bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] max-w-xl bg-white dark:bg-m3-surface-container-dark border-2 border-m3-primary/40 dark:border-m3-primary-dark/40 rounded-[1.75rem] overflow-hidden"
        >
          {/* Compact Control Bar */}
          <div className="px-4 py-2.5 flex items-center justify-between gap-2 bg-m3-surface-container/70 dark:bg-m3-surface-dark/80 border-b border-m3-surface-high dark:border-m3-surface-high-dark">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="material-symbols-rounded text-m3-primary dark:text-m3-primary-dark text-xl shrink-0"
                style={{ fontVariationSettings: '"FILL" 1' }}
                aria-hidden="true"
              >
                graphic_eq
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-gray-900 dark:text-white truncate">
                  {activeRendition.artist}
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-400 truncate">
                  {bandish.title}
                  {activeRendition.year ? ` · ${activeRendition.year}` : ""}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {renditions.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous rendition"
                    onClick={() =>
                      playRendition(
                        activeIndex! > 0 ? activeIndex! - 1 : renditions.length - 1
                      )
                    }
                    className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-full text-gray-700 dark:text-gray-200 hover:bg-m3-surface-high dark:hover:bg-m3-surface-high-dark transition-colors"
                  >
                    <span className="material-symbols-rounded text-lg" aria-hidden="true">
                      skip_previous
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label="Next rendition"
                    onClick={() =>
                      playRendition(
                        activeIndex! < renditions.length - 1 ? activeIndex! + 1 : 0
                      )
                    }
                    className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-full text-gray-700 dark:text-gray-200 hover:bg-m3-surface-high dark:hover:bg-m3-surface-high-dark transition-colors"
                  >
                    <span className="material-symbols-rounded text-lg" aria-hidden="true">
                      skip_next
                    </span>
                  </button>
                </>
              )}

              <a
                href={activeRendition.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open current rendition on YouTube"
                title="Open on YouTube"
                className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-full text-gray-700 dark:text-gray-200 hover:bg-m3-surface-high dark:hover:bg-m3-surface-high-dark transition-colors"
              >
                <span className="material-symbols-rounded text-lg" aria-hidden="true">
                  open_in_new
                </span>
              </a>

              <button
                type="button"
                aria-label={isMinimized ? "Expand video player" : "Minimize video player"}
                aria-expanded={!isMinimized}
                onClick={() => setIsMinimized((v) => !v)}
                className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-full text-gray-700 dark:text-gray-200 hover:bg-m3-surface-high dark:hover:bg-m3-surface-high-dark transition-colors"
              >
                <span className="material-symbols-rounded text-lg" aria-hidden="true">
                  {isMinimized ? "expand_less" : "expand_more"}
                </span>
              </button>

              <button
                type="button"
                aria-label="Close inline player"
                onClick={() => setActiveIndex(null)}
                className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-full text-gray-700 dark:text-gray-200 hover:bg-m3-error/15 hover:text-m3-error dark:hover:text-m3-error-dark transition-colors"
              >
                <span className="material-symbols-rounded text-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          </div>

          {/* Privacy-enhanced YouTube iframe (collapsed visually when minimized so audio keeps playing) */}
          <div
            className={`w-full bg-black transition-[height] duration-200 overflow-hidden ${
              isMinimized ? "h-0" : "aspect-video max-h-[240px]"
            }`}
          >
            <iframe
              key={activeEmbedUrl}
              src={activeEmbedUrl}
              title={`${activeRendition.artist} — ${bandish.title}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          </div>
        </aside>
      )}
    </>
  );
}
