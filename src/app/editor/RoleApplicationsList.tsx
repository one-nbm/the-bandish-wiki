"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  approveRoleApplication,
  denyRoleApplication,
  type RoleApplicationRecord,
} from "@/app/actions";

interface RoleApplicationsListProps {
  initialApplications: RoleApplicationRecord[];
}

export default function RoleApplicationsList({
  initialApplications,
}: RoleApplicationsListProps) {
  const router = useRouter();
  const [applications, setApplications] = useState<RoleApplicationRecord[]>(initialApplications);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNotes, setRejectNotes] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  if (applications.length === 0 && !feedback) {
    return null;
  }

  const handleApprove = async (app: RoleApplicationRecord) => {
    setProcessingId(app.id);
    setFeedback(null);
    const res = await approveRoleApplication(app.id);
    setProcessingId(null);

    if (res.success) {
      setApplications((prev) => prev.filter((item) => item.id !== app.id));
      setFeedback({
        type: "success",
        text: `Approved ${app.applicant_name} (${app.applicant_email}) as ${app.requested_role === "admin" ? "Administrator" : "Contributor"}.`,
      });
      router.refresh();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("wiki-notifications-updated"));
      }
    } else {
      setFeedback({ type: "error", text: res.error || "Failed to approve application." });
    }
  };

  const handleReject = async (app: RoleApplicationRecord) => {
    setProcessingId(app.id);
    setFeedback(null);
    const res = await denyRoleApplication(app.id, rejectNotes);
    setProcessingId(null);

    if (res.success) {
      setApplications((prev) => prev.filter((item) => item.id !== app.id));
      setRejectingId(null);
      setRejectNotes("");
      setFeedback({
        type: "success",
        text: `Declined application from ${app.applicant_name}.`,
      });
      router.refresh();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("wiki-notifications-updated"));
      }
    } else {
      setFeedback({ type: "error", text: res.error || "Failed to decline application." });
    }
  };

  return (
    <section className="bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-[2rem] p-6 sm:p-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="material-symbols-rounded text-2xl sm:text-3xl text-m3-primary dark:text-m3-primary-dark"
            aria-hidden="true"
          >
            badge
          </span>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
              Editor &amp; Admin Applications
            </h2>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400">
              Approving an application grants role access automatically.
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-m3-primary/10 text-m3-primary dark:bg-m3-primary-dark/20 dark:text-m3-primary-dark border border-m3-primary/20 dark:border-m3-primary-dark/20">
          {applications.length} Pending
        </span>
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-2xl text-sm font-semibold border flex items-center justify-between gap-3 ${
            feedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
              : "bg-m3-error/10 dark:bg-m3-error-dark/15 border-m3-error/30 dark:border-m3-error-dark/35 text-m3-error dark:text-m3-error-dark"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="space-y-4">
        {applications.map((app) => {
          const isBusy = processingId === app.id;
          const isRejecting = rejectingId === app.id;
          return (
            <article
              key={app.id}
              className="p-5 rounded-2xl bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-gray-900 dark:text-white">
                      {app.applicant_name}
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider border ${
                        app.requested_role === "admin"
                          ? "bg-m3-primary/10 text-m3-primary dark:bg-m3-primary-dark/20 dark:text-m3-primary-dark border-m3-primary/25"
                          : "bg-m3-tertiary/10 text-m3-tertiary dark:bg-m3-tertiary-dark/20 dark:text-m3-tertiary-dark border-m3-tertiary/25"
                      }`}
                    >
                      Requested: {app.requested_role === "admin" ? "Admin" : "Contributor"}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                    {app.applicant_email} · Applied {new Date(app.created_at).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleApprove(app)}
                    className="min-h-[40px] px-4 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-gray-950 font-bold text-xs sm:text-sm transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                  >
                    <span className="material-symbols-rounded text-base" aria-hidden="true">
                      check
                    </span>
                    <span>{isBusy ? "Working..." : "Approve"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setRejectingId(isRejecting ? null : app.id);
                      setRejectNotes("");
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 font-bold text-xs sm:text-sm hover:border-m3-error/50 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isRejecting ? "Cancel" : "Decline"}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                <div className="p-3 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                    Musical Background
                  </p>
                  <p className="text-gray-800 dark:text-gray-200 whitespace-pre-wrap leading-relaxed">
                    {app.musical_background}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                    Contribution Goals
                  </p>
                  <p className="text-gray-800 dark:text-gray-200 whitespace-pre-wrap leading-relaxed">
                    {app.motivation}
                  </p>
                </div>
              </div>

              {app.reference_links && (
                <p className="text-xs text-gray-600 dark:text-gray-400">
                  <strong className="text-gray-800 dark:text-gray-200">References:</strong>{" "}
                  {app.reference_links}
                </p>
              )}

              {isRejecting && (
                <div className="pt-2 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={rejectNotes}
                    onChange={(e) => setRejectNotes(e.target.value)}
                    placeholder="Optional feedback note for the applicant..."
                    className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-sm text-gray-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleReject(app)}
                    className="min-h-[40px] px-4 py-2 rounded-full bg-m3-error dark:bg-m3-error-dark text-white dark:text-gray-950 font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-50"
                  >
                    Confirm Decline
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
