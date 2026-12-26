"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import {
  updateRaagSecurely,
  deleteRaagSecurely,
  submitRaagEdit,
  getAllRaagMetadata,
  type UserRole,
} from "@/app/actions";
import { useTheme } from "@/app/ThemeProvider";
import { useToast } from "@/components/ToastProvider";
import FormCombobox from "@/components/FormCombobox";
import { acquireScrollLock } from "@/utils/scrollLock";
import { isSafeHttpUrl } from "@/utils/raagHelpers";

interface FurtherReadingDraft {
  title: string;
  url: string;
  source: string;
}

interface AngVariantDraft {
  name: string;
  thaat: string;
  aaroh: string;
  avaroh: string;
  vadi: string;
  samvadi: string;
  notes: string;
}

export interface EditableRaagRecord {
  slug: string;
  name: string;
  thaat?: string | null;
  samay?: string | null;
  vadi?: string | null;
  samvadi?: string | null;
  aaroh?: string | null;
  avaroh?: string | null;
  description?: string | null;
  further_reading?: Array<{ title?: string; url?: string; source?: string }> | null;
  angs?: Array<{
    name?: string;
    thaat?: string;
    aaroh?: string;
    avaroh?: string;
    vadi?: string;
    samvadi?: string;
    notes?: string;
  }> | null;
}

const emptySubscribe = () => () => {};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2";

const INPUT_CLASS =
  "w-full min-h-[44px] bg-m3-surface-container dark:bg-m3-surface-container-dark text-gray-900 dark:text-white px-4 sm:px-5 py-3 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark text-base sm:text-sm placeholder:text-gray-500 dark:placeholder:text-gray-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark transition-colors motion-reduce:transition-none";

const SUB_INPUT_CLASS =
  "w-full min-h-[44px] sm:min-h-[38px] bg-white dark:bg-m3-surface-dark text-gray-900 dark:text-white px-3.5 py-2 rounded-xl border border-m3-surface-high dark:border-m3-surface-high-dark text-base sm:text-sm font-medium placeholder:text-gray-500 dark:placeholder:text-gray-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark transition-colors motion-reduce:transition-none";

const SWARA_QUICK_PILLS = [
  { label: "Sa", value: "Shadja (S)" },
  { label: "Re", value: "Rishabh (R)" },
  { label: "Ga", value: "Gandhar (G)" },
  { label: "Ma", value: "Madhyam (m)" },
  { label: "Pa", value: "Pancham (P)" },
  { label: "Dha", value: "Dhaivat (D)" },
  { label: "Ni", value: "Nishad (N)" },
];

function normalizeFurtherReading(
  raw: EditableRaagRecord["further_reading"]
): FurtherReadingDraft[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((l) => ({
    title: l?.title || "",
    url: l?.url || "",
    source: l?.source || "Archive",
  }));
}

function normalizeAngs(raw: EditableRaagRecord["angs"]): AngVariantDraft[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((a) => ({
    name: a?.name || "",
    thaat: a?.thaat || "",
    aaroh: a?.aaroh || "",
    avaroh: a?.avaroh || "",
    vadi: a?.vadi || "",
    samvadi: a?.samvadi || "",
    notes: a?.notes || "",
  }));
}

export default function EditRaagModal({
  raag,
  userRole = "admin",
  bandishCount = 0,
}: {
  raag: EditableRaagRecord;
  userRole?: UserRole;
  bandishCount?: number;
}) {
  const router = useRouter();
  const { isDarkMode } = useTheme();
  const { showToast } = useToast();

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const idPrefix = useId();
  const headingId = `${idPrefix}-title`;
  const deleteTitleId = `${idPrefix}-delete-title`;
  const discardTitleId = `${idPrefix}-discard-title`;

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const modalPanelRef = useRef<HTMLDivElement | null>(null);
  const alertPanelRef = useRef<HTMLDivElement | null>(null);

  // Modal State
  const [isOpen, setIsOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [confirmDeleteDialog, setConfirmDeleteDialog] = useState(false);
  const [confirmDiscardDialog, setConfirmDiscardDialog] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [formName, setFormName] = useState(raag.name || "");
  const [formThaat, setFormThaat] = useState(raag.thaat || "");
  const [formSamay, setFormSamay] = useState(raag.samay || "");
  const [formVadi, setFormVadi] = useState(raag.vadi || "");
  const [formSamvadi, setFormSamvadi] = useState(raag.samvadi || "");
  const [formAaroh, setFormAaroh] = useState(raag.aaroh || "");
  const [formAvaroh, setFormAvaroh] = useState(raag.avaroh || "");
  const [formDescription, setFormDescription] = useState(raag.description || "");
  const [formFurtherReading, setFormFurtherReading] = useState<FurtherReadingDraft[]>(() =>
    normalizeFurtherReading(raag.further_reading)
  );
  const [formAngs, setFormAngs] = useState<AngVariantDraft[]>(() => normalizeAngs(raag.angs));
  const [contributorNotes, setContributorNotes] = useState("");

  // Inline Validation State
  const [nameError, setNameError] = useState<string | null>(null);
  const [linkErrors, setLinkErrors] = useState<Record<number, string>>({});
  const [angErrors, setAngErrors] = useState<Record<number, string>>({});

  const [metadata, setMetadata] = useState<{
    thaats: string[];
    samays: string[];
    vadis: string[];
    samvadis: string[];
  }>({
    thaats: [
      "Asawari",
      "Bhairav",
      "Bhairavi",
      "Bilawal",
      "Kafi",
      "Kalyan",
      "Khamaj",
      "Marwa",
      "Purvi",
      "Todi",
    ],
    samays: [
      "Morning (6 AM – 9 AM)",
      "Late Morning (9 AM – 12 PM)",
      "Afternoon (12 PM – 3 PM)",
      "Late Afternoon (3 PM – 6 PM)",
      "Evening (6 PM – 9 PM)",
      "Night (9 PM – 12 AM)",
      "Late Night (12 AM – 3 AM)",
      "Pre-Dawn (3 AM – 6 AM)",
      "Any Time",
    ],
    vadis: [
      "Shadja (S)",
      "Rishabh (R)",
      "Komal Rishabh (r)",
      "Gandhar (G)",
      "Komal Gandhar (g)",
      "Madhyam (m)",
      "Teevra Madhyam (M)",
      "Pancham (P)",
      "Dhaivat (D)",
      "Komal Dhaivat (d)",
      "Nishad (N)",
      "Komal Nishad (n)",
    ],
    samvadis: [
      "Shadja (S)",
      "Rishabh (R)",
      "Komal Rishabh (r)",
      "Gandhar (G)",
      "Komal Gandhar (g)",
      "Madhyam (m)",
      "Teevra Madhyam (M)",
      "Pancham (P)",
      "Dhaivat (D)",
      "Komal Dhaivat (d)",
      "Nishad (N)",
      "Komal Nishad (n)",
    ],
  });

  const syncFormFromRaag = useCallback(() => {
    setFormName(raag.name || "");
    setFormThaat(raag.thaat || "");
    setFormSamay(raag.samay || "");
    setFormVadi(raag.vadi || "");
    setFormSamvadi(raag.samvadi || "");
    setFormAaroh(raag.aaroh || "");
    setFormAvaroh(raag.avaroh || "");
    setFormDescription(raag.description || "");
    setFormFurtherReading(normalizeFurtherReading(raag.further_reading));
    setFormAngs(normalizeAngs(raag.angs));
    setContributorNotes("");
    setNameError(null);
    setLinkErrors({});
    setAngErrors({});
  }, [raag]);

  const openModal = () => {
    syncFormFromRaag();
    setConfirmDeleteDialog(false);
    setConfirmDiscardDialog(false);
    setIsOpen(true);
    getAllRaagMetadata().then((res) => {
      if (res.success && res.data) setMetadata(res.data);
    });
  };

  const isDirty = useMemo(() => {
    if (formName !== (raag.name || "")) return true;
    if (formThaat !== (raag.thaat || "")) return true;
    if (formSamay !== (raag.samay || "")) return true;
    if (formVadi !== (raag.vadi || "")) return true;
    if (formSamvadi !== (raag.samvadi || "")) return true;
    if (formAaroh !== (raag.aaroh || "")) return true;
    if (formAvaroh !== (raag.avaroh || "")) return true;
    if (formDescription !== (raag.description || "")) return true;
    if (contributorNotes.trim().length > 0) return true;
    if (
      JSON.stringify(formFurtherReading) !==
      JSON.stringify(normalizeFurtherReading(raag.further_reading))
    ) {
      return true;
    }
    if (JSON.stringify(formAngs) !== JSON.stringify(normalizeAngs(raag.angs))) {
      return true;
    }
    return false;
  }, [
    contributorNotes,
    formAaroh,
    formAngs,
    formAvaroh,
    formDescription,
    formFurtherReading,
    formName,
    formSamay,
    formSamvadi,
    formThaat,
    formVadi,
    raag,
  ]);

  const forceCloseModal = useCallback(() => {
    setConfirmDeleteDialog(false);
    setConfirmDiscardDialog(false);
    setIsClosing(true);
    setTimeout(() => {
      setIsOpen(false);
      setIsClosing(false);
      requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }, 220);
  }, []);

  const requestCloseModal = useCallback(() => {
    if (isSubmitting) return;
    if (isDirty) {
      setConfirmDiscardDialog(true);
      return;
    }
    forceCloseModal();
  }, [forceCloseModal, isDirty, isSubmitting]);

  // Scroll lock + Escape + Tab focus trap
  useEffect(() => {
    if (!isOpen) return;

    const releaseScrollLock = acquireScrollLock();
    const rafId = requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (confirmDeleteDialog) {
          setConfirmDeleteDialog(false);
        } else if (confirmDiscardDialog) {
          setConfirmDiscardDialog(false);
        } else {
          requestCloseModal();
        }
        return;
      }

      if (e.key === "Tab") {
        const activeContainer =
          confirmDeleteDialog || confirmDiscardDialog
            ? alertPanelRef.current
            : modalPanelRef.current;
        if (!activeContainer) return;

        const focusables = activeContainer.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            !activeContainer.contains(document.activeElement)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !activeContainer.contains(document.activeElement)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      releaseScrollLock();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, confirmDeleteDialog, confirmDiscardDialog, requestCloseModal]);

  const handleAddLink = () => {
    setFormFurtherReading((prev) => [...prev, { title: "", url: "", source: "Tanarang" }]);
  };

  const handleUpdateLink = (index: number, field: keyof FurtherReadingDraft, value: string) => {
    setFormFurtherReading((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
    setLinkErrors((prev) => {
      if (!prev[index]) return prev;
      const next = { ...prev };
      delete next[index];
      return next;
    });
  };

  const handleRemoveLink = (index: number) => {
    setFormFurtherReading((prev) => prev.filter((_, i) => i !== index));
    setLinkErrors({});
  };

  const handleAddAng = () => {
    setFormAngs((prev) => [
      ...prev,
      { name: "", thaat: "", aaroh: "", avaroh: "", vadi: "", samvadi: "", notes: "" },
    ]);
  };

  const handleUpdateAng = (index: number, field: keyof AngVariantDraft, value: string) => {
    setFormAngs((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
    setAngErrors((prev) => {
      if (!prev[index]) return prev;
      const next = { ...prev };
      delete next[index];
      return next;
    });
  };

  const handleRemoveAng = (index: number) => {
    setFormAngs((prev) => prev.filter((_, i) => i !== index));
    setAngErrors({});
  };

  const validateForm = () => {
    let valid = true;
    const trimmedName = formName.trim();
    if (!trimmedName) {
      setNameError("Raag name is required.");
      valid = false;
    } else {
      setNameError(null);
    }

    const nextLinkErrors: Record<number, string> = {};
    formFurtherReading.forEach((link, idx) => {
      const hasTitle = link.title.trim().length > 0;
      const hasUrl = link.url.trim().length > 0;
      if (!hasTitle && !hasUrl) {
        nextLinkErrors[idx] = "Enter both a title and URL, or remove this empty row.";
        valid = false;
      } else if (!hasTitle) {
        nextLinkErrors[idx] = "Link title is required.";
        valid = false;
      } else if (!isSafeHttpUrl(link.url)) {
        nextLinkErrors[idx] = "Enter a valid http:// or https:// URL.";
        valid = false;
      }
    });
    setLinkErrors(nextLinkErrors);

    const nextAngErrors: Record<number, string> = {};
    formAngs.forEach((ang, idx) => {
      if (!ang.name.trim()) {
        nextAngErrors[idx] = "Enter an Ang name, or remove this empty variant.";
        valid = false;
      }
    });
    setAngErrors(nextAngErrors);

    return valid;
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) {
      showToast({
        message: "Please fix the highlighted fields before saving.",
        type: "error",
      });
      return;
    }

    setIsSubmitting(true);
    const cleanedLinks = formFurtherReading.map((l) => ({
      title: l.title.trim(),
      url: l.url.trim(),
      source: l.source.trim() || "Archive",
    }));

    const cleanedAngs = formAngs.map((a) => ({
      name: a.name.trim(),
      ...(a.thaat.trim() ? { thaat: a.thaat.trim() } : {}),
      ...(a.aaroh.trim() ? { aaroh: a.aaroh.trim() } : {}),
      ...(a.avaroh.trim() ? { avaroh: a.avaroh.trim() } : {}),
      ...(a.vadi.trim() ? { vadi: a.vadi.trim() } : {}),
      ...(a.samvadi.trim() ? { samvadi: a.samvadi.trim() } : {}),
      ...(a.notes.trim() ? { notes: a.notes.trim() } : {}),
    }));

    const payload = {
      name: formName.trim(),
      thaat: formThaat.trim(),
      samay: formSamay.trim(),
      vadi: formVadi.trim(),
      samvadi: formSamvadi.trim(),
      aaroh: formAaroh.trim(),
      avaroh: formAvaroh.trim(),
      description: formDescription.trim(),
      further_reading: cleanedLinks,
      angs: cleanedAngs,
    };

    try {
      if (userRole === "contributor") {
        const result = await submitRaagEdit(
          raag.slug,
          payload,
          raag,
          contributorNotes.trim() || undefined
        );
        if (!result.success) {
          throw new Error(result.error || "Could not submit your revision.");
        }
        showToast({
          title: "Revision Submitted",
          message: "Your suggested edits have been queued for review.",
          type: "success",
        });
        forceCloseModal();
        return;
      }

      const result = await updateRaagSecurely(raag.slug, payload);
      if (!result.success) {
        throw new Error(result.error || "Could not save changes to this raag.");
      }

      showToast({ message: `Saved changes to Raag "${payload.name}".`, type: "success" });
      forceCloseModal();
      router.refresh();
    } catch (error: unknown) {
      const msg =
        error instanceof Error && error.message
          ? error.message
          : "Something went wrong while saving. Please try again.";
      showToast({ message: msg, type: "error" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (userRole !== "admin") {
      showToast({ message: "Only administrators can delete raags.", type: "error" });
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await deleteRaagSecurely(raag.slug);
      if (!result.success) {
        throw new Error(result.error || "Could not delete this raag.");
      }
      showToast({ message: `Deleted Raag "${raag.name}".`, type: "info" });
      router.push("/raags");
    } catch (error: unknown) {
      const msg =
        error instanceof Error && error.message
          ? error.message
          : "Unable to delete this raag right now. Please try again.";
      showToast({ message: msg, type: "error" });
      setIsSubmitting(false);
      setConfirmDeleteDialog(false);
    }
  };

  const isRenaming =
    userRole === "admin" &&
    formName.trim().length > 0 &&
    formName.trim() !== (raag.name || "").trim();

  return (
    <>
      {/* Accessible Labeled Edit Pill Trigger (>= 44px touch target) */}
      <button
        ref={triggerRef}
        type="button"
        onClick={openModal}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className={`group inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-white dark:bg-m3-surface-container-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-high-dark hover:border-m3-primary dark:hover:border-m3-primary-dark text-m3-primary dark:text-m3-primary-dark text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark transition-[transform,background-color,border-color,color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer ${FOCUS_RING}`}
      >
        <span className="material-symbols-rounded text-lg transition-transform duration-200 group-hover:-rotate-12 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true">
          {userRole === "contributor" ? "edit_note" : "edit"}
        </span>
        <span>{userRole === "contributor" ? "Suggest Edit" : "Edit Raag"}</span>
      </button>

      {/* Edit Modal Portal */}
      {isOpen &&
        isClient &&
        createPortal(
          <div className={isDarkMode ? "dark" : ""}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={headingId}
              data-modal-closing={isClosing ? "true" : undefined}
              className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6 text-left"
              onClick={requestCloseModal}
            >
              <div
                aria-hidden="true"
                className={`absolute inset-0 bg-gray-900/35 dark:bg-black/65 backdrop-blur-sm ${
                  isClosing ? "animate-backdrop-exit" : "animate-backdrop-enter"
                }`}
              />

              <div
                ref={modalPanelRef}
                data-lenis-prevent="true"
                className={`relative w-full max-w-3xl max-h-[90dvh] overflow-y-auto overscroll-contain bg-m3-surface dark:bg-m3-surface-dark rounded-[2rem] sm:rounded-[2.5rem] p-6 sm:p-8 md:p-10 border border-m3-surface-high dark:border-m3-surface-high-dark m3-scrollbar ${
                  isClosing ? "animate-modal-exit" : "animate-modal-enter"
                }`}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="absolute top-5 right-5 sm:top-7 sm:right-7">
                  <button
                    ref={closeBtnRef}
                    type="button"
                    onClick={requestCloseModal}
                    aria-label="Close modal"
                    className={`min-h-[44px] min-w-[44px] flex items-center justify-center bg-m3-surface-container dark:bg-m3-surface-high-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-container-dark text-gray-900 dark:text-white rounded-full transition-colors motion-reduce:transition-none cursor-pointer ${FOCUS_RING}`}
                  >
                    <span className="material-symbols-rounded" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>

                <div className="mb-7 pr-14">
                  <h2
                    id={headingId}
                    className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mb-2"
                    style={{ fontVariationSettings: '"wght" 900, "wdth" 141, "ROND" 50' }}
                  >
                    {userRole === "contributor" ? "Suggest Edit to Raag" : "Edit Raag"}
                  </h2>
                  <p className="text-sm text-gray-600 dark:text-gray-300">
                    {userRole === "contributor"
                      ? "Propose revisions to musical scales, timings, angs, or descriptions for editorial review."
                      : "Update canonical metadata, scales, melodic angs, and reference links for this raag."}
                  </p>
                  {userRole === "contributor" && (
                    <div className="mt-3 p-3 rounded-2xl bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 border border-m3-tertiary/20 flex items-center gap-2 text-xs font-semibold text-m3-tertiary dark:text-m3-tertiary-dark">
                      <span className="material-symbols-rounded text-base" aria-hidden="true">
                        verified
                      </span>
                      <span>Community Suggestion: Changes are queued for admin verification.</span>
                    </div>
                  )}
                </div>

                <form noValidate onSubmit={handleSaveSubmit} className="space-y-6">
                  {/* Raag Name */}
                  <div>
                    <label
                      htmlFor={`${idPrefix}-name`}
                      className="block text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider mb-2"
                    >
                      Raag Name (Required)
                    </label>
                    <input
                      id={`${idPrefix}-name`}
                      type="text"
                      required
                      aria-invalid={Boolean(nameError)}
                      aria-describedby={nameError ? `${idPrefix}-name-error` : undefined}
                      value={formName}
                      onChange={(e) => {
                        setFormName(e.target.value);
                        if (nameError) setNameError(null);
                      }}
                      className={`${INPUT_CLASS} font-bold ${
                        nameError ? "border-red-500 dark:border-red-400" : ""
                      }`}
                    />
                    {nameError && (
                      <p
                        id={`${idPrefix}-name-error`}
                        role="alert"
                        className="mt-1.5 text-xs font-semibold text-red-600 dark:text-red-400"
                      >
                        {nameError}
                      </p>
                    )}
                    {isRenaming && bandishCount > 0 && (
                      <p className="mt-2 text-xs font-medium text-m3-secondary dark:text-m3-secondary-dark bg-m3-secondary/10 dark:bg-m3-secondary-dark/15 border border-m3-secondary/20 rounded-xl px-3 py-2">
                        Renaming this raag will automatically update{" "}
                        <strong>
                          {bandishCount} {bandishCount === 1 ? "bandish" : "bandishes"}
                        </strong>{" "}
                        so nothing becomes unlinked.
                      </p>
                    )}
                  </div>

                  {/* Thaat & Samay */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <FormCombobox
                      label="Thaat"
                      value={formThaat}
                      onChange={setFormThaat}
                      suggestions={metadata.thaats}
                      placeholder="e.g. Kalyan"
                      labelColor="text-m3-primary dark:text-m3-primary-dark"
                      focusRingColor="focus:ring-m3-primary dark:focus:ring-m3-primary-dark"
                      inputClassName="bg-m3-surface-container dark:bg-m3-surface-container-dark text-base sm:text-sm"
                      quickPills={[
                        "Bilawal",
                        "Kalyan",
                        "Khamaj",
                        "Kafi",
                        "Asawari",
                        "Bhairav",
                        "Bhairavi",
                        "Todi",
                        "Purvi",
                        "Marwa",
                      ]}
                    />
                    <FormCombobox
                      label="Samay (Time)"
                      value={formSamay}
                      onChange={setFormSamay}
                      suggestions={metadata.samays}
                      placeholder="e.g. Evening (6 PM – 9 PM)"
                      labelColor="text-m3-primary dark:text-m3-primary-dark"
                      focusRingColor="focus:ring-m3-primary dark:focus:ring-m3-primary-dark"
                      inputClassName="bg-m3-surface-container dark:bg-m3-surface-container-dark text-base sm:text-sm"
                      quickPills={[
                        { label: "Morning", value: "Morning (6 AM – 9 AM)" },
                        { label: "Afternoon", value: "Afternoon (12 PM – 3 PM)" },
                        { label: "Evening", value: "Evening (6 PM – 9 PM)" },
                        { label: "Night", value: "Night (9 PM – 12 AM)" },
                        { label: "Late Night", value: "Late Night (12 AM – 3 AM)" },
                      ]}
                    />
                  </div>

                  {/* Vadi & Samvadi */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <FormCombobox
                      label="Vadi"
                      value={formVadi}
                      onChange={setFormVadi}
                      suggestions={metadata.vadis}
                      placeholder="e.g. Gandhar (G)"
                      labelColor="text-m3-primary dark:text-m3-primary-dark"
                      focusRingColor="focus:ring-m3-primary dark:focus:ring-m3-primary-dark"
                      inputClassName="bg-m3-surface-container dark:bg-m3-surface-container-dark text-base sm:text-sm"
                      quickPills={SWARA_QUICK_PILLS}
                    />
                    <FormCombobox
                      label="Samvadi"
                      value={formSamvadi}
                      onChange={setFormSamvadi}
                      suggestions={metadata.samvadis}
                      placeholder="e.g. Nishad (N)"
                      labelColor="text-m3-primary dark:text-m3-primary-dark"
                      focusRingColor="focus:ring-m3-primary dark:focus:ring-m3-primary-dark"
                      inputClassName="bg-m3-surface-container dark:bg-m3-surface-container-dark text-base sm:text-sm"
                      quickPills={SWARA_QUICK_PILLS}
                    />
                  </div>

                  {/* Aaroh & Avaroh */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor={`${idPrefix}-aaroh`}
                        className="block text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider mb-2"
                      >
                        Aaroh (Ascent)
                      </label>
                      <input
                        id={`${idPrefix}-aaroh`}
                        type="text"
                        value={formAaroh}
                        onChange={(e) => setFormAaroh(e.target.value)}
                        placeholder="e.g. N. R G M D N S'"
                        className={`${INPUT_CLASS} font-mono tracking-wide`}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`${idPrefix}-avaroh`}
                        className="block text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider mb-2"
                      >
                        Avaroh (Descent)
                      </label>
                      <input
                        id={`${idPrefix}-avaroh`}
                        type="text"
                        value={formAvaroh}
                        onChange={(e) => setFormAvaroh(e.target.value)}
                        placeholder="e.g. S' N D P M G R S"
                        className={`${INPUT_CLASS} font-mono tracking-wide`}
                      />
                    </div>
                  </div>

                  {/* Description */}
                  <div>
                    <label
                      htmlFor={`${idPrefix}-description`}
                      className="block text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider mb-2"
                    >
                      Description
                    </label>
                    <textarea
                      id={`${idPrefix}-description`}
                      value={formDescription}
                      onChange={(e) => setFormDescription(e.target.value)}
                      rows={4}
                      className={`${INPUT_CLASS} resize-y m3-scrollbar leading-relaxed`}
                    />
                  </div>

                  {/* Angs & Melodic Variants Section */}
                  <div className="space-y-3 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider">
                          Angs &amp; Melodic Variants
                        </h3>
                        <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
                          Document regional varieties or merged sub-raags (e.g., Yaman Kalyan).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddAng}
                        className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-bold px-3.5 py-1.5 rounded-full bg-m3-primary/12 hover:bg-m3-primary/20 text-m3-primary dark:text-m3-primary-dark transition-colors cursor-pointer ${FOCUS_RING}`}
                      >
                        <span className="material-symbols-rounded text-sm" aria-hidden="true">
                          add
                        </span>
                        <span>Add Ang</span>
                      </button>
                    </div>

                    {formAngs.length > 0 && (
                      <div className="space-y-3">
                        {formAngs.map((ang, idx) => (
                          <div
                            key={`ang-draft-${idx}`}
                            className="p-4 rounded-2xl bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark space-y-3"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                                Variant #{idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveAng(idx)}
                                className={`inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-full text-xs text-red-600 dark:text-red-400 hover:bg-red-500/10 font-bold transition-colors cursor-pointer ${FOCUS_RING}`}
                              >
                                <span className="material-symbols-rounded text-sm" aria-hidden="true">
                                  delete
                                </span>
                                <span>Remove</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label
                                  htmlFor={`${idPrefix}-ang-name-${idx}`}
                                  className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1"
                                >
                                  Variant Name (Required)
                                </label>
                                <input
                                  id={`${idPrefix}-ang-name-${idx}`}
                                  type="text"
                                  value={ang.name}
                                  onChange={(e) => handleUpdateAng(idx, "name", e.target.value)}
                                  placeholder="e.g. Yaman Kalyan"
                                  className={SUB_INPUT_CLASS}
                                />
                              </div>
                              <div>
                                <label
                                  htmlFor={`${idPrefix}-ang-thaat-${idx}`}
                                  className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1"
                                >
                                  Thaat (if different)
                                </label>
                                <input
                                  id={`${idPrefix}-ang-thaat-${idx}`}
                                  type="text"
                                  value={ang.thaat}
                                  onChange={(e) => handleUpdateAng(idx, "thaat", e.target.value)}
                                  placeholder="Optional"
                                  className={SUB_INPUT_CLASS}
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label
                                  htmlFor={`${idPrefix}-ang-aaroh-${idx}`}
                                  className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1"
                                >
                                  Aaroh
                                </label>
                                <input
                                  id={`${idPrefix}-ang-aaroh-${idx}`}
                                  type="text"
                                  value={ang.aaroh}
                                  onChange={(e) => handleUpdateAng(idx, "aaroh", e.target.value)}
                                  className={`${SUB_INPUT_CLASS} font-mono`}
                                />
                              </div>
                              <div>
                                <label
                                  htmlFor={`${idPrefix}-ang-avaroh-${idx}`}
                                  className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1"
                                >
                                  Avaroh
                                </label>
                                <input
                                  id={`${idPrefix}-ang-avaroh-${idx}`}
                                  type="text"
                                  value={ang.avaroh}
                                  onChange={(e) => handleUpdateAng(idx, "avaroh", e.target.value)}
                                  className={`${SUB_INPUT_CLASS} font-mono`}
                                />
                              </div>
                            </div>

                            <div>
                              <label
                                htmlFor={`${idPrefix}-ang-notes-${idx}`}
                                className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1"
                              >
                                Notes
                              </label>
                              <textarea
                                id={`${idPrefix}-ang-notes-${idx}`}
                                rows={2}
                                value={ang.notes}
                                onChange={(e) => handleUpdateAng(idx, "notes", e.target.value)}
                                placeholder="Distinguishing phrases or usage notes..."
                                className={SUB_INPUT_CLASS}
                              />
                            </div>

                            {angErrors[idx] && (
                              <p
                                role="alert"
                                className="text-xs font-semibold text-red-600 dark:text-red-400"
                              >
                                {angErrors[idx]}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Further Reading Links Section */}
                  <div className="space-y-3 pt-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider">
                          Further Reading Links
                        </h3>
                        <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
                          Authoritative references (Tanarang, Parrikar.org, AUTRIM, SwarGanga).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddLink}
                        className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-bold px-3.5 py-1.5 rounded-full bg-m3-primary/12 hover:bg-m3-primary/20 text-m3-primary dark:text-m3-primary-dark transition-colors cursor-pointer ${FOCUS_RING}`}
                      >
                        <span className="material-symbols-rounded text-sm" aria-hidden="true">
                          add
                        </span>
                        <span>Add Link</span>
                      </button>
                    </div>

                    {formFurtherReading.length === 0 ? (
                      <div className="p-4 rounded-2xl border border-dashed border-m3-surface-high dark:border-m3-surface-high-dark text-center text-xs font-medium text-gray-600 dark:text-gray-300">
                        No further reading links yet. Click &quot;Add Link&quot; above to add scholarly references.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {formFurtherReading.map((link, idx) => (
                          <div
                            key={`link-input-${idx}`}
                            className={`p-4 rounded-2xl bg-m3-surface-container dark:bg-m3-surface-container-dark border space-y-3 ${
                              linkErrors[idx]
                                ? "border-red-500 dark:border-red-400"
                                : "border-m3-surface-high dark:border-m3-surface-high-dark"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                                Link #{idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveLink(idx)}
                                className={`inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-full text-xs text-red-600 dark:text-red-400 hover:bg-red-500/10 font-bold transition-colors cursor-pointer ${FOCUS_RING}`}
                              >
                                <span className="material-symbols-rounded text-sm" aria-hidden="true">
                                  delete
                                </span>
                                <span>Remove</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                              <div>
                                <label
                                  htmlFor={`${idPrefix}-link-source-${idx}`}
                                  className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1"
                                >
                                  Source / Publisher
                                </label>
                                <input
                                  id={`${idPrefix}-link-source-${idx}`}
                                  type="text"
                                  value={link.source}
                                  onChange={(e) => handleUpdateLink(idx, "source", e.target.value)}
                                  placeholder="e.g. Tanarang"
                                  className={SUB_INPUT_CLASS}
                                />
                              </div>
                              <div className="md:col-span-2">
                                <label
                                  htmlFor={`${idPrefix}-link-title-${idx}`}
                                  className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1"
                                >
                                  Link Title
                                </label>
                                <input
                                  id={`${idPrefix}-link-title-${idx}`}
                                  type="text"
                                  value={link.title}
                                  onChange={(e) => handleUpdateLink(idx, "title", e.target.value)}
                                  placeholder="e.g. Raag Yaman — Tanarang Music"
                                  className={SUB_INPUT_CLASS}
                                />
                              </div>
                            </div>

                            <div>
                              <label
                                htmlFor={`${idPrefix}-link-url-${idx}`}
                                className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1"
                              >
                                URL (https://...)
                              </label>
                              <input
                                id={`${idPrefix}-link-url-${idx}`}
                                type="url"
                                value={link.url}
                                onChange={(e) => handleUpdateLink(idx, "url", e.target.value)}
                                placeholder="https://tanarang.com/..."
                                className={`${SUB_INPUT_CLASS} font-mono`}
                              />
                            </div>

                            {linkErrors[idx] && (
                              <p
                                role="alert"
                                className="text-xs font-semibold text-red-600 dark:text-red-400"
                              >
                                {linkErrors[idx]}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Contributor Notes (for review context) */}
                  {userRole === "contributor" && (
                    <div>
                      <label
                        htmlFor={`${idPrefix}-notes`}
                        className="block text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider mb-2"
                      >
                        Revision Notes / Sources (Optional)
                      </label>
                      <textarea
                        id={`${idPrefix}-notes`}
                        value={contributorNotes}
                        onChange={(e) => setContributorNotes(e.target.value)}
                        rows={2}
                        placeholder="Share reference books, gharana lineage, or why you proposed these edits..."
                        className={`${INPUT_CLASS} resize-y`}
                      />
                    </div>
                  )}

                  <hr className="border-m3-surface-high dark:border-m3-surface-high-dark my-4" />

                  <div className="flex flex-wrap justify-between items-center gap-3">
                    {userRole === "admin" ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDialog(true)}
                        disabled={isSubmitting}
                        className={`inline-flex items-center gap-2 min-h-[44px] bg-red-500/10 hover:bg-red-500/20 dark:bg-red-500/15 dark:hover:bg-red-500/25 text-red-700 dark:text-red-400 px-5 py-2.5 rounded-full text-sm font-bold transition-[transform,background-color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none disabled:opacity-50 cursor-pointer ${FOCUS_RING}`}
                      >
                        <span className="material-symbols-rounded text-lg" aria-hidden="true">
                          delete
                        </span>
                        <span>Delete Raag</span>
                      </button>
                    ) : (
                      <div />
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2.5 ml-auto">
                      <button
                        type="button"
                        onClick={requestCloseModal}
                        disabled={isSubmitting}
                        className={`inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-full text-sm font-bold text-gray-700 dark:text-gray-200 bg-m3-surface-container dark:bg-m3-surface-container-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-high-dark transition-[transform,background-color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none cursor-pointer ${FOCUS_RING}`}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className={`inline-flex items-center justify-center gap-2 min-h-[44px] bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-950 px-6 py-2.5 rounded-full text-sm font-bold transition-[transform,background-color] duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none disabled:opacity-50 cursor-pointer ${FOCUS_RING}`}
                      >
                        <span className="material-symbols-rounded text-lg" aria-hidden="true">
                          {userRole === "contributor" ? "send" : "save"}
                        </span>
                        <span className="whitespace-nowrap">
                          {isSubmitting
                            ? "Saving..."
                            : userRole === "contributor"
                            ? "Submit for Approval"
                            : "Save Changes"}
                        </span>
                      </button>
                    </div>
                  </div>
                </form>
              </div>

              {/* Confirm Discard Unsaved Changes Dialog */}
              {confirmDiscardDialog && (
                <div
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby={discardTitleId}
                  className="absolute inset-0 z-[70] flex items-center justify-center p-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gray-900/45 dark:bg-black/65 backdrop-blur-sm animate-backdrop-enter"
                    onClick={() => setConfirmDiscardDialog(false)}
                  />
                  <div
                    ref={alertPanelRef}
                    className="relative w-full max-w-sm bg-m3-surface dark:bg-m3-surface-dark rounded-[2rem] p-6 animate-modal-enter border border-m3-surface-high dark:border-m3-surface-high-dark space-y-5"
                  >
                    <div className="space-y-2 text-center">
                      <h3
                        id={discardTitleId}
                        className="text-lg font-bold text-gray-900 dark:text-white"
                      >
                        Discard unsaved changes?
                      </h3>
                      <p className="text-sm text-gray-600 dark:text-gray-300">
                        You have unsaved edits to Raag {raag.name}. Closing now will lose those changes.
                      </p>
                    </div>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setConfirmDiscardDialog(false)}
                        className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-full text-sm font-bold text-gray-800 dark:text-gray-200 bg-m3-surface-container dark:bg-m3-surface-container-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-high-dark transition-colors cursor-pointer ${FOCUS_RING}`}
                      >
                        Keep Editing
                      </button>
                      <button
                        type="button"
                        onClick={forceCloseModal}
                        className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-full text-sm font-bold text-white bg-red-600 hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600 transition-colors cursor-pointer ${FOCUS_RING}`}
                      >
                        Discard
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Confirm Delete Dialog */}
              {confirmDeleteDialog && (
                <div
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby={deleteTitleId}
                  className="absolute inset-0 z-[70] flex items-center justify-center p-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gray-900/45 dark:bg-black/65 backdrop-blur-sm animate-backdrop-enter"
                    onClick={() => setConfirmDeleteDialog(false)}
                  />
                  <div
                    ref={alertPanelRef}
                    className="relative w-full max-w-sm bg-m3-surface dark:bg-m3-surface-dark rounded-[2rem] p-6 animate-modal-enter border border-m3-surface-high dark:border-m3-surface-high-dark space-y-5"
                  >
                    <div className="flex flex-col items-center text-center space-y-2">
                      <div className="w-14 h-14 bg-red-500/10 dark:bg-red-500/15 rounded-full flex items-center justify-center mb-1">
                        <span
                          className="material-symbols-rounded text-3xl text-red-600 dark:text-red-400"
                          aria-hidden="true"
                        >
                          delete_forever
                        </span>
                      </div>
                      <h3
                        id={deleteTitleId}
                        className="text-xl font-bold text-gray-900 dark:text-white"
                      >
                        Delete &ldquo;{raag.name}&rdquo;?
                      </h3>
                      <p className="text-gray-600 dark:text-gray-300 text-sm leading-relaxed">
                        {bandishCount > 0 ? (
                          <>
                            This raag currently has{" "}
                            <strong className="text-gray-900 dark:text-white">
                              {bandishCount}{" "}
                              {bandishCount === 1 ? "associated bandish" : "associated bandishes"}
                            </strong>
                            . Deleting this raag page cannot be undone.
                          </>
                        ) : (
                          "This will permanently delete the raag entry and all its metadata. This action cannot be undone."
                        )}
                      </p>
                    </div>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDialog(false)}
                        disabled={isSubmitting}
                        className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-full text-sm font-bold text-gray-800 dark:text-gray-200 bg-m3-surface-container dark:bg-m3-surface-container-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-high-dark transition-colors cursor-pointer ${FOCUS_RING}`}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmDelete}
                        disabled={isSubmitting}
                        className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-full text-sm font-bold text-white bg-red-600 hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600 transition-colors flex items-center justify-center gap-2 cursor-pointer ${FOCUS_RING}`}
                      >
                        {isSubmitting ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
