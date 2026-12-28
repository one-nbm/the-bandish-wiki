import { redirect } from "next/navigation";

interface LegacyGuideSearchParams {
  tab?: string | string[];
  raag?: string | string[];
  slug?: string | string[];
  aaroh?: string | string[];
  avaroh?: string | string[];
}

function firstParam(val?: string | string[]): string | undefined {
  if (Array.isArray(val)) return val[0];
  return val;
}

/**
 * Legacy `/guide` route preserved as a clean redirect into the multi-page `/about` hierarchy.
 */
export default async function LegacyWikiGuideRedirect({
  searchParams,
}: {
  searchParams: Promise<LegacyGuideSearchParams>;
}) {
  const params = await searchParams;
  const tab = firstParam(params.tab);

  if (tab === "terms") {
    redirect("/about/raag-terms");
  }

  if (tab === "notation") {
    const qs = new URLSearchParams();
    const raag = firstParam(params.raag);
    const slug = firstParam(params.slug);
    const aaroh = firstParam(params.aaroh);
    const avaroh = firstParam(params.avaroh);
    if (raag) qs.set("raag", raag);
    if (slug) qs.set("slug", slug);
    if (aaroh) qs.set("aaroh", aaroh);
    if (avaroh) qs.set("avaroh", avaroh);
    const queryString = qs.toString();
    redirect(queryString ? `/about/sur-notation?${queryString}` : "/about/sur-notation");
  }

  if (tab === "wiki") {
    redirect("/about/using-the-wiki");
  }

  redirect("/about");
}
