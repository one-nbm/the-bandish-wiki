import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUserRole, getStagingBandishes } from "@/app/actions";
import { createClient } from "@/utils/supabase/server";
import { fetchAllBandishes } from "@/utils/supabase/fetchAll";
import VerifyQueueClient from "./VerifyQueueClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "OCR Verification Queue | The Bandish Wiki",
  description:
    "Side-by-side Devanagari proofreading cockpit for verifying dual-OCR bandish scans before publishing.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function VerifyQueuePage() {
  const role = await getUserRole();
  if (role !== "admin") {
    redirect("/editor");
  }

  const supabase = await createClient();

  const [stagingRes, existingBandishes, raagsRes] = await Promise.all([
    getStagingBandishes(),
    fetchAllBandishes((from, to, countExact) =>
      supabase
        .from("bandishes")
        .select(
          "id, title, raag, taal, book, lyrics, is_published",
          countExact ? { count: "exact" } : undefined
        )
        .order("title", { ascending: true })
        .range(from, to)
    ),
    supabase.from("raags").select("name").order("name", { ascending: true }),
  ]);

  const stagingItems = stagingRes.success ? stagingRes.data : [];
  const canonicalRaags = (raagsRes.data || []).map((r: { name: string }) => r.name);

  return (
    <main className="min-h-screen bg-transparent relative transition-colors duration-500">
      <div className="max-w-[1520px] mx-auto px-3 sm:px-5 lg:px-6 pt-2 pb-10 relative z-10">
        <VerifyQueueClient
          initialItems={stagingItems}
          existingBandishes={existingBandishes || []}
          canonicalRaags={canonicalRaags}
        />
      </div>
    </main>
  );
}
