"use client";

import { useState, useRef, useEffect, useMemo, useSyncExternalStore, useCallback } from "react";
import { createPortal } from "react-dom";
import SignOutButton from "./SignOutButton";
import RoleApplicationModal from "./RoleApplicationModal";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserRole } from "@/app/actions";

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

  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [applyOriginRect, setApplyOriginRect] = useState<DOMRect | null>(null);
  const [seenNotificationKeys, setSeenNotificationKeys] = useState<string[]>(() =>
    loadSeenKeysFromStorage()
  );

  const menuRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const updateMenuPosition = useCallback(() => {
    const triggerEl = menuRef.current;
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    // Auto-close if the non-sticky navbar button has scrolled out of view
    if (rect.bottom < 0) {
      setIsOpen(false);
      return;
    }
    setMenuPos({
      top: rect.bottom + 8,
      right: Math.max(16, window.innerWidth - rect.right),
    });
  }, []);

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

  // Click outside, Escape, and dynamic viewport anchoring for portaled dropdown
  useEffect(() => {
    if (!isOpen) return;

    updateMenuPosition();

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      const inTrigger = menuRef.current?.contains(target) ?? false;
      const inDropdown = dropdownRef.current?.contains(target) ?? false;
      if (!inTrigger && !inDropdown) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", updateMenuPosition, { passive: true });
    window.addEventListener("scroll", updateMenuPosition, { passive: true });

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition);
    };
  }, [isOpen, updateMenuPosition]);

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
    setIsOpen(false);
    setIsApplyModalOpen(true);
  };

  return (
    <>
      <div className="relative inline-flex items-center" ref={menuRef}>
        <button
          type="button"
          onClick={() => {
            if (!isOpen) {
              updateMenuPosition();
            }
            setIsOpen((prev) => !prev);
          }}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          aria-label={`Account menu (${email})${totalNotificationCount > 0 ? `, ${totalNotificationCount} notifications` : ""}`}
          title={email}
          className={`relative w-11 h-11 inline-flex items-center justify-center border rounded-full cursor-pointer transition-all duration-200 hover:scale-[1.04] active:scale-95 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
            isOpen
              ? "bg-m3-primary/15 dark:bg-m3-primary-dark/20 border-m3-primary/45 dark:border-m3-primary-dark/45 text-m3-primary dark:text-m3-primary-dark"
              : "bg-m3-primary/5 dark:bg-m3-primary-dark/10 border-m3-primary/20 dark:border-m3-primary-dark/20 text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/10 dark:hover:bg-m3-primary-dark/20"
          }`}
        >
          <span className="material-symbols-rounded text-[1.35rem]" aria-hidden="true">
            account_circle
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

        {isOpen && isMounted && menuPos && createPortal(
          <div
            ref={dropdownRef}
            role="menu"
            data-lenis-prevent="true"
            style={{ top: menuPos.top, right: menuPos.right }}
            className="fixed z-50 w-72 max-w-[calc(100vw-2.5rem)] max-h-[min(75dvh,32rem)] overflow-y-auto overscroll-contain m3-scrollbar bg-white dark:bg-m3-surface-container-dark p-4 rounded-[1.75rem] border border-m3-surface-high dark:border-m3-surface-high-dark animate-modal-enter space-y-2.5"
          >
            {/* User Header */}
            <div className="px-2 py-1.5 border-b border-m3-surface-high/60 dark:border-m3-surface-high-dark">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400">
                  Signed in as
                </span>
                <span
                  className={`px-2 py-0.5 text-xs font-bold rounded-full uppercase tracking-wider ${
                    effectiveRole === "admin"
                      ? "bg-m3-primary/10 text-m3-primary dark:bg-m3-primary-dark/20 dark:text-m3-primary-dark"
                      : effectiveRole === "contributor"
                      ? "bg-m3-tertiary/10 text-m3-tertiary dark:bg-m3-tertiary-dark/20 dark:text-m3-tertiary-dark"
                      : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300"
                  }`}
                >
                  {effectiveRole === "admin"
                    ? "Admin"
                    : effectiveRole === "contributor"
                    ? "Contributor"
                    : "Viewer"}
                </span>
              </div>
              <p className="text-sm font-bold text-gray-900 dark:text-white truncate" title={email}>
                {email}
              </p>
            </div>

            {/* Admin Pending Requests Notification Card */}
            {adminPendingCount > 0 && (
              <Link
                href="/editor"
                onClick={() => setIsOpen(false)}
                className="flex items-center justify-between p-3 rounded-2xl bg-m3-error/10 dark:bg-m3-error-dark/15 border border-m3-error/25 dark:border-m3-error-dark/30 text-m3-error dark:text-m3-error-dark hover:bg-m3-error/15 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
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
                <span className="material-symbols-rounded text-sm shrink-0" aria-hidden="true">
                  chevron_right
                </span>
              </Link>
            )}

            {/* User Approved Contributions Notification Card */}
            {unseenApproved.length > 0 && (
              <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <span className="material-symbols-rounded text-base text-emerald-600 dark:text-emerald-400" aria-hidden="true">
                      task_alt
                    </span>
                    {unseenApproved.length} {unseenApproved.length === 1 ? "Bandish" : "Contributions"} Approved!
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

            {/* User Deleted Contributions Notification Card */}
            {unseenDeleted.length > 0 && (
              <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                    <span className="material-symbols-rounded text-base text-rose-600 dark:text-rose-400" aria-hidden="true">
                      delete_forever
                    </span>
                    {unseenDeleted.length} {unseenDeleted.length === 1 ? "Bandish" : "Bandishes"} Deleted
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

            {/* Action Links */}
            <div className="flex flex-col gap-2 pt-1">
              {canAccessDashboard && (
                <Link
                  href="/editor"
                  className="min-h-[44px] flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-m3-primary/10 hover:bg-m3-primary/20 dark:bg-m3-primary-dark/12 dark:hover:bg-m3-primary-dark/22 text-m3-primary dark:text-m3-primary-dark rounded-full font-bold text-sm transition-colors active:scale-95 whitespace-nowrap"
                  onClick={() => setIsOpen(false)}
                >
                  <span className="material-symbols-rounded text-[1.25rem]" aria-hidden="true">
                    dashboard
                  </span>
                  <span>Editor Dashboard</span>
                </Link>
              )}

              {effectiveRole === "viewer" && (
                <button
                  type="button"
                  onClick={openRoleApplication}
                  className="min-h-[44px] flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-m3-surface-container hover:bg-m3-surface-high dark:bg-m3-surface-dark dark:hover:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white rounded-full font-bold text-sm transition-colors active:scale-95 whitespace-nowrap cursor-pointer"
                >
                  <span className="material-symbols-rounded text-[1.2rem] text-m3-primary dark:text-m3-primary-dark" aria-hidden="true">
                    edit_document
                  </span>
                  <span>Apply to Become an Editor</span>
                </button>
              )}

              <SignOutButton />
            </div>
          </div>,
          document.body
        )}
      </div>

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
