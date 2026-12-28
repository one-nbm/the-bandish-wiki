import { MetadataRoute } from "next";
import { CURATED_BOOKS } from "@/data/books";
import { getCachedSitemapEntries } from "@/utils/supabase/cachedQueries";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { bandishIds, raagSlugs } = await getCachedSitemapEntries();

  const baseUrl = "https://bandish-wiki.vercel.app";

  const bandishUrls = bandishIds.map((id) => ({
    url: `${baseUrl}/bandish/${id}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  const raagUrls = raagSlugs.map((slug) => ({
    url: `${baseUrl}/raag/${slug}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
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
      changeFrequency: "weekly" as const,
      priority: 0.85,
    }));

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${baseUrl}/raags`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/books`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.75,
    },
    {
      url: `${baseUrl}/about/using-the-wiki`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/about/raag-terms`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/about/sur-notation`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.7,
    },
    ...bookUrls,
    ...raagUrls,
    ...bandishUrls,
  ];
}
