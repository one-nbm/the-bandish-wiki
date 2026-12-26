"use client";

import React, { useId, useRef } from "react";
import { LayoutGroup, motion } from "framer-motion";

export const SEGMENTED_SPRING = {
  type: "spring" as const,
  stiffness: 620,
  damping: 36,
  mass: 0.8,
};

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  /** Optional Material Symbol icon name rendered before the label */
  icon?: string;
  /** Optional custom active sliding pill background classes (defaults to M3 primary) */
  activePillClassName?: string;
  /** Optional custom active text classes (defaults to text-white dark:text-gray-900) */
  activeTextClassName?: string;
  /** Optional custom inactive text/hover classes */
  inactiveTextClassName?: string;
  /** Optional button tooltip */
  title?: string;
  /** Optional disabled flag */
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  ariaLabel?: string;
  /** Semantic ARIA role */
  role?: "tablist" | "group" | "radiogroup";
  /** Size preset for consistent vertical & horizontal rhythm */
  size?: "xs" | "sm" | "md";
  /** Track background style */
  surface?: "surface" | "container" | "white";
  /** Stretch options evenly across full width */
  fullWidth?: boolean;
  /** Allow wrapping across lines for dynamic multi-pill tablists (e.g. Lyric Versions) */
  wrap?: boolean;
  /** Allow horizontal scrolling on very narrow screens so options never clip */
  scrollable?: boolean;
  /** Optional explicit layoutId override (defaults to unique React useId) */
  layoutId?: string;
  /** Extra classes on the outer container */
  className?: string;
  /** Extra classes on each option button */
  buttonClassName?: string;
}

const TRACK_SURFACE_CLASSES: Record<NonNullable<SegmentedControlProps<string>["surface"]>, string> = {
  surface:
    "bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark",
  container:
    "bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark",
  white:
    "bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark",
};

const SIZE_CLASSES: Record<NonNullable<SegmentedControlProps<string>["size"]>, { track: string; button: string }> = {
  xs: {
    track: "p-0.5",
    button: "px-3 py-1 text-xs",
  },
  sm: {
    track: "p-1",
    button: "dir-touch-segment px-3 sm:px-3.5 py-1.5 min-h-[34px] text-xs",
  },
  md: {
    track: "p-1",
    button: "dir-touch-segment px-3 sm:px-4 py-2 min-h-[38px] text-xs sm:text-sm",
  },
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  role = "group",
  size = "sm",
  surface = "surface",
  fullWidth = false,
  wrap = false,
  scrollable = false,
  layoutId,
  className = "",
  buttonClassName = "",
}: SegmentedControlProps<T>) {
  const generatedId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const pillLayoutId = layoutId ?? `segmented-pill-${generatedId}`;
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const isRoving = role === "tablist" || role === "radiogroup";
  const firstEnabledIdx = options.findIndex((o) => !o.disabled);

  const sizePreset = SIZE_CLASSES[size];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isRoving) return;
    if (options.length === 0) return;

    const enabledIndices = options
      .map((o, i) => (!o.disabled ? i : -1))
      .filter((i) => i >= 0);
    if (enabledIndices.length === 0) return;

    const activeIdx = options.findIndex((o) => o.value === value);
    const posInEnabled = enabledIndices.indexOf(activeIdx);
    let nextEnabledPos = -1;

    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextEnabledPos = posInEnabled < 0 ? 0 : (posInEnabled + 1) % enabledIndices.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextEnabledPos = posInEnabled <= 0 ? enabledIndices.length - 1 : posInEnabled - 1;
    } else if (e.key === "Home") {
      nextEnabledPos = 0;
    } else if (e.key === "End") {
      nextEnabledPos = enabledIndices.length - 1;
    }

    if (nextEnabledPos >= 0) {
      e.preventDefault();
      const targetIdx = enabledIndices[nextEnabledPos];
      onChange(options[targetIdx].value);
      buttonRefs.current[targetIdx]?.focus();
    }
  };

  if (wrap) {
    return (
      <LayoutGroup id={pillLayoutId}>
        <div
          role={role}
          aria-label={ariaLabel}
          onKeyDown={handleKeyDown}
          className={`relative isolate flex flex-wrap items-center gap-2 ${className}`}
        >
          {options.map((option, idx) => {
            const isActive = value === option.value;
            const tabIndex = isRoving
              ? isActive || (value === null && idx === firstEnabledIdx)
                ? 0
                : -1
              : undefined;
            const activePillCls =
              option.activePillClassName ??
              "bg-m3-primary dark:bg-m3-primary-dark";
            const activeTextCls =
              option.activeTextClassName ??
              "text-white dark:text-gray-900";
            const inactiveTextCls =
              option.inactiveTextClassName ??
              "text-gray-800 dark:text-gray-200 hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50";

            const ariaProps =
              role === "tablist"
                ? { role: "tab" as const, "aria-selected": isActive }
                : role === "radiogroup"
                  ? { role: "radio" as const, "aria-checked": isActive }
                  : { "aria-pressed": isActive };

            return (
              <button
                key={option.value}
                ref={(el) => {
                  buttonRefs.current[idx] = el;
                }}
                type="button"
                tabIndex={tabIndex}
                disabled={option.disabled}
                title={option.title}
                onClick={() => onChange(option.value)}
                {...ariaProps}
                className={`relative max-w-full rounded-full font-bold transition-[transform,background-color,border-color,color] duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark disabled:opacity-50 disabled:cursor-not-allowed border ${
                  sizePreset.button
                } ${
                  isActive
                    ? `border-transparent ${activeTextCls}`
                    : `${TRACK_SURFACE_CLASSES[surface]} ${inactiveTextCls}`
                } ${buttonClassName}`}
              >
                {isActive && (
                  <motion.span
                    layout
                    layoutId={pillLayoutId}
                    aria-hidden="true"
                    transition={SEGMENTED_SPRING}
                    className={`block absolute inset-0 rounded-full ${activePillCls}`}
                  />
                )}
                <span className="relative z-[1] inline-flex items-center justify-center gap-1.5 max-w-full min-w-0">
                  {option.icon && (
                    <span className="material-symbols-rounded text-sm leading-none shrink-0" aria-hidden="true">
                      {option.icon}
                    </span>
                  )}
                  <span className="truncate">{option.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </LayoutGroup>
    );
  }

  const controlEl = (
    <LayoutGroup id={pillLayoutId}>
      <div
        role={role}
        aria-label={ariaLabel}
        onKeyDown={handleKeyDown}
        className={`relative isolate ${
          fullWidth ? "flex w-full" : "inline-flex"
        } items-center rounded-full ${TRACK_SURFACE_CLASSES[surface]} ${sizePreset.track} ${className}`}
      >
        {options.map((option, idx) => {
          const isActive = value === option.value;
          const tabIndex = isRoving
            ? isActive || (value === null && idx === firstEnabledIdx)
              ? 0
              : -1
            : undefined;
          const activePillCls =
            option.activePillClassName ??
            "bg-m3-primary dark:bg-m3-primary-dark";
          const activeTextCls =
            option.activeTextClassName ??
            "text-white dark:text-gray-900";
          const inactiveTextCls =
            option.inactiveTextClassName ??
            "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10";

          const ariaProps =
            role === "tablist"
              ? { role: "tab" as const, "aria-selected": isActive }
              : role === "radiogroup"
                ? { role: "radio" as const, "aria-checked": isActive }
                : { "aria-pressed": isActive };

          return (
            <button
              key={option.value}
              ref={(el) => {
                buttonRefs.current[idx] = el;
              }}
              type="button"
              tabIndex={tabIndex}
              disabled={option.disabled}
              title={option.title}
              onClick={() => onChange(option.value)}
              {...ariaProps}
              className={`relative ${
                fullWidth ? "flex-1" : ""
              } rounded-full font-bold transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark disabled:opacity-50 disabled:cursor-not-allowed ${
                sizePreset.button
              } ${isActive ? activeTextCls : inactiveTextCls} ${buttonClassName}`}
            >
              {isActive && (
                <motion.span
                  layout
                  layoutId={pillLayoutId}
                  aria-hidden="true"
                  transition={SEGMENTED_SPRING}
                  className={`block absolute inset-0 rounded-full ${activePillCls}`}
                />
              )}
              <span className="relative z-[1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
                {option.icon && (
                  <span className="material-symbols-rounded text-sm leading-none shrink-0" aria-hidden="true">
                    {option.icon}
                  </span>
                )}
                <span>{option.label}</span>
              </span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );

  if (scrollable) {
    return (
      <div className="max-w-full overflow-x-auto no-scrollbar touch-pan-x overscroll-x-contain py-0.5 -my-0.5">
        {controlEl}
      </div>
    );
  }

  return controlEl;
}
