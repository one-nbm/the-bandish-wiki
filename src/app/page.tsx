import type { Metadata } from "next";
import HomeClient, { type InitialWelcomeData } from "@/components/HomeClient";
import type {
  SampleBandishExcerpt,
  WelcomeRaagRecord,
} from "@/components/WelcomeScreen";
import {
  getCachedPublicBandishes,
  getCachedPublicRaags,
} from "@/utils/supabase/cachedQueries";

export const metadata: Metadata = {
  title: {
    absolute: "The Bandish Wiki — Hindustani Classical Bandishes, Lyrics & Raags",
  },
  description:
    "An open, ad-free archive of Hindustani classical bandishes — explore traditional khyal and tarana compositions with Devanagari lyrics, phonetic transliteration, raag scales, source books, and reference recordings.",
  alternates: {
    canonical: "https://bandish-wiki.vercel.app/",
  },
  openGraph: {
    title: "The Bandish Wiki — Hindustani Classical Bandishes, Lyrics & Raags",
    description:
      "An open, ad-free archive of Hindustani classical bandishes with Devanagari lyrics, phonetic transliteration, raag scales, source books, and reference recordings.",
    url: "https://bandish-wiki.vercel.app/",
    siteName: "The Bandish Wiki",
    locale: "en_US",
    type: "website",
  },
  robots: {
    index: true,
    follow: true,
  },
};

function getSamayMeta(hour: number) {
  if (hour >= 5 && hour < 12) {
    return { samay: "Morning", label: "Morning Samay", icon: "wb_sunny" };
  }
  if (hour >= 12 && hour < 17) {
    return { samay: "Afternoon", label: "Afternoon Samay", icon: "light_mode" };
  }
  if (hour >= 17 && hour < 21) {
    return { samay: "Evening", label: "Evening Samay", icon: "clear_night" };
  }
  return { samay: "Night", label: "Night Samay", icon: "bedtime" };
}

function pickDeterministicItem<T>(pool: T[], seedKey: string, now: Date): T | null {
  if (pool.length === 0) return null;
  const seedString = `${now.getUTCFullYear()}-${now.getUTCMonth()}-${now.getUTCDate()}-${seedKey}`;
  let hash = 0;
  for (let i = 0; i < seedString.length; i++) {
    hash = (hash << 5) - hash + seedString.charCodeAt(i);
    hash = hash & hash;
  }
  return pool[Math.abs(hash) % pool.length] || null;
}

interface CachedBandishRow {
  id: string;
  title: string;
  raag?: string | null;
  taal?: string | null;
  composer?: string | null;
  book?: string | null;
  notes?: string | null;
  is_published?: boolean | null;
  lyrics?: { devanagari?: string | null; english?: string | null } | null;
  youtube_renditions?: Array<{ artist?: string | null }> | null;
}

async function buildInitialWelcomeData(): Promise<InitialWelcomeData | undefined> {
  try {
    const [rawBandishes, raagsResult] = await Promise.all([
      getCachedPublicBandishes(),
      getCachedPublicRaags(),
    ]);

    const pub = ((rawBandishes as CachedBandishRow[]) || []).filter(
      (b) => b.is_published !== false
    );
    const initialRaags: WelcomeRaagRecord[] = (raagsResult.data || []).map((r) => ({
      name: r.name,
      slug: r.slug,
      thaat: r.thaat,
      samay: r.samay,
    }));

    const raagsSet = new Set<string>();
    const raagCounts: Record<string, number> = {};
    const raagDisplayCounts = new Map<string, number>();
    const booksSet = new Set<string>();
    let audioCount = 0;
    let totalRenditions = 0;
    const samples: SampleBandishExcerpt[] = [];

    for (const b of pub) {
      const raagTrimmed = (b.raag || "").trim();
      if (raagTrimmed) {
        raagsSet.add(raagTrimmed);
        const key = raagTrimmed.toLowerCase();
        raagCounts[key] = (raagCounts[key] || 0) + 1;
        raagDisplayCounts.set(raagTrimmed, (raagDisplayCounts.get(raagTrimmed) || 0) + 1);
      }

      const bk = (b.book || "").trim();
      if (bk && bk.toLowerCase() !== "n/a") {
        booksSet.add(bk.split(",")[0].trim().toLowerCase());
      }

      const renditions = Array.isArray(b.youtube_renditions) ? b.youtube_renditions : [];
      const renditionCount = renditions.length;
      const hasAudio = renditionCount > 0;
      if (hasAudio) {
        audioCount += 1;
        totalRenditions += renditionCount;
      }

      const devRaw = (b.lyrics?.devanagari || "").trim();
      const engRaw = (b.lyrics?.english || "").trim();
      if (devRaw && engRaw) {
        const devLines = devRaw
          .split(/\n+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 2);
        const engLines = engRaw
          .split(/\n+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 2);

        if (devLines.length > 0 && engLines.length > 0) {
          const seenArtists = new Set<string>();
          const renditionArtists: string[] = [];
          for (const item of renditions) {
            const rawArtist = typeof item?.artist === "string" ? item.artist.trim() : "";
            if (!rawArtist) continue;
            const artistKey = rawArtist.toLowerCase();
            if (!seenArtists.has(artistKey)) {
              seenArtists.add(artistKey);
              renditionArtists.push(rawArtist);
            }
          }
          samples.push({
            id: String(b.id),
            title: b.title,
            raag: raagTrimmed,
            taal: b.taal ?? null,
            composer: b.composer ?? null,
            book: b.book ?? null,
            notes: b.notes ?? null,
            hasAudio,
            renditionCount,
            renditionArtists,
            devanagariLines: devLines,
            englishLines: engLines,
          });
        }
      }
    }

    const topRaags = Array.from(raagDisplayCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => (b.count !== a.count ? b.count - a.count : a.name.localeCompare(b.name)))
      .slice(0, 12);

    const now = new Date();
    const multiRenditionPool = samples.filter((b) => (b.renditionCount ?? 0) >= 3);
    const eligiblePool = multiRenditionPool.length > 0 ? multiRenditionPool : samples;
    const sortedSamples = [...eligiblePool].sort((a, b) => a.id.localeCompare(b.id));
    const featuredSample = pickDeterministicItem(
      sortedSamples,
      "daily-featured-bandish",
      now
    );

    // Pick a deterministic Samay raag (UTC-aligned for SSR; client refines to local clock after mount)
    const samayMeta = getSamayMeta(now.getUTCHours());
    const populatedRaags = initialRaags.filter(
      (r) => (raagCounts[r.name.trim().toLowerCase()] || 0) > 0
    );
    let samayPool = populatedRaags.filter((r) =>
      (r.samay || "").toLowerCase().includes(samayMeta.samay.toLowerCase())
    );
    if (samayPool.length === 0) {
      samayPool = [...populatedRaags]
        .sort(
          (a, b) =>
            (raagCounts[b.name.trim().toLowerCase()] || 0) -
            (raagCounts[a.name.trim().toLowerCase()] || 0)
        )
        .slice(0, 10);
    }
    const pickedRaag = pickDeterministicItem(
      [...samayPool].sort((a, b) => a.name.localeCompare(b.name)),
      samayMeta.samay,
      now
    );

    return {
      totalBandishes: pub.length,
      totalRaags: raagsSet.size,
      audioCount,
      totalRenditions,
      bookCount: booksSet.size,
      raagCounts,
      topRaags,
      featuredSample,
      initialRaags,
      initialFeaturedRaag: pickedRaag
        ? {
            ...pickedRaag,
            bandishCount: raagCounts[pickedRaag.name.trim().toLowerCase()] || 0,
            samayKey: samayMeta.samay,
            samayLabel: samayMeta.label,
            samayIcon: samayMeta.icon,
          }
        : null,
    };
  } catch (err) {
    console.error("Failed to build initial SSR welcome summary:", err);
    return undefined;
  }
}

export default async function HomePage() {
  const initialWelcome = await buildInitialWelcomeData();

  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "The Bandish Wiki",
    alternateName: ["Bandish Wiki", "BandishWiki"],
    url: "https://bandish-wiki.vercel.app/",
    description:
      "An open, ad-free archive of Hindustani classical bandishes with Devanagari lyrics, phonetic transliteration, raag scales, source books, and reference recordings.",
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: "https://bandish-wiki.vercel.app/?q={search_term_string}",
      },
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
      />
      <HomeClient initialWelcome={initialWelcome} />
    </>
  );
}
