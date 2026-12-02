"use client";

import { useState, useEffect, useRef, useId } from "react";

interface BandishComboboxProps {
  value: string;
  onChange: (value: string) => void;
  allTitles: string[];
  ariaLabel?: string;
}

export default function BandishCombobox({
  value,
  onChange,
  allTitles,
  ariaLabel = "Composition title",
}: BandishComboboxProps) {
  const inputId = useId();
  const listboxId = `${inputId}-listbox`;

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

  const filteredTitles = allTitles
    .filter(
      (t) =>
        t.toLowerCase().includes(value.toLowerCase()) &&
        t.toLowerCase() !== value.toLowerCase()
    )
    .slice(0, 6);

  const showDropdown = isFocused && filteredTitles.length > 0;
  const clampedActiveIndex =
    activeIndex >= filteredTitles.length ? -1 : activeIndex;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown) {
      if (e.key === "ArrowDown" && filteredTitles.length > 0) {
        e.preventDefault();
        setIsFocused(true);
        setActiveIndex(0);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev < filteredTitles.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev > 0 ? prev - 1 : filteredTitles.length - 1
      );
    } else if (e.key === "Enter" && clampedActiveIndex >= 0) {
      e.preventDefault();
      onChange(filteredTitles[clampedActiveIndex]);
      setIsFocused(false);
      setActiveIndex(-1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setIsFocused(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div className="relative flex-1" ref={containerRef}>
      <input
        id={inputId}
        type="text"
        role="combobox"
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={showDropdown}
        aria-controls={showDropdown ? listboxId : undefined}
        aria-activedescendant={
          showDropdown && clampedActiveIndex >= 0
            ? `${listboxId}-opt-${clampedActiveIndex}`
            : undefined
        }
        required
        placeholder="e.g. Khwaajaa Din Duniyaa Me"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setIsFocused(true);
          setActiveIndex(-1);
        }}
        onFocus={() => setIsFocused(true)}
        onKeyDown={handleKeyDown}
        className="w-full bg-m3-surface-container dark:bg-m3-surface-container-dark text-gray-900 dark:text-white px-5 py-3.5 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark focus:outline-none focus:ring-2 focus:ring-m3-primary dark:focus:ring-m3-primary-dark transition-all duration-200 placeholder-gray-500 dark:placeholder-gray-400"
      />

      {showDropdown && (
        <ul
          id={listboxId}
          role="listbox"
          data-lenis-prevent="true"
          className="absolute z-50 top-[calc(100%+0.5rem)] left-0 right-0 bg-white dark:bg-m3-surface-container-dark rounded-2xl overflow-hidden border border-m3-surface-high dark:border-m3-surface-high-dark origin-top py-1.5 max-h-60 overflow-y-auto overscroll-contain m3-scrollbar"
        >
          {filteredTitles.map((title, idx) => {
            const isHighlighted = idx === clampedActiveIndex;
            return (
              <li
                key={title}
                id={`${listboxId}-opt-${idx}`}
                role="option"
                aria-selected={isHighlighted}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    onChange(title);
                    setIsFocused(false);
                    setActiveIndex(-1);
                  }}
                  className={`w-full text-left px-5 py-2.5 transition-colors font-medium text-sm ${
                    isHighlighted
                      ? "bg-m3-surface-container dark:bg-white/10 text-gray-900 dark:text-white"
                      : "text-gray-800 dark:text-gray-100 hover:bg-m3-surface-container dark:hover:bg-white/10"
                  }`}
                >
                  {title}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
