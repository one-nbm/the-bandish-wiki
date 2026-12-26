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

  const [raagsResult, countsData] = await Promise.all([
    getCachedPublicRaags(),
    isAdmin
      ? (async () => {
          const supabase = await createClient();
          const rows = await fetchAllBandishes<{
            raag: string | null;
            is_published: boolean | null;
          }>((from, to, countExact) =>
            supabase
              .from("bandishes")
              .select("raag, is_published", countExact ? { count: "exact" } : undefined)
              .order("id", { ascending: true })
              .range(from, to)
          );
          const published: Record<string, number> = {};
          const total: Record<string, number> = {};
          for (const b of rows || []) {
            const key = b.raag?.trim().toLowerCase();
            if (!key) continue;
            total[key] = (total[key] || 0) + 1;
            if (b.is_published !== false) {
              published[key] = (published[key] || 0) + 1;
            }
          }
          return { published, total };
        })()
      : (async () => {
          const raw = await getCachedPublishedBandishCountsByRaag();
          const published: Record<string, number> = {};
          for (const [name, count] of Object.entries(raw || {})) {
            const key = name.trim().toLowerCase();
            if (key) published[key] = (published[key] || 0) + count;
          }
          return { published, total: published };
        })(),
  ]);

  const raags = raagsResult.data;
  const raagsError = raagsResult.hasError;

  const allDirectoryItems: DirectoryRaagItem[] = (raags || [])
    .filter((r) => r.slug && r.name)
    .map((r) => {
      const key = r.name.trim().toLowerCase();
      const publishedBandishCount = countsData.published[key] || 0;
      const totalBandishCount = countsData.total[key] || 0;
      return {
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
        bandishCount: publishedBandishCount,
        publishedBandishCount,
        totalBandishCount,
      };
    });

  // Public visitors only ever receive raags with published bandishes; admins receive all raags and toggle drafts client-side
  const directoryItems = isAdmin
    ? allDirectoryItems
    : allDirectoryItems.filter((r) => r.publishedBandishCount > 0);
  const publicJsonLdItems = allDirectoryItems.filter((r) => r.publishedBandishCount > 0);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "All Raags Directory",
    description: "Comprehensive catalogue of Hindustani classical raags and their melodic structures.",
    url: "https://bandish-wiki.vercel.app/raags",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: publicJsonLdItems.length,
      itemListElement: publicJsonLdItems.map((r, index) => ({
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

      <div id="raags-directory-top" className="relative z-10 w-full">
        <div className="max-w-6xl mx-auto dir-safe-x pt-2 sm:pt-3 pb-1 animate-page-enter">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h1 className="display-page-title text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 dark:text-white tracking-tight leading-tight text-balance">
              Raag Directory
            </h1>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 font-medium text-pretty">
              Explore by performance time (Samay), parent Thaat, melodic angs, and bandishes.
            </p>
          </div>
        </div>

        {raagsError ? (
          <div className="max-w-6xl mx-auto dir-safe-x py-8">
            <div
              role="alert"
              className="p-8 sm:p-10 rounded-[1.5rem] bg-white dark:bg-m3-surface-container-dark border border-m3-error/30 dark:border-m3-error-dark/30 text-center space-y-3"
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
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="max-w-6xl mx-auto dir-safe-x py-6">
                <div className="h-40 rounded-[1.5rem] bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark animate-pulse" />
              </div>
            }
          >
            <RaagsDirectoryClient raags={directoryItems} isAdmin={isAdmin} />
          </Suspense>
        )}
      </div>
    </main>
  );
}
