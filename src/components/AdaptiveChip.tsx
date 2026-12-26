"use client";

import React from "react";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark";

export type ChipTone = "primary" | "secondary" | "tertiary" | "neutral";

const CHIP_TONE_CLASSES: Record<ChipTone, { idle: string; active: string }> = {
  primary: {
    idle: "bg-m3-primary/10 dark:bg-m3-primary-dark/12 [@media(hover:hover)]:hover:bg-m3-primary/20 dark:[@media(hover:hover)]:hover:bg-m3-primary-dark/22 text-m3-primary dark:text-m3-primary-dark border-transparent",
    active: "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 border-transparent",
  },
  secondary: {
    idle: "bg-m3-secondary/10 dark:bg-m3-secondary-dark/12 [@media(hover:hover)]:hover:bg-m3-secondary/20 dark:[@media(hover:hover)]:hover:bg-m3-secondary-dark/22 text-m3-secondary dark:text-m3-secondary-dark border-transparent",
    active: "bg-m3-secondary dark:bg-m3-secondary-dark text-white dark:text-gray-950 border-transparent",
  },
  tertiary: {
    idle: "bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/12 [@media(hover:hover)]:hover:bg-m3-tertiary/20 dark:[@media(hover:hover)]:hover:bg-m3-tertiary-dark/22 text-m3-tertiary dark:text-m3-tertiary-dark border-transparent",
    active: "bg-m3-tertiary dark:bg-m3-tertiary-dark text-white dark:text-gray-950 border-transparent",
  },
  neutral: {
    idle: "bg-white dark:bg-m3-surface-container-dark text-gray-700 dark:text-gray-200 border-m3-surface-high dark:border-m3-surface-high-dark [@media(hover:hover)]:hover:border-m3-primary/60 dark:[@media(hover:hover)]:hover:border-m3-primary-dark/60",
    active: "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-950 border-transparent",
  },
};

export interface AdaptiveFilterChipProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  children: React.ReactNode;
  active?: boolean;
  tone?: ChipTone;
  icon?: string;
  iconFilled?: boolean;
  count?: number;
  /** Semantic role for toggle switches vs pressed pills */
  toggleRole?: "switch" | "button";
  /** Border radius style: full pill (toolbars/filters) or 2xl (card tags) */
  shape?: "pill" | "tag";
}

/**
 * Standard adaptive interactive chip/pill.
 * Automatically upgrades to >= 44px height on coarse touch pointers via `.dir-touch-pill`,
 * keeps compact density on fine mouse pointers, and scopes hover transforms to `(hover: hover)`.
 */
export function AdaptiveFilterChip({
  children,
  active = false,
  tone = "neutral",
  icon,
  iconFilled = false,
  count,
  toggleRole = "button",
  shape = "pill",
  className = "",
  disabled,
  ...rest
}: AdaptiveFilterChipProps) {
  const toneClasses = CHIP_TONE_CLASSES[tone];
  const stateClasses = disabled
    ? "bg-transparent text-gray-400 dark:text-gray-500 border-m3-surface-high/70 dark:border-m3-surface-high-dark/70 cursor-not-allowed opacity-70"
    : active
      ? toneClasses.active
      : toneClasses.idle;

  const shapeClasses =
    shape === "tag"
      ? "rounded-2xl px-3 py-1.5 text-xs sm:text-sm tracking-wide"
      : "rounded-full h-8 px-3 text-xs leading-none";

  const ariaState =
    toggleRole === "switch"
      ? { role: "switch" as const, "aria-checked": active }
      : { "aria-pressed": active };

  return (
    <button
      type="button"
      disabled={disabled}
      {...ariaState}
      className={`dir-touch-pill inline-flex items-center justify-center gap-1.5 border font-bold transition-[transform,background-color,border-color,color] duration-150 select-none ${
        disabled
          ? ""
          : "cursor-pointer [@media(hover:hover)]:hover:scale-[1.03] active:scale-95"
      } motion-reduce:transition-none motion-reduce:transform-none ${shapeClasses} ${stateClasses} ${FOCUS_RING} ${className}`}
      {...rest}
    >
      {icon && (
        <span
          aria-hidden="true"
          className="material-symbols-rounded text-[15px] leading-none shrink-0"
          style={iconFilled ? { fontVariationSettings: '"FILL" 1' } : undefined}
        >
          {icon}
        </span>
      )}
      <span className="truncate">{children}</span>
      {typeof count === "number" && (
        <span
          className={`tabular-nums text-[11px] font-semibold shrink-0 ${
            active ? "opacity-85" : "opacity-55"
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

interface RemovableFilterChipProps {
  prefix?: string;
  label: string;
  onRemove: () => void;
  removeAriaLabel: string;
}

/**
 * Removable active filter chip with a touch-safe tap area on coarse pointers.
 */
export function RemovableFilterChip({
  prefix,
  label,
  onRemove,
  removeAriaLabel,
}: RemovableFilterChipProps) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={removeAriaLabel}
      className={`dir-touch-pill group inline-flex items-center gap-1.5 h-8 bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 pl-3 pr-2.5 rounded-full text-xs font-bold leading-none transition-transform duration-200 [@media(hover:hover)]:hover:scale-[1.03] active:scale-95 motion-reduce:transition-none motion-reduce:transform-none cursor-pointer max-w-full ${FOCUS_RING}`}
    >
      {prefix && <span className="capitalize opacity-80 font-medium shrink-0">{prefix}:</span>}
      <span className="truncate">{label}</span>
      <span
        aria-hidden="true"
        className="inline-flex items-center justify-center rounded-full p-0.5 [@media(hover:hover)]:group-hover:bg-white/20 dark:[@media(hover:hover)]:group-hover:bg-black/15 transition-colors shrink-0"
      >
        <span className="material-symbols-rounded text-[15px] leading-none">close</span>
      </span>
    </button>
  );
}
