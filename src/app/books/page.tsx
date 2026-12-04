import { createClient } from "@/utils/supabase/server";
import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { fetchAllBandishes } from "@/utils/supabase/fetchAll";
import { getUserRole } from "@/app/actions";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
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

interface DirectoryBookEntry {
  book: BookMetadata;
  publishedCount: number;
  privateCount: number;
  raagCount: number;
}

function normalizeBookKey(title: string): string {
  return title.split(",")[0].trim().toLowerCase();
}

export default async function BooksDirectoryPage() {
  const [supabase, role] = await Promise.all([createClient(), getUserRole()]);
  const isAdmin = role === "admin";

  const statsSupabase =
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createSupabaseAdminClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL,
          process.env.SUPABASE_SERVICE_ROLE_KEY
        )
      : supabase;

  const allBandishes = await fetchAllBandishes((from, to, countExact) => {
    return statsSupabase
      .from("bandishes")
      .select("book, raag, is_published", countExact ? { count: "exact" } : undefined)
      .order("id", { ascending: true })
      .range(from, to);
  });

  const statsByKey: Record<
    string,
    {
      rawTitle: string;
      publishedCount: number;
      privateCount: number;
      raags: Set<string>;
    }
  > = {};

  for (const b of allBandishes || []) {
    const rawBook = b.book?.trim();
    if (!rawBook || rawBook.toLowerCase() === "n/a") continue;
    const key = normalizeBookKey(rawBook);
    if (!statsByKey[key]) {
      statsByKey[key] = {
        rawTitle: rawBook,
        publishedCount: 0,
        privateCount: 0,
        raags: new Set<string>(),
      };
    }
    if (b.is_published === false) {
      statsByKey[key].privateCount += 1;
    } else {
      statsByKey[key].publishedCount += 1;
    }
    if (b.raag) {
      statsByKey[key].raags.add(b.raag.trim());
    }
  }

  const curatedByKey = new Map<string, BookMetadata>();
  for (const curated of Object.values(CURATED_BOOKS)) {
    const key = normalizeBookKey(curated.title);
    if (!curatedByKey.has(key)) {
      curatedByKey.set(key, curated);
    }
  }

  const bookMap = new Map<string, DirectoryBookEntry>();
  for (const [key, st] of Object.entries(statsByKey)) {
    const visibleTotal = st.publishedCount + (isAdmin ? st.privateCount : 0);
    if (visibleTotal === 0) continue;
    const curated = curatedByKey.get(key);
    const meta = curated ?? getBookBySlug(slugifyBookTitle(st.rawTitle), st.rawTitle);
    bookMap.set(key, {
      book: meta,
      publishedCount: st.publishedCount,
      privateCount: st.privateCount,
      raagCount: st.raags.size,
    });
  }

  const directoryBooks = Array.from(bookMap.values()).sort((a, b) => {
    const totalA = a.publishedCount + a.privateCount;
    const totalB = b.publishedCount + b.privateCount;
    if (totalB !== totalA) return totalB - totalA;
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
                Books
              </li>
            </ol>
          </nav>

          <span className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider">
            {directoryBooks.length} Books Catalogued
          </span>
        </div>

        <header className="mb-10 text-left">
          <h1
            className="text-4xl md:text-5xl font-bold text-gray-900 dark:text-white mb-3 tracking-tight leading-tight"
            style={{ fontVariationSettings: '"wght" 900, "wdth" 141, "ROND" 50' }}
          >
            Book Directory
          </h1>
          <p className="text-base sm:text-lg text-gray-700 dark:text-gray-300 max-w-2xl leading-relaxed text-pretty">
            Browse foundational Hindustani classical treatises, notation anthologies, and archival songbooks preserved across The Bandish Wiki.
          </p>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
          {directoryBooks.map(({ book, publishedCount, privateCount, raagCount }) => {
            const totalCount = publishedCount + privateCount;
            const authorLabel = book.authors?.[0] || "Archival Compilation";

            return (
              <Link
                key={book.slug}
                href={`/book/${book.slug}`}
                className="group p-5 bg-white dark:bg-m3-surface-container-dark hover:bg-white dark:hover:bg-m3-surface-high-dark rounded-3xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50 transition-all duration-200 hover:-translate-y-1 flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
              >
                <div>
                  <div className="flex items-start gap-3.5 mb-3">
                    <div
                      className="w-12 h-16 rounded-xl shrink-0 border border-black/10 dark:border-white/10 overflow-hidden flex items-center justify-center relative"
                      style={{ background: book.coverTheme.primaryBg }}
                    >
                      {book.coverImage ? (
                        <Image
                          src={book.coverImage}
                          alt={`${book.title} cover`}
                          fill
                          sizes="48px"
                          unoptimized
                          className="object-cover"
                        />
                      ) : (
                        <span
                          className="material-symbols-rounded text-xl"
                          style={{ color: book.coverTheme.textColor }}
                          aria-hidden="true"
                        >
                          menu_book
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors leading-snug text-balance">
                          {book.title}
                        </h2>
                        <span
                          className="material-symbols-rounded text-gray-500 dark:text-gray-400 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors shrink-0 text-[1.2rem]"
                          aria-hidden="true"
                        >
                          arrow_outward
                        </span>
                      </div>
                      {book.originalTitleDevanagari &&
                        book.originalTitleDevanagari !== book.title && (
                          <p className="text-xs font-medium text-gray-600 dark:text-gray-400 mt-0.5 truncate">
                            {book.originalTitleDevanagari}
                          </p>
                        )}
                    </div>
                  </div>

                  <p className="text-xs text-gray-700 dark:text-gray-300 line-clamp-2 mb-3 leading-relaxed">
                    {book.description}
                  </p>

                  <div className="flex flex-wrap gap-1.5 mb-4">
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-m3-tertiary/10 text-m3-tertiary dark:text-m3-tertiary-dark truncate max-w-full">
                      {authorLabel}
                    </span>
                    {book.publicationYear && (
                      <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-m3-surface-high/70 dark:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200">
                        {book.publicationYear}
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-m3-surface-high/70 dark:border-m3-surface-high-dark flex items-center justify-between text-xs text-gray-600 dark:text-gray-400 font-medium gap-2">
                  <span className="flex items-center gap-1.5 tabular-nums">
                    <span>
                      {totalCount.toLocaleString()} bandish{totalCount !== 1 ? "es" : ""}
                    </span>
                    {privateCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-xs text-gray-600 dark:text-gray-400">
                        · {publishedCount.toLocaleString()} public
                      </span>
                    )}
                  </span>
                  {raagCount > 0 && (
                    <span className="truncate tabular-nums">
                      {raagCount.toLocaleString()} raag{raagCount !== 1 ? "s" : ""}
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </main>
  );
}
