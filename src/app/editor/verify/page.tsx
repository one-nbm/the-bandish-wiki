import { redirect } from "next/navigation";
import { getUserRole, getStagingBandishes } from "@/app/actions";
import { createClient } from "@/utils/supabase/server";
import { fetchAllBandishes } from "@/utils/supabase/fetchAll";
import VerifyQueueClient from "./VerifyQueueClient";

export const dynamic = "force-dynamic";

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
        .select("id, title, raag, taal, book, lyrics, is_published", countExact ? { count: "exact" } : undefined)
        .order("title", { ascending: true })
        .range(from, to)
    ),
    supabase.from("raags").select("name").order("name", { ascending: true }),
  ]);

  const stagingItems = stagingRes.success ? stagingRes.data : [];
  const canonicalRaags = (raagsRes.data || []).map((r: { name: string }) => r.name);

  return (
    <main className="min-h-screen bg-transparent relative transition-colors duration-500">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-20 relative z-10">
        <VerifyQueueClient
          initialItems={stagingItems}
          existingBandishes={existingBandishes || []}
          canonicalRaags={canonicalRaags}
        />
      </div>
    </main>
  );
}
