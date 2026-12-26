"use client";

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useMemo,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePreferences } from "@/components/PreferencesProvider";
import { extractYouTubeId, getYouTubeEmbedUrl } from "@/utils/youtube";

export interface GlobalPlayerRendition {
  artist: string;
  url: string;
  title?: string;
  year?: string;
  isVideo?: boolean;
}

export interface GlobalPlayerBandish {
  id: string;
  title: string;
  raag?: string;
}

interface GlobalPlayerState {
  bandish: GlobalPlayerBandish;
  renditions: GlobalPlayerRendition[];
  activeIndex: number;
}

interface GlobalPlayerContextValue {
  activeBandish: GlobalPlayerBandish | null;
  activeRendition: GlobalPlayerRendition | null;
  activeIndex: number | null;
  isExpanded: boolean;
  setIsExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  playQueue: (
    bandish: GlobalPlayerBandish,
    renditions: GlobalPlayerRendition[],
    index: number
  ) => void;
  closePlayer: () => void;
}

const GlobalPlayerContext = createContext<GlobalPlayerContextValue | null>(null);

export function useGlobalPlayer() {
  const ctx = useContext(GlobalPlayerContext);
  if (!ctx) {
    throw new Error("useGlobalPlayer must be used within a GlobalPlayerProvider");
  }
  return ctx;
}

export function GlobalPlayerProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { enableGlur } = usePreferences();
  const pathname = usePathname();

  const [playerState, setPlayerState] = useState<GlobalPlayerState | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  const playQueue = useCallback(
    (
      bandish: GlobalPlayerBandish,
      renditions: GlobalPlayerRendition[],
      index: number
    ) => {
      if (index < 0 || index >= renditions.length) return;
      const target = renditions[index];
      if (!extractYouTubeId(target.url)) {
        window.open(target.url, "_blank", "noopener,noreferrer");
        return;
      }
      setPlayerState({
        bandish,
        renditions,
        activeIndex: index,
      });
    },
    []
  );

  const closePlayer = useCallback(() => {
    setIsExpanded(false);
    setPlayerState(null);
  }, []);

  // Step through only embeddable YouTube entries in the current queue
  const stepQueue = useCallback((direction: 1 | -1) => {
    setPlayerState((prev) => {
      if (!prev || prev.renditions.length <= 1) return prev;
      const total = prev.renditions.length;
      for (let offset = 1; offset <= total; offset++) {
        const candidate = (prev.activeIndex + direction * offset + total) % total;
        if (extractYouTubeId(prev.renditions[candidate]?.url)) {
          return { ...prev, activeIndex: candidate };
        }
      }
      return prev;
    });
  }, []);

  // Collapse expanded video on Escape when no modal is open (without stopping playback)
  useEffect(() => {
    if (!isExpanded) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[aria-modal="true"]')) {
        setIsExpanded(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isExpanded]);

  const activeRendition = useMemo(() => {
    if (!playerState) return null;
    return playerState.renditions[playerState.activeIndex] || null;
  }, [playerState]);

  const activeEmbedUrl = useMemo(() => {
    if (!activeRendition) return null;
    return getYouTubeEmbedUrl(activeRendition.url, true);
  }, [activeRendition]);

  const embeddableCount = useMemo(() => {
    if (!playerState) return 0;
    return playerState.renditions.filter((r) => Boolean(extractYouTubeId(r.url))).length;
  }, [playerState]);

  const isOnActiveBandishPage = Boolean(
    playerState && pathname === `/bandish/${playerState.bandish.id}`
  );

  const isPlayerActive = Boolean(playerState && activeRendition && activeEmbedUrl);

  // Expose active player dock height as a CSS custom property so fixed/sticky overlays (e.g. A–Z scrubber) clear the dock
  useEffect(() => {
    const root = document.documentElement;
    if (isPlayerActive) {
      root.style.setProperty("--global-player-height", "4.75rem");
    } else {
      root.style.setProperty("--global-player-height", "0px");
    }
    return () => {
      root.style.setProperty("--global-player-height", "0px");
    };
  }, [isPlayerActive]);

  const contextValue = useMemo<GlobalPlayerContextValue>(
    () => ({
      activeBandish: playerState?.bandish ?? null,
      activeRendition,
      activeIndex: playerState?.activeIndex ?? null,
      isExpanded,
      setIsExpanded,
      playQueue,
      closePlayer,
    }),
    [playerState, activeRendition, isExpanded, playQueue, closePlayer]
  );

  return (
    <GlobalPlayerContext.Provider value={contextValue}>
      {children}

      {/* Bottom Document Clearance Spacer when Persistent Glur Dock is Active (keeps mid-page section spacing untouched while preventing footer/card occlusion) */}
      {playerState && activeRendition && activeEmbedUrl && (
        <div aria-hidden="true" className="h-24 sm:h-28 shrink-0" />
      )}

      {/* Persistent Full-Width Bottom Glur "Now Playing" Dock (Lives outside ModalBackdropStage so it persists across route navigations with intact backdrop-filter; z-40 per AGENTS.md) */}
      {playerState && activeRendition && activeEmbedUrl && (
        <aside
          aria-label={`Now playing: ${activeRendition.artist}`}
          data-lenis-prevent="true"
          className="bandish-audio-embed fixed inset-x-0 bottom-0 z-40 pointer-events-none"
        >
          {/* Airy Translucent Progressive Bottom-Up Glur (No transform on container) */}
          {enableGlur ? (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-0 bottom-0 z-0 transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isExpanded
                  ? "h-[calc(100%+2.75rem)] sm:h-[calc(100%+3.5rem)]"
                  : "h-[calc(100%+3.25rem)] sm:h-[calc(100%+4.25rem)]"
              }`}
            >
              <div
                className="absolute inset-0 bg-m3-surface/52 dark:bg-m3-surface-dark/58"
                style={{
                  maskImage:
                    "linear-gradient(to top, black 18%, rgba(0,0,0,0.5) 56%, transparent 100%)",
                  WebkitMaskImage:
                    "linear-gradient(to top, black 18%, rgba(0,0,0,0.5) 56%, transparent 100%)",
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  backdropFilter: "blur(2px)",
                  WebkitBackdropFilter: "blur(2px)",
                  maskImage: "linear-gradient(to top, black 64%, transparent 100%)",
                  WebkitMaskImage:
                    "linear-gradient(to top, black 64%, transparent 100%)",
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  backdropFilter: "blur(7px)",
                  WebkitBackdropFilter: "blur(7px)",
                  maskImage: "linear-gradient(to top, black 42%, transparent 82%)",
                  WebkitMaskImage:
                    "linear-gradient(to top, black 42%, transparent 82%)",
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  backdropFilter: "blur(13px)",
                  WebkitBackdropFilter: "blur(13px)",
                  maskImage: "linear-gradient(to top, black 20%, transparent 62%)",
                  WebkitMaskImage:
                    "linear-gradient(to top, black 20%, transparent 62%)",
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  backdropFilter: "blur(19px)",
                  WebkitBackdropFilter: "blur(19px)",
                  maskImage: "linear-gradient(to top, black 0%, transparent 40%)",
                  WebkitMaskImage:
                    "linear-gradient(to top, black 0%, transparent 40%)",
                }}
              />
            </div>
          ) : (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 bg-m3-surface/92 dark:bg-m3-surface-dark/92 border-t border-m3-surface-high dark:border-m3-surface-high-dark"
            />
          )}

          <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-12 pt-5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:pb-5">
            {/* Expandable 16:9 Video Stage (Always mounted while playing so navigation & collapse never interrupt audio) */}
            <div
              id="bandish-glur-video-drawer"
              aria-hidden={!isExpanded}
              className={`mx-auto max-w-2xl overflow-hidden transition-[max-height,opacity,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isExpanded
                  ? "max-h-[min(460px,68dvh)] opacity-100 mb-3.5 pointer-events-auto"
                  : "max-h-0 opacity-0 mb-0 pointer-events-none"
              }`}
            >
              {/* Mobile-only secondary utilities revealed when expanded */}
              <div className="flex sm:hidden items-center justify-between gap-2 mb-2 px-1">
                <div className="flex items-center gap-1 min-w-0">
                  {embeddableCount > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous rendition"
                        tabIndex={isExpanded ? 0 : -1}
                        onClick={() => stepQueue(-1)}
                        className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full bg-m3-surface-container/75 dark:bg-m3-surface-container-dark/75 text-gray-800 dark:text-gray-200 cursor-pointer shrink-0"
                      >
                        <span
                          className="material-symbols-rounded text-lg"
                          aria-hidden="true"
                        >
                          skip_previous
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label="Next rendition"
                        tabIndex={isExpanded ? 0 : -1}
                        onClick={() => stepQueue(1)}
                        className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full bg-m3-surface-container/75 dark:bg-m3-surface-container-dark/75 text-gray-800 dark:text-gray-200 cursor-pointer shrink-0"
                      >
                        <span
                          className="material-symbols-rounded text-lg"
                          aria-hidden="true"
                        >
                          skip_next
                        </span>
                      </button>
                    </>
                  )}
                  {!isOnActiveBandishPage && (
                    <Link
                      href={`/bandish/${playerState.bandish.id}`}
                      tabIndex={isExpanded ? 0 : -1}
                      onClick={() => setIsExpanded(false)}
                      className="inline-flex items-center min-h-[44px] px-3 rounded-full bg-m3-surface-container/75 dark:bg-m3-surface-container-dark/75 text-xs font-bold text-m3-primary dark:text-m3-primary-dark truncate"
                    >
                      {playerState.bandish.title}
                    </Link>
                  )}
                </div>
                <a
                  href={activeRendition.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={isExpanded ? 0 : -1}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-full bg-m3-surface-container/75 dark:bg-m3-surface-container-dark/75 text-xs font-bold text-gray-800 dark:text-gray-200 shrink-0"
                >
                  <span>YouTube</span>
                  <span
                    className="material-symbols-rounded text-base"
                    aria-hidden="true"
                  >
                    open_in_new
                  </span>
                </a>
              </div>

              <div className="w-full aspect-video max-h-[min(380px,52dvh)] rounded-2xl sm:rounded-3xl overflow-hidden bg-black border border-m3-surface-high/70 dark:border-m3-surface-high-dark/80">
                <iframe
                  key={activeEmbedUrl}
                  src={activeEmbedUrl}
                  title={`${activeRendition.artist} — ${playerState.bandish.title}`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  tabIndex={isExpanded ? 0 : -1}
                  className="w-full h-full border-0"
                />
              </div>
            </div>

            {/* Clean Borderless "Now playing: ___" Bar */}
            <div className="pointer-events-auto flex items-center justify-between gap-2 sm:gap-4 min-h-[44px]">
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setIsExpanded((v) => !v)}
                  aria-expanded={isExpanded}
                  aria-controls="bandish-glur-video-drawer"
                  className="group/now flex items-center gap-2 sm:gap-2.5 min-w-0 text-left py-1.5 rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                >
                  <span
                    className="material-symbols-rounded text-m3-primary dark:text-m3-primary-dark text-xl shrink-0"
                    style={{ fontVariationSettings: '"FILL" 1' }}
                    aria-hidden="true"
                  >
                    graphic_eq
                  </span>
                  <span className="min-w-0 truncate text-sm sm:text-[0.95rem] leading-snug">
                    <span className="font-medium text-gray-700 dark:text-gray-300">
                      Now playing:{" "}
                    </span>
                    <span className="font-bold text-gray-900 dark:text-white group-hover/now:text-m3-primary dark:group-hover/now:text-m3-primary-dark transition-colors">
                      {activeRendition.artist}
                    </span>
                    {activeRendition.year && isOnActiveBandishPage && (
                      <span className="hidden sm:inline font-medium text-gray-700 dark:text-gray-300">
                        {" "}
                        · {activeRendition.year}
                      </span>
                    )}
                  </span>
                </button>

                {/* When browsing other pages, show a subtle clickable link back to the playing bandish */}
                {!isOnActiveBandishPage && (
                  <Link
                    href={`/bandish/${playerState.bandish.id}`}
                    className="hidden sm:inline-flex items-center gap-1 min-h-[36px] text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors truncate max-w-[220px] md:max-w-[300px] rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                  >
                    <span aria-hidden="true" className="text-gray-500 dark:text-gray-400">
                      ·
                    </span>
                    <span className="truncate underline decoration-m3-primary/40 dark:decoration-m3-primary-dark/40 underline-offset-4">
                      {playerState.bandish.title}
                    </span>
                  </Link>
                )}
              </div>

              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                {embeddableCount > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous rendition"
                      onClick={() => stepQueue(-1)}
                      className="hidden sm:inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-full text-gray-800 dark:text-gray-200 hover:bg-m3-surface-high/60 dark:hover:bg-m3-surface-high-dark/65 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                    >
                      <span
                        className="material-symbols-rounded text-lg"
                        aria-hidden="true"
                      >
                        skip_previous
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label="Next rendition"
                      onClick={() => stepQueue(1)}
                      className="hidden sm:inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-full text-gray-800 dark:text-gray-200 hover:bg-m3-surface-high/60 dark:hover:bg-m3-surface-high-dark/65 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                    >
                      <span
                        className="material-symbols-rounded text-lg"
                        aria-hidden="true"
                      >
                        skip_next
                      </span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  aria-label={isExpanded ? "Hide video" : "Show video"}
                  aria-expanded={isExpanded}
                  aria-controls="bandish-glur-video-drawer"
                  onClick={() => setIsExpanded((v) => !v)}
                  className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-[40px] px-3.5 sm:px-4 rounded-full bg-m3-primary/14 hover:bg-m3-primary dark:bg-m3-primary-dark/18 dark:hover:bg-m3-primary-dark text-m3-primary hover:text-white dark:text-m3-primary-dark dark:hover:text-gray-900 text-xs sm:text-sm font-bold transition-all duration-200 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                >
                  <span className="hidden sm:inline">
                    {isExpanded ? "Hide video" : "Show video"}
                  </span>
                  <span className="sm:hidden">
                    {isExpanded ? "Hide" : "Video"}
                  </span>
                  <span
                    className="material-symbols-rounded text-lg"
                    aria-hidden="true"
                  >
                    {isExpanded ? "expand_more" : "expand_less"}
                  </span>
                </button>

                <a
                  href={activeRendition.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open current rendition on YouTube"
                  title="Open on YouTube"
                  className="hidden sm:inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-full text-gray-800 dark:text-gray-200 hover:bg-m3-surface-high/60 dark:hover:bg-m3-surface-high-dark/65 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                >
                  <span
                    className="material-symbols-rounded text-lg"
                    aria-hidden="true"
                  >
                    open_in_new
                  </span>
                </a>

                <button
                  type="button"
                  aria-label="Stop and close player"
                  onClick={closePlayer}
                  className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] rounded-full text-gray-800 dark:text-gray-200 hover:bg-m3-error/15 hover:text-m3-error dark:hover:text-m3-error-dark transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                >
                  <span
                    className="material-symbols-rounded text-lg"
                    aria-hidden="true"
                  >
                    close
                  </span>
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}
    </GlobalPlayerContext.Provider>
  );
}
