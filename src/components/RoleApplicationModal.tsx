"use client";

import { useState, useEffect, useRef, useCallback, useId, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  submitRoleApplication,
  getMyRoleApplications,
  type RoleApplicationRecord,
} from "@/app/actions";

interface RoleApplicationModalProps {
  isOpen: boolean;
  onClose: () => void;
  userEmail: string;
  originRect?: DOMRect | null;
}

const emptySubscribe = () => () => {};

export default function RoleApplicationModal({
  isOpen,
  onClose,
  userEmail,
  originRect,
}: RoleApplicationModalProps) {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [applicantName, setApplicantName] = useState(userEmail.split("@")[0] || "");
  const [musicalBackground, setMusicalBackground] = useState("");
  const [motivation, setMotivation] = useState("");
  const [referenceLinks, setReferenceLinks] = useState("");
  const [website, setWebsite] = useState(""); // honeypot

  const [existingApps, setExistingApps] = useState<RoleApplicationRecord[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const idPrefix = useId();

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const raf = requestAnimationFrame(() => setIsVisible(true));
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const loadApps = async () => {
      setLoadingApps(true);
      const res = await getMyRoleApplications();
      if (active) {
        if (res.success) setExistingApps(res.data);
        setLoadingApps(false);
      }
    };
    loadApps();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setIsVisible(false);
        setTimeout(onClose, 220);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    const timer = setTimeout(() => closeBtnRef.current?.focus(), 60);

    return () => {
      active = false;
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      clearTimeout(timer);
    };
  }, [isOpen, onClose]);

  const handleRequestClose = useCallback(() => {
    setIsVisible(false);
    setTimeout(() => {
      setError(null);
      setSubmittedSuccess(false);
      onClose();
    }, 220);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const res = await submitRoleApplication({
      requestedRole: "contributor",
      applicantName,
      musicalBackground,
      motivation,
      referenceLinks,
      website,
    });

    setSubmitting(false);
    if (!res.success) {
      setError(res.error || "Failed to submit application.");
      return;
    }

    setSubmittedSuccess(true);
    if (res.data) {
      setExistingApps((prev) => [res.data!, ...prev]);
    }
    setMusicalBackground("");
    setMotivation("");
    setReferenceLinks("");
  };

  if (!isClient || !isOpen) return null;

  const pendingApp = existingApps.find((a) => a.status === "pending");

  const closedTransform = originRect && typeof window !== "undefined"
    ? `translate(${originRect.left + originRect.width / 2 - window.innerWidth / 2}px, ${originRect.top + originRect.height / 2 - window.innerHeight / 2}px) scale(0.82)`
    : "scale(0.95) translateY(10px)";

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${idPrefix}-title`}
    >
      {/* Backdrop — no transform on blur element */}
      <div
        onClick={handleRequestClose}
        className={`fixed inset-0 bg-gray-900/35 dark:bg-black/70 backdrop-blur-sm transition-opacity duration-200 ${
          isVisible ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Modal Surface */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: isVisible ? "translate(0px, 0px) scale(1)" : closedTransform,
          opacity: isVisible ? 1 : 0,
          transition: "transform 260ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms ease",
        }}
        className="relative z-10 w-full max-w-xl max-h-[90vh] overflow-y-auto m3-scrollbar bg-m3-surface dark:bg-m3-surface-dark rounded-[2rem] p-6 sm:p-8 border border-m3-surface-high dark:border-m3-surface-high-dark"
      >
        <button
          ref={closeBtnRef}
          type="button"
          onClick={handleRequestClose}
          aria-label="Close application form"
          className="absolute top-5 right-5 w-11 h-11 flex items-center justify-center rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white hover:opacity-80 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
        >
          <span className="material-symbols-rounded text-xl" aria-hidden="true">
            close
          </span>
        </button>

        <div className="pr-12 mb-5">
          <p className="text-xs font-bold uppercase tracking-wider text-m3-primary dark:text-m3-primary-dark mb-1">
            Community Editorial Team
          </p>
          <h2
            id={`${idPrefix}-title`}
            className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white tracking-tight"
            style={{ fontVariationSettings: '"wght" 900, "wdth" 135, "ROND" 50' }}
          >
            Apply to Become an Editor
          </h2>
          <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-300 font-medium leading-relaxed">
            Editors help preserve Hindustani classical compositions, curate raag documentation, and submit edits through the review queue. Administrator access is invite-only.
          </p>
        </div>

        {/* Existing Application Status */}
        {!loadingApps && pendingApp && (
          <div
            role="status"
            className="mb-5 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100 space-y-1.5"
          >
            <div className="flex items-center gap-2 font-bold text-sm">
              <span className="material-symbols-rounded text-lg text-amber-700 dark:text-amber-300" aria-hidden="true">
                hourglass_top
              </span>
              <span>
                Your {pendingApp.requested_role === "admin" ? "Admin" : "Contributor"} application is under review
              </span>
            </div>
            <p className="text-xs text-amber-800 dark:text-amber-200/90">
              Submitted on {new Date(pendingApp.created_at).toLocaleDateString()} for <strong>{pendingApp.applicant_email}</strong>. An administrator will review it in the Editor Dashboard shortly.
            </p>
          </div>
        )}

        {submittedSuccess && !pendingApp && (
          <div
            role="status"
            className="mb-5 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-sm font-semibold flex items-start gap-2.5"
          >
            <span className="material-symbols-rounded text-lg shrink-0 mt-0.5" aria-hidden="true">
              check_circle
            </span>
            <span>Application received! Once approved, your account role will upgrade automatically.</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-5 p-3.5 rounded-2xl bg-m3-error/10 dark:bg-m3-error-dark/15 border border-m3-error/30 dark:border-m3-error-dark/35 text-m3-error dark:text-m3-error-dark text-sm font-semibold flex items-start gap-2"
          >
            <span className="material-symbols-rounded text-lg shrink-0 mt-0.5" aria-hidden="true">
              error
            </span>
            <span>{error}</span>
          </div>
        )}

        {!pendingApp && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Honeypot */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="hidden"
              aria-hidden="true"
            />

            {/* Name & Signed-in Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor={`${idPrefix}-name`}
                  className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5"
                >
                  Your Name *
                </label>
                <input
                  id={`${idPrefix}-name`}
                  type="text"
                  required
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
                />
              </div>
              <div>
                <label
                  htmlFor={`${idPrefix}-email`}
                  className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5"
                >
                  Account Email
                </label>
                <input
                  id={`${idPrefix}-email`}
                  type="email"
                  value={userEmail}
                  readOnly
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-m3-surface-container dark:bg-m3-surface-high-dark/60 border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-600 dark:text-gray-300 text-sm font-medium cursor-not-allowed"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-bg`}
                className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5"
              >
                Hindustani Classical Music Background *
              </label>
              <textarea
                id={`${idPrefix}-bg`}
                required
                rows={3}
                value={musicalBackground}
                onChange={(e) => setMusicalBackground(e.target.value)}
                placeholder="Share your vocal/instrumental training, gharana or guru lineage, or experience with bandish literature..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
              />
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-motivation`}
                className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5"
              >
                How Would You Like to Contribute? *
              </label>
              <textarea
                id={`${idPrefix}-motivation`}
                required
                rows={3}
                value={motivation}
                onChange={(e) => setMotivation(e.target.value)}
                placeholder="e.g. Transcribing compositions from my notebook, proofreading Devanagari OCR scans, indexing YouTube renditions..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
              />
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-links`}
                className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5"
              >
                Reference Links (Optional)
              </label>
              <input
                id={`${idPrefix}-links`}
                type="text"
                value={referenceLinks}
                onChange={(e) => setReferenceLinks(e.target.value)}
                placeholder="YouTube channel, institution, blog, or repertoire notes (optional)"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-sm font-medium focus-visible:outline-none focus-visible:border-m3-primary dark:focus-visible:border-m3-primary-dark"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleRequestClose}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200 font-bold text-sm hover:opacity-85 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-6 py-2.5 rounded-full bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 font-bold text-sm transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-2"
              >
                <span className="material-symbols-rounded text-lg" aria-hidden="true">
                  send
                </span>
                <span>{submitting ? "Submitting..." : "Submit Application"}</span>
              </button>
            </div>
          </form>
        )}

        {/* Past Applications History (if rejected earlier) */}
        {!loadingApps && existingApps.some((a) => a.status === "rejected") && !pendingApp && (
          <div className="mt-5 pt-4 border-t border-m3-surface-high dark:border-m3-surface-high-dark space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Previous Application
            </p>
            {existingApps
              .filter((a) => a.status === "rejected")
              .slice(0, 1)
              .map((a) => (
                <div
                  key={a.id}
                  className="p-3 rounded-xl bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-xs text-gray-700 dark:text-gray-300"
                >
                  <p className="font-bold">
                    {a.requested_role === "admin" ? "Admin" : "Contributor"} — Not approved on{" "}
                    {a.reviewed_at ? new Date(a.reviewed_at).toLocaleDateString() : "earlier"}
                  </p>
                  {a.reviewer_notes && <p className="mt-1 text-gray-600 dark:text-gray-400">Note: {a.reviewer_notes}</p>}
                </div>
              ))}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
