import { createClient } from "@/utils/supabase/server";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ProvenanceBadge, BandishSourceType } from "@/components/ProvenanceBadge";
import { PageBreadcrumbs } from "@/components/PageBreadcrumbs";
import { BandishSymbol } from "@/components/WikiIcon";
import HeroSamayBackdrop from "@/components/HeroSamayBackdrop";
import { BookEditorialBand, BookBackToTopButton } from "@/components/BookEditorialBand";
import BandishLyricsViewer from "./BandishLyricsViewer";
import RenditionsSectionClient from "./RenditionsSectionClient";
import HeroListenButton from "./HeroListenButton";
import OcrCorrectionModal from "./OcrCorrectionModal";
import { BandishRendition } from "./RenditionFormModal";

import type { Metadata } from "next";
import { getUserRole, type BandishLyricVersion } from "@/app/actions";
import { getRecommendedBandishes } from "@/lib/recommendations";
import { formatGharanaDisplay, parseTaalList } from "@/utils/traditionFormatters";
import { getBookBySlug, sanitizeBandishScans, slugifyBookTitle } from "@/data/books";
import { getPraharBackdrop } from "@/utils/raagHelpers";
import {
  getSummaryComposer,
  isFullViewOnlyComposer,
  normalizeComposerValue,
} from "@/utils/composerVisibility";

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
  notes?: string | null;
  lyrics?: {
    devanagari?: string | null;
    english?: string | null;
  } | null;
  lyric_versions?: BandishLyricVersion[] | null;
  youtube_renditions?: BandishRendition[] | null;
}

const MERGED_BANDISH_REDIRECTS: Record<string, string> = {
  "8e609c09-2b4b-4144-a1f5-2c945fc6668f": "0008",
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

const SAMAY_GLOW_COLOR: Record<string, string> = {
  Morning: "var(--color-m3-tertiary)",
  Afternoon: "var(--color-m3-secondary)",
  Evening: "var(--color-m3-primary)",
  Night: "var(--color-m3-primary)",
};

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

function formatEditorialReason(label: string): string {
  const trimmed = label.trim();
  if (/^same composer:/i.test(trimmed)) return "Same composer";
  const taalTempoMatch = trimmed.match(/^same taal & tempo:\s*([^(]+?)(?:\s*\(([^)]+)\))?$/i);
  if (taalTempoMatch) {
    const taal = taalTempoMatch[1].trim();
    const tempo = taalTempoMatch[2]?.trim();
    return tempo ? `${taal} · ${tempo}` : `Same taal · ${taal}`;
  }
  const sameRhythmMatch = trimmed.match(/^same rhythm:\s*(.+)$/i);
  if (sameRhythmMatch) return `Same taal · ${sameRhythmMatch[1].trim()}`;
  const sharedTempoMatch = trimmed.match(/^shared tempo:\s*(.+)$/i);
  if (sharedTempoMatch) return `Same lay · ${sharedTempoMatch[1].trim()}`;
  return trimmed;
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
  const resolvedId = MERGED_BANDISH_REDIRECTS[id.toLowerCase()] || id;
  const supabase = await createClient();
  const { data } = await supabase
    .from("bandishes")
    .select("*")
    .eq("id", resolvedId)
    .single();
  const bandish = data as BandishRecord | null;

  if (!bandish) return { title: "Not Found | The Bandish Wiki" };

  const canonicalUrl = `https://bandish-wiki.vercel.app/bandish/${resolvedId}`;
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
  const redirectTarget = MERGED_BANDISH_REDIRECTS[id.toLowerCase()];
  if (redirectTarget) {
    permanentRedirect(`/bandish/${redirectTarget}`);
  }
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

  // Strip copyrighted book scan PNG URLs before sending payload to non-admin clients
  const safeBandish = sanitizeBandishScans(bandish, isAdmin);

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
  const primaryTaal = taalDisplay ? parseTaalList(taalDisplay)[0] || taalDisplay : null;
  const composerDisplay = normalizeComposerValue(bandish.composer);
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

  // Fetch candidate pool and raags (including samay for ambient wash)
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
    supabase.from("raags").select("name, thaat, samay"),
  ]);

  const raagToThaatMap: Record<string, string> = {};
  const allRaagNames: string[] = [];
  let currentRaagSamay: string | null = null;
  const normRaagName = raagName.toLowerCase();

  if (raagsRes.data) {
    for (const r of raagsRes.data) {
      if (r.name) {
        allRaagNames.push(r.name);
        const key = r.name.trim().toLowerCase();
        if (r.thaat) {
          raagToThaatMap[key] = r.thaat.trim();
        }
        if (key === normRaagName && r.samay) {
          currentRaagSamay = r.samay;
        }
      }
    }
  }
  allRaagNames.sort();

  const backdropSamay = getPraharBackdrop(currentRaagSamay);
  const glowColor = SAMAY_GLOW_COLOR[backdropSamay || "Evening"] || "var(--color-m3-primary)";

  const {
    data: { user: currentUser },
  } = await supabase.auth.getUser();
  const currentContributorName =
    currentUser?.user_metadata?.contributor_name ||
    currentUser?.email?.split("@")[0] ||
    "Editor";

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

  const formattedSourcePage = (() => {
    const trimmed = (safeBandish.source_page || "").trim();
    if (!trimmed) return null;
    if (/^(vol\.|p\.|pp\.|page\b)/i.test(trimmed)) return trimmed;
    return `p. ${trimmed}`;
  })();

  const filterHref = (key: string, value: string) => {
    const p = new URLSearchParams();
    p.set("view", "browse");
    p.append("filter", `${key}:${value}`);
    return `/?${p.toString()}`;
  };

  return (
    <main className="min-h-screen bg-transparent relative overflow-x-clip">
      {/* Schema.org Structured Data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />

      {/* Samay-Aware Subtle Atmospheric Wash */}
      <HeroSamayBackdrop samay={backdropSamay} />

      {/* ================= SECTION 1 — OPEN EDITORIAL COMPOSITION CANVAS ================= */}
      <div className="max-w-6xl mx-auto editorial-safe-x pt-3 sm:pt-6 pb-12 sm:pb-20 relative z-10">
        {/* Visible Breadcrumb Trail matching JSON-LD */}
        <PageBreadcrumbs
          items={[
            { label: "Wiki", href: "/", icon: "arrow_back" },
            { label: `Raag ${raagName}`, href: `/raag/${raagSlug}` },
            { label: bandish.title },
          ]}
        />

        {/* Unboxed Editorial Header */}
        <header className="mb-5 sm:mb-10 animate-page-enter animate-page-delay-1 space-y-3 sm:space-y-5">
          {bandish.is_published === false && (
            <div>
              <span className="inline-flex items-center gap-1.5 bg-amber-500/12 dark:bg-amber-400/15 text-amber-800 dark:text-amber-300 px-3.5 py-1 rounded-full text-xs font-bold tracking-wider uppercase">
                <span className="material-symbols-rounded text-sm" aria-hidden="true">
                  lock
                </span>
                Admin Only Preview
              </span>
            </div>
          )}

          <div className="space-y-2 sm:space-y-3">
            <h1 className="display-page-title text-[1.5rem] sm:text-3xl lg:text-4xl font-extrabold text-gray-900 dark:text-white tracking-tight leading-[1.12] text-balance break-words [overflow-wrap:anywhere]">
              {bandish.title}
            </h1>

            {/* Unboxed Inline Editorial Metadata Strip (zero outlined pills) */}
            <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-2.5 gap-y-0.5 text-[13px] sm:text-[0.95rem] font-semibold text-gray-700 dark:text-gray-300">
              <Link
                href={`/raag/${raagSlug}`}
                className={`touch-hit-expand group inline-flex items-center gap-1 py-1 sm:py-0.5 font-bold text-m3-secondary dark:text-m3-secondary-dark rounded ${FOCUS_RING}`}
              >
                <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">
                  Raag {raagName}
                </span>
                <span
                  className="material-symbols-rounded text-[0.95rem] transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5 [@media(hover:hover)]:group-hover:-translate-y-0.5"
                  aria-hidden="true"
                >
                  arrow_outward
                </span>
              </Link>

              {bandish.raag_ang && bandish.raag_ang.trim() && (
                <>
                  <span aria-hidden="true" className="opacity-35 select-none">·</span>
                  <span className="text-m3-primary dark:text-m3-primary-dark font-bold py-1 sm:py-0.5">
                    {bandish.raag_ang.trim()}
                  </span>
                </>
              )}

              {taalDisplay && (
                <>
                  <span aria-hidden="true" className="opacity-35 select-none">·</span>
                  <Link
                    href={filterHref("taal", primaryTaal || taalDisplay)}
                    className={`touch-hit-expand py-1 sm:py-0.5 hover:text-m3-primary dark:hover:text-m3-primary-dark hover:underline underline-offset-4 transition-colors rounded ${FOCUS_RING}`}
                  >
                    {taalDisplay}
                  </Link>
                </>
              )}

              {layDisplay && (
                <>
                  <span aria-hidden="true" className="opacity-35 select-none">·</span>
                  <span className="text-gray-600 dark:text-gray-400 py-1 sm:py-0.5">{layDisplay}</span>
                </>
              )}

              {composerDisplay && (
                <>
                  <span aria-hidden="true" className="opacity-35 select-none">·</span>
                  {isFullViewOnlyComposer(composerDisplay) ? (
                    <span className="py-1 sm:py-0.5 font-bold text-m3-tertiary dark:text-m3-tertiary-dark">
                      {composerDisplay}
                    </span>
                  ) : (
                    <Link
                      href={filterHref("composer", composerDisplay)}
                      className={`touch-hit-expand py-1 sm:py-0.5 font-bold text-m3-tertiary dark:text-m3-tertiary-dark hover:underline underline-offset-4 rounded ${FOCUS_RING}`}
                    >
                      {composerDisplay}
                    </Link>
                  )}
                </>
              )}

              {traditionList.length > 0 && (
                <span aria-hidden="true" className="basis-full h-0 sm:hidden" />
              )}
              {traditionList.map((g, i) => (
                <span key={`tradition-${i}`} className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className={`${i === 0 ? "hidden sm:inline" : "inline"} opacity-35 select-none`}>·</span>
                  <Link
                    href={filterHref("tradition", g.replace(/\s+gharana$/i, "").trim())}
                    className={`touch-hit-expand py-1 sm:py-0.5 hover:text-m3-primary dark:hover:text-m3-primary-dark hover:underline underline-offset-4 transition-colors rounded ${FOCUS_RING}`}
                  >
                    {g}
                  </Link>
                </span>
              ))}
            </div>
          </div>

          {/* Primary Action & Provenance Row — compact on mobile so lyrics start above the fold */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <HeroListenButton
              renditionCount={renditions.length}
              firstArtist={renditions[0]?.artist}
            />

            {bandish.book && bandish.book.trim() && bookMetadata && (
              <Link
                href={`/book/${bookMetadata.slug}`}
                className={`touch-hit-expand group inline-flex items-center gap-1.5 max-w-full min-w-0 min-h-[34px] sm:min-h-[40px] px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-full bg-m3-tertiary/12 hover:bg-m3-tertiary/20 dark:bg-m3-tertiary-dark/14 dark:hover:bg-m3-tertiary-dark/22 text-m3-tertiary dark:text-m3-tertiary-dark text-xs sm:text-sm font-bold transition-[transform,background-color] duration-200 [@media(hover:hover)]:hover:-translate-y-0.5 active:scale-[0.98] ${FOCUS_RING}`}
              >
                <span className="material-symbols-rounded text-[1rem] shrink-0" aria-hidden="true">
                  menu_book
                </span>
                <span className="truncate">
                  {bandish.book.trim()}
                  {formattedSourcePage ? ` · ${formattedSourcePage}` : ""}
                </span>
                <span
                  className="material-symbols-rounded text-[0.9rem] shrink-0 transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5 [@media(hover:hover)]:group-hover:-translate-y-0.5"
                  aria-hidden="true"
                >
                  arrow_outward
                </span>
              </Link>
            )}

            <ProvenanceBadge
              sourceType={safeBandish.source_type}
              scanAnchorHref={safeBandish.scan_image_url ? "#source-book" : undefined}
            />

            {/* If OCR bandish has no visible scan image and no book section, expose correction modal directly */}
            {safeBandish.source_type === "ocr" && !safeBandish.scan_image_url && !bookMetadata && (
              <OcrCorrectionModal
                bandishId={safeBandish.id}
                bandishTitle={safeBandish.title}
                initialDevanagari={safeBandish.lyrics?.devanagari || ""}
                initialEnglish={safeBandish.lyrics?.english || ""}
                userRole={role}
              />
            )}
          </div>
        </header>

        {/* Lyrics Section followed by Notable Renditions and Unified Source Book + Original Scan */}
        <BandishLyricsViewer
          bandish={{
            ...safeBandish,
            lyric_versions: Array.isArray(safeBandish.lyric_versions)
              ? safeBandish.lyric_versions
              : [],
          }}
          contributorName={currentContributorName}
          allRaags={allRaagNames}
          userRole={role}
        >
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
        </BandishLyricsViewer>
      </div>

      {/* ================= SECTION 2 — FULL-BLEED EDITORIAL COMPANION BAND WITH POINTER GLOW ================= */}
      <BookEditorialBand
        id="bandish-further-reading"
        ariaLabel="Further compositions in the archive"
        glowColor={glowColor}
      >
        <div className="max-w-6xl mx-auto editorial-safe-x editorial-safe-bottom pt-12 sm:pt-20 space-y-12">
          {recommendations.length > 0 && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
                <h2 className="text-xs font-bold uppercase tracking-widest text-m3-primary dark:text-m3-primary-dark">
                  Further in the Archive
                </h2>
                <Link
                  href={filterHref("raag", raagName)}
                  className={`touch-hit-expand group inline-flex items-center gap-1 py-1 text-xs font-bold text-gray-600 dark:text-gray-400 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors rounded-full ${FOCUS_RING}`}
                >
                  <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">
                    All Raag {raagName} bandishes
                  </span>
                  <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">→</span>
                </Link>
              </div>

              {/* 3 Open Unboxed Editorial Columns (Hairline Top Rule Only — Zero Card Boxes or Outlined Badges) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-x-10 gap-y-8">
                {recommendations.map(({ bandish: rec, reasonBadge }) => {
                  const recRaagSlug = rec.raag
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/(^-|-$)+/g, "");
                  const renditionCount = rec.youtube_renditions?.length ?? 0;
                  const recLayText = formatLayDisplay(rec.lay);
                  const recComposer = getSummaryComposer(rec.composer);
                  const reasonText = formatEditorialReason(reasonBadge.label);

                  return (
                    <article
                      key={rec.id}
                      className="group pt-5 border-t border-m3-primary/15 dark:border-m3-surface-high-dark flex flex-col justify-between gap-3 min-w-0"
                    >
                      <div className="space-y-2 min-w-0">
                        <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400">
                          <BandishSymbol
                            icon={reasonBadge.icon}
                            className="text-[14px] text-m3-primary dark:text-m3-primary-dark shrink-0"
                          />
                          <span>{reasonText}</span>
                        </p>

                        <h3 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white leading-snug break-words [overflow-wrap:anywhere]">
                          <Link
                            href={`/bandish/${rec.id}`}
                            className={`inline-flex items-baseline gap-1.5 [@media(hover:hover)]:group-hover:text-m3-primary dark:[@media(hover:hover)]:group-hover:text-m3-primary-dark transition-colors rounded ${FOCUS_RING}`}
                          >
                            <span>{rec.title}</span>
                            <span
                              aria-hidden="true"
                              className="dir-cta-reveal text-sm transition-all duration-200 shrink-0"
                            >
                              →
                            </span>
                          </Link>
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-[13px] font-medium text-gray-600 dark:text-gray-400">
                          <Link
                            href={`/raag/${recRaagSlug}`}
                            className={`inline-flex items-center py-1.5 sm:py-0.5 font-bold text-m3-secondary dark:text-m3-secondary-dark hover:underline underline-offset-4 rounded ${FOCUS_RING}`}
                          >
                            Raag {rec.raag}
                          </Link>
                          {rec.taal && (
                            <>
                              <span aria-hidden="true" className="opacity-40 select-none">·</span>
                              <span className="text-gray-700 dark:text-gray-300">{rec.taal}</span>
                            </>
                          )}
                          {recLayText && (
                            <>
                              <span aria-hidden="true" className="opacity-40 select-none">·</span>
                              <span>{recLayText}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {(recComposer || renditionCount > 0) && (
                        <div
                          className={`flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-gray-600 dark:text-gray-400 ${
                            recComposer ? "justify-between" : "justify-start"
                          }`}
                        >
                          {recComposer && (
                            <span className="font-semibold text-m3-tertiary dark:text-m3-tertiary-dark truncate max-w-[220px]">
                              {recComposer}
                            </span>
                          )}
                          {renditionCount > 0 && (
                            <span className="inline-flex items-center gap-1 font-semibold tabular-nums shrink-0">
                              <span
                                className="material-symbols-rounded text-[15px]"
                                style={{ fontVariationSettings: '"FILL" 1' }}
                                aria-hidden="true"
                              >
                                play_circle
                              </span>
                              <span>
                                {renditionCount}
                                {!recComposer ? ` rendition${renditionCount === 1 ? "" : "s"}` : ""}
                              </span>
                            </span>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* Editorial Footer Row (mirrors Book & Raag pages) */}
          <div
            className={`${
              recommendations.length > 0
                ? "pt-8 border-t border-m3-primary/15 dark:border-m3-surface-high-dark"
                : ""
            } flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-4`}
          >
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <Link
                href={`/raag/${raagSlug}`}
                className={`touch-hit-expand group inline-flex items-center gap-1.5 py-1.5 text-xs sm:text-sm font-bold text-m3-primary dark:text-m3-primary-dark transition-colors rounded-full ${FOCUS_RING}`}
              >
                <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">
                  Raag {raagName}
                </span>
                <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">→</span>
              </Link>
              <Link
                href="/?view=browse"
                className={`touch-hit-expand group inline-flex items-center gap-1.5 py-1.5 text-xs sm:text-sm font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors rounded-full ${FOCUS_RING}`}
              >
                <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">
                  Browse archive
                </span>
                <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">→</span>
              </Link>
              <span className="w-full sm:w-auto text-xs font-medium text-gray-600 dark:text-gray-400">
                Contributed by {bandish.contributor || "The Bandish Wiki"}
              </span>
            </div>
            <div className="self-start sm:self-auto">
              <BookBackToTopButton />
            </div>
          </div>
        </div>
      </BookEditorialBand>
    </main>
  );
}
