import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/utils/supabase/server";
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

  // Query all bandishes matching this book in Supabase to determine the true statistics
  const cleanBookPrefix = book.title.split(",")[0].trim();
  const allBandishes = await fetchAllBandishes((from, to, countExact) => {
    let q = supabase
      .from("bandishes")
      .select("id, title, raag, raag_ang, taal, composer, tradition, lyrics, youtube_renditions, is_published, lay, book, source_type, scan_image_url, source_page", countExact ? { count: 'exact' } : undefined)
      .ilike("book", `${cleanBookPrefix}%`);
    if (!isAdmin) {
      q = q.neq("is_published", false);
    }
    return q.range(from, to);
  });

  // If there are no bandishes and it's not a known curated book, trigger 404
  const isKnownCurated = Boolean(getAllKnownBookSlugs().includes(slugifyBookTitle(slug)));
  if (!isKnownCurated && allBandishes.length === 0) {
    notFound();
  }

  // Count breakdown for admin vs public
  const publishedBandishes = allBandishes.filter((b) => b.is_published !== false);
  const privateBandishes = allBandishes.filter((b) => b.is_published === false);
  const publishedCount = publishedBandishes.length;
  const privateCount = privateBandishes.length;
  const visibleBandishesForStats = isAdmin ? allBandishes : publishedBandishes;
  const totalBandishes = visibleBandishesForStats.length;

  const clientBandishes = visibleBandishesForStats;

  // True statistics scoped to visible compositions for current role
  const uniqueRaags = Array.from(new Set(visibleBandishesForStats.map((b) => b.raag).filter(Boolean)));
  const uniqueTaals = Array.from(new Set(visibleBandishesForStats.map((b) => b.taal).filter(Boolean)));
  const composerCounts: Record<string, number> = {};
  visibleBandishesForStats.forEach((b) => {
    const comp = b.composer?.trim();
    if (
      comp &&
      comp.toLowerCase() !== "unknown" &&
      comp.toLowerCase() !== "n/a" &&
      comp.toLowerCase() !== "none"
    ) {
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

        {/* ================= HERO SECTION (BALANCED 3D & CORE METADATA) ================= */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Column: 3D Interactive Model */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center">
            <Book3D book={book} />
          </div>

          {/* Right Column: Book Intel, Stats, Authors & Purchase Hub */}
          <div className="lg:col-span-7 flex flex-col gap-5">

            {/* Title & Devanagari Script */}
            <div>
              <h1
                className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-gray-900 dark:text-white tracking-tight leading-[1.15] text-balance"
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

            {/* Author & Publisher Credits */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-gray-700 dark:text-gray-300">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-rounded text-base text-m3-primary dark:text-m3-primary-dark" aria-hidden="true">
                  person
                </span>
                <span className="font-bold text-gray-900 dark:text-white">
                  {book.authors.join(", ")}
                </span>
              </div>
              {book.publisher && (
                <>
                  <span aria-hidden="true" className="text-gray-400 dark:text-gray-600">•</span>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 dark:text-gray-300">
                    <span className="material-symbols-rounded text-sm" aria-hidden="true">domain</span>
                    <span>{book.publisher}</span>
                  </div>
                </>
              )}
              {book.publicationYear && (
                <>
                  <span aria-hidden="true" className="text-gray-400 dark:text-gray-600">•</span>
                  <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                    Est. {book.publicationYear}
                  </span>
                </>
              )}
            </div>

            {/* Dynamic Live Statistics Pill Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-2xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark">
              <div className="px-3 py-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 block">
                  Bandishes
                </span>
                <span className="text-xl font-extrabold text-gray-900 dark:text-white">
                  {totalBandishes}
                </span>
                {isAdmin && privateCount > 0 ? (
                  <span className="text-xs font-semibold text-amber-800 dark:text-amber-300 block mt-0.5 whitespace-nowrap">
                    {publishedCount} public · {privateCount} private
                  </span>
                ) : (
                  <span className="text-xs font-medium text-gray-600 dark:text-gray-400 block mt-0.5 whitespace-nowrap">
                    {publishedCount} public
                  </span>
                )}
              </div>

              <div className="px-3 py-1.5 border-l border-m3-surface-high/60 dark:border-m3-surface-high-dark/60">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 block">
                  Raags
                </span>
                <span className="text-xl font-extrabold text-gray-900 dark:text-white">
                  {uniqueRaags.length}
                </span>
              </div>

              <div className="px-3 py-1.5 border-l border-m3-surface-high/60 dark:border-m3-surface-high-dark/60">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 block">
                  Taals
                </span>
                <span className="text-xl font-extrabold text-gray-900 dark:text-white">
                  {uniqueTaals.length}
                </span>
              </div>

              <div className="px-3 py-1.5 border-l border-m3-surface-high/60 dark:border-m3-surface-high-dark/60">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 block">
                  Composers
                </span>
                <span className="text-xl font-extrabold text-gray-900 dark:text-white">
                  {Object.keys(composerCounts).length}
                </span>
              </div>
            </div>

            {/* Purchase & Acquisition Hub (Rendered only when valid reference/purchase links exist) */}
            {book.purchaseLinks && book.purchaseLinks.length > 0 && (
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-2 flex items-center gap-1.5">
                  <span className="material-symbols-rounded text-sm" aria-hidden="true">shopping_bag</span>
                  Purchase &amp; Reference Copies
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
                        className={`group inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-full border text-xs sm:text-sm font-bold hover:-translate-y-0.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                          isPdfOrArchive
                            ? "bg-amber-500/10 dark:bg-amber-400/15 text-amber-900 dark:text-amber-200 border-amber-500/40 hover:border-amber-500"
                            : "bg-white dark:bg-m3-surface-container-dark border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 hover:border-m3-primary dark:hover:border-m3-primary-dark"
                        }`}
                      >
                        <span
                          className={`material-symbols-rounded text-base ${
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
          </div>
        </section>

        {/* ================= FULL-WIDTH EDITORIAL CONTEXT ================= */}
        <section className="w-full mt-10 space-y-6">
          {/* Factual Description (constrained measure ~68ch for editorial readability) */}
          <p className="max-w-[58ch] text-base sm:text-lg text-gray-800 dark:text-gray-200 leading-relaxed font-normal text-pretty">
            {book.description}
          </p>

          {/* Historical Quote Callout */}
          {book.historicalSignificance && (
            <div className="max-w-[74ch] p-5 sm:p-6 rounded-2xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-sm text-gray-700 dark:text-gray-300 leading-relaxed flex items-start gap-4">
              <span className="material-symbols-rounded text-2xl text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true">
                format_quote
              </span>
              <div className="flex flex-col gap-1.5 flex-1">
                <p className="italic text-sm sm:text-base text-pretty">
                  &ldquo;{book.historicalSignificance}&rdquo;
                </p>
                {book.citation && (
                  <p className="text-xs font-bold tracking-wide text-gray-600 dark:text-gray-400 mt-0.5">
                    — {book.citation}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Composers in this book */}
          {allComposers.length > 0 && (
            <div className="w-full">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 block mb-2.5">
                Composers in this Collection ({allComposers.length})
              </span>
              <BookComposerPills
                composers={allComposers}
                composerCounts={composerCounts}
              />
            </div>
          )}
        </section>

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
