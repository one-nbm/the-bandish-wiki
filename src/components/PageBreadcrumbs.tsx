"use client";

import React from "react";
import Link from "next/link";

export interface BreadcrumbItem {
  label: string;
  href?: string;
  /** Optional click callback (e.g., to smoothly reset SPA browse view on `/`) */
  onClick?: (e: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => void;
  /** Optional leading Material Symbol icon (commonly `arrow_back` on the first item) */
  icon?: string;
}

interface PageBreadcrumbsProps {
  items: readonly BreadcrumbItem[];
  className?: string;
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

/**
 * Standard adaptive breadcrumb navigation bar.
 * Meets 44px touch target height on coarse pointers while staying crisp on desktop.
 */
export function PageBreadcrumbs({ items, className = "mb-3.5 sm:mb-7 md:mb-9" }: PageBreadcrumbsProps) {
  if (items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className={`animate-page-enter ${className}`}>
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-1 text-xs sm:text-sm font-bold text-gray-600 dark:text-gray-400">
        {items.map((item, idx) => {
          const isFirst = idx === 0;
          const isLast = idx === items.length - 1;
          // On mobile (< sm), avoid repeating the page title right above the H1 when 2+ parent crumbs exist
          const hideRedundantLeafOnMobile = isLast && !item.href && items.length >= 3;

          return (
            <li
              key={`${item.label}-${idx}`}
              className={`${hideRedundantLeafOnMobile ? "hidden sm:inline-flex" : "inline-flex"} items-center gap-1 ${
                isLast ? "min-w-0 max-w-full" : "shrink-0"
              }`}
            >
              {idx > 0 && (
                <span aria-hidden="true" className="text-gray-400 dark:text-gray-500 select-none px-0.5">
                  /
                </span>
              )}
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  onClick={item.onClick}
                  className={`touch-hit-expand inline-flex items-center gap-1 py-1 px-1.5 sm:px-2 ${
                    isFirst
                      ? "-ml-1.5 sm:-ml-2 text-m3-primary dark:text-m3-primary-dark"
                      : "text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark"
                  } rounded-full [@media(hover:hover)]:hover:bg-m3-surface-container dark:[@media(hover:hover)]:hover:bg-m3-surface-container-dark active:scale-[0.98] transition-colors ${FOCUS_RING}`}
                >
                  {item.icon && (
                    <span className="material-symbols-rounded text-[1.05rem] sm:text-[1.1rem] shrink-0" aria-hidden="true">
                      {item.icon}
                    </span>
                  )}
                  <span>{item.label}</span>
                </Link>
              ) : item.onClick && !isLast ? (
                <button
                  type="button"
                  onClick={item.onClick}
                  className={`touch-hit-expand inline-flex items-center gap-1 py-1 px-1.5 sm:px-2 cursor-pointer ${
                    isFirst
                      ? "-ml-1.5 sm:-ml-2 text-m3-primary dark:text-m3-primary-dark"
                      : "text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark"
                  } rounded-full [@media(hover:hover)]:hover:bg-m3-surface-container dark:[@media(hover:hover)]:hover:bg-m3-surface-container-dark active:scale-[0.98] transition-colors ${FOCUS_RING}`}
                >
                  {item.icon && (
                    <span className="material-symbols-rounded text-[1.05rem] sm:text-[1.1rem] shrink-0" aria-hidden="true">
                      {item.icon}
                    </span>
                  )}
                  <span>{item.label}</span>
                </button>
              ) : (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className="inline-block align-middle text-gray-900 dark:text-white truncate max-w-[200px] sm:max-w-xs md:max-w-sm px-1 py-0.5"
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
