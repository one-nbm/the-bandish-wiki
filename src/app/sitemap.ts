import { MetadataRoute } from 'next';
import { createClient } from "@supabase/supabase-js";
import { CURATED_BOOKS } from "@/data/books";

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  // Fetch all published bandishes
  const { data: bandishes } = await supabase
    .from("bandishes")
    .select("id")
    .neq("is_published", false);
  
  // Fetch all raags
  const { data: raags } = await supabase.from("raags").select("slug");

  const baseUrl = 'https://bandish-wiki.vercel.app';

  const bandishUrls = (bandishes || []).map((bandish) => ({
    url: `${baseUrl}/bandish/${bandish.id}`,
    lastModified: new Date(),
    changeFrequency: 'weekly' as const,
    priority: 0.8,
  }));

  const raagUrls = (raags || []).map((raag) => ({
    url: `${baseUrl}/raag/${raag.slug}`,
    lastModified: new Date(),
    changeFrequency: 'weekly' as const,
    priority: 0.9,
  }));

  const seenBookTitles = new Set<string>();
  const bookUrls = Object.values(CURATED_BOOKS)
    .filter((book) => {
      const key = book.title.split(",")[0].trim().toLowerCase();
      if (seenBookTitles.has(key)) return false;
      seenBookTitles.add(key);
      return true;
    })
    .map((book) => ({
      url: `${baseUrl}/book/${book.slug}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: 0.85,
    }));

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${baseUrl}/raags`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/books`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    ...bookUrls,
    ...raagUrls,
    ...bandishUrls,
  ];
}
