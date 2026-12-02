"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useId,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  syncRenditionAcrossBandishes,
  deleteRenditionSecurely,
  getAllBandishTitles,
  getAllRenditionArtists,
  submitRenditionContribution,
  UserRole,
} from "@/app/actions";
import BandishCombobox from "./BandishCombobox";
import FormCombobox from "@/components/FormCombobox";
import { useTheme } from "@/app/ThemeProvider";
import { stripArtistTitles } from "@/utils/traditionFormatters";
import { isValidYouTubeUrl, getYouTubeThumbnailUrl } from "@/utils/youtube";

export interface BandishRendition {
  artist: string;
  url: string;
  title?: string;
  year?: string;
  isVideo?: boolean;
  bandishes?: string[];
}

export interface BandishSummary {
  id: string;
  title: string;
  youtube_renditions?: BandishRendition[] | null;
}

interface RenditionFormModalProps {
  mode: "add" | "edit";
  bandish: BandishSummary;
  userRole?: UserRole;
  initialRendition?: BandishRendition;
  triggerVariant?: "icon" | "pill";
}

const emptySubscribe = () => () => {};

const QUICK_ARTISTS = [
  "Bhimsen Joshi",
  "Jasraj",
  "Kishori Amonkar",
  "Ulhas Kashalkar",
];

export default function RenditionFormModal({
  mode,
  bandish,
  userRole = "admin",
  initialRendition,
  triggerVariant = "icon",
}: RenditionFormModalProps) {
  const router = useRouter();
  const { isDarkMode } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const titleId = useId();
  const urlInputId = useId();
  const yearInputId = useId();
  const videoCheckboxId = useId();
  const deleteTitleId = useId();

  const isEdit = mode === "edit";

  const [isOpen, setIsOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [morphOffset, setMorphOffset] = useState<{
    dx: number;
    dy: number;
    scale: number;
  } | null>(null);
  const [morphSettled, setMorphSettled] = useState(false);

  const [formArtist, setFormArtist] = useState("");
  const [formUrl, setFormUrl] = useState("");
  const [formYear, setFormYear] = useState("");
  const [formIsVideo, setFormIsVideo] = useState(false);
  const [formBandishes, setFormBandishes] = useState<string[]>([
    bandish.title || "",
  ]);

  const [allTitles, setAllTitles] = useState<string[]>([]);
  const [allArtists, setAllArtists] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitAction, setSubmitAction] = useState<"save" | "delete" | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: "error" | "success";
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  // Track initial snapshot when modal opens for dirty detection
  const [initialSnapshot, setInitialSnapshot] = useState({
    artist: "",
    url: "",
    year: "",
    isVideo: false,
    bandishesKey: "",
  });

  const isDirty =
    formArtist !== initialSnapshot.artist ||
    formUrl !== initialSnapshot.url ||
    formYear !== initialSnapshot.year ||
    formIsVideo !== initialSnapshot.isVideo ||
    formBandishes.join("||") !== initialSnapshot.bandishesKey;

  const openModal = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();

    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const dx = rect.left + rect.width / 2 - vw / 2;
      const dy = rect.top + rect.height / 2 - vh / 2;
      const scale = Math.max(0.2, Math.min(0.85, rect.width / Math.min(vw * 0.9, 672)));
      setMorphOffset({ dx, dy, scale });
    } else {
      setMorphOffset(null);
    }

    const seedArtist = isEdit ? initialRendition?.artist || "" : "";
    const seedUrl = isEdit ? initialRendition?.url || "" : "";
    const seedYear = isEdit ? initialRendition?.year || "" : "";
    const seedIsVideo = isEdit ? Boolean(initialRendition?.isVideo) : false;
    const seedBandishes =
      isEdit && initialRendition?.bandishes && initialRendition.bandishes.length > 0
        ? [...initialRendition.bandishes]
        : [bandish.title || ""];

    setFormArtist(seedArtist);
    setFormUrl(seedUrl);
    setFormYear(seedYear);
    setFormIsVideo(seedIsVideo);
    setFormBandishes(seedBandishes);
    setInitialSnapshot({
      artist: seedArtist,
      url: seedUrl,
      year: seedYear,
      isVideo: seedIsVideo,
      bandishesKey: seedBandishes.join("||"),
    });

    setUrlError(null);
    setToast(null);
    setShowDeleteConfirm(false);
    setShowDiscardConfirm(false);
    setMorphSettled(false);
    setIsClosing(false);
    setIsOpen(true);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setMorphSettled(true);
      });
    });
  };

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    getAllBandishTitles().then((res) => {
      if (active && res.success && res.data) setAllTitles(res.data);
    });
    getAllRenditionArtists().then((res) => {
      if (active && res.success && res.data) setAllArtists(res.data);
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const forceClose = useCallback(() => {
    setIsClosing(true);
    setMorphSettled(false);
    setShowDeleteConfirm(false);
    setShowDiscardConfirm(false);
    setTimeout(() => {
      setIsOpen(false);
      setIsClosing(false);
      setToast(null);
      setUrlError(null);
      triggerRef.current?.focus();
    }, 240);
  }, []);

  const requestClose = useCallback(() => {
    if (isSubmitting) return;
    if (isDirty && toast?.type !== "success") {
      setShowDiscardConfirm(true);
      return;
    }
    forceClose();
  }, [isDirty, isSubmitting, toast?.type, forceClose]);

  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (toast) {
          setToast(null);
        } else if (showDeleteConfirm) {
          setShowDeleteConfirm(false);
        } else if (showDiscardConfirm) {
          setShowDiscardConfirm(false);
        } else {
          requestClose();
        }
        return;
      }

      if (e.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
    };
  }, [isOpen, toast, showDeleteConfirm, showDiscardConfirm, requestClose]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setToast(null);

    if (!isValidYouTubeUrl(formUrl)) {
      setUrlError("Please enter a valid YouTube link (youtube.com/watch?v=... or youtu.be/...).");
      return;
    }
    setUrlError(null);

    setIsSubmitting(true);
    setSubmitAction("save");

    const nextRendition: BandishRendition = {
      artist: stripArtistTitles(formArtist),
      url: formUrl.trim(),
      year: formYear.trim(),
      isVideo: formIsVideo,
      bandishes: formBandishes.map((s) => s.trim()).filter(Boolean),
    };

    try {
      if (!isEdit && userRole === "contributor") {
        const result = await submitRenditionContribution(bandish.id, nextRendition);
        if (!result.success) {
          throw new Error(result.error || "Could not submit rendition for review.");
        }
        setToast({
          message: "Rendition submitted for administrator approval!",
          type: "success",
        });
        setTimeout(() => forceClose(), 1400);
        return;
      }

      const result = await syncRenditionAcrossBandishes(
        isEdit ? initialRendition ?? null : null,
        nextRendition
      );
      if (!result.success) {
        throw new Error(result.error || "Could not save rendition. Please try again.");
      }

      setToast({
        message: isEdit ? "Rendition updated!" : "Rendition added!",
        type: "success",
      });
      router.refresh();
      setTimeout(() => forceClose(), 850);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Something went wrong while saving. Please try again.";
      setToast({ message: msg, type: "error" });
    } finally {
      setIsSubmitting(false);
      setSubmitAction(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!initialRendition?.url) return;
    setIsSubmitting(true);
    setSubmitAction("delete");
    setToast(null);

    try {
      const result = await deleteRenditionSecurely(initialRendition.url, bandish.id);
      if (!result.success) {
        throw new Error(result.error || "Could not delete rendition.");
      }

      setShowDeleteConfirm(false);
      setToast({ message: "Rendition removed.", type: "success" });
      router.refresh();
      setTimeout(() => forceClose(), 800);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Something went wrong while deleting. Please try again.";
      setToast({ message: msg, type: "error" });
    } finally {
      setIsSubmitting(false);
      setSubmitAction(null);
    }
  };

  const previewThumbnail = getYouTubeThumbnailUrl(formUrl);

  const modalTransformStyle: React.CSSProperties =
    morphOffset && !morphSettled
      ? {
          transform: `translate(${morphOffset.dx}px, ${morphOffset.dy}px) scale(${morphOffset.scale})`,
          opacity: 0.15,
        }
      : {
          transform: "translate(0px, 0px) scale(1)",
          opacity: 1,
        };

  return (
    <>
      {isEdit ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={openModal}
          aria-label={`Edit ${initialRendition?.artist || "rendition"}`}
          title="Edit rendition"
          className={`inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full text-gray-600 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark hover:bg-m3-primary/10 dark:hover:bg-m3-primary-dark/15 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
            isOpen ? "opacity-0 pointer-events-none" : "opacity-100"
          }`}
        >
          <span className="material-symbols-rounded text-[1.15rem]" aria-hidden="true">
            edit
          </span>
        </button>
      ) : triggerVariant === "pill" ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={openModal}
          className={`inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-full text-sm font-bold bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
            isOpen ? "opacity-0 pointer-events-none" : "opacity-100"
          }`}
        >
          <span className="material-symbols-rounded text-[1.2rem]" aria-hidden="true">
            add
          </span>
          <span>{userRole === "contributor" ? "Suggest Rendition" : "Add Rendition"}</span>
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          onClick={openModal}
          aria-label={userRole === "contributor" ? "Suggest rendition" : "Add rendition"}
          title={userRole === "contributor" ? "Suggest rendition" : "Add rendition"}
          className={`inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-m3-primary dark:text-m3-primary-dark text-sm font-bold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
            isOpen ? "opacity-0 pointer-events-none" : "opacity-100"
          }`}
        >
          <span className="material-symbols-rounded text-[1.25rem]" aria-hidden="true">
            add
          </span>
          <span className="hidden sm:inline">
            {userRole === "contributor" ? "Suggest" : "Add Rendition"}
          </span>
        </button>
      )}

      {isOpen &&
        mounted &&
        createPortal(
          <div className={isDarkMode ? "dark" : ""}>
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6 text-left"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              onClick={requestClose}
            >
              {/* Blur backdrop (strictly no transform!) */}
              <div
                className={`absolute inset-0 bg-gray-950/50 backdrop-blur-sm transition-opacity duration-200 ${
                  morphSettled && !isClosing ? "opacity-100" : "opacity-0"
                }`}
              />

              <div
                ref={dialogRef}
                data-lenis-prevent="true"
                style={modalTransformStyle}
                className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto overscroll-contain bg-m3-surface dark:bg-m3-surface-dark rounded-[2rem] p-6 sm:p-9 border border-m3-surface-high dark:border-m3-surface-high-dark m3-scrollbar transition-[transform,opacity] duration-250 ease-[cubic-bezier(0.2,0,0,1)]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-4 mb-6">
                  <div>
                    <h2
                      id={titleId}
                      className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white mb-1"
                      style={{ fontVariationSettings: '"wght" 900, "wdth" 135, "ROND" 50' }}
                    >
                      {isEdit
                        ? "Edit Rendition"
                        : userRole === "contributor"
                        ? "Suggest Rendition"
                        : "Add Notable Rendition"}
                    </h2>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      {isEdit
                        ? "Update details or remove this recording from the wiki."
                        : userRole === "contributor"
                        ? "Submit a notable performance. An editor will review it before it appears live."
                        : "Link a notable recording or concert performance of this composition."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={requestClose}
                    aria-label="Close rendition dialog"
                    className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-container-dark text-gray-900 dark:text-white transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                  >
                    <span className="material-symbols-rounded" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>

                {showDiscardConfirm && (
                  <div
                    role="alertdialog"
                    aria-label="Confirm discard unsaved changes"
                    className="mb-5 p-4 rounded-2xl border border-m3-error/30 dark:border-m3-error-dark/30 bg-m3-error/5 dark:bg-m3-error-dark/10 flex flex-wrap items-center justify-between gap-3"
                  >
                    <p className="text-sm font-bold text-gray-900 dark:text-white">
                      Discard unsaved changes?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowDiscardConfirm(false)}
                        className="px-4 min-h-[40px] rounded-full text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-800 dark:text-gray-200"
                      >
                        Keep Editing
                      </button>
                      <button
                        type="button"
                        onClick={forceClose}
                        className="px-4 min-h-[40px] rounded-full text-xs font-bold bg-m3-error dark:bg-m3-error-dark text-white dark:text-m3-surface-dark"
                      >
                        Discard
                      </button>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSave} className="space-y-6">
                  {/* 1. Artist / Performer */}
                  <FormCombobox
                    label="Artist / Performer"
                    value={formArtist}
                    onChange={setFormArtist}
                    suggestions={allArtists}
                    placeholder="e.g. Bhimsen Joshi"
                    required
                    labelColor="text-m3-primary dark:text-m3-primary-dark"
                    focusRingColor="focus:ring-m3-primary dark:focus:ring-m3-primary-dark"
                    inputClassName="bg-m3-surface-container dark:bg-m3-surface-container-dark"
                    helperText="Honorifics like Pt., Ustad, or Vidushi are normalized automatically."
                    quickPills={QUICK_ARTISTS}
                  />

                  {/* 2. YouTube URL + Live Preview */}
                  <div>
                    <label
                      htmlFor={urlInputId}
                      className="block text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider mb-2"
                    >
                      YouTube URL
                    </label>
                    <input
                      id={urlInputId}
                      type="url"
                      required
                      placeholder="https://www.youtube.com/watch?v=..."
                      value={formUrl}
                      onChange={(e) => {
                        setFormUrl(e.target.value);
                        if (urlError) setUrlError(null);
                      }}
                      aria-invalid={Boolean(urlError)}
                      className={`w-full bg-m3-surface-container dark:bg-m3-surface-container-dark text-gray-900 dark:text-white px-5 py-3.5 rounded-2xl border focus:outline-none focus:ring-2 transition-all duration-200 placeholder-gray-500 dark:placeholder-gray-400 ${
                        urlError
                          ? "border-m3-error dark:border-m3-error-dark focus:ring-m3-error dark:focus:ring-m3-error-dark"
                          : "border-m3-surface-high dark:border-m3-surface-high-dark focus:ring-m3-primary dark:focus:ring-m3-primary-dark"
                      }`}
                    />
                    {urlError && (
                      <p
                        role="alert"
                        className="mt-1.5 text-xs font-bold text-m3-error dark:text-m3-error-dark"
                      >
                        {urlError}
                      </p>
                    )}
                    {previewThumbnail && (
                      <div className="mt-3 flex items-center gap-3 p-2.5 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface-container/60 dark:bg-m3-surface-container-dark">
                        <div className="relative w-24 aspect-video rounded-xl overflow-hidden border border-m3-surface-high dark:border-m3-surface-high-dark shrink-0">
                          <Image
                            src={previewThumbnail}
                            alt="YouTube video preview thumbnail"
                            fill
                            sizes="96px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                            <span className="material-symbols-rounded text-sm" aria-hidden="true">
                              check_circle
                            </span>
                            Valid YouTube link detected
                          </p>
                          <p className="text-xs text-gray-600 dark:text-gray-400 truncate mt-0.5">
                            {formUrl.trim()}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. Year & Video Toggle */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor={yearInputId}
                        className="block text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider mb-2"
                      >
                        Year / Era (Optional)
                      </label>
                      <input
                        id={yearInputId}
                        type="text"
                        placeholder="e.g. 1978 or 1980s"
                        value={formYear}
                        onChange={(e) => setFormYear(e.target.value)}
                        className="w-full bg-m3-surface-container dark:bg-m3-surface-container-dark text-gray-900 dark:text-white px-5 py-3.5 rounded-2xl border border-m3-surface-high dark:border-m3-surface-high-dark focus:outline-none focus:ring-2 focus:ring-m3-primary dark:focus:ring-m3-primary-dark transition-all duration-200 placeholder-gray-500 dark:placeholder-gray-400"
                      />
                    </div>
                    <div className="flex items-center md:pt-6">
                      <label
                        htmlFor={videoCheckboxId}
                        className="flex items-center gap-3.5 cursor-pointer group min-h-[44px]"
                      >
                        <div
                          className={`relative w-[3.25rem] h-8 rounded-full transition-colors duration-200 border-2 ${
                            formIsVideo
                              ? "bg-m3-primary border-m3-primary dark:bg-m3-primary-dark dark:border-m3-primary-dark"
                              : "bg-m3-surface-container border-m3-surface-high dark:bg-m3-surface-container-dark dark:border-m3-surface-high-dark"
                          }`}
                        >
                          <div
                            className={`absolute top-1/2 -translate-y-1/2 rounded-full transition-all duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${
                              formIsVideo
                                ? "left-[calc(100%-1.65rem)] w-6 h-6 bg-white dark:bg-gray-900"
                                : "left-1 w-5 h-5 bg-gray-500 dark:bg-gray-400"
                            }`}
                          />
                        </div>
                        <input
                          id={videoCheckboxId}
                          type="checkbox"
                          className="sr-only"
                          checked={formIsVideo}
                          onChange={(e) => setFormIsVideo(e.target.checked)}
                        />
                        <span className="text-gray-900 dark:text-white font-bold select-none text-sm">
                          Contains video footage
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* 4. Compositions Included */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="block text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider">
                        Compositions Included
                      </span>
                      <button
                        type="button"
                        onClick={() => setFormBandishes([...formBandishes, ""])}
                        className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark inline-flex items-center gap-1 min-h-[36px] px-2 rounded-full hover:underline cursor-pointer"
                      >
                        <span className="material-symbols-rounded text-[1rem]" aria-hidden="true">
                          add
                        </span>
                        <span>Add Bandish</span>
                      </button>
                    </div>
                    <div className="space-y-3">
                      {formBandishes.map((b, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <BandishCombobox
                            value={b}
                            ariaLabel={`Composition ${idx + 1}`}
                            onChange={(val) => {
                              const next = [...formBandishes];
                              next[idx] = val;
                              setFormBandishes(next);
                            }}
                            allTitles={allTitles}
                          />
                          {formBandishes.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Remove composition ${idx + 1}`}
                              onClick={() =>
                                setFormBandishes(formBandishes.filter((_, i) => i !== idx))
                              }
                              className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] text-gray-600 dark:text-gray-400 hover:text-m3-error dark:hover:text-m3-error-dark hover:bg-m3-error/10 dark:hover:bg-m3-error-dark/15 rounded-full transition-colors"
                            >
                              <span className="material-symbols-rounded" aria-hidden="true">
                                delete
                              </span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Action Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-m3-surface-high dark:border-m3-surface-high-dark">
                    <div>
                      {isEdit && (
                        <button
                          type="button"
                          onClick={() => setShowDeleteConfirm(true)}
                          disabled={isSubmitting}
                          className="inline-flex items-center justify-center gap-2 bg-m3-error/10 hover:bg-m3-error/20 dark:bg-m3-error-dark/15 dark:hover:bg-m3-error-dark/25 text-m3-error dark:text-m3-error-dark border border-m3-error/25 dark:border-m3-error-dark/25 px-5 min-h-[44px] rounded-full text-sm font-bold transition-colors disabled:opacity-50"
                        >
                          <span className="material-symbols-rounded text-[1.2rem]" aria-hidden="true">
                            delete
                          </span>
                          <span>Delete</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={requestClose}
                        disabled={isSubmitting}
                        className="px-6 min-h-[44px] rounded-full text-sm font-bold text-gray-700 dark:text-gray-300 bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-high-dark transition-colors"
                      >
                        Cancel
                      </button>

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="inline-flex items-center justify-center gap-2 bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 px-7 min-h-[44px] rounded-full text-sm font-bold transition-colors disabled:opacity-50"
                      >
                        <span className="material-symbols-rounded text-[1.2rem]" aria-hidden="true">
                          {!isEdit && userRole === "contributor" ? "send" : "save"}
                        </span>
                        <span>
                          {isSubmitting && submitAction === "save"
                            ? !isEdit && userRole === "contributor"
                              ? "Submitting..."
                              : "Saving..."
                            : isEdit
                            ? "Save Changes"
                            : userRole === "contributor"
                            ? "Submit for Approval"
                            : "Add Rendition"}
                        </span>
                      </button>
                    </div>
                  </div>
                </form>
              </div>

              {/* Delete Confirm Dialog */}
              {isEdit && showDeleteConfirm && (
                <div
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby={deleteTitleId}
                  className="absolute inset-0 z-[70] flex items-center justify-center p-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    className="absolute inset-0 bg-gray-950/50 backdrop-blur-sm animate-backdrop-enter"
                    onClick={() => setShowDeleteConfirm(false)}
                  />
                  <div className="relative z-10 w-full max-w-sm bg-m3-surface dark:bg-m3-surface-dark rounded-[2rem] p-6 animate-modal-enter border border-m3-surface-high dark:border-m3-surface-high-dark">
                    <div className="flex flex-col items-center text-center mb-6">
                      <div className="w-14 h-14 bg-m3-error/10 dark:bg-m3-error-dark/15 rounded-full flex items-center justify-center mb-4">
                        <span
                          className="material-symbols-rounded text-[1.8rem] text-m3-error dark:text-m3-error-dark"
                          aria-hidden="true"
                        >
                          delete_forever
                        </span>
                      </div>
                      <h3
                        id={deleteTitleId}
                        className="text-xl font-bold text-gray-900 dark:text-white mb-2"
                      >
                        Delete Rendition?
                      </h3>
                      <p className="text-gray-600 dark:text-gray-400 text-sm">
                        This action cannot be undone. Are you sure you want to remove this performance?
                      </p>
                    </div>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setShowDeleteConfirm(false)}
                        disabled={isSubmitting}
                        className="flex-1 min-h-[44px] px-4 rounded-full font-bold text-sm text-gray-700 dark:text-gray-300 bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-high-dark transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmDelete}
                        disabled={isSubmitting}
                        className="flex-1 min-h-[44px] px-4 rounded-full font-bold text-sm bg-m3-error dark:bg-m3-error-dark text-white dark:text-m3-surface-dark hover:opacity-90 transition-opacity flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {isSubmitting && submitAction === "delete" ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Accessible High-Contrast Toast Notification (z-80) */}
              {toast && (
                <div
                  role={toast.type === "error" ? "alert" : "status"}
                  aria-live="assertive"
                  className={`fixed bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-3 px-5 py-3.5 rounded-full font-bold text-sm border animate-toast-slide-up z-[80] max-w-[92vw] ${
                    toast.type === "error"
                      ? "bg-m3-error dark:bg-m3-error-dark text-white dark:text-m3-surface-dark border-m3-error dark:border-m3-error-dark"
                      : "bg-emerald-700 dark:bg-emerald-400 text-white dark:text-gray-950 border-emerald-700 dark:border-emerald-400"
                  }`}
                >
                  <span className="material-symbols-rounded text-[1.25rem] shrink-0" aria-hidden="true">
                    {toast.type === "error" ? "error" : "check_circle"}
                  </span>
                  <span>{toast.message}</span>
                  <button
                    type="button"
                    onClick={() => setToast(null)}
                    aria-label="Dismiss notification"
                    className="ml-1 inline-flex items-center justify-center min-w-[32px] min-h-[32px] hover:bg-black/10 rounded-full transition-colors"
                  >
                    <span className="material-symbols-rounded text-[1.1rem]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
