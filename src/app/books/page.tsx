import { Suspense } from "react";
import { getCachedBookDirectoryStats } from "@/utils/supabase/cachedQueries";
import { getUserRole } from "@/app/actions";
import type { Metadata } from "next";
import HeroSamayBackdrop from "@/components/HeroSamayBackdrop";
import BooksDirectoryClient, { type DirectoryBookItem } from "./BooksDirectoryClient";
import {
  CURATED_BOOKS,
  BookMetadata,
  getBookBySlug,
  slugifyBookTitle,
} from "@/data/books";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Book Directory | The Bandish Wiki",
  description:
    "Explore classical Hindustani music treatises, compendiums, and songbooks indexed in The Bandish Wiki — including Raag Sarita, Sangita Raga-Kalpadruma, and Kramik Pustak Malika.",
  alternates: {
    canonical: "https://bandish-wiki.vercel.app/books",
  },
  openGraph: {
    title: "Book Directory | The Bandish Wiki",
    description:
      "Browse Hindustani classical music treatises, bandish compendiums, and archival songbooks.",
    url: "https://bandish-wiki.vercel.app/books",
    type: "website",
  },
  robots: { index: true, follow: true },
};

function normalizeBookKey(title: string): string {
  return title.split(",")[0].trim().toLowerCase();
}

export default async function BooksDirectoryPage() {
  const [role, cachedStats] = await Promise.all([
    getUserRole(),
    getCachedBookDirectoryStats(),
  ]);
  const isAdmin = role === "admin";

  const curatedByKey = new Map<string, BookMetadata>();
  for (const curated of Object.values(CURATED_BOOKS)) {
    const key = normalizeBookKey(curated.title);
    if (!curatedByKey.has(key)) {
      curatedByKey.set(key, curated);
    }
  }

  const bookMap = new Map<string, DirectoryBookItem>();
  for (const st of cachedStats) {
    const visibleTotal = st.publishedCount + (isAdmin ? st.privateCount : 0);
    if (visibleTotal === 0) continue;
    const curated = curatedByKey.get(st.key);
    const meta = curated ?? getBookBySlug(slugifyBookTitle(st.rawTitle), st.rawTitle);
    bookMap.set(st.key, {
      book: meta,
      publishedCount: st.publishedCount,
      privateCount: isAdmin ? st.privateCount : 0,
      totalCount: visibleTotal,
      raagCount: st.raagCount,
    });
  }

  const directoryBooks = Array.from(bookMap.values()).sort((a, b) => {
    if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
    return a.book.title.localeCompare(b.book.title);
  });

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Book Directory",
    description:
      "Catalogue of Hindustani classical music treatises, compendiums, and songbooks indexed in The Bandish Wiki.",
    url: "https://bandish-wiki.vercel.app/books",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: directoryBooks.length,
      itemListElement: directoryBooks.map((entry, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: entry.book.title,
        url: `https://bandish-wiki.vercel.app/book/${entry.book.slug}`,
      })),
    },
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://bandish-wiki.vercel.app" },
      { "@type": "ListItem", position: 2, name: "Books", item: "https://bandish-wiki.vercel.app/books" },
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

      <div id="books-directory-top" className="relative z-10 w-full">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 md:px-16 lg:px-24 pt-2 sm:pt-3 pb-1 animate-page-enter">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1 md:px-2">
            <h1
              className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 dark:text-white tracking-tight leading-tight text-balance"
              style={{ fontVariationSettings: '"wght" 900, "wdth" 135, "ROND" 50' }}
            >
              Book Directory
            </h1>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 font-medium text-pretty">
              Explore classical treatises, notation anthologies, and archival songbooks.
            </p>
          </div>
        </div>

        <Suspense
          fallback={
            <div className="max-w-7xl mx-auto px-4 sm:px-8 md:px-16 lg:px-24 py-6">
              <div className="h-40 rounded-[1.5rem] bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark animate-pulse" />
            </div>
          }
        >
          <BooksDirectoryClient books={directoryBooks} isAdmin={isAdmin} />
        </Suspense>
      </div>
    </main>
  );
}
