"use client";

import React from "react";
import Link from "next/link";

export interface BreadcrumbItem {
  label: string;
  href?: string;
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
export function PageBreadcrumbs({ items, className = "mb-6 sm:mb-8 md:mb-10" }: PageBreadcrumbsProps) {
  if (items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className={`animate-page-enter ${className}`}>
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-sm font-bold text-gray-600 dark:text-gray-400">
        {items.map((item, idx) => {
          const isFirst = idx === 0;
          const isLast = idx === items.length - 1;

          return (
            <React.Fragment key={`${item.label}-${idx}`}>
              {idx > 0 && (
                <li aria-hidden="true" className="text-gray-400 dark:text-gray-500 select-none px-0.5">
                  /
                </li>
              )}
              <li className={isLast ? "min-w-0 max-w-full" : "shrink-0"}>
                {item.href && !isLast ? (
                  <Link
                    href={item.href}
                    className={`dir-touch-pill inline-flex items-center gap-1.5 min-h-[36px] px-2 ${
                      isFirst ? "-ml-2 text-m3-primary dark:text-m3-primary-dark" : "text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark"
                    } rounded-full [@media(hover:hover)]:hover:bg-m3-surface-container dark:[@media(hover:hover)]:hover:bg-m3-surface-container-dark active:scale-[0.98] transition-colors ${FOCUS_RING}`}
                  >
                    {item.icon && (
                      <span className="material-symbols-rounded text-[1.1rem] shrink-0" aria-hidden="true">
                        {item.icon}
                      </span>
                    )}
                    <span>{item.label}</span>
                  </Link>
                ) : (
                  <span
                    aria-current={isLast ? "page" : undefined}
                    className="inline-block align-middle text-gray-900 dark:text-white truncate max-w-[200px] sm:max-w-xs md:max-w-sm px-1 py-1"
                  >
                    {item.label}
                  </span>
                )}
              </li>
            </React.Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
