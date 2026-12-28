import {
  getUserRole,
  getPendingContributions,
  getMyContributions,
  getStagingCounts,
  getPendingRoleApplications,
} from "@/app/actions";
import { redirect } from "next/navigation";
import { WikiPageHeader } from "@/components/WikiPageHeader";
import { createClient } from "@/utils/supabase/server";
import { fetchAllBandishes } from "@/utils/supabase/fetchAll";
import EditorDashboard from "./EditorDashboard";

export default async function EditorPage() {
  const role = await getUserRole();
  if (role === "viewer") {
    redirect("/");
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  const contributorName = user?.user_metadata?.contributor_name || "The Bandish Wiki";

  // Fetch user records, full database records, and queue records in parallel
  const [
    userRaagsRes,
    allBandishesRes,
    allRaagsRes,
    pendingContributionsRes,
    myContributionsRes,
    stagingCountsRes,
    pendingRoleAppsRes
  ] = await Promise.all([
    supabase
      .from("raags")
      .select("id, name, slug, thaat, samay, vadi, samvadi", { count: "exact" })
      .eq("contributor", contributorName)
      .order("name", { ascending: true }),
    fetchAllBandishes((from, to, countExact) =>
      supabase
        .from("bandishes")
        .select(
          "id, title, raag, taal, composer, lay, tradition, is_published, contributor",
          countExact ? { count: "exact" } : undefined
        )
        .order("title", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
    ),
    supabase
      .from("raags")
      .select("id, name, slug, thaat, samay, vadi, samvadi", { count: "exact" })
      .order("name", { ascending: true }),
    role === "admin" ? getPendingContributions() : Promise.resolve({ success: true, data: [] }),
    role === "contributor" ? getMyContributions() : Promise.resolve({ success: true, data: [] }),
    role === "admin"
      ? getStagingCounts()
      : Promise.resolve({ success: true, totalPending: 0, needsReview: 0, totalAll: 0 }),
    role === "admin"
      ? getPendingRoleApplications()
      : Promise.resolve({ success: true, data: [] })
  ]);

  const allBandishes = allBandishesRes || [];
  const userBandishes = allBandishes.filter(
    (b: { contributor?: string | null }) => b.contributor === contributorName
  );
  const bandishCount = userBandishes.length;
  const userRaags = userRaagsRes.data || [];
  const raagCount = userRaagsRes.count || 0;

  const allRaags = allRaagsRes.data || [];

  const pendingContributions = pendingContributionsRes.data || [];
  const myContributions = myContributionsRes.data || [];
  const pendingRoleApplications = pendingRoleAppsRes.data || [];

  return (
    <main className="min-h-screen bg-transparent relative overflow-x-clip transition-colors duration-500">
      
      {/* Ambient Background Glow */}
      <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[min(600px,100vw)] h-[400px] bg-m3-primary/20 dark:bg-m3-primary-dark/10 blur-[100px] rounded-full pointer-events-none opacity-50" />

      <div className="max-w-6xl mx-auto page-safe-x pb-12 sm:pb-16 relative z-10">
        {/* Standardized Wiki Editor Header */}
        <WikiPageHeader
          className="mb-8 sm:mb-10"
          breadcrumbs={[
            { label: "Wiki", href: "/", icon: "arrow_back" },
            { label: "Editor Dashboard" },
          ]}
          badge={
            <span
              className={`px-3 py-1 text-xs font-bold rounded-full uppercase tracking-wider ${
                role === "admin"
                  ? "bg-m3-primary/12 text-m3-primary dark:bg-m3-primary-dark/18 dark:text-m3-primary-dark"
                  : "bg-m3-tertiary/12 text-m3-tertiary dark:bg-m3-tertiary-dark/18 dark:text-m3-tertiary-dark"
              }`}
            >
              {role === "admin" ? "Administrator Access" : "Community Contributor"}
            </span>
          }
          title="Editor Dashboard"
          subtitle="Manage your compositions, theoretical contributions, and community submissions."
        />

        <EditorDashboard 
          initialName={contributorName} 
          userRole={role}
          bandishCount={bandishCount} 
          raagCount={raagCount} 
          userBandishes={userBandishes}
          userRaags={userRaags}
          allBandishes={allBandishes}
          allRaags={allRaags}
          pendingContributions={pendingContributions}
          pendingRoleApplications={pendingRoleApplications}
          myContributions={myContributions}
          stagingPendingCount={stagingCountsRes.totalPending}
          stagingNeedsReviewCount={stagingCountsRes.needsReview}
        />
      </div>
    </main>
  );
}
