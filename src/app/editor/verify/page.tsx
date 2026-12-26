import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUserRole, getStagingBandishes } from "@/app/actions";
import { createClient } from "@/utils/supabase/server";
import { fetchAllBandishes } from "@/utils/supabase/fetchAll";
import VerifyQueueClient from "./VerifyQueueClient";
import VerifyQueueSkeleton from "./VerifyQueueSkeleton";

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

async function VerifyQueueDataLoader() {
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
        .order("id", { ascending: true })
        .range(from, to)
    ),
    supabase.from("raags").select("name").order("name", { ascending: true }),
  ]);

  const stagingItems = stagingRes.success ? stagingRes.data : [];
  const canonicalRaags = (raagsRes.data || []).map((r: { name: string }) => r.name);

  return (
    <VerifyQueueClient
      initialItems={stagingItems}
      existingBandishes={existingBandishes || []}
      canonicalRaags={canonicalRaags}
    />
  );
}

export default async function VerifyQueuePage() {
  const role = await getUserRole();
  if (role !== "admin") {
    redirect("/editor");
  }

  return (
    <main className="min-h-[calc(100dvh-3.5rem)] verify-studio-shell bg-transparent relative overflow-x-clip transition-colors duration-500 flex flex-col">
      <div className="flex-1 min-h-0 flex flex-col max-w-[1600px] w-full mx-auto px-4 sm:px-5 lg:px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:pb-4 relative z-10">
        <Suspense fallback={<VerifyQueueSkeleton />}>
          <VerifyQueueDataLoader />
        </Suspense>
      </div>
    </main>
  );
}
