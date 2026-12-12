import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { fetchAllBandishes } from "@/utils/supabase/fetchAll";

export const CACHE_TAG_BANDISHES = "bandishes";
export const CACHE_TAG_RAAGS = "raags";

function getPublicSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

function getStatsSupabase() {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
  }
  return getPublicSupabase();
}

export interface CachedRaagDirectoryRow {
  id: string;
  name: string;
  slug: string;
  thaat: string | null;
  samay: string | null;
  vadi: string | null;
  samvadi: string | null;
  angs: Array<{ name?: string }> | null;
}

export interface CachedBookStatItem {
  key: string;
  rawTitle: string;
  publishedCount: number;
  privateCount: number;
  raagCount: number;
}

export interface CachedBookDetailStatRow {
  raag: string | null;
  taal: string | null;
  composer: string | null;
  is_published: boolean | null;
}

/**
 * Cached list of all published bandishes for public `/` archive browsing.
 * Automatically invalidated via `revalidateTag("bandishes", { expire: 0 })` on admin writes.
 */
export const getCachedPublicBandishes = unstable_cache(
  async () => {
    const supabase = getPublicSupabase();
    return fetchAllBandishes((from, to, countExact) =>
      supabase
        .from("bandishes")
        .select(
          "id, title, raag, raag_ang, taal, lay, composer, tradition, book, source_page, source_type, lyrics, lyric_versions, youtube_renditions, contributor, is_published",
          countExact ? { count: "exact" } : undefined
        )
        .neq("is_published", false)
        .order("id", { ascending: true })
        .range(from, to)
    );
  },
  ["public-bandishes-archive-v3"],
  { tags: [CACHE_TAG_BANDISHES], revalidate: 3600 }
);

/**
 * Cached raags directory metadata (all 146 raags).
 */
export const getCachedPublicRaags = unstable_cache(
  async (): Promise<{ data: CachedRaagDirectoryRow[]; hasError: boolean }> => {
    const supabase = getPublicSupabase();
    const { data, error } = await supabase
      .from("raags")
      .select("id, name, slug, thaat, samay, vadi, samvadi, angs")
      .order("name");
    if (error) {
      console.error("getCachedPublicRaags error:", error);
      return { data: [], hasError: true };
    }
    return { data: (data as CachedRaagDirectoryRow[]) || [], hasError: false };
  },
  ["public-raags-directory-v2"],
  { tags: [CACHE_TAG_RAAGS], revalidate: 3600 }
);

/**
 * Cached published bandish counts grouped by raag name (tiny ~3 KB payload for `/raags`).
 */
export const getCachedPublishedBandishCountsByRaag = unstable_cache(
  async (): Promise<Record<string, number>> => {
    const supabase = getPublicSupabase();
    const rows = await fetchAllBandishes<{ raag: string | null }>((from, to, countExact) =>
      supabase
        .from("bandishes")
        .select("raag", countExact ? { count: "exact" } : undefined)
        .neq("is_published", false)
        .order("id", { ascending: true })
        .range(from, to)
    );

    const counts: Record<string, number> = {};
    for (const row of rows || []) {
      if (row.raag) {
        counts[row.raag] = (counts[row.raag] || 0) + 1;
      }
    }
    return counts;
  },
  ["public-bandish-counts-by-raag-v1"],
  { tags: [CACHE_TAG_BANDISHES], revalidate: 3600 }
);

/**
 * Cached aggregated book stats for `/books` (avoids downloading thousands of bandish rows per hit).
 */
export const getCachedBookDirectoryStats = unstable_cache(
  async (): Promise<CachedBookStatItem[]> => {
    const statsSupabase = getStatsSupabase();
    const allBandishes = await fetchAllBandishes<{
      book: string | null;
      raag: string | null;
      is_published: boolean | null;
    }>((from, to, countExact) =>
      statsSupabase
        .from("bandishes")
        .select("book, raag, is_published", countExact ? { count: "exact" } : undefined)
        .order("id", { ascending: true })
        .range(from, to)
    );

    const byKey = new Map<
      string,
      {
        rawTitle: string;
        publishedCount: number;
        privateCount: number;
        raags: Set<string>;
      }
    >();

    for (const b of allBandishes || []) {
      const rawBook = b.book?.trim();
      if (!rawBook || rawBook.toLowerCase() === "n/a") continue;
      const key = rawBook.split(",")[0].trim().toLowerCase();
      let entry = byKey.get(key);
      if (!entry) {
        entry = {
          rawTitle: rawBook,
          publishedCount: 0,
          privateCount: 0,
          raags: new Set<string>(),
        };
        byKey.set(key, entry);
      }
      if (b.is_published === false) {
        entry.privateCount += 1;
      } else {
        entry.publishedCount += 1;
      }
      if (b.raag) {
        entry.raags.add(b.raag.trim());
      }
    }

    return Array.from(byKey.entries()).map(([key, st]) => ({
      key,
      rawTitle: st.rawTitle,
      publishedCount: st.publishedCount,
      privateCount: st.privateCount,
      raagCount: st.raags.size,
    }));
  },
  ["book-directory-stats-v1"],
  { tags: [CACHE_TAG_BANDISHES], revalidate: 3600 }
);

/**
 * Cached public visible catalogue + aggregate stats for `/book/[slug]`.
 */
export const getCachedPublicBookDetail = unstable_cache(
  async (cleanBookPrefix: string) => {
    const publicSupabase = getPublicSupabase();
    const statsSupabase = getStatsSupabase();

    const [visibleBandishes, fullBookStatsRows] = await Promise.all([
      fetchAllBandishes((from, to, countExact) =>
        publicSupabase
          .from("bandishes")
          .select(
            "id, title, raag, raag_ang, taal, composer, tradition, lyrics, youtube_renditions, is_published, lay, book, source_type, source_page",
            countExact ? { count: "exact" } : undefined
          )
          .ilike("book", `${cleanBookPrefix}%`)
          .neq("is_published", false)
          .order("id", { ascending: true })
          .range(from, to)
      ),
      fetchAllBandishes<CachedBookDetailStatRow>((from, to, countExact) =>
        statsSupabase
          .from("bandishes")
          .select("raag, taal, composer, is_published", countExact ? { count: "exact" } : undefined)
          .ilike("book", `${cleanBookPrefix}%`)
          .order("id", { ascending: true })
          .range(from, to)
      ),
    ]);

    return {
      visibleBandishes: visibleBandishes || [],
      fullBookStatsRows: fullBookStatsRows || [],
    };
  },
  ["public-book-detail-v1"],
  { tags: [CACHE_TAG_BANDISHES], revalidate: 3600 }
);

/**
 * Cached IDs and slugs for `/sitemap.xml` so search engine crawlers don't hammer Supabase.
 */
export const getCachedSitemapEntries = unstable_cache(
  async () => {
    const supabase = getPublicSupabase();
    const [bandishes, raagsRes] = await Promise.all([
      fetchAllBandishes<{ id: string }>((from, to, countExact) =>
        supabase
          .from("bandishes")
          .select("id", countExact ? { count: "exact" } : undefined)
          .neq("is_published", false)
          .order("id", { ascending: true })
          .range(from, to)
      ),
      supabase.from("raags").select("slug").order("slug"),
    ]);

    return {
      bandishIds: (bandishes || []).map((b) => b.id),
      raagSlugs: ((raagsRes.data as Array<{ slug: string }> | null) || [])
        .map((r) => r.slug)
        .filter(Boolean),
    };
  },
  ["public-sitemap-entries-v1"],
  { tags: [CACHE_TAG_BANDISHES, CACHE_TAG_RAAGS], revalidate: 3600 }
);
