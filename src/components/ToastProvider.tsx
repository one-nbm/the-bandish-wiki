"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

export type ToastVariant = "success" | "error" | "info" | "warning";

export interface ToastOptions {
  /** Optional deduplication key — replaces any active toast with the same id. */
  id?: string;
  /** Optional bold headline above the message body. */
  title?: string;
  /** Main message copy. */
  message: string;
  /** Visual & semantic severity. Defaults to "info". */
  type?: ToastVariant;
  /** Optional Material Symbols icon name override. */
  icon?: string;
  /** Optional interactive pill button label (e.g. "Undo", "Review Queue"). */
  actionLabel?: string;
  /** Handler invoked when the action button is clicked (auto-dismisses toast). */
  onAction?: () => void;
  /** Auto-dismiss duration in ms. Pass 0 to require manual dismissal. */
  duration?: number;
}

interface ToastItem extends Required<Pick<ToastOptions, "id" | "message" | "type" | "duration">> {
  title?: string;
  icon?: string;
  actionLabel?: string;
  onAction?: () => void;
  createdAt: number;
}

interface ToastContextValue {
  showToast: (options: ToastOptions) => string;
  dismissToast: (id: string) => void;
  dismissAll: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const MAX_VISIBLE_TOASTS = 3;
const emptySubscribe = () => () => {};

function getDefaultDuration(type: ToastVariant, hasAction: boolean): number {
  if (hasAction) return 7000;
  if (type === "error") return 5500;
  if (type === "warning") return 6000;
  return 4200;
}

function getDefaultIcon(type: ToastVariant): string {
  switch (type) {
    case "success":
      return "check_circle";
    case "error":
      return "error";
    case "warning":
      return "notifications_active";
    case "info":
    default:
      return "info";
  }
}

const VARIANT_STYLES: Record<
  ToastVariant,
  {
    container: string;
    iconBadge: string;
    title: string;
    message: string;
    action: string;
    progress: string;
  }
> = {
  success: {
    container:
      "bg-white dark:bg-m3-surface-container-dark border-emerald-500/35 dark:border-emerald-400/30 text-gray-900 dark:text-white",
    iconBadge:
      "bg-emerald-500/12 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/20 dark:border-emerald-400/20",
    title: "text-gray-950 dark:text-white",
    message: "text-gray-700 dark:text-gray-200",
    action:
      "bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-400 dark:hover:bg-emerald-300 text-white dark:text-m3-surface-dark",
    progress: "bg-emerald-500/50 dark:bg-emerald-400/55",
  },
  error: {
    container:
      "bg-rose-50 dark:bg-[#2A171B] border-m3-error/40 dark:border-m3-error-dark/35 text-rose-950 dark:text-rose-50",
    iconBadge:
      "bg-m3-error/12 dark:bg-m3-error-dark/15 text-m3-error dark:text-m3-error-dark border-m3-error/25 dark:border-m3-error-dark/25",
    title: "text-rose-950 dark:text-rose-50",
    message: "text-rose-900/90 dark:text-rose-100/90",
    action:
      "bg-m3-error hover:bg-m3-error/90 dark:bg-m3-error-dark dark:hover:bg-m3-error-dark/90 text-white dark:text-[#2A171B]",
    progress: "bg-m3-error/55 dark:bg-m3-error-dark/60",
  },
  warning: {
    container:
      "bg-amber-50 dark:bg-[#282114] border-m3-tertiary/40 dark:border-m3-tertiary-dark/40 text-amber-950 dark:text-amber-50",
    iconBadge:
      "bg-m3-tertiary/14 dark:bg-m3-tertiary-dark/18 text-m3-tertiary dark:text-m3-tertiary-dark border-m3-tertiary/25 dark:border-m3-tertiary-dark/25",
    title: "text-amber-950 dark:text-amber-50",
    message: "text-amber-900/90 dark:text-amber-100/90",
    action:
      "bg-m3-tertiary hover:bg-m3-tertiary/90 dark:bg-m3-tertiary-dark dark:hover:bg-m3-tertiary-dark/90 text-white dark:text-[#1D160B]",
    progress: "bg-m3-tertiary/55 dark:bg-m3-tertiary-dark/60",
  },
  info: {
    container:
      "bg-white dark:bg-m3-surface-container-dark border-m3-primary/35 dark:border-m3-primary-dark/35 text-gray-900 dark:text-white",
    iconBadge:
      "bg-m3-primary/12 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border-m3-primary/20 dark:border-m3-primary-dark/25",
    title: "text-gray-950 dark:text-white",
    message: "text-gray-700 dark:text-gray-200",
    action:
      "bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-m3-surface-dark",
    progress: "bg-m3-primary/45 dark:bg-m3-primary-dark/55",
  },
};

interface ToastCardProps {
  toast: ToastItem;
  onDismiss: (id: string) => void;
  reducedMotion: boolean;
}

function ToastCard({ toast, onDismiss, reducedMotion }: ToastCardProps) {
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(1);
  const remainingRef = useRef<number>(toast.duration);
  const lastTickRef = useRef<number>(0);

  // Reset countdown whenever toast is refreshed with the same id
  useEffect(() => {
    remainingRef.current = toast.duration;
    setProgress(1);
  }, [toast.createdAt, toast.duration]);

  useEffect(() => {
    if (toast.duration <= 0) return;
    if (isPaused) return;

    lastTickRef.current = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - lastTickRef.current;
      lastTickRef.current = now;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
      setProgress(remainingRef.current / toast.duration);

      if (remainingRef.current <= 0) {
        onDismiss(toast.id);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, toast.id, toast.duration, toast.createdAt, onDismiss]);

  const styles = VARIANT_STYLES[toast.type];
  const iconName = toast.icon || getDefaultIcon(toast.type);

  return (
    <motion.div
      layout
      role={toast.type === "error" ? "alert" : "status"}
      aria-live={toast.type === "error" ? "assertive" : "polite"}
      initial={
        reducedMotion
          ? { opacity: 0 }
          : { opacity: 0, y: 24, scale: 0.92 }
      }
      animate={
        reducedMotion
          ? { opacity: 1 }
          : { opacity: 1, y: 0, scale: 1 }
      }
      exit={
        reducedMotion
          ? { opacity: 0 }
          : { opacity: 0, y: 12, scale: 0.94, transition: { type: "spring", stiffness: 520, damping: 36 } }
      }
      transition={
        reducedMotion
          ? { duration: 0.14 }
          : {
              type: "spring",
              stiffness: 460,
              damping: 32,
              mass: 0.8,
              layout: { type: "spring", stiffness: 500, damping: 36 },
            }
      }
      drag={reducedMotion ? false : "x"}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0.04, right: 0.45 }}
      onDragEnd={(_e, info) => {
        if (info.offset.x > 72 || info.velocity.x > 420) {
          onDismiss(toast.id);
        }
      }}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className={`pointer-events-auto relative w-full sm:w-auto sm:min-w-[300px] sm:max-w-[420px] overflow-hidden rounded-[1.75rem] border ${styles.container} select-none`}
    >
      <div className="flex items-start gap-3 px-4 py-3.5">
        {/* Tonal Icon Badge */}
        <span
          aria-hidden="true"
          className={`w-8 h-8 rounded-full border shrink-0 flex items-center justify-center mt-0.5 ${styles.iconBadge}`}
        >
          <span className="material-symbols-rounded text-[1.15rem] leading-none">
            {iconName}
          </span>
        </span>

        {/* Copy + Action */}
        <div className="flex-1 min-w-0 pt-0.5">
          {toast.title && (
            <p className={`text-xs font-extrabold tracking-tight leading-snug ${styles.title}`}>
              {toast.title}
            </p>
          )}
          <p
            className={`text-[13px] leading-snug break-words ${
              toast.title ? "mt-0.5 font-medium" : "font-bold"
            } ${styles.message}`}
          >
            {toast.message}
          </p>

          {toast.actionLabel && toast.onAction && (
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const fn = toast.onAction;
                  onDismiss(toast.id);
                  fn?.();
                }}
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-extrabold tracking-tight transition-transform duration-150 active:scale-95 cursor-pointer ${styles.action}`}
              >
                <span>{toast.actionLabel}</span>
                <span className="material-symbols-rounded text-sm leading-none" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Dismiss Button */}
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label="Dismiss notification"
          className="shrink-0 w-7 h-7 -mr-1 -mt-0.5 rounded-full flex items-center justify-center opacity-60 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
        >
          <span className="material-symbols-rounded text-[1.05rem] leading-none" aria-hidden="true">
            close
          </span>
        </button>
      </div>

      {/* Subtle Auto-Dismiss Hairline Progress Bar (inset inside rounded-[1.75rem] curve) */}
      {toast.duration > 0 && (
        <div className="mx-5 mb-2 h-[2.5px] rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
          <div
            className={`h-full origin-left rounded-full ${styles.progress}`}
            style={{
              transform: `scaleX(${Math.max(0, Math.min(1, progress))})`,
            }}
          />
        </div>
      )}
    </motion.div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counterRef = useRef(0);
  const reducedMotion = Boolean(useReducedMotion());
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const dismissAll = useCallback(() => {
    setToasts([]);
  }, []);

  const showToast = useCallback((options: ToastOptions): string => {
    const type: ToastVariant = options.type ?? "info";
    const hasAction = Boolean(options.actionLabel && options.onAction);
    const duration =
      typeof options.duration === "number"
        ? options.duration
        : getDefaultDuration(type, hasAction);
    const id = options.id || `toast-${Date.now()}-${++counterRef.current}`;

    const item: ToastItem = {
      id,
      title: options.title,
      message: options.message,
      type,
      icon: options.icon,
      actionLabel: options.actionLabel,
      onAction: options.onAction,
      duration,
      createdAt: Date.now(),
    };

    setToasts((prev) => {
      const withoutDup = prev.filter((t) => t.id !== id);
      const next = [...withoutDup, item];
      if (next.length > MAX_VISIBLE_TOASTS) {
        return next.slice(next.length - MAX_VISIBLE_TOASTS);
      }
      return next;
    });

    return id;
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({ showToast, dismissToast, dismissAll }),
    [showToast, dismissToast, dismissAll]
  );

  // Surface any cross-reload flash toast (e.g. after Sign Out)
  useEffect(() => {
    if (!isMounted || typeof window === "undefined") return;
    try {
      const raw = sessionStorage.getItem("wiki_flash_toast");
      if (!raw) return;
      sessionStorage.removeItem("wiki_flash_toast");
      const parsed = JSON.parse(raw) as ToastOptions;
      if (parsed && typeof parsed.message === "string" && parsed.message.trim()) {
        showToast(parsed);
      }
    } catch {
      // ignore storage/parse errors
    }
  }, [isMounted, showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {isMounted &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            aria-label="Notifications"
            className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-5 sm:inset-x-auto sm:bottom-6 sm:right-6 z-[80] pointer-events-none flex flex-col items-stretch sm:items-end gap-2.5"
          >
            <AnimatePresence initial={false} mode="popLayout">
              {toasts.map((toast) => (
                <ToastCard
                  key={toast.id}
                  toast={toast}
                  onDismiss={dismissToast}
                  reducedMotion={reducedMotion}
                />
              ))}
            </AnimatePresence>
          </div>,
          document.body
        )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a <ToastProvider>");
  }
  return ctx;
}
