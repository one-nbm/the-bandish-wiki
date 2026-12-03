"use client";

import { useEffect, useRef, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  getAdminNotificationSnapshot,
  type AdminNotificationSnapshot,
} from "@/app/actions";
import { useToast } from "./ToastProvider";

interface AdminNotificationWatcherProps {
  initialSnapshot: AdminNotificationSnapshot;
}

const POLL_INTERVAL_MS = 45_000;
const STAGED_SIG_KEY = "wiki_admin_seen_staged_sig";
const CONTRIB_SIG_KEY = "wiki_admin_seen_contrib_sig";
const ROLE_SIG_KEY = "wiki_admin_seen_role_sig";

function readSessionSig(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSessionSig(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

function describeContributionType(type: string | null): string {
  switch (type) {
    case "new_bandish":
    case "public_bandish":
      return "publication request";
    case "edit_bandish":
    case "ocr_correction":
      return "edit request";
    case "new_raag":
      return "new raag request";
    case "new_rendition":
    case "edit_rendition":
      return "rendition request";
    default:
      return "publication request";
  }
}

export default function AdminNotificationWatcher({
  initialSnapshot,
}: AdminNotificationWatcherProps) {
  const { showToast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const snapshotRef = useRef<AdminNotificationSnapshot>(initialSnapshot);
  const initialCheckedRef = useRef(false);
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const notifyForSnapshot = useCallback(
    (
      next: AdminNotificationSnapshot,
      prev: AdminNotificationSnapshot | null,
      isInitial: boolean
    ) => {
      const currentPath = pathnameRef.current || "";
      const onVerifyPage = currentPath.startsWith("/editor/verify");
      const onEditorPage = currentPath === "/editor";

      // 1. Staged Bandishes Queue
      if (next.pendingStagedCount > 0) {
        const sig = `${next.pendingStagedCount}:${next.latestStagedId ?? ""}`;
        const prevSig = prev
          ? `${prev.pendingStagedCount}:${prev.latestStagedId ?? ""}`
          : null;
        const hasNewItems = isInitial
          ? readSessionSig(STAGED_SIG_KEY) !== sig
          : (prev !== null &&
              (next.pendingStagedCount > prev.pendingStagedCount ||
                (next.latestStagedId !== null &&
                  next.latestStagedId !== prev.latestStagedId))) &&
            sig !== prevSig;

        if (hasNewItems && !onVerifyPage) {
          const added =
            !isInitial && prev
              ? Math.max(1, next.pendingStagedCount - prev.pendingStagedCount)
              : next.pendingStagedCount;

          const message =
            added === 1 && next.latestStagedTitle
              ? `"${next.latestStagedTitle}"${next.latestStagedBook ? ` from ${next.latestStagedBook}` : ""} is awaiting verification.`
              : `${next.pendingStagedCount} staged ${next.pendingStagedCount === 1 ? "bandish" : "bandishes"} awaiting OCR verification.`;

          showToast({
            id: "admin-staged-queue",
            type: "info",
            icon: "document_scanner",
            title: isInitial
              ? "Staged Bandishes Pending"
              : added === 1
              ? "New Staged Bandish"
              : `${added} New Staged Bandishes`,
            message,
            actionLabel: "Verify Queue",
            onAction: () => router.push("/editor/verify"),
            duration: 8500,
          });
          writeSessionSig(STAGED_SIG_KEY, sig);
        } else if (isInitial) {
          writeSessionSig(STAGED_SIG_KEY, sig);
        }
      }

      // 2. Publication & Edit Requests (contributions)
      if (next.pendingContributionsCount > 0) {
        const sig = `${next.pendingContributionsCount}:${next.latestContributionId ?? ""}`;
        const prevSig = prev
          ? `${prev.pendingContributionsCount}:${prev.latestContributionId ?? ""}`
          : null;
        const hasNewItems = isInitial
          ? readSessionSig(CONTRIB_SIG_KEY) !== sig
          : (prev !== null &&
              (next.pendingContributionsCount > prev.pendingContributionsCount ||
                (next.latestContributionId !== null &&
                  next.latestContributionId !== prev.latestContributionId))) &&
            sig !== prevSig;

        if (hasNewItems && !onEditorPage) {
          const added =
            !isInitial && prev
              ? Math.max(
                  1,
                  next.pendingContributionsCount - prev.pendingContributionsCount
                )
              : next.pendingContributionsCount;

          const kindLabel = describeContributionType(next.latestContributionType);
          const message =
            added === 1 && next.latestContributionTitle
              ? `New ${kindLabel}: "${next.latestContributionTitle}".`
              : `${next.pendingContributionsCount} pending publication ${next.pendingContributionsCount === 1 ? "request" : "requests"} awaiting admin review.`;

          showToast({
            id: "admin-publication-requests",
            type: "warning",
            icon: "publish",
            title: isInitial
              ? "Publication Requests Pending"
              : added === 1
              ? "New Publication Request"
              : `${added} New Publication Requests`,
            message,
            actionLabel: "Review Requests",
            onAction: () => router.push("/editor"),
            duration: 8500,
          });
          writeSessionSig(CONTRIB_SIG_KEY, sig);
        } else if (isInitial) {
          writeSessionSig(CONTRIB_SIG_KEY, sig);
        }
      }

      // 3. Editor Role Applications
      if (next.pendingRoleAppsCount > 0) {
        const sig = `${next.pendingRoleAppsCount}:${next.latestRoleAppId ?? ""}`;
        const prevSig = prev
          ? `${prev.pendingRoleAppsCount}:${prev.latestRoleAppId ?? ""}`
          : null;
        const hasNewItems = isInitial
          ? readSessionSig(ROLE_SIG_KEY) !== sig
          : (prev !== null &&
              (next.pendingRoleAppsCount > prev.pendingRoleAppsCount ||
                (next.latestRoleAppId !== null &&
                  next.latestRoleAppId !== prev.latestRoleAppId))) &&
            sig !== prevSig;

        if (hasNewItems && !onEditorPage) {
          const message =
            next.pendingRoleAppsCount === 1 && next.latestRoleAppName
              ? `${next.latestRoleAppName} applied to become an Editor.`
              : `${next.pendingRoleAppsCount} editor applications awaiting review.`;

          showToast({
            id: "admin-role-applications",
            type: "warning",
            icon: "badge",
            title: isInitial ? "Editor Applications Pending" : "New Editor Application",
            message,
            actionLabel: "Open Dashboard",
            onAction: () => router.push("/editor"),
            duration: 8500,
          });
          writeSessionSig(ROLE_SIG_KEY, sig);
        } else if (isInitial) {
          writeSessionSig(ROLE_SIG_KEY, sig);
        }
      }
    },
    [router, showToast]
  );

  // Fire initial session alerts once on mount (slightly deferred so page settles cleanly)
  useEffect(() => {
    if (initialCheckedRef.current) return;
    initialCheckedRef.current = true;
    const timer = setTimeout(() => {
      notifyForSnapshot(initialSnapshot, null, true);
    }, 650);
    return () => clearTimeout(timer);
  }, [initialSnapshot, notifyForSnapshot]);

  // Live background polling while tab is visible + immediate refresh on focus
  useEffect(() => {
    let inFlight = false;

    const poll = async () => {
      if (inFlight) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      inFlight = true;
      try {
        const next = await getAdminNotificationSnapshot();
        if (!next) return;
        const prev = snapshotRef.current;
        notifyForSnapshot(next, prev, false);

        const countsChanged =
          next.pendingStagedCount !== prev.pendingStagedCount ||
          next.pendingContributionsCount !== prev.pendingContributionsCount ||
          next.pendingRoleAppsCount !== prev.pendingRoleAppsCount;

        snapshotRef.current = next;
        if (countsChanged) {
          router.refresh();
        }
      } catch {
        // fail silently on transient network drops
      } finally {
        inFlight = false;
      }
    };

    const interval = setInterval(poll, POLL_INTERVAL_MS);
    const onFocus = () => {
      void poll();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [notifyForSnapshot, router]);

  return null;
}
