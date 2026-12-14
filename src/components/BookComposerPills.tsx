import React from "react";
import Link from "next/link";

interface BookComposerPillsProps {
  bookFilterValue: string;
  composers: string[];
  composerCounts: Record<string, number>;
}

export function BookComposerPills({
  bookFilterValue,
  composers,
  composerCounts,
}: BookComposerPillsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {composers.map((composer) => {
        const count = composerCounts[composer] || 0;
        const params = new URLSearchParams();
        params.set("view", "browse");
        params.append("filter", `book:${bookFilterValue}`);
        params.append("filter", `composer:${composer}`);

        return (
          <Link
            key={composer}
            href={`/?${params.toString()}`}
            className="group inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold bg-m3-tertiary/10 hover:bg-m3-tertiary/18 dark:bg-m3-tertiary-dark/12 dark:hover:bg-m3-tertiary-dark/22 text-m3-tertiary dark:text-m3-tertiary-dark transition-[transform,background-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer text-left select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
            title={`Browse ${count} bandish${count !== 1 ? "es" : ""} by ${composer} in ${bookFilterValue}`}
          >
            <span>{composer}</span>
            <span aria-hidden="true" className="opacity-45">
              ·
            </span>
            <span className="tabular-nums opacity-85">{count}</span>
            <span
              aria-hidden="true"
              className="opacity-0 -ml-0.5 group-hover:opacity-75 group-hover:translate-x-0.5 transition-all duration-200"
            >
              →
            </span>
          </Link>
        );
      })}
    </div>
  );
}
