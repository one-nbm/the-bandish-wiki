import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/utils/supabase/server";
import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { getUserRole } from "@/app/actions";
import { getBookBySlug, getAllKnownBookSlugs, slugifyBookTitle, getBookGlowColor } from "@/data/books";
import { Book3D } from "@/components/Book3D";
import { BookScrollReset } from "@/components/BookScrollReset";
import { BookCatalogueView } from "./BookCatalogueView";
import { BookComposerPills } from "@/components/BookComposerPills";
import { fetchAllBandishes } from "@/utils/supabase/fetchAll";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const dynamic = "force-dynamic";

export async function generateStaticParams() {
  const knownSlugs = getAllKnownBookSlugs();

  // Also pre-render any additional books present in Supabase
  try {
    const { createClient } = await import("@supabase/supabase-js");
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
    const { data } = await supabase.from("bandishes").select("book");
    if (data) {
      const dbSlugs = data
        .map((b) => b.book && slugifyBookTitle(b.book))
        .filter(Boolean) as string[];
      return Array.from(new Set([...knownSlugs, ...dbSlugs])).map((slug) => ({ slug }));
    }
  } catch {}

  return knownSlugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const book = getBookBySlug(slug);

  if (!book) return { title: "Book Not Found | The Bandish Wiki" };

  const canonicalUrl = `https://bandish-wiki.vercel.app/book/${slug}`;
  const description = `${book.title} (${book.originalTitleDevanagari || ""}): ${book.description.slice(0, 160)}... Explore classical compositions, swar notations, and authentic Hindustani bandishes.`;

  return {
    title: `${book.title} - Classical Music Book & Bandishes | The Bandish Wiki`,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `${book.title} | The Bandish Wiki`,
      description,
      url: canonicalUrl,
      type: "article",
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function BookDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const book = getBookBySlug(slug);

  // Run auth/role lookup and the database query concurrently: in production this server
  // render gates the whole navigation, so sequential round-trips directly delay the page.
  const [supabase, role] = await Promise.all([createClient(), getUserRole()]);
  const isAdmin = role === "admin";

  // Query bandishes matching this book in Supabase:
  // - Visible catalogue rows are strictly scoped to published rows for non-admins so private data never leaks to the client.
  // - Full-book aggregate stats use a lightweight 4-column server-only query (reusing the admin query when isAdmin is true).
  const cleanBookPrefix = book.title.split(",")[0].trim();

  interface BookStatRow {
    raag: string | null;
    taal: string | null;
    composer: string | null;
    is_published: boolean | null;
  }

  const statsSupabase =
    !isAdmin && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createSupabaseAdminClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL,
          process.env.SUPABASE_SERVICE_ROLE_KEY
        )
      : supabase;

  const fetchVisibleCatalogue = () =>
    fetchAllBandishes((from, to, countExact) => {
      let q = supabase
        .from("bandishes")
        .select(
          "id, title, raag, raag_ang, taal, composer, tradition, lyrics, youtube_renditions, is_published, lay, book, source_type, scan_image_url, source_page",
          countExact ? { count: "exact" } : undefined
        )
        .ilike("book", `${cleanBookPrefix}%`)
        .order("id", { ascending: true });
      if (!isAdmin) {
        q = q.neq("is_published", false);
      }
      return q.range(from, to);
    });

  const fetchFullBookStatsRows = () =>
    fetchAllBandishes<BookStatRow>((from, to, countExact) => {
      return statsSupabase
        .from("bandishes")
        .select("raag, taal, composer, is_published", countExact ? { count: "exact" } : undefined)
        .ilike("book", `${cleanBookPrefix}%`)
        .order("id", { ascending: true })
        .range(from, to);
    });

  const [allBandishes, fullBookStatsRows] = isAdmin
    ? await fetchVisibleCatalogue().then((rows) => [rows, rows as BookStatRow[]] as const)
    : await Promise.all([fetchVisibleCatalogue(), fetchFullBookStatsRows()]);

  // If there are no visible bandishes and it's not a known curated book, trigger 404
  const isKnownCurated = Boolean(getAllKnownBookSlugs().includes(slugifyBookTitle(slug)));
  if (!isKnownCurated && allBandishes.length === 0) {
    notFound();
  }

  const isValidComposer = (value: string | null | undefined): string | null => {
    const trimmed = value?.trim();
    if (!trimmed) return null;
    const lower = trimmed.toLowerCase();
    if (lower === "unknown" || lower === "n/a" || lower === "none") return null;
    return trimmed;
  };

  // Full-book statistics (actual counts of the book across all catalogued entries)
  const publishedStatsRows = fullBookStatsRows.filter((b) => b.is_published !== false);
  const privateStatsRows = fullBookStatsRows.filter((b) => b.is_published === false);
  const totalBandishes = fullBookStatsRows.length;
  const publishedCount = publishedStatsRows.length;
  const privateCount = privateStatsRows.length;

  const totalRaagsCount = new Set(
    fullBookStatsRows.map((b) => b.raag?.trim()).filter(Boolean)
  ).size;
  const publicRaagsCount = new Set(
    publishedStatsRows.map((b) => b.raag?.trim()).filter(Boolean)
  ).size;

  const totalTaalsCount = new Set(
    fullBookStatsRows.map((b) => b.taal?.trim()).filter(Boolean)
  ).size;
  const publicTaalsCount = new Set(
    publishedStatsRows.map((b) => b.taal?.trim()).filter(Boolean)
  ).size;

  const totalComposersCount = new Set(
    fullBookStatsRows.map((b) => isValidComposer(b.composer)).filter(Boolean)
  ).size;
  const publicComposersCount = new Set(
    publishedStatsRows.map((b) => isValidComposer(b.composer)).filter(Boolean)
  ).size;

  // Client catalogue & interactive composer filter pills remain strictly scoped to visible rows
  const clientBandishes = isAdmin
    ? allBandishes
    : allBandishes.filter((b) => b.is_published !== false);

  const composerCounts: Record<string, number> = {};
  clientBandishes.forEach((b) => {
    const comp = isValidComposer(b.composer);
    if (comp) {
      composerCounts[comp] = (composerCounts[comp] || 0) + 1;
    }
  });
  const allComposers = Object.entries(composerCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);

  // Schema.org Structured Data
  const bookJsonLd = {
    "@context": "https://schema.org",
    "@type": "Book",
    "name": book.title,
    "alternateName": book.originalTitleDevanagari,
    "author": book.authors.map((a) => ({ "@type": "Person", "name": a })),
    "publisher": { "@type": "Organization", "name": book.publisher || "Hindustani Classical Music Publication" },
    "datePublished": book.publicationYear ? String(book.publicationYear) : undefined,
    "inLanguage": book.language,
    "description": book.description,
    "mainEntityOfPage": `https://bandish-wiki.vercel.app/book/${slug}`,
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Home",
        "item": "https://bandish-wiki.vercel.app",
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": "Books",
        "item": "https://bandish-wiki.vercel.app/books",
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": book.title,
        "item": `https://bandish-wiki.vercel.app/book/${slug}`,
      },
    ],
  };

  return (
    <main className="min-h-screen bg-transparent relative transition-colors duration-500 animate-book-page-fade">
      {/* Scroll Reset Controller to ensure book pages never remember scroll position */}
      <BookScrollReset />

      {/* Schema.org Structured Data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(bookJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />

      {/* Ambient Atmospheric Glow (Strictly flat: diffuse blur, no box-shadows, deintensified in light mode) */}
      <div
        className="absolute -top-24 left-1/2 -translate-x-1/2 w-[640px] h-[420px] blur-[120px] rounded-full pointer-events-none opacity-[0.08] dark:opacity-[0.25] z-0 transition-colors duration-700"
        style={{ background: getBookGlowColor(book) }}
      />

      <div className="max-w-6xl mx-auto p-4 sm:p-6 md:p-12 relative z-10 mt-2 md:mt-6">
        {/* Navigation Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-8">
          <ol className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-gray-600 dark:text-gray-400">
            <li>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2 -ml-2 rounded-full text-m3-primary dark:text-m3-primary-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-container-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
              >
                <span className="material-symbols-rounded text-lg" aria-hidden="true">arrow_back</span>
                <span>Wiki</span>
              </Link>
            </li>
            <li aria-hidden="true" className="text-gray-400 dark:text-gray-500">/</li>
            <li>
              <Link
                href="/books"
                className="inline-flex items-center min-h-[36px] px-2 rounded-full text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                Books
              </Link>
            </li>
            <li aria-hidden="true" className="text-gray-400 dark:text-gray-500">/</li>
            <li aria-current="page" className="text-xs font-bold text-gray-900 dark:text-white truncate max-w-[320px] px-1">
              {book.title}
            </li>
          </ol>
        </nav>

        {/* ================= HERO SECTION (BALANCED 3D BOOK + TITLE, DESCRIPTION & LIVE STATS) ================= */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Column: 3D Interactive Model */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center">
            <Book3D book={book} />
          </div>

          {/* Right Column: Title, Credits, Description & Live Stats */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            {/* Title & Devanagari Script */}
            <div>
              <h1
                className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-gray-900 dark:text-white tracking-tight leading-[1.12] text-balance"
                style={{ fontVariationSettings: '"wght" 900, "wdth" 125, "ROND" 40' }}
              >
                {book.title}
              </h1>
              {book.originalTitleDevanagari && (
                <p className="text-base sm:text-lg font-bold text-gray-700 dark:text-gray-300 mt-1.5 tracking-wide">
                  {book.originalTitleDevanagari}
                </p>
              )}
            </div>

            {/* Author, Publisher & Publication Era Pills (never leaves dangling separator dots on wrap) */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-300">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/15 border border-m3-primary/20 dark:border-m3-primary-dark/25 text-gray-900 dark:text-white font-bold">
                <span className="material-symbols-rounded text-sm text-m3-primary dark:text-m3-primary-dark" aria-hidden="true">
                  person
                </span>
                <span>{book.authors.join(", ")}</span>
              </span>
              {book.publisher && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark">
                  <span className="material-symbols-rounded text-sm text-gray-500 dark:text-gray-400" aria-hidden="true">
                    domain
                  </span>
                  <span>{book.publisher}</span>
                </span>
              )}
              {book.publicationYear && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark">
                  <span className="material-symbols-rounded text-sm text-gray-500 dark:text-gray-400" aria-hidden="true">
                    calendar_month
                  </span>
                  <span>Est. {book.publicationYear}</span>
                </span>
              )}
            </div>

            {/* Factual Description integrated cleanly in the hero column */}
            <p className="text-sm sm:text-base text-gray-700 dark:text-gray-300 leading-relaxed font-normal text-pretty">
              {book.description}
            </p>

            {/* Dynamic Live Statistics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 rounded-2xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark overflow-hidden">
              <div className="px-4 py-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 block">
                  Bandishes
                </span>
                <span className="text-xl font-extrabold text-gray-900 dark:text-white tabular-nums">
                  {totalBandishes.toLocaleString()}
                </span>
                {isAdmin && privateCount > 0 ? (
                  <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 block mt-0.5 leading-snug">
                    {publishedCount.toLocaleString()} public · {privateCount.toLocaleString()} private
                  </span>
                ) : (
                  <span className="text-[11px] font-medium text-gray-600 dark:text-gray-400 block mt-0.5 leading-snug">
                    {publishedCount.toLocaleString()} public in database
                  </span>
                )}
              </div>

              <div className="px-4 py-3 border-l border-m3-surface-high/60 dark:border-m3-surface-high-dark/60">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 block">
                  Raags
                </span>
                <span className="text-xl font-extrabold text-gray-900 dark:text-white tabular-nums">
                  {totalRaagsCount.toLocaleString()}
                </span>
                {publicRaagsCount > 0 && publicRaagsCount < totalRaagsCount && (
                  <span className="text-[11px] font-medium text-gray-600 dark:text-gray-400 block mt-0.5 leading-snug">
                    {publicRaagsCount.toLocaleString()} public
                  </span>
                )}
              </div>

              <div className="px-4 py-3 border-t sm:border-t-0 sm:border-l border-m3-surface-high/60 dark:border-m3-surface-high-dark/60">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 block">
                  Taals
                </span>
                <span className="text-xl font-extrabold text-gray-900 dark:text-white tabular-nums">
                  {totalTaalsCount.toLocaleString()}
                </span>
                {publicTaalsCount > 0 && publicTaalsCount < totalTaalsCount && (
                  <span className="text-[11px] font-medium text-gray-600 dark:text-gray-400 block mt-0.5 leading-snug">
                    {publicTaalsCount.toLocaleString()} public
                  </span>
                )}
              </div>

              <div className="px-4 py-3 border-t border-l sm:border-t-0 border-m3-surface-high/60 dark:border-m3-surface-high-dark/60">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 block">
                  Composers
                </span>
                <span className="text-xl font-extrabold text-gray-900 dark:text-white tabular-nums">
                  {totalComposersCount.toLocaleString()}
                </span>
                {publicComposersCount > 0 && publicComposersCount < totalComposersCount && (
                  <span className="text-[11px] font-medium text-gray-600 dark:text-gray-400 block mt-0.5 leading-snug">
                    {publicComposersCount.toLocaleString()} public
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ================= BALANCED EDITORIAL & ACQUISITION SECTION ================= */}
        {(() => {
          const hasQuote = Boolean(book.historicalSignificance);
          const hasLinks = Boolean(book.purchaseLinks && book.purchaseLinks.length > 0);
          const compactComposers = allComposers.length > 0 && allComposers.length <= 6;
          const hasRightCard = hasLinks || compactComposers;

          return (
            <section className="w-full mt-10 space-y-6">
              {(hasQuote || hasRightCard) && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                  {/* Historical Quote Callout */}
                  {hasQuote && (
                    <div
                      className={`${
                        hasRightCard ? "lg:col-span-7" : "lg:col-span-12"
                      } p-6 rounded-3xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-sm text-gray-700 dark:text-gray-300 leading-relaxed flex items-start gap-4`}
                    >
                      <span
                        className="material-symbols-rounded text-2xl text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        format_quote
                      </span>
                      <div className="flex flex-col justify-center gap-2 flex-1 min-w-0">
                        <p className="italic text-sm sm:text-base text-pretty leading-relaxed text-gray-800 dark:text-gray-200">
                          &ldquo;{book.historicalSignificance}&rdquo;
                        </p>
                        {book.citation && (
                          <p className="text-xs font-bold tracking-wide text-gray-600 dark:text-gray-400">
                            — {book.citation}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Purchase Links & Compact Composers Companion Card */}
                  {hasRightCard && (
                    <div
                      className={`${
                        hasQuote ? "lg:col-span-5" : "lg:col-span-12"
                      } p-6 rounded-3xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark flex flex-col justify-between gap-5`}
                    >
                      {hasLinks && book.purchaseLinks && (
                        <div>
                          <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-1.5">
                            <span className="material-symbols-rounded text-sm text-amber-600 dark:text-amber-400" aria-hidden="true">
                              shopping_bag
                            </span>
                            <span>Purchase &amp; Reference Copies</span>
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {book.purchaseLinks.map((link, idx) => {
                              const isPdfOrArchive =
                                link.url.includes("archive.org") ||
                                link.vendor === "archive" ||
                                link.label.toLowerCase().includes("pdf");
                              return (
                                <a
                                  key={`purchase-${idx}`}
                                  href={link.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`group inline-flex items-center gap-2 min-h-[38px] px-3.5 py-1.5 rounded-full border text-xs font-bold hover:-translate-y-0.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                                    isPdfOrArchive
                                      ? "bg-amber-500/10 dark:bg-amber-400/15 text-amber-900 dark:text-amber-200 border-amber-500/40 hover:border-amber-500"
                                      : "bg-m3-surface dark:bg-m3-surface-dark border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:border-m3-primary dark:hover:border-m3-primary-dark"
                                  }`}
                                >
                                  <span
                                    className={`material-symbols-rounded text-sm ${
                                      isPdfOrArchive
                                        ? "text-amber-700 dark:text-amber-400"
                                        : "text-amber-600 dark:text-amber-400"
                                    }`}
                                    aria-hidden="true"
                                  >
                                    {isPdfOrArchive ? "picture_as_pdf" : "open_in_new"}
                                  </span>
                                  <span>{link.label}</span>
                                </a>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {compactComposers && (
                        <div className={hasLinks ? "pt-4 border-t border-m3-surface-high/60 dark:border-m3-surface-high-dark/60" : ""}>
                          <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 block mb-2.5">
                            Composers in this Collection ({allComposers.length})
                          </span>
                          <BookComposerPills
                            composers={allComposers}
                            composerCounts={composerCounts}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Full-width Composer Cloud for large multi-composer compendiums (>6 composers) */}
              {allComposers.length > 6 && (
                <div className="w-full p-5 sm:p-6 rounded-3xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 block mb-3">
                    Composers in this Collection ({allComposers.length})
                  </span>
                  <BookComposerPills
                    composers={allComposers}
                    composerCounts={composerCounts}
                  />
                </div>
              )}
            </section>
          );
        })()}

        {/* ================= BOTTOM CATALOGUE SECTION ================= */}
        <BookCatalogueView
          initialBandishes={clientBandishes}
          bookTitle={book.title}
          userRole={role}
          publishedCount={publishedCount}
          privateCount={privateCount}
          totalCount={totalBandishes}
        />
      </div>
    </main>
  );
}
