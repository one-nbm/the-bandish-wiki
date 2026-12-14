import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/utils/supabase/server";
import { getUserRole } from "@/app/actions";
import { getBookBySlug, getAllKnownBookSlugs, slugifyBookTitle, getBookGlowColor } from "@/data/books";
import { Book3D } from "@/components/Book3D";
import { BookScrollReset } from "@/components/BookScrollReset";
import { BookComposerPills } from "@/components/BookComposerPills";
import {
  BookEditorialBand,
  BookScrollCue,
  BookBackToTopButton,
} from "@/components/BookEditorialBand";
import { fetchAllBandishes } from "@/utils/supabase/fetchAll";
import {
  getCachedPublicBookDetail,
  type CachedBookDetailStatRow,
} from "@/utils/supabase/cachedQueries";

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

  const role = await getUserRole();
  const isAdmin = role === "admin";

  // Query lightweight metadata rows only (no full lyrics payload)
  const cleanBookPrefix = book.title.split(",")[0].trim();

  let fullBookStatsRows: CachedBookDetailStatRow[] = [];

  if (isAdmin) {
    const supabase = await createClient();
    fullBookStatsRows = await fetchAllBandishes<CachedBookDetailStatRow>((from, to, countExact) =>
      supabase
        .from("bandishes")
        .select("raag, taal, composer, is_published", countExact ? { count: "exact" } : undefined)
        .ilike("book", `${cleanBookPrefix}%`)
        .order("id", { ascending: true })
        .range(from, to)
    );
  } else {
    const cached = await getCachedPublicBookDetail(cleanBookPrefix);
    fullBookStatsRows = cached.fullBookStatsRows;
  }

  const publishedStatsRows = fullBookStatsRows.filter((b) => b.is_published !== false);
  const privateStatsRows = fullBookStatsRows.filter((b) => b.is_published === false);
  const visibleStatsRows = isAdmin ? fullBookStatsRows : publishedStatsRows;

  // If there are no visible bandishes and it's not a known curated book, trigger 404
  const isKnownCurated = Boolean(getAllKnownBookSlugs().includes(slugifyBookTitle(slug)));
  if (!isKnownCurated && visibleStatsRows.length === 0) {
    notFound();
  }

  const isValidComposer = (value: string | null | undefined): string | null => {
    const trimmed = value?.trim();
    if (!trimmed) return null;
    const lower = trimmed.toLowerCase();
    if (lower === "unknown" || lower === "n/a" || lower === "none") return null;
    return trimmed;
  };

  // Full-book statistics (actual counts across all catalogued entries)
  const totalBandishes = fullBookStatsRows.length;
  const publishedCount = publishedStatsRows.length;
  const privateCount = privateStatsRows.length;
  const browseableCount = isAdmin ? totalBandishes : publishedCount;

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

  // Composer filter chips remain scoped to rows visible to the current visitor
  const composerCounts: Record<string, number> = {};
  visibleStatsRows.forEach((b) => {
    const comp = isValidComposer(b.composer);
    if (comp) {
      composerCounts[comp] = (composerCounts[comp] || 0) + 1;
    }
  });
  const allComposers = Object.entries(composerCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);

  const bookBrowseParams = new URLSearchParams();
  bookBrowseParams.set("view", "browse");
  bookBrowseParams.append("filter", `book:${cleanBookPrefix}`);
  const browseBookHref = `/?${bookBrowseParams.toString()}`;

  const glowColor = getBookGlowColor(book);
  const hasQuote = Boolean(book.historicalSignificance);
  const hasLinks = Boolean(book.purchaseLinks && book.purchaseLinks.length > 0);
  const compactComposers = allComposers.length > 0 && allComposers.length <= 6;
  const hasRightCol = hasLinks || compactComposers;
  const hasAnyEditorial = hasQuote || hasRightCol || allComposers.length > 6;

  const scrollCueParts: string[] = [];
  if (hasQuote) scrollCueParts.push("Notes");
  if (hasLinks) scrollCueParts.push("editions");
  if (allComposers.length > 0) scrollCueParts.push("composers");
  const scrollCueLabel =
    scrollCueParts.length === 3
      ? "Notes, editions & composers"
      : scrollCueParts.length === 2
        ? `${scrollCueParts[0].charAt(0).toUpperCase() + scrollCueParts[0].slice(1)} & ${scrollCueParts[1]}`
        : scrollCueParts.length === 1
          ? scrollCueParts[0].charAt(0).toUpperCase() + scrollCueParts[0].slice(1)
          : "More about this book";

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
    <main className="min-h-screen bg-transparent relative overflow-x-clip transition-colors duration-500 animate-book-page-fade">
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
        aria-hidden="true"
        className="absolute -top-24 left-1/2 -translate-x-1/2 w-[640px] h-[420px] blur-[120px] rounded-full pointer-events-none opacity-[0.07] dark:opacity-[0.22] z-0 transition-colors duration-700"
        style={{ background: glowColor }}
      />

      {/* ================= SECTION 1 — FULL-VIEWPORT OPEN HERO (MIRRORS WELCOME SCREEN) ================= */}
      <div className="max-w-6xl mx-auto px-4 sm:px-8 md:px-12 pt-3 sm:pt-6 pb-6 sm:pb-8 min-h-[calc(100svh-4.25rem)] sm:min-h-[calc(100vh-4.5rem)] flex flex-col justify-between relative z-10">
        {/* Top Navigation Breadcrumb */}
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-gray-600 dark:text-gray-400">
            <li>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2 -ml-2 rounded-full text-m3-primary dark:text-m3-primary-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-container-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
              >
                <span className="material-symbols-rounded text-[1.1rem]" aria-hidden="true">arrow_back</span>
                <span>Wiki</span>
              </Link>
            </li>
            <li aria-hidden="true" className="text-gray-400 dark:text-gray-500">/</li>
            <li>
              <Link
                href="/books"
                className="inline-flex items-center min-h-[36px] px-2 rounded-full text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-container-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
              >
                Books
              </Link>
            </li>
            <li aria-hidden="true" className="text-gray-400 dark:text-gray-500">/</li>
            <li aria-current="page" className="text-gray-900 dark:text-white truncate max-w-[240px] sm:max-w-[360px] px-1">
              {book.title}
            </li>
          </ol>
        </nav>

        {/* Centered Main Book Showcase */}
        <section className="my-auto py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left Column: 3D Interactive Model */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center">
            <Book3D book={book} />
          </div>

          {/* Right Column: Title, Inline Credits, Description, Primary CTA & Open Stats */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            <div>
              <h1
                className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-gray-900 dark:text-white tracking-tight leading-[1.1] text-balance"
                style={{ fontVariationSettings: '"wght" 900, "wdth" 125, "ROND" 40' }}
              >
                {book.title}
              </h1>
              {book.originalTitleDevanagari && (
                <p className="text-base sm:text-lg font-bold text-gray-700 dark:text-gray-300 mt-2 tracking-wide">
                  {book.originalTitleDevanagari}
                </p>
              )}

              {/* Unboxed Inline Editorial Attribution Line */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-semibold text-gray-600 dark:text-gray-400 mt-3.5">
                <span className="font-bold text-m3-primary dark:text-m3-primary-dark">
                  {book.authors.join(", ")}
                </span>
                {book.publisher && (
                  <>
                    <span aria-hidden="true" className="opacity-40 select-none">·</span>
                    <span className="text-gray-800 dark:text-gray-200">{book.publisher}</span>
                  </>
                )}
                {book.publicationYear && (
                  <>
                    <span aria-hidden="true" className="opacity-40 select-none">·</span>
                    <span className="tabular-nums">{book.publicationYear}</span>
                  </>
                )}
              </div>
            </div>

            {/* Factual Description */}
            <p className="text-sm sm:text-base text-gray-700 dark:text-gray-300 leading-relaxed font-normal text-pretty max-w-[65ch]">
              {book.description}
            </p>

            {/* Primary Archive CTA (Links to main search pre-filtered to this book) */}
            <div className="flex flex-wrap items-center gap-4">
              {browseableCount > 0 ? (
                <Link
                  href={browseBookHref}
                  className="group inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 text-sm font-bold hover:opacity-90 hover:-translate-y-0.5 active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
                >
                  <span className="material-symbols-rounded text-[1.15rem]" aria-hidden="true">
                    library_music
                  </span>
                  <span className="tabular-nums">
                    Browse {browseableCount.toLocaleString()} bandish{browseableCount !== 1 ? "es" : ""} in this book
                  </span>
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-200 group-hover:translate-x-0.5"
                  >
                    →
                  </span>
                </Link>
              ) : (
                <Link
                  href="/?view=browse"
                  className="group inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white text-sm font-bold hover:border-m3-primary/40 dark:hover:border-m3-primary-dark/40 hover:-translate-y-0.5 active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
                >
                  <span>Browse full archive</span>
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-200 group-hover:translate-x-0.5"
                  >
                    →
                  </span>
                </Link>
              )}
            </div>

            {/* Open Unboxed Live Statistics Strip (hairline top rule only, zero enclosing box) */}
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-5 pt-5 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark">
              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Bandishes
                </dt>
                <dd className="text-2xl sm:text-[1.65rem] font-extrabold text-gray-900 dark:text-white tabular-nums leading-tight mt-0.5">
                  {totalBandishes.toLocaleString()}
                </dd>
                {isAdmin && privateCount > 0 ? (
                  <dd className="text-xs font-semibold text-amber-800 dark:text-amber-300 mt-0.5 leading-snug tabular-nums">
                    {publishedCount.toLocaleString()} public · {privateCount.toLocaleString()} drafts
                  </dd>
                ) : (
                  <dd className="text-xs font-medium text-gray-600 dark:text-gray-400 mt-0.5 leading-snug tabular-nums">
                    {publishedCount.toLocaleString()} published
                  </dd>
                )}
              </div>

              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Raags
                </dt>
                <dd className="text-2xl sm:text-[1.65rem] font-extrabold text-gray-900 dark:text-white tabular-nums leading-tight mt-0.5">
                  {totalRaagsCount.toLocaleString()}
                </dd>
                {publicRaagsCount > 0 && publicRaagsCount < totalRaagsCount && (
                  <dd className="text-xs font-medium text-gray-600 dark:text-gray-400 mt-0.5 leading-snug tabular-nums">
                    {publicRaagsCount.toLocaleString()} published
                  </dd>
                )}
              </div>

              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Taals
                </dt>
                <dd className="text-2xl sm:text-[1.65rem] font-extrabold text-gray-900 dark:text-white tabular-nums leading-tight mt-0.5">
                  {totalTaalsCount.toLocaleString()}
                </dd>
                {publicTaalsCount > 0 && publicTaalsCount < totalTaalsCount && (
                  <dd className="text-xs font-medium text-gray-600 dark:text-gray-400 mt-0.5 leading-snug tabular-nums">
                    {publicTaalsCount.toLocaleString()} published
                  </dd>
                )}
              </div>

              <div>
                <dt className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Composers
                </dt>
                <dd className="text-2xl sm:text-[1.65rem] font-extrabold text-gray-900 dark:text-white tabular-nums leading-tight mt-0.5">
                  {totalComposersCount.toLocaleString()}
                </dd>
                {publicComposersCount > 0 && publicComposersCount < totalComposersCount && (
                  <dd className="text-xs font-medium text-gray-600 dark:text-gray-400 mt-0.5 leading-snug tabular-nums">
                    {publicComposersCount.toLocaleString()} published
                  </dd>
                )}
              </div>
            </dl>
          </div>
        </section>

        {/* Quiet Bottom Strip of Section 1 (mirrors WelcomeScreen hero footer) */}
        <div className="pt-4 border-t border-m3-surface-high/60 dark:border-m3-surface-high-dark/60 flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/books"
            className="inline-flex items-center gap-1.5 min-h-[44px] text-xs sm:text-sm font-semibold text-gray-600 dark:text-gray-400 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
          >
            <span aria-hidden="true">←</span>
            <span>All books</span>
          </Link>

          {hasAnyEditorial && <BookScrollCue label={scrollCueLabel} />}
        </div>
      </div>

      {/* ================= SECTION 2 — FULL-BLEED EDITORIAL BAND WITH POINTER GLOW ================= */}
      {hasAnyEditorial && (
        <BookEditorialBand glowColor={glowColor}>
          <div className="max-w-6xl mx-auto px-4 sm:px-8 md:px-12 py-14 sm:py-20 lg:py-24 space-y-12">
            {(hasQuote || hasRightCol) && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
                {/* Open Editorial Pull-Quote */}
                {hasQuote && (
                  <figure
                    className={`${
                      hasRightCol ? "lg:col-span-7" : "lg:col-span-12"
                    } flex items-start gap-4 self-center`}
                  >
                    <span
                      className="material-symbols-rounded text-3xl text-m3-tertiary dark:text-m3-tertiary-dark shrink-0 -mt-0.5"
                      aria-hidden="true"
                    >
                      format_quote
                    </span>
                    <div className="flex flex-col gap-3.5 flex-1 min-w-0">
                      <blockquote className="italic text-xl sm:text-2xl text-pretty leading-relaxed text-gray-900 dark:text-gray-100">
                        &ldquo;{book.historicalSignificance}&rdquo;
                      </blockquote>
                      {book.citation && (
                        <figcaption className="text-xs sm:text-sm font-semibold tracking-wide text-gray-600 dark:text-gray-400">
                          — {book.citation}
                        </figcaption>
                      )}
                    </div>
                  </figure>
                )}

                {/* Open Companion Column (Hairline Rule Only, Zero Enclosing Card) */}
                {hasRightCol && (
                  <div
                    className={`${
                      hasQuote
                        ? "lg:col-span-5 pt-8 border-t lg:pt-0 lg:border-t-0 lg:border-l lg:pl-12 border-m3-primary/15 dark:border-m3-surface-high-dark"
                        : "lg:col-span-12"
                    } flex flex-col justify-center gap-8 self-stretch`}
                  >
                    {hasLinks && book.purchaseLinks && (
                      <div>
                        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-3 flex items-center gap-1.5">
                          <span className="material-symbols-rounded text-base text-m3-tertiary dark:text-m3-tertiary-dark" aria-hidden="true">
                            shopping_bag
                          </span>
                          <span>Purchase &amp; Reference Copies</span>
                        </h2>
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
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
                                className="group inline-flex items-center gap-1.5 min-h-[40px] text-sm font-bold text-gray-900 dark:text-gray-100 hover:text-m3-primary dark:hover:text-m3-primary-dark underline decoration-m3-primary/35 dark:decoration-m3-primary-dark/35 hover:decoration-m3-primary dark:hover:decoration-m3-primary-dark underline-offset-4 transition-colors cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
                              >
                                <span
                                  className="material-symbols-rounded text-base text-m3-tertiary dark:text-m3-tertiary-dark shrink-0"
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
                      <div className={hasLinks ? "pt-7 border-t border-m3-primary/15 dark:border-m3-surface-high-dark" : ""}>
                        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-3 tabular-nums">
                          Composers in this Collection ({allComposers.length})
                        </h2>
                        <BookComposerPills
                          bookFilterValue={cleanBookPrefix}
                          composers={allComposers}
                          composerCounts={composerCounts}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Full-width Open Composer Strip for large multi-composer compendiums (>6 composers) */}
            {allComposers.length > 6 && (
              <div className={hasQuote || hasRightCol ? "pt-8 border-t border-m3-primary/15 dark:border-m3-surface-high-dark" : ""}>
                <h2 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-3 tabular-nums">
                  Composers in this Collection ({allComposers.length})
                </h2>
                <BookComposerPills
                  bookFilterValue={cleanBookPrefix}
                  composers={allComposers}
                  composerCounts={composerCounts}
                />
              </div>
            )}

            {/* Editorial Footer Row */}
            <div className="pt-8 border-t border-m3-primary/15 dark:border-m3-surface-high-dark flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                {browseableCount > 0 && (
                  <Link
                    href={browseBookHref}
                    className="group inline-flex items-center gap-1.5 min-h-[40px] text-xs sm:text-sm font-bold text-m3-primary dark:text-m3-primary-dark hover:underline underline-offset-4 transition-colors rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
                  >
                    <span className="tabular-nums">
                      Search {browseableCount.toLocaleString()} bandish{browseableCount !== 1 ? "es" : ""} in archive
                    </span>
                    <span
                      aria-hidden="true"
                      className="transition-transform duration-200 group-hover:translate-x-0.5"
                    >
                      →
                    </span>
                  </Link>
                )}
                <Link
                  href="/books"
                  className="inline-flex items-center gap-1.5 min-h-[40px] text-xs sm:text-sm font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
                >
                  <span>Browse all books</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
              <BookBackToTopButton />
            </div>
          </div>
        </BookEditorialBand>
      )}
    </main>
  );
}
