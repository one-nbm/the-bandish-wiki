import { cache } from "react";
import { createClient } from "@/utils/supabase/server";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import EditRaagModal from "./EditRaagModal";
import { PageBreadcrumbs } from "@/components/PageBreadcrumbs";
import SurNotationGuideButton from "@/components/SurNotationGuideButton";
import { WikiIcon } from "@/components/WikiIcon";
import HeroSamayBackdrop from "@/components/HeroSamayBackdrop";
import {
  BookEditorialBand,
  BookScrollCue,
  BookBackToTopButton,
} from "@/components/BookEditorialBand";
import type { Metadata } from "next";
import { getUserRole } from "@/app/actions";
import { classifySamayBucket, getPraharBackdrop, isSafeHttpUrl } from "@/utils/raagHelpers";
import { parseTaalList } from "@/utils/traditionFormatters";
import { getSummaryComposer } from "@/utils/composerVisibility";

interface FurtherReadingLink {
  title: string;
  url: string;
  source?: string;
}

interface RaagAngVariant {
  name: string;
  thaat?: string;
  aaroh?: string;
  avaroh?: string;
  vadi?: string;
  samvadi?: string;
  notes?: string;
}

interface RawBandishStatRow {
  taal?: string | null;
  composer?: string | null;
  raag_ang?: string | null;
  is_published?: boolean | null;
  youtube_renditions?: unknown;
}

const MERGED_RAAG_REDIRECTS: Record<string, string> = {
  asavari: "jaunpuri",
  asawari: "jaunpuri",
  "yaman-kalyan": "yaman",
  pradeepki: "patdeep",
  gandhar: "devgandhar",
  bihagda: "bihag",
  "lalit-pancham": "lalat",
  "sawani-kalyan": "sawani",
  "darbaari-kanada": "darbari-kanada",
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

const BUTTON_MOTION =
  "transition-[transform,background-color,border-color,color] duration-200 ease-out [@media(hover:hover)]:hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none";

const SAMAY_GLOW_COLOR: Record<string, string> = {
  Morning: "var(--color-m3-tertiary)",
  Afternoon: "var(--color-m3-secondary)",
  Evening: "var(--color-m3-primary)",
  Night: "var(--color-m3-primary)",
};

const getRaagBySlug = cache(async (normalizedSlug: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("raags")
    .select("*")
    .eq("slug", normalizedSlug)
    .single();
  return data;
});

function normalizeText(val?: string | null): string {
  return (val || "").trim().toLowerCase();
}

function isValidComposer(value: string | null | undefined): string | null {
  return getSummaryComposer(value);
}

function hasValidRendition(raw: unknown): boolean {
  if (!Array.isArray(raw)) return false;
  return raw.some((item) => {
    if (!item || typeof item !== "object") return false;
    const rec = item as Record<string, unknown>;
    return (
      (typeof rec.url === "string" && rec.url.trim().length > 0) ||
      (typeof rec.youtube_url === "string" && rec.youtube_url.trim().length > 0) ||
      (typeof rec.videoId === "string" && rec.videoId.trim().length > 0)
    );
  });
}

function matchesAng(bandishAng: string | null | undefined, variantName: string): boolean {
  const b = normalizeText(bandishAng);
  const v = normalizeText(variantName);
  if (!b || !v) return false;
  return b === v || b.includes(v) || v.includes(b);
}

/**
 * Splits a Samay string like "Night (9 PM – 12 AM)" into label + non-breaking range
 * so narrow 390px viewports never split "(9 / PM – 12 AM)" mid-token.
 */
function renderSamayFormatted(samay?: string | null) {
  const raw = (samay || "").trim();
  if (!raw) {
    return (
      <span className="italic font-normal text-gray-600 dark:text-gray-400">
        Not documented
      </span>
    );
  }
  const match = raw.match(/^(.*?)(\([^)]+\))(.*)$/);
  if (!match) {
    return <span>{raw}</span>;
  }
  const [, before, range, after] = match;
  return (
    <>
      {before.trim() && <span>{before.trim()} </span>}
      <span className="inline-block whitespace-nowrap">{range}</span>
      {after.trim() && <span> {after.trim()}</span>}
    </>
  );
}

export async function generateStaticParams() {
  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
  const { data: raags } = await supabase.from("raags").select("slug");
  return (raags || []).filter((r) => r.slug).map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const lowerSlug = slug.toLowerCase();
  const redirectTarget = MERGED_RAAG_REDIRECTS[lowerSlug];
  const resolvedSlug = redirectTarget || lowerSlug;
  const raag = await getRaagBySlug(resolvedSlug);

  if (!raag) return { title: "Raag Not Found" };

  const canonicalUrl = `https://bandish-wiki.vercel.app/raag/${resolvedSlug}`;
  const description = `Explore Raag ${raag.name}: Thaat (${raag.thaat || "N/A"}), Samay (${raag.samay || "N/A"}), Vadi (${raag.vadi || "N/A"}), Samvadi (${raag.samvadi || "N/A"}), Aaroh and Avaroh notations, melodic angs, and traditional compositions.`;

  return {
    title: `Raag ${raag.name} — Thaat, Samay, Aaroh & Bandishes`,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title: `Raag ${raag.name} | The Bandish Wiki`,
      description,
      url: canonicalUrl,
      type: "article",
    },
    robots: { index: true, follow: true },
  };
}

export default async function RaagPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const lowerSlug = slug.toLowerCase();
  const redirectTarget = MERGED_RAAG_REDIRECTS[lowerSlug];
  if (redirectTarget) {
    permanentRedirect(`/raag/${redirectTarget}`);
  }
  if (slug !== lowerSlug) {
    permanentRedirect(`/raag/${lowerSlug}`);
  }

  // Deduplicated raag lookup (shared with generateMetadata) + parallel role fetch
  const [raag, role] = await Promise.all([getRaagBySlug(lowerSlug), getUserRole()]);

  if (!raag) {
    notFound();
  }

  const isAdmin = role === "admin";
  const supabase = await createClient();

  // Lightweight metadata-only bandish query (no lyrics or full cards needed)
  let bandishesQuery = supabase
    .from("bandishes")
    .select("taal, composer, raag_ang, is_published, youtube_renditions")
    .eq("raag", raag.name);

  if (!isAdmin) {
    bandishesQuery = bandishesQuery.neq("is_published", false);
  }

  const { data: rawBandishes } = await bandishesQuery;
  const visibleRows = (rawBandishes as RawBandishStatRow[]) || [];
  const bandishCount = visibleRows.length;
  const publishedCount = visibleRows.filter((b) => b.is_published !== false).length;
  const privateCount = visibleRows.filter((b) => b.is_published === false).length;
  const audioBandishCount = visibleRows.filter((b) => hasValidRendition(b.youtube_renditions)).length;

  const composerCounts: Record<string, number> = {};
  const taalCounts: Record<string, number> = {};
  for (const row of visibleRows) {
    const comp = isValidComposer(row.composer);
    if (comp) composerCounts[comp] = (composerCounts[comp] || 0) + 1;
    for (const t of parseTaalList(row.taal)) {
      taalCounts[t] = (taalCounts[t] || 0) + 1;
    }
  }
  const topComposers = Object.entries(composerCounts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8);
  const topTaals = Object.entries(taalCounts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6);

  const angVariants: RaagAngVariant[] = Array.isArray(raag.angs)
    ? (raag.angs as RaagAngVariant[]).filter(
        (a) => a && typeof a.name === "string" && a.name.trim()
      )
    : [];

  const furtherReading: FurtherReadingLink[] = Array.isArray(raag.further_reading)
    ? (raag.further_reading as FurtherReadingLink[]).filter(
        (l) => l && typeof l.title === "string" && l.title.trim() && isSafeHttpUrl(l.url)
      )
    : [];

  const samayBucket = classifySamayBucket(raag.samay);
  const backdropSamay = getPraharBackdrop(raag.samay);
  const glowColor = SAMAY_GLOW_COLOR[backdropSamay || "Evening"] || "var(--color-m3-primary)";

  const raagBrowseParams = new URLSearchParams();
  raagBrowseParams.set("view", "browse");
  raagBrowseParams.append("filter", `raag:${raag.name}`);
  const browseRaagHref = `/?${raagBrowseParams.toString()}`;

  const raagAudioParams = new URLSearchParams();
  raagAudioParams.set("view", "browse");
  raagAudioParams.append("filter", `raag:${raag.name}`);
  raagAudioParams.append("filter", "audio:yes");
  const browseRaagAudioHref = `/?${raagAudioParams.toString()}`;

  const hasDescription = Boolean(raag.description && String(raag.description).trim());
  const hasAngs = angVariants.length > 0;
  const hasReading = furtherReading.length > 0;
  const hasTaals = topTaals.length > 0;
  const hasComposers = topComposers.length > 0;
  const hasRepertoireStrip = hasTaals || hasComposers;

  const scrollCueParts: string[] = [];
  if (hasDescription) scrollCueParts.push("About");
  if (hasAngs) scrollCueParts.push("melodic angs");
  if (hasReading) scrollCueParts.push("references");
  else if (!hasAngs) scrollCueParts.push("related raags");
  const scrollCueLabel =
    scrollCueParts.length >= 3
      ? `${scrollCueParts[0]}, ${scrollCueParts[1]} & ${scrollCueParts[2]}`
      : scrollCueParts.length === 2
        ? `${scrollCueParts[0]} & ${scrollCueParts[1]}`
        : scrollCueParts[0] || "About & related raags";

  const raagJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: `Raag ${raag.name} - Hindustani Classical Music Analysis`,
    description: `Comprehensive analysis of Raag ${raag.name}, including Thaat ${raag.thaat || ""}, Samay ${raag.samay || ""}, Vadi ${raag.vadi || ""}, Samvadi ${raag.samvadi || ""}, and musical notations.`,
    about: {
      "@type": "Thing",
      name: `Raag ${raag.name}`,
      description: "A melodic framework in Hindustani classical music tradition.",
    },
    mainEntityOfPage: `https://bandish-wiki.vercel.app/raag/${lowerSlug}`,
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://bandish-wiki.vercel.app" },
      { "@type": "ListItem", position: 2, name: "All Raags", item: "https://bandish-wiki.vercel.app/raags" },
      {
        "@type": "ListItem",
        position: 3,
        name: `Raag ${raag.name}`,
        item: `https://bandish-wiki.vercel.app/raag/${lowerSlug}`,
      },
    ],
  };

  return (
    <main className="min-h-screen bg-transparent relative overflow-x-clip">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(raagJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />

      {/* Samay-Aware Subtle Atmospheric Wash */}
      <HeroSamayBackdrop samay={backdropSamay} />

      {/* ================= SECTION 1 — FULL-VIEWPORT OPEN HERO (MIRRORS WELCOME SCREEN & BOOK PAGE) ================= */}
      <div className="max-w-6xl mx-auto editorial-safe-x pt-3 sm:pt-6 pb-6 sm:pb-8 min-h-[calc(100svh-4.5rem)] flex flex-col justify-between relative z-10">
        {/* Top Breadcrumb + Edit Action */}
        <div className="flex flex-wrap items-center justify-between gap-3 animate-page-enter">
          <PageBreadcrumbs
            className="mb-0"
            items={[
              { label: "Wiki", href: "/", icon: "arrow_back" },
              { label: "Raags", href: "/raags" },
              { label: raag.name },
            ]}
          />

          {(role === "admin" || role === "contributor") && (
            <EditRaagModal
              raag={raag}
              userRole={role}
              bandishCount={bandishCount}
            />
          )}
        </div>

        {/* Centered Open Raag Showcase (Zero Enclosing Boxes) */}
        <section className="my-auto py-5 sm:py-10 space-y-6 sm:space-y-8 animate-page-enter animate-page-delay-1">
          {/* Title + Primary Archive CTA */}
          <div className="space-y-3.5 sm:space-y-5">
            <h1 className="display-page-title text-[1.75rem] sm:text-4xl lg:text-[2.75rem] font-extrabold text-gray-900 dark:text-white tracking-tight leading-[1.1] text-balance break-words [overflow-wrap:anywhere]">
              Raag {raag.name}
            </h1>

            {/* Primary Archive CTAs (Links to main search pre-filtered to this raag) */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              {bandishCount > 0 ? (
                <>
                  <Link
                    href={browseRaagHref}
                    className={`group inline-flex items-center gap-2 max-w-full min-h-[44px] px-5 sm:px-6 py-2.5 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 text-sm font-bold hover:opacity-90 ${BUTTON_MOTION} ${FOCUS_RING}`}
                  >
                    <span className="material-symbols-rounded text-[1.15rem] shrink-0" aria-hidden="true">
                      library_music
                    </span>
                    <span className="tabular-nums text-left leading-snug">
                      Browse {bandishCount.toLocaleString()} bandish{bandishCount !== 1 ? "es" : ""} in Raag {raag.name}
                    </span>
                    <span
                      aria-hidden="true"
                      className="shrink-0 transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5"
                    >
                      →
                    </span>
                  </Link>

                  {audioBandishCount > 0 && (
                    <Link
                      href={browseRaagAudioHref}
                      className={`touch-hit-expand group inline-flex items-center gap-1.5 min-h-[34px] sm:min-h-[42px] px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-m3-secondary/12 hover:bg-m3-secondary/20 dark:bg-m3-secondary-dark/15 dark:hover:bg-m3-secondary-dark/25 text-m3-secondary dark:text-m3-secondary-dark text-xs sm:text-sm font-bold ${BUTTON_MOTION} ${FOCUS_RING}`}
                    >
                      <span className="material-symbols-rounded text-[1rem] sm:text-[1.1rem]" aria-hidden="true">
                        play_circle
                      </span>
                      <span className="tabular-nums">
                        {audioBandishCount} with recordings
                      </span>
                    </Link>
                  )}

                  {isAdmin && privateCount > 0 && (
                    <span className="text-xs font-semibold text-amber-800 dark:text-amber-300 tabular-nums px-1">
                      {publishedCount} public · {privateCount} drafts
                    </span>
                  )}
                </>
              ) : (
                <>
                  <Link
                    href="/editor"
                    className={`group inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 text-sm font-bold hover:opacity-90 ${BUTTON_MOTION} ${FOCUS_RING}`}
                  >
                    <span className="material-symbols-rounded text-[1.15rem]" aria-hidden="true">
                      add
                    </span>
                    <span>Contribute a bandish</span>
                  </Link>
                  <Link
                    href="/?view=browse"
                    className={`group inline-flex items-center gap-1.5 min-h-[44px] px-3 text-sm font-bold text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors rounded-full ${FOCUS_RING}`}
                  >
                    <span>Browse full archive</span>
                    <span aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-0.5">→</span>
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Open Unboxed Grammar Spec Strip (Hairline Top Rule Only) */}
          <dl className="pt-6 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark grid grid-cols-2 md:grid-cols-4 gap-x-5 sm:gap-x-6 gap-y-5">
            <div className="space-y-1 min-w-0">
              <dt className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                Thaat{" "}
                <span className="font-medium normal-case tracking-normal text-gray-600 dark:text-gray-400">
                  (Parent Scale)
                </span>
              </dt>
              <dd className="text-sm sm:text-base font-semibold text-gray-900 dark:text-gray-100">
                {raag.thaat ? (
                  <Link
                    href={`/raags?thaat=${encodeURIComponent(raag.thaat)}`}
                    className={`group inline-flex items-center gap-1 py-1.5 sm:py-0.5 text-m3-secondary dark:text-m3-secondary-dark rounded-full ${FOCUS_RING}`}
                  >
                    <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">
                      {raag.thaat}
                    </span>
                    <span
                      className="material-symbols-rounded text-base transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Link>
                ) : (
                  <span className="italic font-normal text-gray-600 dark:text-gray-400">
                    Not documented
                  </span>
                )}
              </dd>
            </div>

            <div className="space-y-1 min-w-0">
              <dt className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                Samay{" "}
                <span className="font-medium normal-case tracking-normal text-gray-600 dark:text-gray-400">
                  (Time)
                </span>
              </dt>
              <dd className="text-sm sm:text-base font-semibold text-gray-900 dark:text-gray-100 leading-snug">
                {renderSamayFormatted(raag.samay)}
              </dd>
            </div>

            <div className="space-y-1">
              <dt className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                Vadi{" "}
                <span className="font-medium normal-case tracking-normal text-gray-600 dark:text-gray-400">
                  (Primary Note)
                </span>
              </dt>
              <dd className="text-sm sm:text-base font-semibold text-gray-900 dark:text-gray-100">
                {raag.vadi || (
                  <span className="italic font-normal text-gray-600 dark:text-gray-400">
                    Not documented
                  </span>
                )}
              </dd>
            </div>

            <div className="space-y-1">
              <dt className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark">
                Samvadi{" "}
                <span className="font-medium normal-case tracking-normal text-gray-600 dark:text-gray-400">
                  (Secondary Note)
                </span>
              </dt>
              <dd className="text-sm sm:text-base font-semibold text-gray-900 dark:text-gray-100">
                {raag.samvadi || (
                  <span className="italic font-normal text-gray-600 dark:text-gray-400">
                    Not documented
                  </span>
                )}
              </dd>
            </div>
          </dl>

          {/* Open Unboxed Scale (Aaroh & Avaroh) — Hairline Rule Only, Zero Box */}
          <div
            aria-labelledby="scale-heading"
            className="pt-6 border-t border-m3-surface-high/80 dark:border-m3-surface-high-dark space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="scale-heading"
                className="text-xs font-bold text-m3-secondary dark:text-m3-secondary-dark uppercase tracking-widest"
              >
                Scale (Aaroh &amp; Avaroh)
              </h2>
              <SurNotationGuideButton
                raagName={raag.name}
                raagSlug={lowerSlug}
                sampleAaroh={raag.aaroh}
                sampleAvaroh={raag.avaroh}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10">
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-widest mb-1.5">
                  Aaroh (Ascent)
                </h3>
                {raag.aaroh ? (
                  <p className="font-mono text-lg sm:text-2xl font-medium text-gray-900 dark:text-white tracking-wider leading-relaxed break-words [overflow-wrap:anywhere]">
                    {raag.aaroh}
                  </p>
                ) : (
                  <p className="text-base italic text-gray-600 dark:text-gray-400">
                    Not documented
                  </p>
                )}
              </div>

              <div className="min-w-0">
                <h3 className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-widest mb-1.5">
                  Avaroh (Descent)
                </h3>
                {raag.avaroh ? (
                  <p className="font-mono text-lg sm:text-2xl font-medium text-gray-900 dark:text-white tracking-wider leading-relaxed break-words [overflow-wrap:anywhere]">
                    {raag.avaroh}
                  </p>
                ) : (
                  <p className="text-base italic text-gray-600 dark:text-gray-400">
                    Not documented
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Quiet Bottom Strip of Section 1 (mirrors WelcomeScreen & Book page hero footer) */}
        <div className="pt-4 border-t border-m3-surface-high/60 dark:border-m3-surface-high-dark/60 flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/raags"
            className={`inline-flex items-center gap-1.5 min-h-[44px] text-xs sm:text-sm font-semibold text-gray-600 dark:text-gray-400 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors rounded-full ${FOCUS_RING}`}
          >
            <span aria-hidden="true">←</span>
            <span>All raags</span>
          </Link>

          <BookScrollCue targetId="raag-editorial-band" label={scrollCueLabel} />
        </div>
      </div>

      {/* ================= SECTION 2 — FULL-BLEED EDITORIAL BAND WITH POINTER GLOW ================= */}
      <BookEditorialBand
        id="raag-editorial-band"
        ariaLabel="About this raag, melodic variants, and related links"
        glowColor={glowColor}
      >
        <div className="max-w-6xl mx-auto editorial-safe-x editorial-safe-bottom pt-10 sm:pt-16 lg:pt-20 space-y-9 sm:space-y-11">
          {/* Row 1: About Prose + Compact Explore Related Sidebar (naturally height-matched, zero left void) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-start">
            {hasDescription && (
              <div className="lg:col-span-7 space-y-3 sm:space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-widest text-m3-primary dark:text-m3-primary-dark">
                  About Raag {raag.name}
                </h2>
                <p className="max-w-[58ch] text-[0.98rem] sm:text-lg lg:text-xl text-gray-900 dark:text-gray-100 leading-relaxed whitespace-pre-line text-pretty">
                  {raag.description}
                </p>
              </div>
            )}

            <div
              className={`${
                hasDescription
                  ? "lg:col-span-5 pt-7 border-t lg:pt-0 lg:border-t-0 lg:border-l lg:pl-12 border-m3-primary/15 dark:border-m3-surface-high-dark"
                  : "lg:col-span-12"
              } flex flex-col justify-start self-stretch`}
            >
              {/* Unboxed Explore Related Links — crisp stacked list beside About, horizontal row when no About */}
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-2.5 sm:mb-3">
                  Explore Related
                </h2>
                <div
                  className={
                    hasDescription
                      ? "flex flex-col items-start gap-1"
                      : "flex flex-wrap items-center gap-x-6 gap-y-1"
                  }
                >
                  {raag.thaat && (
                    <Link
                      href={`/raags?thaat=${encodeURIComponent(raag.thaat)}`}
                      className={`touch-hit-expand group inline-flex items-center gap-1.5 py-1.5 text-sm font-bold text-gray-900 dark:text-gray-100 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors rounded ${FOCUS_RING}`}
                    >
                      <span className="underline decoration-m3-primary/35 dark:decoration-m3-primary-dark/35 group-hover:decoration-m3-primary dark:group-hover:decoration-m3-primary-dark underline-offset-4">
                        More {raag.thaat} Thaat raags
                      </span>
                      <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">→</span>
                    </Link>
                  )}
                  {samayBucket !== "Seasonal" && (
                    <Link
                      href={`/raags?samay=${encodeURIComponent(samayBucket)}`}
                      className={`touch-hit-expand group inline-flex items-center gap-1.5 py-1.5 text-sm font-bold text-gray-900 dark:text-gray-100 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors rounded ${FOCUS_RING}`}
                    >
                      <span className="underline decoration-m3-primary/35 dark:decoration-m3-primary-dark/35 group-hover:decoration-m3-primary dark:group-hover:decoration-m3-primary-dark underline-offset-4">
                        Other {samayBucket} raags
                      </span>
                      <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">→</span>
                    </Link>
                  )}
                  <Link
                    href="/editor"
                    className={`touch-hit-expand group inline-flex items-center gap-1.5 py-1.5 text-sm font-bold text-gray-900 dark:text-gray-100 hover:text-m3-primary dark:hover:text-m3-primary-dark transition-colors rounded ${FOCUS_RING}`}
                  >
                    <span className="underline decoration-m3-primary/35 dark:decoration-m3-primary-dark/35 group-hover:decoration-m3-primary dark:group-hover:decoration-m3-primary-dark underline-offset-4">
                      Contribute a bandish
                    </span>
                    <span aria-hidden="true">+</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: Dedicated Repertoire Breakdown (Composers 7-col | Taals 5-col, aligned on the same 12-col rail) */}
          {hasRepertoireStrip && (
            <div className="pt-8 border-t border-m3-primary/15 dark:border-m3-surface-high-dark grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-start">
              {hasComposers && (
                <div className={hasTaals ? "lg:col-span-7" : "lg:col-span-12"}>
                  <h2 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-3 tabular-nums">
                    <span
                      className="material-symbols-rounded text-[15px] text-m3-tertiary dark:text-m3-tertiary-dark shrink-0"
                      aria-hidden="true"
                    >
                      person
                    </span>
                    <span>Composers in this Raag ({topComposers.length})</span>
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {topComposers.map(([composer, count]) => {
                      const p = new URLSearchParams();
                      p.set("view", "browse");
                      p.append("filter", `raag:${raag.name}`);
                      p.append("filter", `composer:${composer}`);
                      return (
                        <Link
                          key={composer}
                          href={`/?${p.toString()}`}
                          className={`touch-hit-expand group inline-flex items-center gap-1.5 max-w-full min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold bg-m3-tertiary/12 [@media(hover:hover)]:hover:bg-m3-tertiary/20 dark:bg-m3-tertiary-dark/14 dark:[@media(hover:hover)]:hover:bg-m3-tertiary-dark/24 text-m3-tertiary dark:text-m3-tertiary-dark ${BUTTON_MOTION} ${FOCUS_RING}`}
                        >
                          <span className="truncate">{composer}</span>
                          <span aria-hidden="true" className="opacity-45 shrink-0">·</span>
                          <span className="tabular-nums opacity-85 shrink-0">{count}</span>
                          <span
                            aria-hidden="true"
                            className="dir-cta-reveal shrink-0 transition-all duration-200"
                          >
                            →
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {hasTaals && (
                <div
                  className={
                    hasComposers
                      ? "lg:col-span-5 pt-7 border-t lg:pt-0 lg:border-t-0 lg:border-l lg:pl-12 border-m3-primary/15 dark:border-m3-surface-high-dark self-stretch"
                      : "lg:col-span-12"
                  }
                >
                  <h2 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-3 tabular-nums">
                    <WikiIcon
                      name="tabla"
                      className="text-[15px] text-m3-secondary dark:text-m3-secondary-dark"
                    />
                    <span>Taals in this Raag ({topTaals.length})</span>
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {topTaals.map(([taal, count]) => {
                      const p = new URLSearchParams();
                      p.set("view", "browse");
                      p.append("filter", `raag:${raag.name}`);
                      p.append("filter", `taal:${taal}`);
                      return (
                        <Link
                          key={taal}
                          href={`/?${p.toString()}`}
                          className={`touch-hit-expand group inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold bg-m3-secondary/12 [@media(hover:hover)]:hover:bg-m3-secondary/20 dark:bg-m3-secondary-dark/15 dark:[@media(hover:hover)]:hover:bg-m3-secondary-dark/25 text-m3-secondary dark:text-m3-secondary-dark ${BUTTON_MOTION} ${FOCUS_RING}`}
                        >
                          <span>{taal}</span>
                          <span aria-hidden="true" className="opacity-45">·</span>
                          <span className="tabular-nums opacity-85">{count}</span>
                          <span
                            aria-hidden="true"
                            className="dir-cta-reveal transition-all duration-200"
                          >
                            →
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Open Unboxed Angs & Melodic Variants (e.g. Yaman & Yaman Kalyan) */}
          {hasAngs && (
            <div
              id="angs"
              className="pt-10 border-t border-m3-primary/15 dark:border-m3-surface-high-dark space-y-6 scroll-mt-24"
            >
              <div className="space-y-1">
                <h2 className="text-xs font-bold uppercase tracking-widest text-m3-primary dark:text-m3-primary-dark">
                  Angs &amp; Melodic Variants ({angVariants.length})
                </h2>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Distinct melodic phrasing traditions (<em>angs</em>) and allied forms within Raag {raag.name}.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
                {angVariants.map((variant, idx) => {
                  const showThaat =
                    Boolean(variant.thaat?.trim()) &&
                    normalizeText(variant.thaat) !== normalizeText(raag.thaat);
                  const showVadi =
                    Boolean(variant.vadi?.trim()) &&
                    normalizeText(variant.vadi) !== normalizeText(raag.vadi);
                  const showSamvadi =
                    Boolean(variant.samvadi?.trim()) &&
                    normalizeText(variant.samvadi) !== normalizeText(raag.samvadi);
                  const matchingCount = visibleRows.filter((b) =>
                    matchesAng(b.raag_ang, variant.name)
                  ).length;

                  const variantParams = new URLSearchParams();
                  variantParams.set("view", "browse");
                  variantParams.append("filter", `raag:${raag.name}`);
                  variantParams.set("q", variant.name);

                  return (
                    <article
                      key={`${variant.name}-${idx}`}
                      className="space-y-2.5 pt-4 border-t border-m3-primary/12 dark:border-m3-surface-high-dark/80"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white leading-snug">
                          {variant.name}
                        </h3>
                        {showThaat && (
                          <span className="text-xs font-bold text-m3-secondary dark:text-m3-secondary-dark">
                            {variant.thaat} Thaat
                          </span>
                        )}
                      </div>

                      {(variant.aaroh || variant.avaroh) && (
                        <div className="space-y-1 text-sm">
                          {variant.aaroh && (
                            <p className="text-gray-900 dark:text-gray-100">
                              <span className="font-sans text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mr-2">
                                Aaroh:
                              </span>
                              <span className="font-mono tracking-wider break-words [overflow-wrap:anywhere]">{variant.aaroh}</span>
                            </p>
                          )}
                          {variant.avaroh && (
                            <p className="text-gray-900 dark:text-gray-100">
                              <span className="font-sans text-[11px] font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mr-2">
                                Avaroh:
                              </span>
                              <span className="font-mono tracking-wider break-words [overflow-wrap:anywhere]">{variant.avaroh}</span>
                            </p>
                          )}
                        </div>
                      )}

                      {(showVadi || showSamvadi) && (
                        <p className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                          {showVadi && <span>Vadi: {variant.vadi}</span>}
                          {showVadi && showSamvadi && <span className="mx-2 opacity-50">·</span>}
                          {showSamvadi && <span>Samvadi: {variant.samvadi}</span>}
                        </p>
                      )}

                      {variant.notes && (
                        <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed text-pretty">
                          {variant.notes}
                        </p>
                      )}

                      {matchingCount > 0 && (
                        <Link
                          href={`/?${variantParams.toString()}`}
                          className={`touch-hit-expand group inline-flex items-center gap-1.5 py-1.5 text-xs font-bold text-m3-primary dark:text-m3-primary-dark rounded ${FOCUS_RING}`}
                        >
                          <span className="tabular-nums [@media(hover:hover)]:group-hover:underline underline-offset-4">
                            Browse {matchingCount} {variant.name} bandish{matchingCount !== 1 ? "es" : ""}
                          </span>
                          <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">→</span>
                        </Link>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* Open Unboxed Further Reading & Archival Notes */}
          {hasReading && (
            <div className="pt-10 border-t border-m3-primary/15 dark:border-m3-surface-high-dark space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-widest text-gray-600 dark:text-gray-400 flex items-center gap-1.5">
                <span className="material-symbols-rounded text-base text-m3-tertiary dark:text-m3-tertiary-dark" aria-hidden="true">
                  auto_stories
                </span>
                <span>Further Reading &amp; Archival Notes</span>
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-4">
                {furtherReading.map((link, idx) => (
                  <a
                    key={`further-reading-${idx}`}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`group flex flex-col gap-0.5 py-1.5 min-w-0 max-w-full rounded ${FOCUS_RING}`}
                  >
                    <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-bold text-gray-900 dark:text-gray-100 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors">
                      <span className="underline decoration-m3-primary/35 dark:decoration-m3-primary-dark/35 group-hover:decoration-m3-primary dark:group-hover:decoration-m3-primary-dark underline-offset-4">
                        {link.title}
                      </span>
                      <span
                        className="material-symbols-rounded text-base text-m3-tertiary dark:text-m3-tertiary-dark shrink-0 transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5 [@media(hover:hover)]:group-hover:-translate-y-0.5"
                        aria-hidden="true"
                      >
                        arrow_outward
                      </span>
                      <span className="sr-only"> (opens in new tab)</span>
                    </span>
                    <span className="text-xs font-medium text-gray-600 dark:text-gray-400 truncate max-w-full">
                      {link.source ? `${link.source} · ` : ""}
                      {link.url.replace(/^https?:\/\/(www\.)?/, "")}
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Editorial Footer Row (mirrors Book page) */}
          <div className="pt-8 border-t border-m3-primary/15 dark:border-m3-surface-high-dark flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {bandishCount > 0 && (
                <Link
                  href={browseRaagHref}
                  className={`touch-hit-expand group inline-flex items-center gap-1.5 py-1.5 text-xs sm:text-sm font-bold text-m3-primary dark:text-m3-primary-dark transition-colors rounded-full ${FOCUS_RING}`}
                >
                  <span className="tabular-nums [@media(hover:hover)]:group-hover:underline underline-offset-4">
                    Search {bandishCount.toLocaleString()} bandish{bandishCount !== 1 ? "es" : ""} in archive
                  </span>
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5"
                  >
                    →
                  </span>
                </Link>
              )}
              <Link
                href="/raags"
                className={`touch-hit-expand group inline-flex items-center gap-1.5 py-1.5 text-xs sm:text-sm font-semibold text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors rounded-full ${FOCUS_RING}`}
              >
                <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">
                  Browse all raags
                </span>
                <span aria-hidden="true" className="transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5">→</span>
              </Link>
              <span className="w-full sm:w-auto text-xs font-medium text-gray-600 dark:text-gray-400">
                Documented by {raag.contributor || "The Bandish Wiki"}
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
