import { createClient } from "@/utils/supabase/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProvenanceBadge, BandishSourceType } from "@/components/ProvenanceBadge";
import { BandishScanViewer } from "@/components/BandishScanViewer";
import { BookLinkButton } from "@/components/BookLinkButton";
import BandishLyricsViewer from "./BandishLyricsViewer";
import RenditionsSectionClient from "./RenditionsSectionClient";
import HeroListenButton from "./HeroListenButton";
import OcrCorrectionModal from "./OcrCorrectionModal";
import { BandishRendition } from "./RenditionFormModal";

import type { Metadata } from "next";
import { getUserRole, type BandishLyricVersion } from "@/app/actions";
import { getRecommendedBandishes } from "@/lib/recommendations";
import { formatGharanaDisplay } from "@/utils/traditionFormatters";
import { getBookBySlug, slugifyBookTitle } from "@/data/books";

interface BandishRecord {
  id: string;
  title: string;
  raag: string;
  raag_ang?: string | null;
  taal?: string | null;
  lay?: string | string[] | null;
  composer?: string | null;
  tradition?: string | string[] | null;
  book?: string | null;
  contributor?: string | null;
  is_published?: boolean | null;
  source_type?: BandishSourceType;
  scan_image_url?: string | null;
  source_page?: string | null;
  lyrics?: {
    devanagari?: string | null;
    english?: string | null;
  } | null;
  lyric_versions?: BandishLyricVersion[] | null;
  youtube_renditions?: BandishRendition[] | null;
}

interface RelatedBandishTitleRow {
  id: string;
  title: string;
}

function formatLayDisplay(lay: string | string[] | null | undefined): string | null {
  if (!lay) return null;
  const parts = (Array.isArray(lay) ? lay : [lay])
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && item.toLowerCase() !== "unknown");
  return parts.length > 0 ? parts.join(", ") : null;
}

export async function generateStaticParams() {
  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
  const { data: bandishes } = await supabase.from("bandishes").select("id");
  return (bandishes || []).map((b) => ({ id: b.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from("bandishes")
    .select("*")
    .eq("id", id)
    .single();
  const bandish = data as BandishRecord | null;

  if (!bandish) return { title: "Not Found | The Bandish Wiki" };

  const canonicalUrl = `https://bandish-wiki.vercel.app/bandish/${id}`;
  const taalLabel = bandish.taal?.trim() || "Hindustani Classical";
  const composerLabel =
    bandish.composer && bandish.composer.toLowerCase() !== "unknown"
      ? bandish.composer
      : "Traditional";
  const excerpt = bandish.lyrics?.english?.trim().substring(0, 120) || "";
  const description = `Learn the ${taalLabel} bandish composed by ${composerLabel}.${
    excerpt ? ` ${excerpt}...` : ""
  }`;

  return {
    title: `${bandish.title} - ${bandish.raag}${
      bandish.taal ? ` (${bandish.taal})` : ""
    } | The Bandish Wiki`,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `${bandish.title} - ${bandish.raag} | The Bandish Wiki`,
      description,
      url: canonicalUrl,
      type: "music.song",
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function BandishPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("bandishes")
    .select("*")
    .eq("id", id)
    .single();

  const bandish = data as BandishRecord | null;

  if (error || !bandish) {
    notFound();
  }

  const raagName = bandish.raag?.trim() || "Unknown Raag";
  const raagSlug = raagName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
  const role = await getUserRole();
  const isAdmin = role === "admin";

  if (bandish.is_published === false && !isAdmin) {
    notFound();
  }

  const renditions: BandishRendition[] = Array.isArray(bandish.youtube_renditions)
    ? bandish.youtube_renditions
    : [];

  const layDisplay = formatLayDisplay(bandish.lay);
  const taalDisplay =
    bandish.taal &&
    bandish.taal.trim().length > 0 &&
    !["unknown", "n/a"].includes(bandish.taal.trim().toLowerCase())
      ? bandish.taal.trim()
      : null;
  const composerDisplay =
    bandish.composer &&
    bandish.composer.trim().length > 0 &&
    !["unknown", "n/a"].includes(bandish.composer.trim().toLowerCase())
      ? bandish.composer.trim()
      : null;
  const traditionString = Array.isArray(bandish.tradition)
    ? bandish.tradition.join(", ")
    : bandish.tradition ?? undefined;
  const traditionList = formatGharanaDisplay(traditionString);

  // Schema.org Structured Data
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "MusicComposition",
    name: bandish.title,
    composer: composerDisplay
      ? { "@type": "Person", name: composerDisplay }
      : undefined,
    inLanguage: "hi",
    genre: "Hindustani Classical",
    musicalKey: raagName,
    timeRequired: bandish.taal || undefined,
    description: `${bandish.title} is a ${
      bandish.taal || "classical"
    } composition in Raag ${raagName}.`,
    lyrics:
      bandish.lyrics?.devanagari || bandish.lyrics?.english
        ? {
            "@type": "CreativeWork",
            text: [bandish.lyrics?.devanagari, bandish.lyrics?.english]
              .filter(Boolean)
              .join("\n\n"),
          }
        : undefined,
    url: `https://bandish-wiki.vercel.app/bandish/${bandish.id}`,
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://bandish-wiki.vercel.app",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: `Raag ${raagName}`,
        item: `https://bandish-wiki.vercel.app/raag/${raagSlug}`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: bandish.title,
        item: `https://bandish-wiki.vercel.app/bandish/${bandish.id}`,
      },
    ],
  };

  // Fetch IDs for medley rendition bandish links
  const allRenditionTitles: string[] = Array.from(
    new Set(renditions.flatMap((r) => r.bandishes || []))
  );

  const titleToIdMap: Record<string, string> = {};
  if (allRenditionTitles.length > 0) {
    const { data: relatedBandishes } = await supabase
      .from("bandishes")
      .select("id, title")
      .in("title", allRenditionTitles);

    if (relatedBandishes) {
      (relatedBandishes as RelatedBandishTitleRow[]).forEach((b) => {
        titleToIdMap[b.title] = b.id;
      });
    }
  }

  // Fetch candidate pool and raags for recommendations
  let candidatesQuery = supabase
    .from("bandishes")
    .select(
      "id, title, raag, taal, lay, composer, tradition, youtube_renditions, is_published"
    );
  if (!isAdmin) {
    candidatesQuery = candidatesQuery.neq("is_published", false);
  }

  const [candidatesRes, raagsRes] = await Promise.all([
    candidatesQuery,
    supabase.from("raags").select("name, thaat"),
  ]);

  const raagToThaatMap: Record<string, string> = {};
  if (raagsRes.data) {
    for (const r of raagsRes.data) {
      if (r.name && r.thaat) {
        raagToThaatMap[r.name.trim().toLowerCase()] = r.thaat.trim();
      }
    }
  }

  const recommendations = getRecommendedBandishes(
    {
      id: bandish.id,
      title: bandish.title,
      raag: raagName,
      taal: taalDisplay || "",
      lay: bandish.lay ?? undefined,
      composer: bandish.composer ?? undefined,
      tradition: traditionString,
      youtube_renditions: renditions,
    },
    candidatesRes.data || [],
    raagToThaatMap,
    3
  );

  const bookMetadata =
    bandish.book && bandish.book.trim()
      ? getBookBySlug(slugifyBookTitle(bandish.book), bandish.book)
      : null;

  return (
    <main className="min-h-screen bg-transparent relative">
      {/* Schema.org Structured Data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />

      {/* Ambient Background Glow (Pulled up to bleed behind the transparent navbar) */}
      <div
        aria-hidden="true"
        className="absolute -top-24 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-m3-primary/20 dark:bg-m3-primary-dark/10 blur-[100px] rounded-full pointer-events-none opacity-50"
      />

      <div className="max-w-5xl mx-auto p-6 md:p-12 relative z-10 mt-4 md:mt-8">
        {/* Visible Breadcrumb Trail matching JSON-LD */}
        <nav
          aria-label="Breadcrumb"
          className="mb-8 animate-page-enter"
        >
          <ol className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-gray-600 dark:text-gray-400">
            <li>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2 -ml-2 rounded-full text-m3-primary dark:text-m3-primary-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-container-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
              >
                <span className="material-symbols-rounded text-[1.1rem]" aria-hidden="true">
                  arrow_back
                </span>
                <span>Wiki</span>
              </Link>
            </li>
            <li aria-hidden="true" className="text-gray-400 dark:text-gray-500">
              /
            </li>
            <li>
              <Link
                href={`/raag/${raagSlug}`}
                className="inline-flex items-center min-h-[36px] px-2 rounded-full text-m3-secondary dark:text-m3-secondary-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-secondary"
              >
                Raag {raagName}
              </Link>
            </li>
            <li aria-hidden="true" className="text-gray-400 dark:text-gray-500">
              /
            </li>
            <li
              aria-current="page"
              className="text-gray-800 dark:text-gray-200 truncate max-w-[220px] sm:max-w-xs px-1"
            >
              {bandish.title}
            </li>
          </ol>
        </nav>

        {/* Hero Header */}
        <header className="mb-10 animate-page-enter animate-page-delay-1">
          {bandish.is_published === false && (
            <div className="mb-4">
              <span className="inline-flex items-center gap-1.5 bg-amber-500/10 dark:bg-amber-400/10 text-amber-800 dark:text-amber-300 border border-amber-500/30 dark:border-amber-400/30 px-4 py-1.5 rounded-full text-xs font-bold tracking-wider uppercase">
                <span className="material-symbols-rounded text-sm" aria-hidden="true">
                  lock
                </span>
                Admin Only Preview
              </span>
            </div>
          )}

          <h1
            className="text-4xl md:text-5xl font-bold text-gray-900 dark:text-white mb-6 tracking-tight leading-tight"
            style={{ fontVariationSettings: '"wght" 900, "wdth" 141, "ROND" 50' }}
          >
            {bandish.title}
          </h1>

          {/* Structured Musical Metadata Strip (Raag · Taal · Lay · Composer · Gharana) */}
          <div className="flex flex-wrap items-center gap-2.5 mb-5">
            <Link
              href={`/raag/${raagSlug}`}
              className="group inline-flex items-center gap-1.5 bg-m3-secondary/10 hover:bg-m3-secondary/20 dark:bg-m3-secondary-dark/15 dark:hover:bg-m3-secondary-dark/25 text-m3-secondary dark:text-m3-secondary-dark border border-m3-secondary/25 dark:border-m3-secondary-dark/30 px-4 min-h-[40px] rounded-full text-sm font-bold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-secondary"
            >
              <span>Raag {raagName}</span>
              <span
                className="material-symbols-rounded text-[1rem] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden="true"
              >
                arrow_outward
              </span>
            </Link>

            {bandish.raag_ang && bandish.raag_ang.trim() && (
              <span
                title={`Melodic ang / variant within Raag ${raagName}`}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/20 dark:border-m3-primary-dark/25 text-sm font-bold"
              >
                <span>{bandish.raag_ang.trim()}</span>
              </span>
            )}

            {(taalDisplay || layDisplay) && (
              <div className="inline-flex flex-wrap items-center gap-2 px-4 min-h-[40px] rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-sm font-semibold text-gray-800 dark:text-gray-200">
                {taalDisplay && <span>{taalDisplay}</span>}
                {taalDisplay && layDisplay && (
                  <span aria-hidden="true" className="text-gray-400 dark:text-gray-500">
                    ·
                  </span>
                )}
                {layDisplay && (
                  <span className="text-gray-700 dark:text-gray-300">{layDisplay}</span>
                )}
              </div>
            )}

            {composerDisplay && (
              <span className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-full bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 text-m3-tertiary dark:text-m3-tertiary-dark border border-m3-tertiary/20 dark:border-m3-tertiary-dark/25 text-sm font-bold">
                {composerDisplay}
              </span>
            )}

            {traditionList.map((g, i) => (
              <span
                key={`tradition-${i}`}
                className="inline-flex items-center px-4 min-h-[40px] rounded-full bg-m3-surface-high/60 dark:bg-m3-surface-high-dark text-gray-800 dark:text-gray-200 border border-m3-surface-high dark:border-m3-surface-high-dark text-sm font-semibold"
              >
                {g}
              </span>
            ))}
          </div>

          {/* Primary Action & Provenance Row */}
          <div className="flex flex-wrap items-center gap-3">
            <HeroListenButton
              renditionCount={renditions.length}
              firstArtist={renditions[0]?.artist}
            />

            <ProvenanceBadge
              sourceType={bandish.source_type}
              scanAnchorHref={bandish.scan_image_url ? "#source-scan" : undefined}
            />

            {/* If OCR bandish has no scan image, expose correction modal directly here */}
            {bandish.source_type === "ocr" && !bandish.scan_image_url && (
              <OcrCorrectionModal
                bandishId={bandish.id}
                bandishTitle={bandish.title}
                initialDevanagari={bandish.lyrics?.devanagari || ""}
                initialEnglish={bandish.lyrics?.english || ""}
                userRole={role}
              />
            )}
          </div>
        </header>

        {/* Lyrics Section with Script Switcher, Optional Alternate Versions & Riyaz Font Scaler */}
        <BandishLyricsViewer
          bandishId={bandish.id}
          bandishTitle={bandish.title}
          primarySourceLabel={bandish.book}
          devanagari={bandish.lyrics?.devanagari}
          english={bandish.lyrics?.english}
          initialVersions={
            Array.isArray(bandish.lyric_versions) ? bandish.lyric_versions : []
          }
          userRole={role}
        />

        {/* Original Book Scan Section (for OCR-scanned bandishes) */}
        {bandish.scan_image_url && (
          <section
            id="source-scan"
            className="mt-16 pt-12 border-t border-m3-surface-high dark:border-m3-surface-high-dark animate-page-enter animate-page-delay-3 scroll-mt-28"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
                <span
                  className="material-symbols-rounded text-amber-600 dark:text-amber-400 text-[1.8rem]"
                  aria-hidden="true"
                >
                  document_scanner
                </span>
                <span>Original Book Scan</span>
              </h2>

              <OcrCorrectionModal
                bandishId={bandish.id}
                bandishTitle={bandish.title}
                initialDevanagari={bandish.lyrics?.devanagari || ""}
                initialEnglish={bandish.lyrics?.english || ""}
                userRole={role}
              />
            </div>

            <BandishScanViewer
              scanImageUrl={bandish.scan_image_url}
              bookTitle={bandish.book}
              sourcePage={bandish.source_page}
              bandishTitle={bandish.title}
              lyrics={bandish.lyrics}
            />
          </section>
        )}

        {/* Audio-First Notable Renditions Section + Dockable Inline Player */}
        <RenditionsSectionClient
          bandish={{
            id: bandish.id,
            title: bandish.title,
            youtube_renditions: renditions,
          }}
          renditions={renditions}
          titleToIdMap={titleToIdMap}
          role={role}
        />

        {/* Source Book Section (Only rendered when a book exists) */}
        {bandish.book && bandish.book.trim() && bookMetadata && (
          <section className="mt-16 pt-12 border-t border-m3-surface-high dark:border-m3-surface-high-dark animate-page-enter animate-page-delay-3">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
                <span
                  className="material-symbols-rounded text-amber-600 dark:text-amber-400 text-[1.8rem]"
                  aria-hidden="true"
                >
                  menu_book
                </span>
                <span>Source Book</span>
              </h2>
            </div>

            <BookLinkButton bookTitle={bandish.book} book={bookMetadata} />
          </section>
        )}

        {/* Bandishes You Might Like Section */}
        {recommendations.length > 0 && (
          <section className="mt-16 pt-12 border-t border-m3-surface-high dark:border-m3-surface-high-dark animate-page-enter animate-page-delay-4">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
                <span
                  className="material-symbols-rounded text-m3-primary dark:text-m3-primary-dark text-[1.8rem]"
                  aria-hidden="true"
                >
                  auto_awesome
                </span>
                <span>Bandishes You Might Like</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {recommendations.map(({ bandish: rec, reasonBadge }) => {
                const recRaagSlug = rec.raag
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/(^-|-$)+/g, "");
                const renditionCount = rec.youtube_renditions?.length ?? 0;
                const recLayText = formatLayDisplay(rec.lay);

                return (
                  <article
                    key={rec.id}
                    className="group relative bg-white dark:bg-m3-surface-container-dark p-6 rounded-[2rem] border border-m3-surface-high dark:border-m3-surface-high-dark flex flex-col justify-between transition-all duration-300 ease-[cubic-bezier(0.2,0,0,1)] hover:-translate-y-1 hover:border-m3-primary/50 dark:hover:border-m3-primary-dark/50 overflow-hidden"
                  >
                    {/* Bandish Title & Details */}
                    <div className="flex-1 min-w-0">
                      <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2 leading-snug group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors">
                        <Link
                          href={`/bandish/${rec.id}`}
                          aria-label={`View ${rec.title} in Raag ${rec.raag}`}
                          className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                        >
                          <span className="absolute inset-0 z-10" aria-hidden="true" />
                          {rec.title}
                        </Link>
                      </h3>

                      {/* Raag link and Composer */}
                      <div className="flex flex-wrap items-center gap-2 mb-3 text-xs font-semibold">
                        <Link
                          href={`/raag/${recRaagSlug}`}
                          className="group/raag relative z-20 inline-flex items-center gap-1 text-m3-secondary dark:text-m3-secondary-dark font-bold rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-secondary"
                        >
                          <span className="group-hover/raag:underline">{rec.raag}</span>
                          <span
                            className="material-symbols-rounded text-[0.85rem] transition-transform duration-200 group-hover/raag:translate-x-0.5 group-hover/raag:-translate-y-0.5"
                            aria-hidden="true"
                          >
                            arrow_outward
                          </span>
                        </Link>
                        {rec.composer && rec.composer.toLowerCase() !== "unknown" && (
                          <>
                            <span aria-hidden="true" className="text-gray-400 dark:text-gray-500">
                              •
                            </span>
                            <span className="text-gray-600 dark:text-gray-400 truncate max-w-[170px]">
                              {rec.composer}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Always-accessible Recommendation Reason Badge */}
                      <div className="mb-4">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold tracking-wide bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/20 dark:border-m3-primary-dark/25 max-w-full">
                          <span
                            className="material-symbols-rounded text-[0.95rem] shrink-0"
                            aria-hidden="true"
                          >
                            {reasonBadge.icon}
                          </span>
                          <span className="truncate">{reasonBadge.label}</span>
                        </span>
                      </div>
                    </div>

                    {/* Bottom Metadata Bar (Taal, Lay, Rendition Count) */}
                    <div className="pt-4 mt-1 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark flex items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        {rec.taal && (
                          <span className="bg-m3-surface-container dark:bg-m3-surface-dark px-2.5 py-1 rounded-full font-bold text-gray-800 dark:text-gray-200 border border-m3-surface-high dark:border-m3-surface-high-dark">
                            {rec.taal}
                          </span>
                        )}
                        {recLayText && (
                          <span className="bg-m3-surface-high/60 dark:bg-m3-surface-high-dark px-2.5 py-1 rounded-full font-bold text-gray-700 dark:text-gray-300">
                            {recLayText}
                          </span>
                        )}
                      </div>

                      {renditionCount > 0 && (
                        <div
                          className="flex items-center gap-1 text-gray-600 dark:text-gray-400 font-bold shrink-0"
                          title={`${renditionCount} rendition${
                            renditionCount !== 1 ? "s" : ""
                          }`}
                        >
                          <span
                            className="material-symbols-rounded text-[1rem]"
                            style={{ fontVariationSettings: '"FILL" 1' }}
                            aria-hidden="true"
                          >
                            play_circle
                          </span>
                          <span>{renditionCount}</span>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Contributor Footer */}
        <footer className="mt-16 pt-8 text-center border-t border-m3-surface-high dark:border-m3-surface-high-dark">
          <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
            Contributed by: {bandish.contributor || "Anonymous"}
          </p>
        </footer>
      </div>
    </main>
  );
}
