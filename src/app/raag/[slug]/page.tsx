import { createClient } from "@/utils/supabase/server";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import EditRaagModal from "./EditRaagModal";
import type { Metadata } from "next";
import { getUserRole } from "@/app/actions";

interface RaagAngVariant {
  name: string;
  thaat?: string;
  aaroh?: string;
  avaroh?: string;
  vadi?: string;
  samvadi?: string;
  notes?: string;
}

interface FurtherReadingLink {
  title: string;
  url: string;
  source?: string;
}

interface AssociatedBandish {
  id: string;
  title: string;
  taal?: string | null;
  composer?: string | null;
  raag_ang?: string | null;
  is_published?: boolean | null;
}

const MERGED_RAAG_REDIRECTS: Record<string, string> = {
  asavari: "jaunpuri",
  asawari: "jaunpuri",
};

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
  const redirectTarget = MERGED_RAAG_REDIRECTS[slug.toLowerCase()];
  const resolvedSlug = redirectTarget || slug;
  const supabase = await createClient();
  const { data: raag } = await supabase
    .from("raags")
    .select("*")
    .eq("slug", resolvedSlug)
    .single();

  if (!raag) return { title: "Not Found | The Bandish Wiki" };

  const canonicalUrl = `https://bandish-wiki.vercel.app/raag/${resolvedSlug}`;
  const description = `Explore Raag ${raag.name}: Thaat (${raag.thaat || "N/A"}), Samay (${raag.samay || "N/A"}), Vadi (${raag.vadi || "N/A"}), Samvadi (${raag.samvadi || "N/A"}), Aaroh and Avaroh notations, melodic angs, and traditional compositions.`;

  return {
    title: `Raag ${raag.name} - Thaat, Samay, Aaroh & Bandishes | The Bandish Wiki`,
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
  const redirectTarget = MERGED_RAAG_REDIRECTS[slug.toLowerCase()];
  if (redirectTarget) {
    permanentRedirect(`/raag/${redirectTarget}`);
  }
  const supabase = await createClient();

  const { data: raag, error: raagError } = await supabase
    .from("raags")
    .select("*")
    .eq("slug", slug)
    .single();

  if (raagError || !raag) {
    notFound();
  }

  const role = await getUserRole();
  const isAdmin = role === "admin";

  let bandishesQuery = supabase
    .from("bandishes")
    .select("id, title, taal, composer, raag_ang, is_published")
    .eq("raag", raag.name)
    .order("title", { ascending: true });

  if (!isAdmin) {
    bandishesQuery = bandishesQuery.neq("is_published", false);
  }

  const { data: rawBandishes } = await bandishesQuery;
  const associatedBandishes: AssociatedBandish[] = (rawBandishes as AssociatedBandish[]) || [];

  const angVariants: RaagAngVariant[] = Array.isArray(raag.angs)
    ? (raag.angs as RaagAngVariant[]).filter((a) => a && typeof a.name === "string" && a.name.trim())
    : [];

  const furtherReading: FurtherReadingLink[] = Array.isArray(raag.further_reading)
    ? (raag.further_reading as FurtherReadingLink[]).filter((l) => l && l.url && l.title)
    : [];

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
    mainEntityOfPage: `https://bandish-wiki.vercel.app/raag/${slug}`,
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://bandish-wiki.vercel.app" },
      { "@type": "ListItem", position: 2, name: "All Raags", item: "https://bandish-wiki.vercel.app/raags" },
      { "@type": "ListItem", position: 3, name: `Raag ${raag.name}`, item: `https://bandish-wiki.vercel.app/raag/${slug}` },
    ],
  };

  return (
    <main className="min-h-screen bg-transparent relative">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(raagJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />

      {/* Ambient Background Glow */}
      <div
        aria-hidden="true"
        className="absolute -top-24 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-m3-primary/20 dark:bg-m3-primary-dark/10 blur-[100px] rounded-full pointer-events-none opacity-50"
      />

      <div className="max-w-5xl mx-auto mt-4 md:mt-8 p-6 md:p-12 relative z-10">
        {/* Top Breadcrumb + Edit Action */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-10 animate-page-enter">
          <nav aria-label="Breadcrumb">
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
                  href="/raags"
                  className="inline-flex items-center min-h-[36px] px-2 rounded-full text-m3-secondary dark:text-m3-secondary-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-secondary"
                >
                  Raags
                </Link>
              </li>
              <li aria-hidden="true" className="text-gray-400 dark:text-gray-500">
                /
              </li>
              <li aria-current="page" className="text-gray-900 dark:text-white px-1">
                {raag.name}
              </li>
            </ol>
          </nav>

          {(role === "admin" || role === "contributor") && (
            <EditRaagModal raag={raag} userRole={role} />
          )}
        </div>

        {/* Raag Header & Grammar Cards */}
        <header className="mb-10 animate-page-enter animate-page-delay-1">
          <div className="flex flex-wrap items-center gap-3 mb-6">
            <h1
              className="text-4xl md:text-5xl font-bold text-gray-900 dark:text-white tracking-tight leading-tight"
              style={{ fontVariationSettings: '"wght" 900, "wdth" 141, "ROND" 50' }}
            >
              Raag {raag.name}
            </h1>
            {angVariants.length > 0 && (
              <span className="px-3.5 py-1 rounded-full text-xs font-bold bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/20 dark:border-m3-primary-dark/25">
                {angVariants.length} {angVariants.length === 1 ? "Ang" : "Angs"} Documented
              </span>
            )}
          </div>

          <dl className="grid grid-cols-2 md:grid-cols-4 gap-3.5 sm:gap-4">
            <div className="bg-white dark:bg-m3-surface-container-dark p-4 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark">
              <dt className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider mb-1">
                Thaat
              </dt>
              <dd className="font-semibold text-gray-900 dark:text-gray-100">
                {raag.thaat || "Unknown"}
              </dd>
            </div>
            <div className="bg-white dark:bg-m3-surface-container-dark p-4 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark">
              <dt className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider mb-1">
                Samay (Time)
              </dt>
              <dd className="font-semibold text-gray-900 dark:text-gray-100">
                {raag.samay || "Unknown"}
              </dd>
            </div>
            <div className="bg-white dark:bg-m3-surface-container-dark p-4 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark">
              <dt className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider mb-1">
                Vadi
              </dt>
              <dd className="font-semibold text-gray-900 dark:text-gray-100">
                {raag.vadi || "Unknown"}
              </dd>
            </div>
            <div className="bg-white dark:bg-m3-surface-container-dark p-4 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark">
              <dt className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider mb-1">
                Samvadi
              </dt>
              <dd className="font-semibold text-gray-900 dark:text-gray-100">
                {raag.samvadi || "Unknown"}
              </dd>
            </div>
          </dl>
        </header>

        {/* Aaroh / Avaroh */}
        <section
          aria-labelledby="chalan-heading"
          className="bg-m3-secondary/10 dark:bg-m3-secondary-dark/10 border border-m3-secondary/20 dark:border-m3-secondary-dark/20 p-6 md:p-8 rounded-3xl mb-12 animate-page-enter animate-page-delay-2"
        >
          <h2 id="chalan-heading" className="sr-only">
            Aaroh and Avaroh Scale
          </h2>
          <div className="grid md:grid-cols-2 gap-8">
            <div>
              <h3 className="text-xs font-bold text-m3-secondary dark:text-m3-secondary-dark uppercase tracking-widest mb-2.5">
                Aaroh (Ascent)
              </h3>
              <p className="text-xl sm:text-2xl font-medium text-gray-900 dark:text-white tracking-wide">
                {raag.aaroh || "Not documented"}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-bold text-m3-secondary dark:text-m3-secondary-dark uppercase tracking-widest mb-2.5">
                Avaroh (Descent)
              </h3>
              <p className="text-xl sm:text-2xl font-medium text-gray-900 dark:text-white tracking-wide">
                {raag.avaroh || "Not documented"}
              </p>
            </div>
          </div>
        </section>

        {/* Description Section */}
        {raag.description && (
          <section className="mb-12 animate-page-enter animate-page-delay-2">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
              About Raag {raag.name}
            </h2>
            <p className="max-w-[58ch] text-base sm:text-lg text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-line text-pretty">
              {raag.description}
            </p>
          </section>
        )}

        {/* Structured Angs & Melodic Variants Section */}
        {angVariants.length > 0 && (
          <section className="mb-14 animate-page-enter animate-page-delay-2">
            <div className="flex items-center gap-2.5 mb-5">
              <span
                className="material-symbols-rounded text-2xl text-m3-primary dark:text-m3-primary-dark"
                aria-hidden="true"
              >
                account_tree
              </span>
              <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
                Angs &amp; Melodic Variants
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {angVariants.map((variant, idx) => (
                <article
                  key={`${variant.name}-${idx}`}
                  className="bg-white dark:bg-m3-surface-container-dark p-5 sm:p-6 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white text-balance">
                      {variant.name}
                    </h3>
                    {variant.thaat && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-m3-secondary/10 dark:bg-m3-secondary-dark/15 text-m3-secondary dark:text-m3-secondary-dark border border-m3-secondary/20">
                        {variant.thaat} Thaat
                      </span>
                    )}
                  </div>

                  {(variant.aaroh || variant.avaroh) && (
                    <div className="pt-2.5 border-t border-m3-surface-high/70 dark:border-m3-surface-high-dark space-y-1 text-sm">
                      {variant.aaroh && (
                        <p className="text-gray-800 dark:text-gray-200">
                          <span className="font-bold text-m3-secondary dark:text-m3-secondary-dark mr-1.5">
                            Aaroh:
                          </span>
                          {variant.aaroh}
                        </p>
                      )}
                      {variant.avaroh && (
                        <p className="text-gray-800 dark:text-gray-200">
                          <span className="font-bold text-m3-secondary dark:text-m3-secondary-dark mr-1.5">
                            Avaroh:
                          </span>
                          {variant.avaroh}
                        </p>
                      )}
                    </div>
                  )}

                  {(variant.vadi || variant.samvadi) && (
                    <p className="text-xs font-semibold text-gray-600 dark:text-gray-400">
                      {variant.vadi && <span>Vadi: {variant.vadi}</span>}
                      {variant.vadi && variant.samvadi && <span className="mx-2">·</span>}
                      {variant.samvadi && <span>Samvadi: {variant.samvadi}</span>}
                    </p>
                  )}

                  {variant.notes && (
                    <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed text-pretty">
                      {variant.notes}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Further Reading & Archival Notes Section */}
        {furtherReading.length > 0 && (
          <section className="mb-14 animate-page-enter animate-page-delay-2">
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
                  className="group bg-white dark:bg-m3-surface-container-dark p-5 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-m3-secondary/10 dark:bg-m3-secondary-dark/15 text-m3-secondary dark:text-m3-secondary-dark">
                        {link.source || "Archive"}
                      </span>
                      <span
                        className="material-symbols-rounded text-gray-500 dark:text-gray-400 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 text-lg"
                        aria-hidden="true"
                      >
                        arrow_outward
                      </span>
                    </div>
                    <h3 className="font-bold text-gray-900 dark:text-white text-base md:text-lg group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors line-clamp-2 text-balance">
                      {link.title}
                    </h3>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-3 truncate font-mono">
                    {link.url.replace(/^https?:\/\/(www\.)?/, "")}
                  </p>
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Associated Bandishes Hub */}
        <section className="animate-page-enter animate-page-delay-3">
          <div className="flex items-center justify-between gap-3 mb-6">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">
              Bandishes in {raag.name}
            </h2>
            <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400">
              {associatedBandishes.length} {associatedBandishes.length === 1 ? "Composition" : "Compositions"}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {associatedBandishes.length > 0 ? (
              associatedBandishes.map((b) => (
                <Link
                  href={`/bandish/${b.id}`}
                  key={b.id}
                  className="group bg-white dark:bg-m3-surface-container-dark p-5 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark transition-all duration-200 hover:-translate-y-0.5 flex justify-between items-center gap-3 overflow-hidden min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <h3 className="font-bold text-gray-900 dark:text-white text-lg group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors break-words [overflow-wrap:anywhere] line-clamp-2">
                        {b.title}
                      </h3>
                      {b.raag_ang && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/20">
                          {b.raag_ang}
                        </span>
                      )}
                      {b.is_published === false && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/25"
                          title="Admin Only Draft"
                        >
                          <span className="material-symbols-rounded text-sm" aria-hidden="true">
                            lock
                          </span>
                          <span>Draft</span>
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 text-pretty">
                      {[b.taal, b.composer && b.composer.toLowerCase() !== "unknown" ? b.composer : null]
                        .filter(Boolean)
                        .join(" · ") || "Traditional"}
                    </p>
                  </div>
                  <span
                    className="material-symbols-rounded text-gray-500 dark:text-gray-400 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors shrink-0"
                    aria-hidden="true"
                  >
                    chevron_right
                  </span>
                </Link>
              ))
            ) : (
              <p className="text-gray-600 dark:text-gray-400 italic text-pretty">
                No published bandishes logged for this raag yet.
              </p>
            )}
          </div>
        </section>

        {/* Contributor Footer */}
        <footer className="mt-16 pt-8 text-center border-t border-m3-surface-high dark:border-m3-surface-high-dark">
          <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
            Documented by: {raag.contributor || "Bandish Wiki Editorial"}
          </p>
        </footer>
      </div>
    </main>
  );
}
