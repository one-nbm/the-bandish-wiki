import React from "react";
import Link from "next/link";
import { WikiIcon } from "@/components/WikiIcon";

export default function SurNotationGuideButton({
  sampleAaroh,
  sampleAvaroh,
  raagName,
  raagSlug,
}: {
  sampleAaroh?: string | null;
  sampleAvaroh?: string | null;
  raagName?: string;
  raagSlug?: string;
}) {
  const params = new URLSearchParams();
  if (raagName) params.set("raag", raagName);
  if (raagSlug) params.set("slug", raagSlug);
  if (sampleAaroh) params.set("aaroh", sampleAaroh);
  if (sampleAvaroh) params.set("avaroh", sampleAvaroh);
  const qs = params.toString();

  return (
    <Link
      href={qs ? `/about/sur-notation?${qs}` : "/about/sur-notation"}
      className="group inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] -ml-2.5 sm:ml-0 px-2.5 py-1.5 rounded-full text-xs font-semibold text-m3-secondary dark:text-m3-secondary-dark hover:bg-m3-secondary/15 dark:hover:bg-m3-secondary-dark/20 transition-[transform,background-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
    >
      <WikiIcon
        name="harmonium"
        className="text-[16px] transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none motion-reduce:transform-none"
      />
      <span>How to read this notation</span>
    </Link>
  );
}
