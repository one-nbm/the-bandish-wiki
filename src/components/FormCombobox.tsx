"use client";

import React, { useState, useEffect, useRef, useMemo, useId } from "react";

export type QuickPill = string | { label: string; value: string };

interface FormComboboxProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
  placeholder: string;
  required?: boolean;
  labelColor?: string;
  focusRingColor?: string;
  inputClassName?: string;
  isMulti?: boolean;
  quickPills?: QuickPill[];
  helperText?: string;
}

export default function FormCombobox({
  label,
  value,
  onChange,
  suggestions,
  placeholder,
  required = false,
  labelColor = "text-m3-secondary dark:text-m3-secondary-dark",
  focusRingColor = "focus:ring-m3-secondary",
  inputClassName = "bg-m3-surface-container dark:bg-m3-surface-high-dark",
  isMulti = false,
  quickPills,
  helperText,
}: FormComboboxProps) {
  const inputId = useId();
  const listboxId = `${inputId}-listbox`;
  const helperId = `${inputId}-helper`;

  const [isFocused, setIsFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsFocused(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Filter suggestions
  const filteredSuggestions = useMemo(() => {
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) {
      return suggestions.slice(0, 6);
    }

    if (isMulti) {
      const parts = value.split(",").map((s) => s.trim().toLowerCase());
      const currentSegment = parts[parts.length - 1] || "";
      return suggestions
        .filter((s) => {
          const sLower = s.toLowerCase();
          const alreadySelected = parts.slice(0, -1).includes(sLower);
          return !alreadySelected && sLower.includes(currentSegment);
        })
        .slice(0, 6);
    }

    return suggestions
      .filter((s) => s.toLowerCase().includes(trimmed) && s.toLowerCase() !== trimmed)
      .slice(0, 6);
  }, [suggestions, value, isMulti]);

  const handleSelect = (selected: string) => {
    if (isMulti) {
      const parts = value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const last = parts[parts.length - 1]?.toLowerCase();
      if (last && selected.toLowerCase().startsWith(last)) {
        parts[parts.length - 1] = selected;
      } else if (!parts.includes(selected)) {
        parts.push(selected);
      }
      onChange(parts.join(", "));
    } else {
      onChange(selected);
    }
    setIsFocused(false);
    setActiveIndex(-1);
  };

  const handleTogglePill = (pill: QuickPill) => {
    const pillValue = typeof pill === "string" ? pill : pill.value;
    if (isMulti) {
      const parts = value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const index = parts.findIndex((p) => p.toLowerCase() === pillValue.toLowerCase());
      if (index >= 0) {
        parts.splice(index, 1);
      } else {
        parts.push(pillValue);
      }
      onChange(parts.join(", "));
    } else {
      onChange(pillValue);
    }
  };

  const showDropdown = isFocused && filteredSuggestions.length > 0;
  const clampedActiveIndex =
    activeIndex >= filteredSuggestions.length ? -1 : activeIndex;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown) {
      if (e.key === "ArrowDown" && filteredSuggestions.length > 0) {
        e.preventDefault();
        setIsFocused(true);
        setActiveIndex(0);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev < filteredSuggestions.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev > 0 ? prev - 1 : filteredSuggestions.length - 1
      );
    } else if (e.key === "Enter" && clampedActiveIndex >= 0) {
      e.preventDefault();
      handleSelect(filteredSuggestions[clampedActiveIndex]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setIsFocused(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div className="relative flex-1" ref={containerRef}>
      <label
        htmlFor={inputId}
        className={`block text-xs font-bold uppercase tracking-wider mb-2 ${labelColor}`}
      >
        {label}
      </label>

      <div className="relative">
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showDropdown}
          aria-controls={showDropdown ? listboxId : undefined}
          aria-activedescendant={
            showDropdown && clampedActiveIndex >= 0
              ? `${listboxId}-opt-${clampedActiveIndex}`
              : undefined
          }
          aria-describedby={helperText ? helperId : undefined}
          required={required}
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setIsFocused(true);
            setActiveIndex(-1);
          }}
          onFocus={() => setIsFocused(true)}
          onKeyDown={handleKeyDown}
          className={`w-full ${inputClassName} text-gray-900 dark:text-white px-5 py-3.5 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark focus:outline-none focus:ring-2 ${focusRingColor} transition-all duration-200 placeholder-gray-500 dark:placeholder-gray-400`}
        />

        {showDropdown && (
          <ul
            id={listboxId}
            role="listbox"
            data-lenis-prevent="true"
            className="absolute z-50 top-[calc(100%+0.5rem)] left-0 right-0 bg-white dark:bg-m3-surface-container-dark rounded-2xl overflow-hidden border border-m3-surface-high dark:border-m3-surface-high-dark py-1.5 max-h-56 overflow-y-auto overscroll-contain m3-scrollbar"
          >
            {filteredSuggestions.map((item, idx) => {
              const isHighlighted = idx === clampedActiveIndex;
              return (
                <li
                  key={item}
                  id={`${listboxId}-opt-${idx}`}
                  role="option"
                  aria-selected={isHighlighted}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelect(item)}
                    className={`dir-touch-pill w-full text-left px-5 py-2.5 transition-colors font-medium text-sm flex items-center justify-between group cursor-pointer ${
                      isHighlighted
                        ? "bg-m3-surface-container dark:bg-white/10 text-gray-900 dark:text-white"
                        : "text-gray-800 dark:text-gray-100 hover:bg-m3-surface-container dark:hover:bg-white/10"
                    }`}
                  >
                    <span>{item}</span>
                    <span
                      className={`material-symbols-rounded text-sm text-m3-primary dark:text-m3-primary-dark transition-opacity ${
                        isHighlighted ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                      }`}
                      aria-hidden="true"
                    >
                      north_west
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {helperText && (
        <p id={helperId} className="mt-1.5 text-xs text-gray-600 dark:text-gray-400">
          {helperText}
        </p>
      )}

      {/* Quick Pills if provided */}
      {quickPills && quickPills.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {quickPills.map((pill) => {
            const pillLabel = typeof pill === "string" ? pill : pill.label;
            const pillValue = typeof pill === "string" ? pill : pill.value;

            const isSelected = isMulti
              ? value
                  .toLowerCase()
                  .split(",")
                  .map((s) => s.trim())
                  .some((part) => part === pillValue.toLowerCase() || part === pillLabel.toLowerCase())
              : value.trim().toLowerCase() === pillValue.toLowerCase() ||
                (pillLabel !== pillValue && value.toLowerCase().includes(pillLabel.toLowerCase()));

            return (
              <button
                key={pillLabel}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleTogglePill(pill)}
                className={`dir-touch-pill text-xs font-bold px-3 py-1 rounded-full border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                  isSelected
                    ? "bg-m3-primary/15 dark:bg-m3-primary-dark/25 text-m3-primary dark:text-m3-primary-dark border-m3-primary/40 dark:border-m3-primary-dark/40"
                    : "bg-m3-surface dark:bg-m3-surface-dark border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-m3-surface-container dark:hover:bg-white/10"
                }`}
              >
                {pillLabel}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
