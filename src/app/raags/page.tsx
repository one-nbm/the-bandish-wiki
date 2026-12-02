import { createClient } from "@/utils/supabase/server";
import { fetchAllBandishes } from "@/utils/supabase/fetchAll";
import { getUserRole } from "@/app/actions";
import Link from "next/link";
import type { Metadata } from "next";
import RaagsDirectoryClient, { type DirectoryRaagItem } from "./RaagsDirectoryClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "All Raags Directory | The Bandish Wiki",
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
  const [supabase, role] = await Promise.all([createClient(), getUserRole()]);
  const isAdmin = role === "admin";

  const [{ data: raags }, bandishes] = await Promise.all([
    supabase
      .from("raags")
      .select("id, name, slug, thaat, samay, vadi, samvadi, angs")
      .order("name"),
    fetchAllBandishes((from, to, countExact) => {
      let q = supabase
        .from("bandishes")
        .select("raag, is_published", countExact ? { count: "exact" } : undefined);
      if (!isAdmin) {
        q = q.neq("is_published", false);
      }
      return q.range(from, to);
    }),
  ]);

  const countsByRaag: Record<string, number> = {};
  for (const b of bandishes || []) {
    if (b.raag) {
      countsByRaag[b.raag] = (countsByRaag[b.raag] || 0) + 1;
    }
  }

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
    <main className="min-h-screen bg-transparent relative">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-8 md:py-12 relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <nav aria-label="Breadcrumb">
            <ol className="flex items-center gap-1.5 text-sm font-bold text-gray-600 dark:text-gray-400">
              <li>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-2 -ml-2 rounded-full text-m3-primary dark:text-m3-primary-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-container-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                >
                  <span className="material-symbols-rounded text-[1.15rem]" aria-hidden="true">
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

          <span className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider">
            {directoryItems.length} Raags Indexed
          </span>
        </div>

        <header className="mb-8 text-left">
          <h1
            className="text-4xl md:text-5xl font-bold text-gray-900 dark:text-white mb-3 tracking-tight leading-tight"
            style={{ fontVariationSettings: '"wght" 900, "wdth" 141, "ROND" 50' }}
          >
            Raag Directory
          </h1>
          <p className="text-base sm:text-lg text-gray-700 dark:text-gray-300 max-w-2xl leading-relaxed text-pretty">
            Browse all documented Hindustani classical raags, their parent Thaats, performance times, melodic angs, and associated bandishes.
          </p>
        </header>

        <RaagsDirectoryClient raags={directoryItems} />
      </div>
    </main>
  );
}
