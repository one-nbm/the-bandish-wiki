import { Suspense } from "react";
import { createClient } from "@/utils/supabase/server";
import { fetchAllBandishes } from "@/utils/supabase/fetchAll";
import {
  getCachedPublicRaags,
  getCachedPublishedBandishCountsByRaag,
} from "@/utils/supabase/cachedQueries";
import { getUserRole } from "@/app/actions";
import Link from "next/link";
import type { Metadata } from "next";
import HeroSamayBackdrop from "@/components/HeroSamayBackdrop";
import RaagTermsGuideButton from "@/components/RaagTermsGuideButton";
import RaagsDirectoryClient, { type DirectoryRaagItem } from "./RaagsDirectoryClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "All Raags Directory",
  description:
    "Comprehensive catalogue of Hindustani classical raags, their Thaats, performance times (Samay), Vadi-Samvadi, melodic angs, and traditional bandishes.",
  alternates: {
    canonical: "https://bandish-wiki.vercel.app/raags",
  },
  openGraph: {
    title: "All Raags Directory | The Bandish Wiki",
    description: "Explore all Hindustani classical raags, their Thaats, Samay, and bandishes.",
    url: "https://bandish-wiki.vercel.app/raags",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export default async function RaagsDirectoryPage() {
  const role = await getUserRole();
  const isAdmin = role === "admin";

  const [raagsResult, countsByRaag] = await Promise.all([
    getCachedPublicRaags(),
    isAdmin
      ? (async () => {
          const supabase = await createClient();
          const rows = await fetchAllBandishes<{ raag: string | null }>((from, to, countExact) =>
            supabase
              .from("bandishes")
              .select("raag", countExact ? { count: "exact" } : undefined)
              .order("id", { ascending: true })
              .range(from, to)
          );
          const counts: Record<string, number> = {};
          for (const b of rows || []) {
            if (b.raag) counts[b.raag] = (counts[b.raag] || 0) + 1;
          }
          return counts;
        })()
      : getCachedPublishedBandishCountsByRaag(),
  ]);

  const raags = raagsResult.data;
  const raagsError = raagsResult.hasError;

  const directoryItems: DirectoryRaagItem[] = (raags || [])
    .filter((r) => r.slug && r.name)
    .map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      thaat: r.thaat,
      samay: r.samay,
      vadi: r.vadi,
      samvadi: r.samvadi,
      angNames: Array.isArray(r.angs)
        ? (r.angs as Array<{ name?: string }>)
            .map((a) => a?.name)
            .filter((n): n is string => Boolean(n && n.trim()))
        : [],
      bandishCount: countsByRaag[r.name] || 0,
    }));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "All Raags Directory",
    description: "Comprehensive catalogue of Hindustani classical raags and their melodic structures.",
    url: "https://bandish-wiki.vercel.app/raags",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: directoryItems.length,
      itemListElement: directoryItems.map((r, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: r.name,
        url: `https://bandish-wiki.vercel.app/raag/${r.slug}`,
      })),
    },
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://bandish-wiki.vercel.app" },
      { "@type": "ListItem", position: 2, name: "All Raags", item: "https://bandish-wiki.vercel.app/raags" },
    ],
  };

  return (
    <main className="min-h-screen bg-transparent relative overflow-x-clip">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />

      <HeroSamayBackdrop samay="Evening" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-6 md:py-10 relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6 animate-page-enter">
          <nav aria-label="Breadcrumb">
            <ol className="flex items-center gap-1.5 text-sm font-bold text-gray-600 dark:text-gray-400">
              <li>
                <Link
                  href="/"
                  className="group inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-2.5 -ml-2.5 rounded-full text-m3-primary dark:text-m3-primary-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-container-dark transition-[transform,background-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
                >
                  <span className="material-symbols-rounded text-[1.15rem] transition-transform duration-200 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
                    arrow_back
                  </span>
                  <span>Wiki</span>
                </Link>
              </li>
              <li aria-hidden="true" className="text-gray-400 dark:text-gray-500">
                /
              </li>
              <li aria-current="page" className="text-gray-900 dark:text-white px-1">
                Raags
              </li>
            </ol>
          </nav>

          <RaagTermsGuideButton />
        </div>

        <header className="mb-7 text-left animate-page-enter animate-page-delay-1">
          <h1
            className="text-3xl sm:text-4xl md:text-5xl font-bold text-gray-900 dark:text-white mb-2.5 tracking-tight leading-tight text-balance"
            style={{ fontVariationSettings: '"wght" 900, "wdth" 141, "ROND" 50' }}
          >
            Raag Directory
          </h1>
          <p className="text-base sm:text-lg text-gray-700 dark:text-gray-300 max-w-2xl leading-relaxed text-pretty">
            Explore Hindustani classical raags by performance time (Samay), parent Thaat, melodic angs, and documented bandishes.
          </p>
        </header>

        {raagsError ? (
          <div
            role="alert"
            className="p-8 sm:p-10 rounded-3xl bg-white dark:bg-m3-surface-container-dark border border-m3-error/30 dark:border-m3-error-dark/30 text-center space-y-3"
          >
            <span
              className="material-symbols-rounded text-4xl text-m3-error dark:text-m3-error-dark"
              aria-hidden="true"
            >
              cloud_off
            </span>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">
              Unable to load the raag directory right now
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-300 max-w-md mx-auto">
              A temporary database connection error occurred. Reload the page to try again.
            </p>
            <div className="pt-2">
              <Link
                href="/raags"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-5 py-2 rounded-full bg-m3-primary dark:bg-m3-primary-dark hover:bg-m3-primary/90 dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-950 text-xs font-bold transition-[transform,background-color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
              >
                <span className="material-symbols-rounded text-base" aria-hidden="true">
                  refresh
                </span>
                <span>Reload directory</span>
              </Link>
            </div>
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="h-40 rounded-3xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark animate-pulse" />
            }
          >
            <RaagsDirectoryClient raags={directoryItems} />
          </Suspense>
        )}
      </div>
    </main>
  );
}
