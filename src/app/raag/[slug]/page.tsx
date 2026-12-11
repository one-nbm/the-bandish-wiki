import { cache } from "react";
import { createClient } from "@/utils/supabase/server";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import EditRaagModal from "./EditRaagModal";
import RaagBandishExplorer, {
  type ExplorerBandishItem,
  type RaagAngVariant,
} from "./RaagBandishExplorer";
import SurNotationGuideButton from "@/components/SurNotationGuideButton";
import HeroSamayBackdrop from "@/components/HeroSamayBackdrop";
import type { Metadata } from "next";
import { getUserRole } from "@/app/actions";
import { classifySamayBucket, isSafeHttpUrl } from "@/utils/raagHelpers";

interface FurtherReadingLink {
  title: string;
  url: string;
  source?: string;
}

interface RawBandishRow {
  id: string;
  title: string;
  taal?: string | null;
  lay?: string[] | string | null;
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
  "transition-[transform,background-color,border-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none";

const getRaagBySlug = cache(async (normalizedSlug: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("raags")
    .select("*")
    .eq("slug", normalizedSlug)
    .single();
  return data;
});

function countValidRenditions(raw: unknown): number {
  if (!Array.isArray(raw)) return 0;
  return raw.filter((item) => {
    if (!item || typeof item !== "object") return false;
    const rec = item as Record<string, unknown>;
    return (
      (typeof rec.url === "string" && rec.url.trim().length > 0) ||
      (typeof rec.youtube_url === "string" && rec.youtube_url.trim().length > 0) ||
      (typeof rec.videoId === "string" && rec.videoId.trim().length > 0)
    );
  }).length;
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
      <span className="whitespace-nowrap">{range}</span>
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

  let bandishesQuery = supabase
    .from("bandishes")
    .select("id, title, taal, lay, composer, raag_ang, is_published, youtube_renditions")
    .eq("raag", raag.name)
    .order("title", { ascending: true });

  if (!isAdmin) {
    bandishesQuery = bandishesQuery.neq("is_published", false);
  }

  const { data: rawBandishes } = await bandishesQuery;
  const associatedBandishes: ExplorerBandishItem[] = (
    (rawBandishes as RawBandishRow[]) || []
  ).map((b) => ({
    id: b.id,
    title: b.title,
    taal: b.taal ?? null,
    lay: b.lay ?? null,
    composer: b.composer ?? null,
    raag_ang: b.raag_ang ?? null,
    is_published: b.is_published ?? null,
    renditionCount: countValidRenditions(b.youtube_renditions),
  }));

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
  const backdropSamay = samayBucket === "Seasonal" ? "Evening" : samayBucket;
  const audioBandishCount = associatedBandishes.filter((b) => b.renditionCount > 0).length;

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

      <div className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-6 md:py-10 relative z-10">
        {/* Top Breadcrumb + Edit Action */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8 animate-page-enter">
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-1 text-sm font-bold text-gray-600 dark:text-gray-400">
              <li>
                <Link
                  href="/"
                  className={`group inline-flex items-center gap-1.5 min-h-[44px] px-2.5 -ml-2.5 rounded-full text-m3-primary dark:text-m3-primary-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-container-dark ${BUTTON_MOTION} ${FOCUS_RING}`}
                >
                  <span className="material-symbols-rounded text-[1.1rem] transition-transform duration-200 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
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
                  href="/raags"
                  className={`inline-flex items-center min-h-[44px] px-2.5 rounded-full text-m3-secondary dark:text-m3-secondary-dark hover:bg-m3-secondary/10 dark:hover:bg-m3-secondary-dark/15 ${BUTTON_MOTION} ${FOCUS_RING}`}
                >
                  Raags
                </Link>
              </li>
              <li aria-hidden="true" className="text-gray-400 dark:text-gray-500">
                /
              </li>
              <li aria-current="page" className="text-gray-900 dark:text-white px-1.5">
                {raag.name}
              </li>
            </ol>
          </nav>

          {(role === "admin" || role === "contributor") && (
            <EditRaagModal
              raag={raag}
              userRole={role}
              bandishCount={associatedBandishes.length}
            />
          )}
        </div>

        {/* Raag Header & Hairline-Divided Editorial Grammar Strip */}
        <header className="mb-10 animate-page-enter animate-page-delay-1 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1
              className="text-3xl sm:text-4xl md:text-5xl font-bold text-gray-900 dark:text-white tracking-tight leading-tight text-balance"
              style={{ fontVariationSettings: '"wght" 900, "wdth" 141, "ROND" 50' }}
            >
              Raag {raag.name}
            </h1>

            {/* Actionable Quick-Jump Links (smoothly slide via global Lenis anchor handler) */}
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="#bandishes"
                className={`group inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3.5 py-1 rounded-full text-xs font-bold bg-m3-primary/12 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-transparent hover:border-m3-primary/40 dark:hover:border-m3-primary-dark/40 hover:bg-m3-primary/20 dark:hover:bg-m3-primary-dark/25 tabular-nums ${BUTTON_MOTION} ${FOCUS_RING}`}
              >
                <span className="material-symbols-rounded text-[15px] transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
                  library_music
                </span>
                <span>
                  {associatedBandishes.length}{" "}
                  {associatedBandishes.length === 1 ? "Bandish" : "Bandishes"}
                </span>
                {audioBandishCount > 0 && (
                  <span>· {audioBandishCount} audio</span>
                )}
              </a>

              {angVariants.length > 0 && (
                <a
                  href="#angs"
                  className={`group inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3.5 py-1 rounded-full text-xs font-bold bg-m3-surface-container dark:bg-m3-surface-container-dark text-gray-800 dark:text-gray-200 border border-m3-surface-high dark:border-m3-surface-high-dark hover:bg-white dark:hover:bg-m3-surface-high-dark hover:border-m3-primary/60 dark:hover:border-m3-primary-dark/60 hover:text-m3-primary dark:hover:text-m3-primary-dark tabular-nums ${BUTTON_MOTION} ${FOCUS_RING}`}
                >
                  <span className="material-symbols-rounded text-[15px] transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
                    account_tree
                  </span>
                  <span>
                    {angVariants.length} {angVariants.length === 1 ? "Ang" : "Angs"}
                  </span>
                </a>
              )}
            </div>
          </div>

          {/* Flat Editorial Grammar Spec Strip (replaces 4 boxed KPI cards) */}
          <dl className="border-y border-m3-surface-high dark:border-m3-surface-high-dark py-5 grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-5">
            <div className="space-y-1">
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
                    className={`group inline-flex items-center gap-1 text-m3-secondary dark:text-m3-secondary-dark hover:underline rounded-full ${FOCUS_RING}`}
                  >
                    <span>{raag.thaat}</span>
                    <span className="material-symbols-rounded text-base transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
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

            <div className="space-y-1">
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
        </header>

        {/* Scale (Aaroh & Avaroh) in Crisp Monospace */}
        <section
          aria-labelledby="scale-heading"
          className="bg-m3-secondary/10 dark:bg-m3-secondary-dark/10 border border-m3-secondary/20 dark:border-m3-secondary-dark/20 p-5 sm:p-6 md:p-8 rounded-3xl mb-12 animate-page-enter animate-page-delay-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <h2
              id="scale-heading"
              className="text-xs font-bold text-m3-secondary dark:text-m3-secondary-dark uppercase tracking-widest"
            >
              Scale (Aaroh &amp; Avaroh)
            </h2>
            <SurNotationGuideButton
              raagName={raag.name}
              sampleAaroh={raag.aaroh}
              sampleAvaroh={raag.avaroh}
            />
          </div>
          <div className="grid md:grid-cols-2 gap-6 md:gap-8">
            <div>
              <h3 className="text-xs font-bold text-m3-secondary dark:text-m3-secondary-dark uppercase tracking-widest mb-2">
                Aaroh (Ascent)
              </h3>
              {raag.aaroh ? (
                <p className="font-mono text-lg sm:text-2xl font-medium text-gray-900 dark:text-white tracking-wider leading-relaxed">
                  {raag.aaroh}
                </p>
              ) : (
                <p className="text-base italic text-gray-500 dark:text-gray-400">
                  Not documented
                </p>
              )}
            </div>
            <div>
              <h3 className="text-xs font-bold text-m3-secondary dark:text-m3-secondary-dark uppercase tracking-widest mb-2">
                Avaroh (Descent)
              </h3>
              {raag.avaroh ? (
                <p className="font-mono text-lg sm:text-2xl font-medium text-gray-900 dark:text-white tracking-wider leading-relaxed">
                  {raag.avaroh}
                </p>
              ) : (
                <p className="text-base italic text-gray-500 dark:text-gray-400">
                  Not documented
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Description + Balanced Desktop Context Rail */}
        {raag.description && (
          <section className="mb-14 animate-page-enter animate-page-delay-2 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_17rem] gap-8 items-start">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
                About Raag {raag.name}
              </h2>
              <p className="max-w-[54ch] text-base sm:text-lg text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-line text-pretty">
                {raag.description}
              </p>
            </div>

            <aside
              aria-label="Explore related raags"
              className="p-5 rounded-2xl bg-m3-surface-container/45 dark:bg-m3-surface-container-dark/65 border border-m3-surface-high dark:border-m3-surface-high-dark space-y-3"
            >
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400">
                Explore Related
              </h3>
              <ul className="space-y-1.5 text-sm font-semibold">
                {raag.thaat && (
                  <li>
                    <Link
                      href={`/raags?thaat=${encodeURIComponent(raag.thaat)}`}
                      className={`group inline-flex items-center justify-between w-full min-h-[40px] px-3 py-1.5 rounded-xl text-gray-800 dark:text-gray-200 hover:bg-white dark:hover:bg-m3-surface-dark hover:text-m3-primary dark:hover:text-m3-primary-dark ${BUTTON_MOTION} ${FOCUS_RING}`}
                    >
                      <span>More {raag.thaat} Thaat raags</span>
                      <span className="material-symbols-rounded text-base transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
                        arrow_forward
                      </span>
                    </Link>
                  </li>
                )}
                {samayBucket !== "Seasonal" && (
                  <li>
                    <Link
                      href={`/raags?samay=${encodeURIComponent(samayBucket)}`}
                      className={`group inline-flex items-center justify-between w-full min-h-[40px] px-3 py-1.5 rounded-xl text-gray-800 dark:text-gray-200 hover:bg-white dark:hover:bg-m3-surface-dark hover:text-m3-primary dark:hover:text-m3-primary-dark ${BUTTON_MOTION} ${FOCUS_RING}`}
                    >
                      <span>Other {samayBucket} raags</span>
                      <span className="material-symbols-rounded text-base transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
                        arrow_forward
                      </span>
                    </Link>
                  </li>
                )}
                <li>
                  <Link
                    href="/editor"
                    className={`group inline-flex items-center justify-between w-full min-h-[40px] px-3 py-1.5 rounded-xl text-gray-800 dark:text-gray-200 hover:bg-white dark:hover:bg-m3-surface-dark hover:text-m3-primary dark:hover:text-m3-primary-dark ${BUTTON_MOTION} ${FOCUS_RING}`}
                  >
                    <span>Contribute a bandish</span>
                    <span className="material-symbols-rounded text-base transition-transform duration-200 group-hover:rotate-90 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
                      add
                    </span>
                  </Link>
                </li>
              </ul>
            </aside>
          </section>
        )}

        {/* Angs & Interactive Bandishes Repertoire (Placed ABOVE Further Reading) */}
        <div className="mb-14">
          <RaagBandishExplorer
            raagName={raag.name}
            raagThaat={raag.thaat}
            raagVadi={raag.vadi}
            raagSamvadi={raag.samvadi}
            angVariants={angVariants}
            bandishes={associatedBandishes}
          />
        </div>

        {/* Further Reading & Archival Notes Section (Secondary off-site references) */}
        {furtherReading.length > 0 && (
          <section className="mb-14 animate-page-enter animate-page-delay-3">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-5 flex items-center gap-2.5">
              <span
                className="material-symbols-rounded text-m3-primary dark:text-m3-primary-dark text-2xl"
                aria-hidden="true"
              >
                auto_stories
              </span>
              <span>Further Reading &amp; Archival Notes</span>
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {furtherReading.map((link, idx) => (
                <a
                  key={`further-reading-${idx}`}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`group bg-white dark:bg-m3-surface-container-dark p-5 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark transition-[transform,border-color] duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 flex flex-col justify-between ${FOCUS_RING}`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-m3-secondary/10 dark:bg-m3-secondary-dark/15 text-m3-secondary dark:text-m3-secondary-dark">
                        {link.source || "Archive"}
                      </span>
                      <span
                        className="material-symbols-rounded text-gray-500 dark:text-gray-400 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:transform-none text-lg"
                        aria-hidden="true"
                      >
                        arrow_outward
                      </span>
                    </div>
                    <h3 className="font-bold text-gray-900 dark:text-white text-base md:text-lg group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors motion-reduce:transition-none line-clamp-2 text-balance">
                      {link.title}
                      <span className="sr-only"> (opens in new tab)</span>
                    </h3>
                  </div>
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-3 truncate font-mono">
                    {link.url.replace(/^https?:\/\/(www\.)?/, "")}
                  </p>
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Contributor Footer */}
        <footer className="mt-14 pt-8 text-center border-t border-m3-surface-high dark:border-m3-surface-high-dark">
          <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
            Documented by: {raag.contributor || "Bandish Wiki Editorial"}
          </p>
        </footer>
      </div>
    </main>
  );
}
