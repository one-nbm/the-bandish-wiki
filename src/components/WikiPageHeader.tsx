import React from "react";
import { PageBreadcrumbs, type BreadcrumbItem } from "@/components/PageBreadcrumbs";

interface WikiPageHeaderProps {
  /** Wiki breadcrumb trail displayed above the heading */
  breadcrumbs: readonly BreadcrumbItem[];
  /** Main display H1 title */
  title: string;
  /** Concise subtitle rendered directly beneath the H1 */
  subtitle?: React.ReactNode;
  /** Optional functional badge (e.g., Administrator Access, Coming Soon) rendered cleanly above the H1 */
  badge?: React.ReactNode;
  /** Optional right-aligned header action (e.g., Edit button) */
  actions?: React.ReactNode;
  /** Compact spacing for directory pages sitting directly above StickySearchToolbar */
  compact?: boolean;
  /** Optional extra classes on outer wrapper */
  className?: string;
}

/**
 * Unified Wiki Page Header shared across directories (`/?view=browse`, `/raags`, `/books`),
 * `/editor`, `/about`, About sub-pages, and Coming Soon pages.
 * Keeps breadcrumb trails, display heading scale (`display-page-title`), and subtitle rhythm
 * familiar inside the `max-w-6xl mx-auto page-safe-x` rail.
 */
export function WikiPageHeader({
  breadcrumbs,
  title,
  subtitle,
  badge,
  actions,
  compact = false,
  className = "",
}: WikiPageHeaderProps) {
  return (
    <header
      className={`animate-page-enter ${
        compact ? "pt-3 sm:pt-4 pb-1 sm:pb-2" : "pt-3 sm:pt-6 pb-2"
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageBreadcrumbs
          items={breadcrumbs}
          className={compact ? "mb-2.5 sm:mb-3.5" : "mb-3.5 sm:mb-5"}
        />
        {actions && <div className="shrink-0">{actions}</div>}
      </div>

      <div className="space-y-1.5 sm:space-y-2">
        {badge && <div className="flex flex-wrap items-center gap-2 pb-0.5">{badge}</div>}
        <h1 className="display-page-title text-[1.75rem] sm:text-3xl md:text-4xl font-extrabold text-gray-900 dark:text-white tracking-tight leading-[1.12] text-balance break-words [overflow-wrap:anywhere]">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400 font-normal leading-relaxed max-w-[65ch] text-pretty">
            {subtitle}
          </p>
        )}
      </div>
    </header>
  );
}
