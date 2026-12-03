"use client";

import { useState, useEffect, useCallback } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  useReducedMotion,
  type PanInfo,
} from "framer-motion";
import {
  getRenditionsToIndex,
  addRenditionToIndex,
  deleteRenditionFromIndex,
  restoreRenditionToIndex,
} from "@/app/actions";
import { ReactLenis } from "lenis/react";
import { LENIS_OPTIONS } from "@/components/SmoothScrolling";
import { useToast } from "@/components/ToastProvider";

interface QueuedRendition {
  id: string;
  title: string;
  url: string;
  created_at?: string;
}

interface SwipeableQueueRowProps {
  item: QueuedRendition;
  isSwipeEnabled: boolean;
  isDeleting: boolean;
  reducedMotion: boolean;
  onRemove: (item: QueuedRendition) => void;
}

const SWIPE_DELETE_OFFSET = 92;
const SWIPE_DELETE_VELOCITY = 460;

function SwipeableQueueRow({
  item,
  isSwipeEnabled,
  isDeleting,
  reducedMotion,
  onRemove,
}: SwipeableQueueRowProps) {
  const x = useMotionValue(0);
  const leftBackdropOpacity = useTransform(x, [12, SWIPE_DELETE_OFFSET], [0, 1]);
  const rightBackdropOpacity = useTransform(x, [-SWIPE_DELETE_OFFSET, -12], [1, 0]);
  const [swiping, setSwiping] = useState(false);

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    setSwiping(false);
    const passedDistance = Math.abs(info.offset.x) >= SWIPE_DELETE_OFFSET;
    const passedVelocity = Math.abs(info.velocity.x) >= SWIPE_DELETE_VELOCITY;
    if (passedDistance || passedVelocity) {
      onRemove(item);
    }
  };

  return (
    <motion.div
      layout
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
      animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
      exit={
        reducedMotion
          ? { opacity: 0 }
          : {
              opacity: 0,
              scale: 0.94,
              height: 0,
              marginTop: 0,
              marginBottom: 0,
              transition: { type: "spring", stiffness: 480, damping: 36 },
            }
      }
      transition={{
        type: "spring",
        stiffness: 460,
        damping: 34,
        layout: { type: "spring", stiffness: 500, damping: 36 },
      }}
      className="relative rounded-2xl overflow-hidden"
    >
      {/* Mobile Dual-Sided Swipe-to-Delete Backdrop (Flat M3 Error Tint, Zero Shadows) */}
      {isSwipeEnabled && (
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-2xl bg-m3-error/15 dark:bg-m3-error-dark/20 border border-m3-error/35 dark:border-m3-error-dark/35 flex items-center justify-between px-5 pointer-events-none"
        >
          <motion.div
            style={{ opacity: leftBackdropOpacity }}
            className="flex items-center gap-1.5 text-m3-error dark:text-m3-error-dark font-bold text-xs"
          >
            <span className="material-symbols-rounded text-lg">delete</span>
            <span>Remove</span>
          </motion.div>
          <motion.div
            style={{ opacity: rightBackdropOpacity }}
            className="flex items-center gap-1.5 text-m3-error dark:text-m3-error-dark font-bold text-xs"
          >
            <span>Remove</span>
            <span className="material-symbols-rounded text-lg">delete</span>
          </motion.div>
        </div>
      )}

      {/* Draggable Foreground Row */}
      <motion.div
        style={isSwipeEnabled ? { x } : undefined}
        drag={isSwipeEnabled ? "x" : false}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.55}
        dragSnapToOrigin
        onDragStart={() => setSwiping(true)}
        onDragEnd={handleDragEnd}
        className={`relative flex items-center justify-between gap-3 p-3.5 bg-m3-surface dark:bg-m3-surface-dark rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/40 dark:hover:border-m3-primary-dark/40 group transition-colors ${
          isSwipeEnabled ? "touch-pan-y cursor-grab active:cursor-grabbing" : ""
        }`}
      >
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-gray-900 dark:text-white truncate">
            {item.title}
          </p>
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (swiping) e.preventDefault();
            }}
            className="text-xs text-m3-primary dark:text-m3-primary-dark hover:opacity-80 transition-opacity truncate block mt-0.5"
          >
            {item.url}
          </a>
        </div>

        <button
          type="button"
          onClick={() => onRemove(item)}
          disabled={isDeleting}
          title="Remove from staging queue"
          aria-label={`Remove ${item.title} from staging queue`}
          className="w-9 h-9 flex items-center justify-center shrink-0 rounded-full border border-transparent text-gray-400 hover:text-m3-error hover:bg-m3-error/10 hover:border-m3-error/25 dark:hover:text-m3-error-dark dark:hover:bg-m3-error-dark/15 dark:hover:border-m3-error-dark/30 active:scale-90 transition-all cursor-pointer disabled:opacity-40"
        >
          <span className="material-symbols-rounded text-[1.2rem]" aria-hidden="true">
            delete
          </span>
        </button>
      </motion.div>
    </motion.div>
  );
}

export default function RenditionsToIndexList() {
  const { showToast } = useToast();
  const reducedMotion = Boolean(useReducedMotion());

  const [renditions, setRenditions] = useState<QueuedRendition[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSwipeEnabled, setIsSwipeEnabled] = useState(false);

  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [deletingIds, setDeletingIds] = useState<Set<string>>(() => new Set());
  const [urlWarning, setUrlWarning] = useState<string | null>(null);

  const fetchRenditions = useCallback(async () => {
    const res = await getRenditionsToIndex();
    if (res.success && res.data) {
      setRenditions(res.data as QueuedRendition[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchRenditions();
  }, [fetchRenditions]);

  // Enable horizontal swipe-to-delete on mobile viewports or touch-primary devices
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 767px), (pointer: coarse)");
    const sync = () => setIsSwipeEnabled(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const handleUrlChange = (value: string) => {
    setUrl(value);
    if (value.trim() && !value.includes("youtube.com") && !value.includes("youtu.be")) {
      setUrlWarning("Please verify this is a valid YouTube link (e.g. youtube.com or youtu.be)");
    } else {
      setUrlWarning(null);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanUrl = url.trim();
    if (!cleanTitle || !cleanUrl) return;

    setIsAdding(true);
    const res = await addRenditionToIndex(cleanTitle, cleanUrl);
    setIsAdding(false);

    if (res.success) {
      setTitle("");
      setUrl("");
      setUrlWarning(null);
      if (res.data) {
        setRenditions((prev) => [res.data as QueuedRendition, ...prev]);
      } else {
        void fetchRenditions();
      }
      showToast({
        type: "success",
        icon: "queue_music",
        message: `Queued "${cleanTitle}".`,
      });
    } else {
      showToast({
        type: "error",
        message: res.error || "Failed to queue recording.",
      });
    }
  };

  const handleRemove = useCallback(
    async (item: QueuedRendition) => {
      // Optimistically remove immediately for crisp UX
      let removedIndex = 0;
      setRenditions((prev) => {
        const idx = prev.findIndex((r) => r.id === item.id);
        removedIndex = idx >= 0 ? idx : 0;
        return prev.filter((r) => r.id !== item.id);
      });
      setDeletingIds((prev) => new Set(prev).add(item.id));

      const res = await deleteRenditionFromIndex(item.id);
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });

      if (!res.success) {
        // Roll back optimistic removal on server error
        setRenditions((prev) => {
          if (prev.some((r) => r.id === item.id)) return prev;
          const copy = [...prev];
          copy.splice(Math.min(removedIndex, copy.length), 0, item);
          return copy;
        });
        showToast({
          type: "error",
          message: res.error || "Failed to remove recording.",
        });
        return;
      }

      showToast({
        id: `undo-rendition-${item.id}`,
        type: "info",
        icon: "delete",
        message: `Removed "${item.title}" from staging queue.`,
        actionLabel: "Undo",
        duration: 7000,
        onAction: async () => {
          const restoreRes = await restoreRenditionToIndex({
            title: item.title,
            url: item.url,
            created_at: item.created_at,
          });
          if (restoreRes.success && restoreRes.data) {
            const restored = restoreRes.data as QueuedRendition;
            setRenditions((prev) => {
              const copy = [...prev];
              copy.splice(Math.min(removedIndex, copy.length), 0, restored);
              return copy;
            });
            showToast({
              type: "success",
              icon: "undo",
              message: `Restored "${item.title}".`,
              duration: 3200,
            });
          } else {
            showToast({
              type: "error",
              message: restoreRes.error || "Could not restore recording.",
            });
            void fetchRenditions();
          }
        },
      });
    },
    [fetchRenditions, showToast]
  );

  return (
    <div className="bg-white dark:bg-m3-surface-container-dark p-6 sm:p-8 rounded-[2.5rem] border border-m3-surface-high dark:border-m3-surface-high-dark flex flex-col min-h-[460px]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2.5">
            <span className="material-symbols-rounded text-m3-primary dark:text-m3-primary-dark text-2xl">
              queue_music
            </span>
            <span>Reference Recording Staging Queue</span>
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Performances queued by editors for cataloging, transcription, and linking to wiki bandishes.
          </p>
          {isSwipeEnabled && renditions.length > 0 && (
            <p className="text-[11px] font-semibold text-m3-primary dark:text-m3-primary-dark mt-1 flex items-center gap-1 md:hidden">
              <span className="material-symbols-rounded text-sm" aria-hidden="true">
                swipe
              </span>
              <span>Swipe left or right on a performance to remove</span>
            </p>
          )}
        </div>

        <span className="text-xs font-bold px-3.5 py-1.5 rounded-full bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300 self-start sm:self-auto shrink-0">
          {renditions.length} Queued
        </span>
      </div>

      {/* List */}
      <ReactLenis
        options={LENIS_OPTIONS}
        data-lenis-prevent="true"
        className="flex-1 overflow-y-auto overflow-x-hidden m3-scrollbar pr-2 mb-4 space-y-2 max-h-[300px] overscroll-contain"
        onWheel={(e: React.WheelEvent) => e.stopPropagation()}
        onTouchMove={(e: React.TouchEvent) => e.stopPropagation()}
      >
        {loading ? (
          <div className="flex items-center justify-center py-12 text-sm text-gray-400">
            <span className="material-symbols-rounded animate-spin mr-2">sync</span>
            Loading queue...
          </div>
        ) : renditions.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface/50 dark:bg-m3-surface-dark/50">
            <span className="material-symbols-rounded text-3xl text-gray-400 mb-2">
              music_note
            </span>
            <p className="text-sm font-bold text-gray-700 dark:text-gray-300">
              No recordings in the queue.
            </p>
            <p className="text-xs text-gray-500 mt-0.5">
              Use the form below to submit a reference performance.
            </p>
          </div>
        ) : (
          <AnimatePresence initial={false} mode="popLayout">
            {renditions.map((item) => (
              <SwipeableQueueRow
                key={item.id}
                item={item}
                isSwipeEnabled={isSwipeEnabled}
                isDeleting={deletingIds.has(item.id)}
                reducedMotion={reducedMotion}
                onRemove={handleRemove}
              />
            ))}
          </AnimatePresence>
        )}
      </ReactLenis>

      {/* Add Form — Fully Circular Pill Controls */}
      <form
        onSubmit={handleAdd}
        className="pt-3 border-t border-m3-surface-high dark:border-m3-surface-high-dark"
      >
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Recording Title (e.g. Amir Khan - Yaman Drut)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="flex-1 bg-m3-surface dark:bg-m3-surface-dark text-gray-900 dark:text-white px-4 py-2.5 text-xs sm:text-sm rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark focus:border-m3-primary dark:focus:border-m3-primary-dark outline-none transition-all placeholder:text-gray-500 dark:placeholder:text-gray-400"
            />
            <input
              type="url"
              placeholder="YouTube URL (https://www.youtube.com/...)"
              value={url}
              onChange={(e) => handleUrlChange(e.target.value)}
              className="flex-1 bg-m3-surface dark:bg-m3-surface-dark text-gray-900 dark:text-white px-4 py-2.5 text-xs sm:text-sm rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark focus:border-m3-primary dark:focus:border-m3-primary-dark outline-none transition-all placeholder:text-gray-500 dark:placeholder:text-gray-400"
            />
          </div>
          <button
            type="submit"
            disabled={isAdding || !title.trim() || !url.trim()}
            className="px-6 py-2.5 bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 rounded-full font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-transform duration-200 hover:opacity-95 active:scale-95 disabled:opacity-50 shrink-0 cursor-pointer"
          >
            <span
              className={`material-symbols-rounded text-base ${isAdding ? "animate-spin" : ""}`}
              aria-hidden="true"
            >
              {isAdding ? "sync" : "add"}
            </span>
            <span>{isAdding ? "Queuing..." : "Queue Recording"}</span>
          </button>
        </div>

        {urlWarning && (
          <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400 mt-2 flex items-center gap-1 px-2">
            <span className="material-symbols-rounded text-sm">info</span>
            {urlWarning}
          </p>
        )}
      </form>
    </div>
  );
}
