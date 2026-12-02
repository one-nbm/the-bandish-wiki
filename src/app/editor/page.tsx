import {
  getUserRole,
  getPendingContributions,
  getMyContributions,
  getStagingCounts,
  getPendingRoleApplications,
} from "@/app/actions";
import { redirect } from "next/navigation";
import Link from "next/link";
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
  
  const contributorName = user?.user_metadata?.contributor_name || "Anonymous";

  // Fetch user records, full database records, and queue records in parallel
  const [
    userBandishesRes, 
    userRaagsRes, 
    allBandishesRes, 
    allRaagsRes,
    pendingContributionsRes,
    myContributionsRes,
    stagingCountsRes,
    pendingRoleAppsRes
  ] = await Promise.all([
    supabase
      .from("bandishes")
      .select("id, title, raag, taal, composer, lay, tradition, is_published", { count: "exact" })
      .eq("contributor", contributorName)
      .order("title", { ascending: true }),
    supabase
      .from("raags")
      .select("id, name, slug, thaat, samay, vadi, samvadi", { count: "exact" })
      .eq("contributor", contributorName)
      .order("name", { ascending: true }),
    fetchAllBandishes((from, to, countExact) =>
      supabase
        .from("bandishes")
        .select("id, title, raag, taal, composer, lay, tradition, is_published", countExact ? { count: "exact" } : undefined)
        .order("title", { ascending: true })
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

  const userBandishes = userBandishesRes.data || [];
  const bandishCount = userBandishesRes.count || 0;
  const userRaags = userRaagsRes.data || [];
  const raagCount = userRaagsRes.count || 0;

  const allBandishes = allBandishesRes || [];
  const allRaags = allRaagsRes.data || [];

  const pendingContributions = pendingContributionsRes.data || [];
  const myContributions = myContributionsRes.data || [];
  const pendingRoleApplications = pendingRoleAppsRes.data || [];

  return (
    <main className="min-h-screen bg-transparent relative transition-colors duration-500">
      
      {/* Ambient Background Glow */}
      <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-m3-primary/20 dark:bg-m3-primary-dark/10 blur-[100px] rounded-full pointer-events-none opacity-50" />

      <div className="max-w-5xl mx-auto mt-4 md:mt-8 p-6 md:p-12 relative z-10">
        
        {/* Editor Header */}
        <div className="mb-12">
          <nav aria-label="Breadcrumb" className="mb-5">
            <ol className="flex items-center gap-1.5 text-sm font-bold text-gray-600 dark:text-gray-400">
              <li>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-2 -ml-2 rounded-full text-m3-primary dark:text-m3-primary-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-container-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                >
                  <span className="material-symbols-rounded text-[1.1rem]" aria-hidden="true">arrow_back</span>
                  <span>Wiki</span>
                </Link>
              </li>
              <li aria-hidden="true" className="text-gray-400 dark:text-gray-500">/</li>
              <li aria-current="page" className="text-gray-900 dark:text-white px-1">Editor Dashboard</li>
            </ol>
          </nav>

          <div className="flex items-center gap-2 mb-2">
            <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full uppercase tracking-wider ${
              role === "admin"
                ? "bg-m3-primary/10 text-m3-primary dark:bg-m3-primary-dark/20 dark:text-m3-primary-dark border border-m3-primary/20"
                : "bg-m3-tertiary/10 text-m3-tertiary dark:bg-m3-tertiary-dark/20 dark:text-m3-tertiary-dark border border-m3-tertiary/20"
            }`}>
              {role === "admin" ? "Administrator Access" : "Community Contributor"}
            </span>
          </div>
          <h1 
            className="text-4xl md:text-5xl font-bold text-gray-900 dark:text-white tracking-tight leading-tight"
            style={{ fontVariationSettings: '"wght" 900, "wdth" 141, "ROND" 50' }}
          >
            Editor Dashboard
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2 font-medium">
            Manage your compositions, theoretical contributions, and community submissions
          </p>
        </div>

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
