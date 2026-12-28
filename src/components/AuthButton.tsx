import { createClient } from "@/utils/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getUserRole, type AdminNotificationSnapshot } from "@/app/actions";
import UserAccountMenu, { ContributionNotification } from "./UserAccountMenu";
import AdminNotificationWatcher from "./AdminNotificationWatcher";
import SignInModal from "./SignInModal";
import { PreferencesRoleSync, GlobalSettingsButton } from "./PreferencesProvider";

export default async function AuthButton() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return (
      <>
        <PreferencesRoleSync isAdmin={false} />
        <GlobalSettingsButton />
        <SignInModal />
      </>
    );
  }

  const role = await getUserRole();

  let pendingRequestsCount = 0;
  let adminSnapshot: AdminNotificationSnapshot | null = null;
  let contributionNotifications: ContributionNotification[] = [];

  const supabaseAdmin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // If user is Admin: fetch pending contributions, role applications, and staged bandishes
  if (role === "admin") {
    const [contribRes, roleAppsRes, stagedRes] = await Promise.all([
      supabaseAdmin
        .from("contributions")
        .select("id, title, type, created_at", { count: "exact" })
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(1),
      supabaseAdmin
        .from("role_applications")
        .select("id, applicant_name, created_at", { count: "exact" })
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(1),
      supabaseAdmin
        .from("staging_bandishes")
        .select("id, title, book, created_at", { count: "exact" })
        .in("status", ["pending", "needs_review"])
        .order("created_at", { ascending: false })
        .limit(1),
    ]);

    const pendingContribCount = contribRes.count || 0;
    const pendingRoleCount = roleAppsRes.count || 0;
    const pendingStagedCount = stagedRes.count || 0;

    pendingRequestsCount = pendingContribCount + pendingRoleCount;

    const latestContrib = contribRes.data?.[0] as
      | { id: string; title?: string | null; type?: string | null }
      | undefined;
    const latestRole = roleAppsRes.data?.[0] as
      | { id: string; applicant_name?: string | null }
      | undefined;
    const latestStaged = stagedRes.data?.[0] as
      | { id: string; title?: string | null; book?: string | null }
      | undefined;

    adminSnapshot = {
      pendingStagedCount,
      latestStagedId: latestStaged?.id ?? null,
      latestStagedTitle: latestStaged?.title ?? null,
      latestStagedBook: latestStaged?.book ?? null,
      pendingContributionsCount: pendingContribCount,
      latestContributionId: latestContrib?.id ?? null,
      latestContributionTitle: latestContrib?.title ?? null,
      latestContributionType: latestContrib?.type ?? null,
      pendingRoleAppsCount: pendingRoleCount,
      latestRoleAppId: latestRole?.id ?? null,
      latestRoleAppName: latestRole?.applicant_name ?? null,
    };
  }

  // Fetch approved or deleted contributions for this user's email
  if (user.email) {
    const { data: notifs } = await supabaseAdmin
      .from("contributions")
      .select("id, title, type, status, reviewer_notes, reviewed_at")
      .eq("contributor_email", user.email)
      .in("status", ["approved", "deleted"])
      .order("reviewed_at", { ascending: false })
      .limit(15);
    contributionNotifications = (notifs as ContributionNotification[]) || [];
  }

  return (
    <>
      <PreferencesRoleSync isAdmin={role === "admin"} />
      <UserAccountMenu
        email={user.email || "User"}
        role={role}
        pendingRequestsCount={pendingRequestsCount}
        contributionNotifications={contributionNotifications}
      />
      {adminSnapshot && <AdminNotificationWatcher initialSnapshot={adminSnapshot} />}
    </>
  );
}
