"use client";

import { useState, useEffect, useId, useMemo, useSyncExternalStore } from "react";
import SignOutButton from "./SignOutButton";
import RoleApplicationModal from "./RoleApplicationModal";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { UserRole } from "@/app/actions";
import {
  usePreferences,
  PreferencesModalShell,
  PreferencesControls,
  PREFERENCES_KBD_CLASS,
} from "./PreferencesProvider";

export interface ContributionNotification {
  id: string;
  title: string;
  type: string;
  status: "approved" | "deleted" | string;
  reviewer_notes?: string;
  reviewed_at?: string;
}

// Backwards compatibility alias
export type ApprovedContributionNotification = ContributionNotification;

interface UserAccountMenuProps {
  email: string;
  isAdmin?: boolean;
  role?: UserRole;
  pendingRequestsCount?: number;
  contributionNotifications?: ContributionNotification[];
  approvedContributions?: ContributionNotification[];
}

const emptySubscribe = () => () => {};

function loadSeenKeysFromStorage(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const stored =
      localStorage.getItem("wiki_seen_notification_keys") ||
      localStorage.getItem("wiki_seen_approved_ids");
    if (stored) return JSON.parse(stored) as string[];
  } catch {
    // ignore
  }
  return [];
}

export default function UserAccountMenu({
  email,
  isAdmin,
  role,
  pendingRequestsCount = 0,
  contributionNotifications = [],
  approvedContributions = [],
}: UserAccountMenuProps) {
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const headingId = useId();
  const pathname = usePathname();
  const router = useRouter();
  const {
    isSettingsOpen,
    toggleSettings,
    closeSettings,
    setHasAccountMenu,
    triggerRef,
  } = usePreferences();

  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [applyOriginRect, setApplyOriginRect] = useState<DOMRect | null>(null);
  const [seenNotificationKeys, setSeenNotificationKeys] = useState<string[]>(() =>
    loadSeenKeysFromStorage()
  );

  // Register this unified Account & Preferences dialog with PreferencesProvider while mounted
  useEffect(() => {
    setHasAccountMenu(true);
    return () => {
      setHasAccountMenu(false);
    };
  }, [setHasAccountMenu]);

  const effectiveRole: UserRole = role || (isAdmin ? "admin" : "viewer");
  const canAccessDashboard = effectiveRole === "admin" || effectiveRole === "contributor";

  const allNotifications: ContributionNotification[] = useMemo(() => {
    return contributionNotifications.length > 0 ? contributionNotifications : approvedContributions;
  }, [contributionNotifications, approvedContributions]);

  useEffect(() => {
    const handleNotificationUpdate = () => {
      router.refresh();
    };

    window.addEventListener("wiki-notifications-updated", handleNotificationUpdate);
    window.addEventListener("focus", handleNotificationUpdate);

    return () => {
      window.removeEventListener("wiki-notifications-updated", handleNotificationUpdate);
      window.removeEventListener("focus", handleNotificationUpdate);
    };
  }, [router]);

  const unseenNotifications = useMemo(() => {
    if (!isMounted) return [];
    return allNotifications.filter((item) => {
      const key = `${item.id}_${item.status}`;
      return !seenNotificationKeys.includes(key) && !seenNotificationKeys.includes(item.id);
    });
  }, [allNotifications, seenNotificationKeys, isMounted]);

  const unseenApproved = useMemo(
    () => unseenNotifications.filter((item) => item.status === "approved"),
    [unseenNotifications]
  );

  const unseenDeleted = useMemo(
    () => unseenNotifications.filter((item) => item.status === "deleted"),
    [unseenNotifications]
  );

  const adminPendingCount = effectiveRole === "admin" ? pendingRequestsCount : 0;
  const totalNotificationCount = adminPendingCount + unseenApproved.length + unseenDeleted.length;
  const hasNotifications =
    adminPendingCount > 0 || unseenApproved.length > 0 || unseenDeleted.length > 0;

  const handleDismiss = (itemsToDismiss: ContributionNotification[]) => {
    const keysToAdd = itemsToDismiss.map((a) => `${a.id}_${a.status}`);
    const newSeenKeys = Array.from(
      new Set([...seenNotificationKeys, ...keysToAdd, ...itemsToDismiss.map((a) => a.id)])
    );
    setSeenNotificationKeys(newSeenKeys);
    try {
      localStorage.setItem("wiki_seen_notification_keys", JSON.stringify(newSeenKeys));
      localStorage.setItem("wiki_seen_approved_ids", JSON.stringify(newSeenKeys));
    } catch {
      // ignore
    }
  };

  const openRoleApplication = (e: React.MouseEvent<HTMLButtonElement>) => {
    setApplyOriginRect(e.currentTarget.getBoundingClientRect());
    closeSettings({ restoreFocus: false });
    setIsApplyModalOpen(true);
  };

  return (
    <>
      {/* Combined M3E Account + Preferences Pill Trigger (signals both Preferences & Account) */}
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleSettings}
        aria-expanded={isSettingsOpen}
        aria-haspopup="dialog"
        aria-label={`Account & Preferences (${email})${
          totalNotificationCount > 0 ? `, ${totalNotificationCount} notifications` : ""
        }`}
        title={`Account & Preferences (${email}) · Ctrl+,`}
        className={`group relative h-11 pl-3 pr-1.5 inline-flex items-center gap-2 rounded-full cursor-pointer transition-all duration-200 hover:scale-[1.03] active:scale-95 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark ${
          isSettingsOpen
            ? "opacity-0 scale-90 pointer-events-none bg-m3-surface-container dark:bg-m3-surface-high-dark/80"
            : "opacity-100 scale-100 bg-m3-surface-container hover:bg-m3-surface-high/75 dark:bg-m3-surface-high-dark/75 dark:hover:bg-m3-surface-high-dark"
        }`}
      >
        <span
          className="material-symbols-rounded text-[1.15rem] text-gray-700 dark:text-gray-200 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors duration-200"
          aria-hidden="true"
        >
          tune
        </span>

        <span
          aria-hidden="true"
          className="w-8 h-8 rounded-full bg-m3-primary/14 group-hover:bg-m3-primary/20 dark:bg-m3-primary-dark/20 dark:group-hover:bg-m3-primary-dark/28 text-m3-primary dark:text-m3-primary-dark inline-flex items-center justify-center transition-colors duration-200 select-none"
        >
          <span className="material-symbols-rounded text-[1.25rem] leading-none">
            account_circle
          </span>
        </span>

        {totalNotificationCount > 0 && (
          <span
            aria-label={`${totalNotificationCount} notifications`}
            className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1.5 rounded-full bg-m3-error text-white text-[11px] font-black leading-none flex items-center justify-center border-2 border-m3-surface dark:border-m3-surface-dark select-none tracking-tight"
            style={{ fontVariationSettings: '"wght" 900' }}
          >
            {totalNotificationCount > 99 ? "99+" : totalNotificationCount}
          </span>
        )}
      </button>

      {/* Unified Account & Preferences Morphing Dialog */}
      <PreferencesModalShell headingId={headingId} maxWidthClassName="max-w-[24.5rem]">
        {/* Account Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-m3-surface-high dark:border-m3-surface-high-dark">
          <div className="flex items-center gap-3 min-w-0">
            <span
              aria-hidden="true"
              className="w-10 h-10 rounded-full bg-m3-primary/12 dark:bg-m3-primary-dark/16 text-m3-primary dark:text-m3-primary-dark flex items-center justify-center shrink-0 select-none"
            >
              <span className="material-symbols-rounded text-[1.35rem] leading-none">
                account_circle
              </span>
            </span>

            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Signed in
                </span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-extrabold rounded-full uppercase tracking-wider leading-none ${
                    effectiveRole === "admin"
                      ? "bg-m3-primary/12 text-m3-primary dark:bg-m3-primary-dark/20 dark:text-m3-primary-dark"
                      : effectiveRole === "contributor"
                      ? "bg-m3-tertiary/12 text-m3-tertiary dark:bg-m3-tertiary-dark/20 dark:text-m3-tertiary-dark"
                      : "bg-m3-surface-container text-gray-700 dark:bg-m3-surface-high-dark dark:text-gray-300"
                  }`}
                >
                  {effectiveRole === "admin"
                    ? "Admin"
                    : effectiveRole === "contributor"
                    ? "Contributor"
                    : "Viewer"}
                </span>
              </div>
              <h2
                id={headingId}
                className="text-sm font-bold text-gray-900 dark:text-white truncate"
                title={email}
              >
                {email}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => closeSettings()}
            className="w-11 h-11 rounded-full flex items-center justify-center bg-m3-surface-container hover:bg-m3-surface-high/70 dark:bg-m3-surface-high-dark dark:hover:bg-m3-surface-dark text-gray-900 dark:text-white active:scale-95 transition-colors duration-150 cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
            title="Close account and preferences"
            aria-label="Close account and preferences"
          >
            <span className="material-symbols-rounded text-lg" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Account Notifications & Primary Action */}
        <div className="py-4 space-y-2.5">
          {hasNotifications && (
            <div className="space-y-2">
              {adminPendingCount > 0 && (
                <Link
                  href="/editor"
                  onClick={() => closeSettings({ restoreFocus: pathname === "/editor" })}
                  className="flex items-center justify-between gap-2 p-3.5 rounded-[1.5rem] bg-m3-error/10 dark:bg-m3-error-dark/15 text-m3-error dark:text-m3-error-dark hover:bg-m3-error/15 dark:hover:bg-m3-error-dark/22 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="material-symbols-rounded text-lg shrink-0" aria-hidden="true">
                      notifications_active
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold leading-tight">
                        {adminPendingCount} Pending Request{adminPendingCount === 1 ? "" : "s"}
                      </p>
                      <p className="text-xs text-m3-error/85 dark:text-m3-error-dark/85 mt-0.5">
                        Submissions &amp; applications awaiting review
                      </p>
                    </div>
                  </div>
                  <span className="material-symbols-rounded text-base shrink-0" aria-hidden="true">
                    chevron_right
                  </span>
                </Link>
              )}

              {unseenApproved.length > 0 && (
                <div className="p-3.5 rounded-[1.5rem] bg-emerald-500/10 dark:bg-emerald-400/12 text-emerald-800 dark:text-emerald-200 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <span
                        className="material-symbols-rounded text-base text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      >
                        task_alt
                      </span>
                      {unseenApproved.length}{" "}
                      {unseenApproved.length === 1 ? "Bandish" : "Contributions"} Approved!
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDismiss(unseenApproved);
                      }}
                      className="dir-touch-pill inline-flex items-center text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline px-2 py-0.5 rounded-full cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300 truncate">
                    {unseenApproved.map((i) => i.title).join(", ")}
                  </p>
                </div>
              )}

              {unseenDeleted.length > 0 && (
                <div className="p-3.5 rounded-[1.5rem] bg-rose-500/10 dark:bg-rose-400/12 text-rose-800 dark:text-rose-200 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                      <span
                        className="material-symbols-rounded text-base text-rose-600 dark:text-rose-400"
                        aria-hidden="true"
                      >
                        delete_forever
                      </span>
                      {unseenDeleted.length}{" "}
                      {unseenDeleted.length === 1 ? "Bandish" : "Bandishes"} Deleted
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDismiss(unseenDeleted);
                      }}
                      className="dir-touch-pill inline-flex items-center text-xs font-bold text-rose-700 dark:text-rose-400 hover:underline px-2 py-0.5 rounded-full cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                  <p className="text-xs font-medium text-rose-700 dark:text-rose-300/90 truncate">
                    {unseenDeleted.map((i) => `"${i.title}"`).join(", ")} removed from wiki
                  </p>
                </div>
              )}
            </div>
          )}

          {canAccessDashboard && (
            <Link
              href="/editor"
              onClick={() => closeSettings({ restoreFocus: pathname === "/editor" })}
              className="min-h-[44px] flex items-center justify-between gap-2 w-full px-4 py-2.5 bg-m3-primary/12 hover:bg-m3-primary/20 dark:bg-m3-primary-dark/14 dark:hover:bg-m3-primary-dark/24 text-m3-primary dark:text-m3-primary-dark rounded-full font-bold text-sm transition-colors active:scale-[0.98] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
            >
              <span className="inline-flex items-center gap-2">
                <span className="material-symbols-rounded text-[1.2rem]" aria-hidden="true">
                  dashboard
                </span>
                <span>Editor Dashboard</span>
              </span>
              <span className="material-symbols-rounded text-lg opacity-80" aria-hidden="true">
                chevron_right
              </span>
            </Link>
          )}

          {effectiveRole === "viewer" && (
            <button
              type="button"
              onClick={openRoleApplication}
              className="min-h-[44px] flex items-center justify-between gap-2 w-full px-4 py-2.5 bg-m3-surface-container hover:bg-m3-surface-high/70 dark:bg-m3-surface-dark dark:hover:bg-m3-surface-high-dark text-gray-900 dark:text-white rounded-full font-bold text-sm transition-colors active:scale-[0.98] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
            >
              <span className="inline-flex items-center gap-2">
                <span
                  className="material-symbols-rounded text-[1.2rem] text-m3-primary dark:text-m3-primary-dark"
                  aria-hidden="true"
                >
                  edit_document
                </span>
                <span>Apply to Become an Editor</span>
              </span>
              <span className="material-symbols-rounded text-lg opacity-70" aria-hidden="true">
                chevron_right
              </span>
            </button>
          )}
        </div>

        {/* Integrated Preferences Controls */}
        <div className="py-4 border-t border-m3-surface-high dark:border-m3-surface-high-dark space-y-3.5">
          <p className="text-[11px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400">
            Preferences
          </p>
          <PreferencesControls showAdminDrafts={effectiveRole === "admin"} />
        </div>

        {/* Footer: Sign Out + Keyboard Shortcut */}
        <div className="pt-3.5 border-t border-m3-surface-high dark:border-m3-surface-high-dark flex items-center justify-between gap-3">
          <SignOutButton compact />
          <span
            className="hidden sm:inline-flex items-center gap-1 shrink-0 text-xs text-gray-600 dark:text-gray-400"
            aria-hidden="true"
          >
            <kbd className={PREFERENCES_KBD_CLASS}>Ctrl</kbd>
            <kbd className={PREFERENCES_KBD_CLASS}>,</kbd>
          </span>
        </div>
      </PreferencesModalShell>

      {/* Integrated Editor Application Modal (Admin is invite-only) */}
      {effectiveRole === "viewer" && (
        <RoleApplicationModal
          isOpen={isApplyModalOpen}
          onClose={() => setIsApplyModalOpen(false)}
          userEmail={email}
          originRect={applyOriginRect}
        />
      )}
    </>
  );
}
