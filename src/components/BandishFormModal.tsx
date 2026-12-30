"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { useTheme } from "@/app/ThemeProvider";
import { useToast } from "@/components/ToastProvider";
import { SegmentedControl } from "@/components/SegmentedControl";
import FormCombobox from "@/components/FormCombobox";
import { canViewBookScan } from "@/data/books";
import { acquireScrollLock } from "@/utils/scrollLock";
import {
  UserRole,
  type BandishLyricVersion,
  addBandishSecurely,
  updateBandishSecurely,
  deleteBandishSecurely,
  submitBandishContribution,
  submitBandishEdit,
} from "@/app/actions";
import {
  CANONICAL_LAY_PRESETS,
  CANONICAL_TAALS,
  normalizeTradition,
  normalizeLayArray,
  normalizeTaal,
  parseTaalList,
} from "@/utils/traditionFormatters";
import {
  cleanDevanagariLyrics,
  transliterateDevanagari,
} from "@/utils/devanagariTransliterator";

export interface BandishFormRecord {
  id: string;
  title: string;
  raag: string;
  raag_ang?: string | null;
  taal?: string | null;
  lay?: string[] | string | null;
  composer?: string | null;
  tradition?: string | string[] | null;
  book?: string | null;
  contributor?: string | null;
  is_published?: boolean | null;
  source_type?: "human" | "ocr" | null;
  scan_image_url?: string | null;
  source_page?: string | null;
  notes?: string | null;
  lyrics?: {
    english?: string | null;
    devanagari?: string | null;
  } | null;
  lyric_versions?: BandishLyricVersion[] | null;
}

interface BandishFormModalProps {
  isOpen: boolean;
  isEdit: boolean;
  bandish?: BandishFormRecord | null;
  /** Optional version tab to open immediately ("primary", an alternate version id, or "__new__"). */
  initialVersionId?: string;
  userRole: UserRole;
  contributorName: string;
  allRaags?: string[];
  allTaals?: string[];
  allLays?: string[];
  allComposers?: string[];
  allTraditions?: string[];
  allBooks?: string[];
  maxExistingId?: number;
  onClose: () => void;
  onSuccess: (
    action: "add" | "edit" | "delete",
    data?: BandishFormRecord | null,
    id?: string
  ) => void;
}

const emptySubscribe = () => () => {};

function extractVersionLyrics(v: BandishLyricVersion): {
  devanagari: string;
  english: string;
} {
  const legacy = (v as BandishLyricVersion & {
    lyrics?: { devanagari?: string | null; english?: string | null; roman?: string | null };
  }).lyrics;
  return {
    devanagari: v.devanagari ?? legacy?.devanagari ?? "",
    english: v.english ?? legacy?.english ?? legacy?.roman ?? "",
  };
}

function createBlankVersion(contributorName: string): BandishLyricVersion {
  return {
    id:
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `ver-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label: "",
    devanagari: "",
    english: "",
    taal: "",
    lay: [],
    composer: "",
    tradition: "",
    source_book: "",
    source_page: "",
    source_type: "human",
    scan_image_url: null,
    notes: "",
    contributor: contributorName,
    is_published: true,
  };
}

export default function BandishFormModal({
  isOpen,
  isEdit,
  bandish,
  initialVersionId = "primary",
  userRole,
  contributorName,
  allRaags = [],
  allTaals = [],
  allLays = [],
  allComposers,
  allTraditions,
  allBooks,
  maxExistingId = 0,
  onClose,
  onSuccess,
}: BandishFormModalProps) {
  const { isDarkMode } = useTheme();
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const [isClosing, setIsClosing] = useState(false);

  // Primary Version fields
  const [formTitle, setFormTitle] = useState("");
  const [formRaag, setFormRaag] = useState("");
  const [formRaagAng, setFormRaagAng] = useState("");
  const [formTaal, setFormTaal] = useState("");
  const [formLay, setFormLay] = useState("");
  const [formComposer, setFormComposer] = useState("");
  const [formTradition, setFormTradition] = useState("");
  const [formBook, setFormBook] = useState("");
  const [formSourcePage, setFormSourcePage] = useState("");
  const [formScanImageUrl, setFormScanImageUrl] = useState<string | null>(null);
  const [formEnglish, setFormEnglish] = useState("");
  const [formDevanagari, setFormDevanagari] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formIsPublished, setFormIsPublished] = useState(true);
  const [formSourceType, setFormSourceType] = useState<"human" | "ocr">("human");

  // Alternate Lyric Versions (independently editable tabs)
  const [formVersions, setFormVersions] = useState<BandishLyricVersion[]>([]);
  const hiddenAdminDraftVersionsRef = useRef<BandishLyricVersion[]>([]);
  const [activeVersionTab, setActiveVersionTab] = useState<string>("primary");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const { showToast } = useToast();
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);

  const defaultComposers = useMemo(
    () => [
      "Traditional",
      "Ustad Niyamat Khan 'Sadarang'",
      "Pandit C. R. Vyas 'Guni Jaan'",
      "Pandit Jagannathbua Purohit 'Gunidas'",
      "Ustad Firoz Khan 'Adarang'",
      "Ustad Bhupat Khan 'Manrang'",
      "Ustad Vilayat Hussain Khan 'Pran Piya'",
      "Ustad Faiyaz Khan 'Prem Piya'",
      "Pandit Ramashreya Jha 'Ramrang'",
      "Acharya Vishwanath Rao Ringe 'Tanarang'",
      "Miyan Tansen",
      "Ustad Bade Ghulam Ali Khan 'Sabarang'",
      "Ustad Amir Khan",
      "unknown",
    ],
    []
  );

  const defaultTraditions = useMemo(
    () => [
      "Agra",
      "Gwalior",
      "Gwalior / Agra",
      "Jaipur-Atrauli",
      "Kirana",
      "Patiala",
      "Bhendibazaar",
      "Mewati",
      "Rampur-Sahaswan",
      "Banaras",
      "Delhi",
      "Indore",
      "Lucknow",
      "Maihar",
      "Traditional",
      "N/A",
    ],
    []
  );

  const defaultBooks = useMemo(
    () => [
      "Sangita Raga-Kalpadruma",
      "Raag Sarita",
      "Kramik Pustak Malika",
      "Raga Parichay",
      "Abhinav Geetanjali",
      "Sangeetanjali",
      "N/A",
    ],
    []
  );

  const composerSuggestions = useMemo(
    () =>
      Array.from(new Set([...(allComposers || []), ...defaultComposers]))
        .filter(Boolean)
        .sort(),
    [allComposers, defaultComposers]
  );

  const traditionSuggestions = useMemo(
    () =>
      Array.from(new Set([...(allTraditions || []), ...defaultTraditions]))
        .filter(Boolean)
        .sort(),
    [allTraditions, defaultTraditions]
  );

  const bookSuggestions = useMemo(
    () =>
      Array.from(new Set([...(allBooks || []), ...defaultBooks]))
        .filter(Boolean)
        .sort(),
    [allBooks, defaultBooks]
  );

  const taalSuggestions = useMemo(() => {
    const set = new Set<string>(CANONICAL_TAALS);
    for (const raw of allTaals) {
      for (const token of parseTaalList(raw)) {
        set.add(token);
      }
    }
    return Array.from(set).sort();
  }, [allTaals]);

  const laySuggestions = useMemo(() => {
    const set = new Set<string>(CANONICAL_LAY_PRESETS);
    for (const item of normalizeLayArray(allLays)) {
      set.add(item);
    }
    return Array.from(set);
  }, [allLays]);

  // Initialize form state whenever opening or switching target bandish / initialVersionId
  useEffect(() => {
    if (!isOpen) return;
    const raf = requestAnimationFrame(() => {
      setIsClosing(false);
      setShowConfirmDelete(false);

      if (isEdit && bandish) {
        setFormTitle(bandish.title || "");
        setFormRaag(bandish.raag || "");
        setFormRaagAng(bandish.raag_ang || "");
        setFormTaal(bandish.taal || "");
        setFormLay(
          Array.isArray(bandish.lay)
            ? bandish.lay.join(", ")
            : bandish.lay || ""
        );
        setFormComposer(bandish.composer || "");
        setFormTradition(
          Array.isArray(bandish.tradition)
            ? bandish.tradition.join(", ")
            : bandish.tradition || ""
        );
        setFormBook(bandish.book || "");
        setFormSourcePage(bandish.source_page || "");
        setFormScanImageUrl(bandish.scan_image_url || null);
        setFormEnglish(bandish.lyrics?.english || "");
        setFormDevanagari(bandish.lyrics?.devanagari || "");
        setFormNotes(bandish.notes || "");
        setFormIsPublished(bandish.is_published !== false);
        setFormSourceType(bandish.source_type === "ocr" ? "ocr" : "human");

        const normalizedVersions: BandishLyricVersion[] = Array.isArray(
          bandish.lyric_versions
        )
          ? bandish.lyric_versions.map((v) => {
              const extracted = extractVersionLyrics(v);
              return {
                ...v,
                devanagari: extracted.devanagari,
                english: extracted.english,
                source_type:
                  v.source_type || (v.scan_image_url ? "ocr" : "human"),
                is_published: v.is_published !== false,
              };
            })
          : [];

        // Non-admin contributors should not see or accidentally drop Admin-only draft versions
        const existingVersions =
          userRole === "admin"
            ? normalizedVersions
            : normalizedVersions.filter((v) => v.is_published !== false);
        hiddenAdminDraftVersionsRef.current =
          userRole === "admin"
            ? []
            : normalizedVersions.filter((v) => v.is_published === false);

        if (initialVersionId === "__new__") {
          const blank = createBlankVersion(contributorName);
          setFormVersions([...existingVersions, blank]);
          setActiveVersionTab(blank.id);
        } else if (
          initialVersionId &&
          initialVersionId !== "primary" &&
          existingVersions.some((v) => v.id === initialVersionId)
        ) {
          setFormVersions(existingVersions);
          setActiveVersionTab(initialVersionId);
        } else {
          setFormVersions(existingVersions);
          setActiveVersionTab("primary");
        }
      } else {
        setFormTitle("");
        setFormRaag("");
        setFormRaagAng("");
        setFormTaal("");
        setFormLay("");
        setFormComposer("");
        setFormTradition("");
        setFormBook("");
        setFormSourcePage("");
        setFormScanImageUrl(null);
        setFormEnglish("");
        setFormDevanagari("");
        setFormNotes("");
        setFormIsPublished(true);
        setFormSourceType("human");
        setFormVersions([]);
        hiddenAdminDraftVersionsRef.current = [];
        setActiveVersionTab("primary");
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [isOpen, isEdit, bandish, initialVersionId, contributorName, userRole]);

  const handleClose = useCallback(() => {
    setIsClosing(true);
    setTimeout(() => {
      setIsClosing(false);
      onClose();
    }, 240);
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showConfirmDelete) {
          setShowConfirmDelete(false);
        } else {
          handleClose();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    const releaseScrollLock = acquireScrollLock();

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      releaseScrollLock();
    };
  }, [isOpen, showConfirmDelete, handleClose]);

  const activeAltVersion =
    activeVersionTab === "primary"
      ? null
      : formVersions.find((v) => v.id === activeVersionTab) || null;

  const updateActiveVersionField = (
    patch: Partial<BandishLyricVersion>
  ) => {
    if (!activeAltVersion) return;
    setFormVersions((prev) =>
      prev.map((v) => (v.id === activeAltVersion.id ? { ...v, ...patch } : v))
    );
  };

  const handleAddVersionTab = () => {
    const blank = createBlankVersion(contributorName);
    setFormVersions((prev) => [...prev, blank]);
    setActiveVersionTab(blank.id);
  };

  const handleRemoveActiveVersion = () => {
    if (!activeAltVersion) return;
    const label = activeAltVersion.label?.trim() || "this alternate version";
    if (!window.confirm(`Remove "${label}" from this bandish?`)) return;
    setFormVersions((prev) => prev.filter((v) => v.id !== activeAltVersion.id));
    setActiveVersionTab("primary");
  };

  const handleMakeActiveVersionPrimary = () => {
    if (!activeAltVersion) return;

    const promotedDev = (activeAltVersion.devanagari || "").trim();
    const promotedEng =
      (activeAltVersion.english || "").trim() ||
      (promotedDev ? transliterateDevanagari(promotedDev) : "");

    if (!promotedDev && !promotedEng) {
      showToast({
        message: "Add Devanagari or English lyrics to this version before making it Primary.",
        type: "error",
      });
      return;
    }

    const oldPrimaryBook = formBook.trim() && formBook.trim() !== "N/A" ? formBook.trim() : "";
    const oldPrimaryPage = formSourcePage.trim();
    const oldPrimaryTrad = formTradition.trim();
    const oldPrimaryHasLyrics = Boolean(formDevanagari.trim() || formEnglish.trim());

    const demotedLabel = oldPrimaryBook
      ? oldPrimaryPage
        ? `${oldPrimaryBook} (${oldPrimaryPage})`
        : oldPrimaryBook
      : oldPrimaryTrad &&
          !["n/a", "traditional", "unknown"].includes(oldPrimaryTrad.toLowerCase())
        ? `${oldPrimaryTrad} Gharana`
        : "Previous Primary Version";

    const altTaal = (activeAltVersion.taal || "").trim();
    const altLay = Array.isArray(activeAltVersion.lay)
      ? activeAltVersion.lay.filter((x) => x && x.trim())
      : [];
    const altComposer = (activeAltVersion.composer || "").trim();
    const altTradition = (activeAltVersion.tradition || "").trim();
    const altBook =
      (activeAltVersion.source_book || "").trim() &&
      (activeAltVersion.source_book || "").trim() !== "N/A"
        ? (activeAltVersion.source_book || "").trim()
        : "";
    const altSourcePage = (activeAltVersion.source_page || "").trim();
    const altScanUrl = activeAltVersion.scan_image_url || null;
    const altSourceType: "human" | "ocr" =
      activeAltVersion.source_type === "ocr" ? "ocr" : "human";

    const nextPrimaryTaal = altTaal || formTaal;
    const nextPrimaryLay = altLay.length > 0 ? altLay.join(", ") : formLay;
    const nextPrimaryComposer = altComposer || formComposer;
    const nextPrimaryTradition = altTradition || formTradition;

    const demotedOldPrimary: BandishLyricVersion = {
      id: activeAltVersion.id,
      label: demotedLabel,
      devanagari: formDevanagari.trim() || null,
      english: formEnglish.trim() || null,
      taal:
        formTaal.trim() && formTaal.trim().toLowerCase() !== nextPrimaryTaal.trim().toLowerCase()
          ? formTaal.trim()
          : null,
      lay:
        formLay.trim() && formLay.trim().toLowerCase() !== nextPrimaryLay.trim().toLowerCase()
          ? normalizeLayArray(formLay)
          : null,
      composer:
        formComposer.trim() &&
        formComposer.trim().toLowerCase() !== nextPrimaryComposer.trim().toLowerCase()
          ? formComposer.trim()
          : null,
      tradition:
        oldPrimaryTrad &&
        oldPrimaryTrad.toLowerCase() !== nextPrimaryTradition.trim().toLowerCase()
          ? oldPrimaryTrad
          : null,
      source_book: oldPrimaryBook || null,
      source_page: oldPrimaryPage || null,
      source_type: formSourceType,
      scan_image_url: formScanImageUrl,
      notes: formNotes.trim() || null,
      contributor: bandish?.contributor || contributorName,
    };

    // Promote selected alternate version into Primary fields
    setFormDevanagari(promotedDev);
    setFormEnglish(promotedEng);
    setFormTaal(nextPrimaryTaal);
    setFormLay(nextPrimaryLay);
    setFormComposer(nextPrimaryComposer);
    setFormTradition(nextPrimaryTradition);
    setFormBook(altBook);
    setFormSourcePage(altSourcePage);
    setFormScanImageUrl(altScanUrl);
    setFormSourceType(altSourceType);
    setFormNotes((activeAltVersion.notes || "").trim());

    // Replace the promoted alt version with the demoted Primary (or drop if old Primary was blank)
    setFormVersions((prev) =>
      oldPrimaryHasLyrics
        ? prev.map((v) => (v.id === activeAltVersion.id ? demotedOldPrimary : v))
        : prev.filter((v) => v.id !== activeAltVersion.id)
    );
    setActiveVersionTab("primary");

    const promotedName = activeAltVersion.label?.trim() || "Alternate version";
    showToast({
      type: "success",
      message: `Swapped "${promotedName}" to Primary Version. Click Save Changes to apply.`,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const missingFields: string[] = [];
    if (!formTitle.trim()) missingFields.push("Title");
    if (!formRaag.trim()) missingFields.push("Raag");
    if (!formEnglish.trim()) missingFields.push("English Transliteration");
    if (missingFields.length > 0) {
      setActiveVersionTab("primary");
      showToast({
        message: `Please fill in required field(s) on Primary Version: ${missingFields.join(", ")}.`,
        type: "error",
      });
      return;
    }

    // Validate every alternate version independently
    const cleanedVersions: BandishLyricVersion[] = [];
    for (const v of formVersions) {
      const lbl = (v.label || "").trim();
      const rawDev = (v.devanagari || "").trim();
      const dev = rawDev ? cleanDevanagariLyrics(rawDev) : "";
      const eng = (v.english || "").trim();
      const isVersionPublished = userRole === "admin" ? v.is_published !== false : true;
      if (!lbl && !dev && !eng) {
        // Ignore completely empty untouched draft tab
        continue;
      }
      if (lbl.length < 2) {
        setActiveVersionTab(v.id);
        showToast({
          message:
            "Please enter a version label (e.g. 'Agra Gharana' or 'Kramik Pustak Malika').",
          type: "error",
        });
        return;
      }
      if (isVersionPublished && !dev && !eng) {
        setActiveVersionTab(v.id);
        showToast({
          message:
            userRole === "admin"
              ? `Version "${lbl}" needs lyrics to be Public — add lyrics or switch it to Admin Draft.`
              : `Version "${lbl}" needs Devanagari or English transliterated lyrics.`,
          type: "error",
        });
        return;
      }
      const rawBook = (v.source_book || "").trim();
      const rawTaal = (v.taal || "").trim();
      const rawComp = (v.composer || "").trim();
      const rawTrad = (v.tradition || "").trim();
      const rawLayArr = Array.isArray(v.lay)
        ? v.lay.filter((x) => x && x.trim())
        : [];
      cleanedVersions.push({
        id: v.id,
        label: lbl,
        devanagari: dev || null,
        english: eng || (dev ? transliterateDevanagari(dev) : null),
        taal: rawTaal ? normalizeTaal(rawTaal) : null,
        lay: rawLayArr.length > 0 ? normalizeLayArray(rawLayArr) : null,
        composer: rawComp || null,
        tradition: rawTrad ? normalizeTradition(rawTrad) : null,
        source_book: rawBook && rawBook !== "N/A" ? rawBook : null,
        source_page: (v.source_page || "").trim() || null,
        source_type: v.source_type === "ocr" ? "ocr" : "human",
        scan_image_url: v.scan_image_url || null,
        notes: (v.notes || "").trim() || null,
        contributor: v.contributor || contributorName,
        is_published: isVersionPublished,
      });
    }

    const finalVersions =
      hiddenAdminDraftVersionsRef.current.length > 0
        ? [...cleanedVersions, ...hiddenAdminDraftVersionsRef.current]
        : cleanedVersions;

    setIsSubmitting(true);

    const cleanedPrimaryDev = formDevanagari.trim()
      ? cleanDevanagariLyrics(formDevanagari)
      : "";

    const payload: Record<string, unknown> = {
      title: formTitle.trim(),
      raag: formRaag.trim(),
      raag_ang: formRaagAng.trim() || null,
      taal: formTaal.trim() ? normalizeTaal(formTaal) : "unknown",
      lay: normalizeLayArray(formLay),
      composer: formComposer.trim() || "unknown",
      tradition: normalizeTradition(formTradition),
      book: formBook.trim() && formBook.trim() !== "N/A" ? formBook.trim() : null,
      source_page: formSourcePage.trim() || null,
      scan_image_url: formScanImageUrl || null,
      notes: formNotes.trim() || null,
      is_published: formIsPublished,
      source_type: formSourceType,
      lyrics: {
        english: formEnglish.trim(),
        devanagari: cleanedPrimaryDev,
      },
      lyric_versions: finalVersions,
      contributor: contributorName,
    };

    try {
      if (userRole === "contributor") {
        if (isEdit && bandish) {
          const result = await submitBandishEdit(bandish.id, payload, bandish);
          if (!result.success) throw new Error(result.error);
          onSuccess(
            "edit",
            { ...bandish, ...(payload as Partial<BandishFormRecord>) },
            bandish.id
          );
        } else {
          const result = await submitBandishContribution(payload);
          if (!result.success) throw new Error(result.error);
          onSuccess("add", payload as unknown as BandishFormRecord);
        }
        return;
      }

      if (isEdit && bandish) {
        const result = await updateBandishSecurely(bandish.id, payload);
        if (!result.success) throw new Error(result.error);
        const updated =
          result.data && result.data[0]
            ? (result.data[0] as BandishFormRecord)
            : ({ ...bandish, ...(payload as Partial<BandishFormRecord>) } as BandishFormRecord);
        onSuccess("edit", updated, bandish.id);
      } else {
        const nextId = String(maxExistingId + 1).padStart(4, "0");
        payload.id = nextId;
        const result = await addBandishSecurely(payload);
        if (!result.success) throw new Error(result.error);
        const created =
          result.data && result.data[0]
            ? (result.data[0] as BandishFormRecord)
            : (payload as unknown as BandishFormRecord);
        onSuccess("add", created);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to submit composition";
      console.error("BandishFormModal submission error:", err);
      showToast({ message: msg, type: "error" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!bandish?.id || userRole !== "admin") return;
    setIsSubmitting(true);
    try {
      const result = await deleteBandishSecurely(bandish.id);
      if (!result.success) throw new Error(result.error);
      setShowConfirmDelete(false);
      onSuccess("delete", null, bandish.id);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to delete bandish";
      console.error("BandishFormModal delete error:", err);
      showToast({ message: msg, type: "error" });
    } finally {
      setIsSubmitting(false);
      setShowConfirmDelete(false);
    }
  };

  if (!isOpen || !isClient) return null;

  return createPortal(
    <div className={isDarkMode ? "dark" : ""}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "Edit Bandish" : "Add Bandish"}
        data-modal-closing={isClosing ? "true" : undefined}
        className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6 text-left"
        onClick={handleClose}
      >
        {/* Backdrop — no transform on blur container */}
        <div
          className={`fixed inset-0 bg-gray-900/25 dark:bg-black/65 backdrop-blur-sm ${
            isClosing ? "animate-backdrop-exit" : "animate-backdrop-enter"
          }`}
        />

        {/* Modal Window */}
        <div
          data-lenis-prevent="true"
          onClick={(e) => e.stopPropagation()}
          className={`relative z-10 w-full max-w-3xl max-h-[90dvh] bg-white dark:bg-m3-surface-container-dark rounded-[2rem] sm:rounded-[2.5rem] border border-m3-surface-high dark:border-m3-surface-high-dark overflow-y-auto m3-scrollbar overscroll-contain transition-transform duration-300 ease-out ${
            isClosing ? "animate-modal-exit scale-95" : "animate-modal-enter"
          }`}
        >
          <div className="p-5 sm:p-8 md:p-12 pb-[max(1.25rem,env(safe-area-inset-bottom))] relative">
            {/* Close Button (44×44 touch target) */}
            <div className="absolute top-6 right-6 md:top-8 md:right-8">
              <button
                type="button"
                onClick={handleClose}
                className="w-11 h-11 flex items-center justify-center bg-m3-surface-container dark:bg-m3-surface-high-dark hover:bg-m3-surface-high dark:hover:bg-m3-surface-container-dark text-gray-900 dark:text-white rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
                aria-label="Close modal"
              >
                <span className="material-symbols-rounded" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {/* Header */}
            <div className="mb-6 pr-14">
              <h2
                className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-white mb-2 text-balance"
                style={{
                  fontVariationSettings: '"wght" 900, "wdth" 141, "ROND" 50',
                }}
              >
                {isEdit
                  ? "Edit Bandish"
                  : userRole === "contributor"
                  ? "Contribute Bandish"
                  : "Add New Bandish"}
              </h2>
              <p className="text-m3-secondary dark:text-m3-secondary-dark font-medium text-sm sm:text-base">
                {isEdit ? (
                  <>
                    Edit primary details or switch tabs to edit each lyric
                    version of <span className="font-bold">{bandish?.title}</span>{" "}
                    independently.
                  </>
                ) : userRole === "contributor" ? (
                  "Submit a new composition for administrator verification."
                ) : (
                  "Contribute to the Wiki database."
                )}
              </p>
            </div>

            {/* Independent Version Tabs Bar */}
            <div className="mb-7 p-3.5 rounded-2xl bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400">
                  Editing Version ({formVersions.length + 1})
                </span>
                <button
                  type="button"
                  onClick={handleAddVersionTab}
                  className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-full text-xs font-bold bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark border border-m3-primary/25 hover:bg-m3-primary/15 transition-colors cursor-pointer"
                >
                  <span
                    className="material-symbols-rounded text-base"
                    aria-hidden="true"
                  >
                    add
                  </span>
                  <span>Add Version</span>
                </button>
              </div>

              <SegmentedControl<string>
                role="tablist"
                ariaLabel="Bandish versions to edit"
                wrap
                size="sm"
                surface="white"
                buttonClassName="min-h-[38px] px-4"
                value={activeVersionTab}
                onChange={setActiveVersionTab}
                options={[
                  { value: "primary", label: "Primary Version" },
                  ...formVersions.map((ver, idx) => ({
                    value: ver.id,
                    label: ver.label?.trim() || `Version ${idx + 2}`,
                    icon: ver.is_published === false ? "lock" : undefined,
                  })),
                ]}
              />
            </div>

            {/* Form */}
            <form
              noValidate
              onSubmit={handleSubmit}
              className="space-y-6 md:space-y-8"
            >
              {activeVersionTab === "primary" ? (
                <>
                  {/* Primary Title */}
                  <div>
                    <label className="block text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider mb-2">
                      Title
                    </label>
                    <input
                      type="text"
                      autoFocus={!isEdit}
                      required
                      placeholder="e.g. Hori Khelan Ko"
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      className="w-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-900 dark:text-white px-6 py-4 rounded-[1.5rem] focus:outline-none focus:ring-2 focus:ring-m3-primary dark:focus:ring-m3-primary-dark transition-all duration-200 placeholder-gray-500 dark:placeholder-gray-400"
                    />
                  </div>

                  {/* Comboboxes & Metadata Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormCombobox
                      label="Raag"
                      value={formRaag}
                      onChange={setFormRaag}
                      suggestions={allRaags}
                      placeholder="e.g. Des"
                      required
                      quickPills={[
                        "Yaman",
                        "Bhairav",
                        "Bageshri",
                        "Bhoopali",
                        "Darbari",
                        "Kafi",
                      ]}
                    />
                    <FormCombobox
                      label="Raag Ang (Optional)"
                      value={formRaagAng}
                      onChange={setFormRaagAng}
                      suggestions={[
                        "Bageshri Ang",
                        "Malkauns Ang",
                        "Bhairav Ang",
                        "Marwa Ang",
                        "Poorvi Ang",
                        "Des Ang",
                        "Kafi Ang",
                        "Bilawal Ang",
                        "Kalyan Ang",
                        "Kanada Ang",
                        "Sarang Ang",
                        "Malhar Ang",
                        "Todi Ang",
                      ]}
                      placeholder="e.g. Bageshri Ang, Bhairav Ang"
                      quickPills={[
                        "Bageshri Ang",
                        "Bhairav Ang",
                        "Marwa Ang",
                        "Des Ang",
                        "Kafi Ang",
                      ]}
                    />
                    <FormCombobox
                      label="Taal (Comma Separated)"
                      value={formTaal}
                      onChange={setFormTaal}
                      suggestions={taalSuggestions}
                      placeholder="e.g. Tintaal, Ektaal"
                      required
                      isMulti
                      quickPills={[
                        "Tintaal",
                        "Ektaal",
                        "Jhaptaal",
                        "Rupak",
                        "Tilwada",
                        "Ada Chautaal",
                        "Jhoomra",
                        "Keherwa",
                        "Dadra",
                      ]}
                    />
                    <FormCombobox
                      label="Lay (Comma Separated)"
                      value={formLay}
                      onChange={setFormLay}
                      suggestions={laySuggestions}
                      placeholder="e.g. Vilambit, Dheema, Madhyalay, Drut"
                      isMulti
                      quickPills={[...CANONICAL_LAY_PRESETS]}
                    />
                    <FormCombobox
                      label="Composer"
                      value={formComposer}
                      onChange={setFormComposer}
                      suggestions={composerSuggestions}
                      placeholder="e.g. Traditional, Sadarang"
                      required
                      labelColor="text-m3-tertiary dark:text-m3-tertiary-dark"
                      focusRingColor="focus:ring-m3-tertiary dark:focus:ring-m3-tertiary-dark"
                      quickPills={[
                        { label: "Traditional", value: "Traditional" },
                        {
                          label: "Sadarang",
                          value: "Ustad Niyamat Khan 'Sadarang'",
                        },
                        {
                          label: "Adarang",
                          value: "Ustad Firoz Khan 'Adarang'",
                        },
                        {
                          label: "Gunidas",
                          value: "Pandit Jagannathbua Purohit 'Gunidas'",
                        },
                        {
                          label: "Guni Jaan",
                          value: "Pandit C. R. Vyas 'Guni Jaan'",
                        },
                        {
                          label: "Manrang",
                          value: "Ustad Bhupat Khan 'Manrang'",
                        },
                        { label: "unknown", value: "unknown" },
                      ]}
                    />
                    <FormCombobox
                      label="Gharana / Tradition"
                      value={formTradition}
                      onChange={setFormTradition}
                      suggestions={traditionSuggestions}
                      placeholder="e.g. Agra, Gwalior"
                      labelColor="text-gray-700 dark:text-gray-300"
                      focusRingColor="focus:ring-gray-500 dark:focus:ring-gray-400"
                      quickPills={[
                        "Agra",
                        "Gwalior",
                        "Jaipur-Atrauli",
                        "Kirana",
                        "Patiala",
                        "Bhendibazaar",
                        "N/A",
                      ]}
                    />
                    <FormCombobox
                      label="Book / Source Anthology"
                      value={formBook}
                      onChange={setFormBook}
                      suggestions={bookSuggestions}
                      placeholder="e.g. Sangita Raga-Kalpadruma, Raag Sarita"
                      labelColor="text-amber-600 dark:text-amber-400"
                      focusRingColor="focus:ring-amber-500 dark:focus:ring-amber-400"
                      quickPills={[
                        "Sangita Raga-Kalpadruma",
                        "Raag Sarita",
                        "Kramik Pustak Malika",
                        "N/A",
                      ]}
                    />
                  </div>

                  {/* Primary Devanagari */}
                  <div>
                    <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider mb-2">
                      Devanagari Script (Optional)
                    </label>
                    <textarea
                      placeholder="होली खेलन को चले कन्हैयाँ..."
                      value={formDevanagari}
                      onChange={(e) => setFormDevanagari(e.target.value)}
                      onBlur={() => {
                        if (/\n\s*\n/.test(formDevanagari)) {
                          const formatted = cleanDevanagariLyrics(formDevanagari);
                          if (formatted !== formDevanagari) {
                            setFormDevanagari(formatted);
                          }
                        }
                      }}
                      className="w-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-900 dark:text-white px-6 py-5 rounded-[1.5rem] focus:outline-none focus:ring-2 focus:ring-gray-500 transition-all duration-200 placeholder-gray-500 dark:placeholder-gray-400 min-h-[120px] resize-y m3-scrollbar leading-relaxed"
                      data-lenis-prevent="true"
                      onWheel={(e: React.WheelEvent) => e.stopPropagation()}
                      onTouchMove={(e: React.TouchEvent) => e.stopPropagation()}
                    />
                  </div>

                  {/* Primary Transliteration */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider">
                        English Transliteration (Required)
                      </label>
                      {formDevanagari.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            const cleaned = cleanDevanagariLyrics(formDevanagari);
                            setFormDevanagari(cleaned);
                            setFormEnglish(transliterateDevanagari(cleaned));
                          }}
                          className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:underline cursor-pointer"
                        >
                          Sync from Devanagari
                        </button>
                      )}
                    </div>
                    <textarea
                      required
                      placeholder="Enter the phonetic lyrics here..."
                      value={formEnglish}
                      onChange={(e) => setFormEnglish(e.target.value)}
                      className="w-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-900 dark:text-white px-6 py-5 rounded-[1.5rem] focus:outline-none focus:ring-2 focus:ring-m3-primary transition-all duration-200 placeholder-gray-500 dark:placeholder-gray-400 min-h-[140px] resize-y m3-scrollbar leading-relaxed"
                      data-lenis-prevent="true"
                      onWheel={(e: React.WheelEvent) => e.stopPropagation()}
                      onTouchMove={(e: React.TouchEvent) => e.stopPropagation()}
                    />
                  </div>

                  {/* Primary Notes on this Bandish */}
                  <div>
                    <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider mb-2">
                      Notes on this Bandish (Optional)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Historical context, poetic meaning, or performance notes (shown on the daily featured bandish)"
                      value={formNotes}
                      onChange={(e) => setFormNotes(e.target.value)}
                      className="w-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-900 dark:text-white px-5 py-3.5 rounded-[1.5rem] focus:outline-none focus:ring-2 focus:ring-m3-primary transition-all duration-200 placeholder-gray-500 dark:placeholder-gray-400 text-sm min-h-[56px] resize-y m3-scrollbar leading-relaxed"
                      data-lenis-prevent="true"
                      onWheel={(e: React.WheelEvent) => e.stopPropagation()}
                      onTouchMove={(e: React.TouchEvent) => e.stopPropagation()}
                    />
                  </div>

                  <hr className="border-gray-200 dark:border-m3-surface-high-dark my-2" />

                  {/* Admin Visibility Toggle */}
                  {userRole === "admin" && (
                    <div className="w-full p-4 rounded-2xl bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className="material-symbols-rounded text-xl text-m3-primary dark:text-m3-primary-dark shrink-0">
                          {formIsPublished ? "visibility" : "visibility_off"}
                        </span>
                        <div>
                          <span className="text-sm font-bold text-gray-900 dark:text-white block">
                            Visibility Status
                          </span>
                          <span className="text-xs text-gray-600 dark:text-gray-400">
                            {formIsPublished
                              ? "Live on Wiki (Visible to all users)"
                              : "Admin Only Draft (Hidden from general public)"}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFormIsPublished(!formIsPublished)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-transform duration-200 active:scale-95 flex items-center gap-1.5 border cursor-pointer ${
                          formIsPublished
                            ? "bg-green-500/10 dark:bg-green-400/10 text-green-700 dark:text-green-300 border-green-500/30"
                            : "bg-amber-500/10 dark:bg-amber-400/10 text-amber-800 dark:text-amber-300 border-amber-500/30"
                        }`}
                      >
                        <span className="material-symbols-rounded text-sm">
                          {formIsPublished ? "public" : "lock"}
                        </span>
                        {formIsPublished ? "Published" : "Admin Only"}
                      </button>
                    </div>
                  )}

                  {/* Admin Transcription Provenance Toggle (Primary) */}
                  {userRole === "admin" && (
                    <div className="w-full p-4 rounded-2xl bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className="material-symbols-rounded text-xl text-m3-primary dark:text-m3-primary-dark shrink-0">
                          {formSourceType === "ocr"
                            ? "document_scanner"
                            : "verified_user"}
                        </span>
                        <div>
                          <span className="text-sm font-bold text-gray-900 dark:text-white block">
                            Transcription Provenance (Primary)
                          </span>
                          <span className="text-xs text-gray-600 dark:text-gray-400">
                            {formSourceType === "ocr"
                              ? "Marked as Scanned using OCR · May not be accurate"
                              : "Marked as Human Transcribed (Original scan PNG is still preserved if attached)"}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFormSourceType(
                            formSourceType === "ocr" ? "human" : "ocr"
                          )
                        }
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-transform duration-200 active:scale-95 flex items-center gap-1.5 border shrink-0 cursor-pointer ${
                          formSourceType === "ocr"
                            ? "bg-amber-500/10 dark:bg-amber-400/10 text-amber-800 dark:text-amber-300 border-amber-500/30"
                            : "bg-emerald-500/10 dark:bg-emerald-400/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                        }`}
                      >
                        <span className="material-symbols-rounded text-sm">
                          {formSourceType === "ocr"
                            ? "document_scanner"
                            : "verified_user"}
                        </span>
                        {formSourceType === "ocr" ? "Scanned (OCR)" : "Human"}
                      </button>
                    </div>
                  )}
                </>
              ) : activeAltVersion ? (
                /* ─── Independent Alternate Lyric Version Editor ─── */
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-m3-primary/5 dark:bg-m3-primary-dark/10 border border-m3-primary/20 dark:border-m3-primary-dark/25">
                    <div>
                      <p className="text-sm font-bold text-gray-900 dark:text-white">
                        Editing Alternate Version Independently
                      </p>
                      <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                        Primary bandish metadata stays untouched; customize this
                        version&apos;s label, lyrics, source book, or gharana
                        overrides below.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleMakeActiveVersionPrimary}
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full text-xs font-bold bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 hover:opacity-90 active:scale-95 transition-all duration-150 cursor-pointer"
                      >
                        <span
                          className="material-symbols-rounded text-base"
                          aria-hidden="true"
                        >
                          swap_vert
                        </span>
                        <span>Make Primary</span>
                      </button>
                      {userRole === "admin" && (
                        <button
                          type="button"
                          onClick={handleRemoveActiveVersion}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full text-xs font-bold bg-m3-error/10 dark:bg-m3-error-dark/15 text-m3-error dark:text-m3-error-dark border border-m3-error/30 hover:opacity-85 active:scale-95 transition-all duration-150 cursor-pointer"
                        >
                          <span
                            className="material-symbols-rounded text-base"
                            aria-hidden="true"
                          >
                            delete
                          </span>
                          <span>Remove Version</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Version Label */}
                  <div>
                    <label className="block text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider mb-2">
                      Version Label (Required)
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Kramik Pustak Malika (Vol. 2, p. 300), Agra Gharana"
                      value={activeAltVersion.label || ""}
                      onChange={(e) =>
                        updateActiveVersionField({ label: e.target.value })
                      }
                      className="w-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-900 dark:text-white px-6 py-4 rounded-[1.5rem] focus:outline-none focus:ring-2 focus:ring-m3-primary dark:focus:ring-m3-primary-dark transition-all duration-200 placeholder-gray-500 dark:placeholder-gray-400"
                    />
                  </div>

                  {/* Version Source & Musical Overrides */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormCombobox
                      label="Source Book (Optional)"
                      value={activeAltVersion.source_book || ""}
                      onChange={(val) =>
                        updateActiveVersionField({ source_book: val })
                      }
                      suggestions={bookSuggestions}
                      placeholder="e.g. Kramik Pustak Malika"
                      labelColor="text-amber-600 dark:text-amber-400"
                      focusRingColor="focus:ring-amber-500 dark:focus:ring-amber-400"
                      quickPills={[
                        "Kramik Pustak Malika",
                        "Sangita Raga-Kalpadruma",
                        "Raag Sarita",
                      ]}
                    />

                    <div>
                      <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider mb-2">
                        Source Page (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Vol. 2, p. 300"
                        value={activeAltVersion.source_page || ""}
                        onChange={(e) =>
                          updateActiveVersionField({
                            source_page: e.target.value,
                          })
                        }
                        className="w-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-900 dark:text-white px-5 py-3.5 rounded-[1.5rem] focus:outline-none focus:ring-2 focus:ring-m3-primary transition-all duration-200 placeholder-gray-500 dark:placeholder-gray-400 text-sm"
                      />
                    </div>

                    <FormCombobox
                      label="Taal Override (Optional, Comma Separated)"
                      value={activeAltVersion.taal || ""}
                      onChange={(val) =>
                        updateActiveVersionField({ taal: val })
                      }
                      suggestions={taalSuggestions}
                      placeholder={`Defaults to ${formTaal || "Primary Taal"} (e.g. Tintaal, Ektaal)`}
                      isMulti
                      quickPills={["Tintaal", "Ektaal", "Jhaptaal", "Rupak"]}
                    />

                    <FormCombobox
                      label="Gharana / Tradition (Optional)"
                      value={activeAltVersion.tradition || ""}
                      onChange={(val) =>
                        updateActiveVersionField({ tradition: val })
                      }
                      suggestions={traditionSuggestions}
                      placeholder="e.g. Agra, Gwalior, Kirana"
                      labelColor="text-gray-700 dark:text-gray-300"
                      focusRingColor="focus:ring-gray-500 dark:focus:ring-gray-400"
                      quickPills={["Agra", "Gwalior", "Jaipur-Atrauli", "Kirana"]}
                    />
                  </div>

                  {/* Version Devanagari */}
                  <div>
                    <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider mb-2">
                      Devanagari Script
                    </label>
                    <textarea
                      placeholder="स्थायी और अन्तरा (दो पंक्तियों के बीच खाली पंक्ति रखें)"
                      value={activeAltVersion.devanagari || ""}
                      onChange={(e) =>
                        updateActiveVersionField({ devanagari: e.target.value })
                      }
                      onBlur={() => {
                        const raw = activeAltVersion.devanagari || "";
                        if (/\n\s*\n/.test(raw)) {
                          const formatted = cleanDevanagariLyrics(raw);
                          if (formatted !== raw) {
                            updateActiveVersionField({ devanagari: formatted });
                          }
                        }
                      }}
                      className="w-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-900 dark:text-white px-6 py-5 rounded-[1.5rem] focus:outline-none focus:ring-2 focus:ring-gray-500 transition-all duration-200 placeholder-gray-500 dark:placeholder-gray-400 min-h-[140px] resize-y m3-scrollbar leading-relaxed"
                      data-lenis-prevent="true"
                      onWheel={(e: React.WheelEvent) => e.stopPropagation()}
                      onTouchMove={(e: React.TouchEvent) => e.stopPropagation()}
                    />
                  </div>

                  {/* Version English Transliteration */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-wider">
                        English Transliteration
                      </label>
                      {(activeAltVersion.devanagari || "").trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            const cleaned = cleanDevanagariLyrics(
                              activeAltVersion.devanagari || ""
                            );
                            updateActiveVersionField({
                              devanagari: cleaned,
                              english: transliterateDevanagari(cleaned),
                            });
                          }}
                          className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:underline cursor-pointer"
                        >
                          Sync from Devanagari
                        </button>
                      )}
                    </div>
                    <textarea
                      placeholder="Enter phonetic transliteration or click Sync from Devanagari..."
                      value={activeAltVersion.english || ""}
                      onChange={(e) =>
                        updateActiveVersionField({ english: e.target.value })
                      }
                      className="w-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-900 dark:text-white px-6 py-5 rounded-[1.5rem] focus:outline-none focus:ring-2 focus:ring-m3-primary transition-all duration-200 placeholder-gray-500 dark:placeholder-gray-400 min-h-[140px] resize-y m3-scrollbar leading-relaxed"
                      data-lenis-prevent="true"
                      onWheel={(e: React.WheelEvent) => e.stopPropagation()}
                      onTouchMove={(e: React.TouchEvent) => e.stopPropagation()}
                    />
                  </div>

                  {/* Version Notes */}
                  <div>
                    <label className="block text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wider mb-2">
                      Notes on Differences (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Alternate antara sung in Gwalior recitals"
                      value={activeAltVersion.notes || ""}
                      onChange={(e) =>
                        updateActiveVersionField({ notes: e.target.value })
                      }
                      className="w-full bg-m3-surface-container dark:bg-m3-surface-high-dark text-gray-900 dark:text-white px-5 py-3.5 rounded-[1.5rem] focus:outline-none focus:ring-2 focus:ring-m3-primary transition-all duration-200 placeholder-gray-500 dark:placeholder-gray-400 text-sm"
                    />
                  </div>

                  {/* Attached Scan Notice (visible only when public domain or viewer is admin) */}
                  {activeAltVersion.scan_image_url &&
                    canViewBookScan(
                      activeAltVersion.source_book || activeAltVersion.label || formBook,
                      userRole === "admin"
                    ) && (
                    <div className="p-4 rounded-2xl bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="material-symbols-rounded text-xl text-amber-600 dark:text-amber-400 shrink-0"
                          aria-hidden="true"
                        >
                          document_scanner
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-gray-900 dark:text-white">
                            Original Book Scan Attached
                          </p>
                          <p className="text-xs text-gray-600 dark:text-gray-400 truncate">
                            Preserved on this version and visible whenever this
                            version is selected.
                          </p>
                        </div>
                      </div>
                      <a
                        href={activeAltVersion.scan_image_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-bold border border-m3-surface-high dark:border-m3-surface-high-dark text-m3-primary dark:text-m3-primary-dark hover:border-m3-primary transition-colors"
                      >
                        <span>View Scan</span>
                        <span
                          className="material-symbols-rounded text-sm"
                          aria-hidden="true"
                        >
                          open_in_new
                        </span>
                      </a>
                    </div>
                  )}

                  {/* Per-Version Visibility Toggle (Admin Only — Draft versions allow saving without lyrics & stay hidden from public) */}
                  {userRole === "admin" && (
                    <div className="w-full p-4 rounded-[1.5rem] bg-m3-surface-container/75 dark:bg-m3-surface-dark flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                            activeAltVersion.is_published === false
                              ? "bg-m3-tertiary/15 dark:bg-m3-tertiary-dark/20 text-m3-tertiary dark:text-m3-tertiary-dark"
                              : "bg-emerald-500/12 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-300"
                          }`}
                        >
                          <span className="material-symbols-rounded text-lg">
                            {activeAltVersion.is_published === false ? "lock" : "public"}
                          </span>
                        </span>
                        <div className="min-w-0">
                          <span className="text-sm font-bold text-gray-900 dark:text-white block">
                            Version Visibility
                          </span>
                          <span className="text-xs text-gray-600 dark:text-gray-400">
                            {activeAltVersion.is_published === false
                              ? "Admin Draft · Hidden from public visitors (lyrics optional while drafting)"
                              : "Public · Shown to all visitors on this bandish page"}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveVersionField({
                            is_published: activeAltVersion.is_published === false,
                          })
                        }
                        className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold transition-colors duration-150 active:scale-95 flex items-center gap-1.5 shrink-0 cursor-pointer ${
                          activeAltVersion.is_published === false
                            ? "bg-m3-tertiary/15 hover:bg-m3-tertiary/25 dark:bg-m3-tertiary-dark/20 dark:hover:bg-m3-tertiary-dark/30 text-m3-tertiary dark:text-m3-tertiary-dark"
                            : "bg-emerald-500/12 hover:bg-emerald-500/20 dark:bg-emerald-400/15 dark:hover:bg-emerald-400/25 text-emerald-700 dark:text-emerald-300"
                        }`}
                      >
                        <span className="material-symbols-rounded text-sm" aria-hidden="true">
                          {activeAltVersion.is_published === false ? "lock" : "public"}
                        </span>
                        <span>
                          {activeAltVersion.is_published === false ? "Admin Draft" : "Public"}
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Per-Version Provenance Toggle (Admin) */}
                  {userRole === "admin" && (
                    <div className="w-full p-4 rounded-2xl bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className="material-symbols-rounded text-xl text-m3-primary dark:text-m3-primary-dark shrink-0">
                          {activeAltVersion.source_type === "ocr"
                            ? "document_scanner"
                            : "verified_user"}
                        </span>
                        <div>
                          <span className="text-sm font-bold text-gray-900 dark:text-white block">
                            Version Provenance
                          </span>
                          <span className="text-xs text-gray-600 dark:text-gray-400">
                            {activeAltVersion.source_type === "ocr"
                              ? "Scanned using OCR · Original scan preserved"
                              : "Human verified transcription"}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveVersionField({
                            source_type:
                              activeAltVersion.source_type === "ocr"
                                ? "human"
                                : "ocr",
                          })
                        }
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-transform duration-200 active:scale-95 flex items-center gap-1.5 border shrink-0 cursor-pointer ${
                          activeAltVersion.source_type === "ocr"
                            ? "bg-amber-500/10 dark:bg-amber-400/10 text-amber-800 dark:text-amber-300 border-amber-500/30"
                            : "bg-emerald-500/10 dark:bg-emerald-400/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                        }`}
                      >
                        <span className="material-symbols-rounded text-sm">
                          {activeAltVersion.source_type === "ocr"
                            ? "document_scanner"
                            : "verified_user"}
                        </span>
                        {activeAltVersion.source_type === "ocr"
                          ? "Scanned (OCR)"
                          : "Human"}
                      </button>
                    </div>
                  )}
                </div>
              ) : null}

              {/* Role Status Notice & Actions */}
              <div className="flex flex-col md:flex-row gap-6 items-end pt-2">
                {userRole === "admin" ? (
                  <div className="w-full p-4 rounded-2xl bg-m3-primary/10 dark:bg-m3-primary-dark/15 border border-m3-primary/20 flex items-center gap-3 text-xs sm:text-sm text-m3-primary dark:text-m3-primary-dark font-medium">
                    <span className="material-symbols-rounded text-xl shrink-0">
                      admin_panel_settings
                    </span>
                    <span>
                      <strong>Administrator Mode:</strong> Saves primary details
                      and all lyric versions directly to the live database.
                    </span>
                  </div>
                ) : (
                  <div className="w-full p-4 rounded-2xl bg-m3-tertiary/10 dark:bg-m3-tertiary-dark/15 border border-m3-tertiary/20 flex items-center gap-3 text-xs sm:text-sm text-m3-tertiary dark:text-m3-tertiary-dark font-medium">
                    <span className="material-symbols-rounded text-xl shrink-0">
                      verified
                    </span>
                    <span>
                      <strong>Community Contribution:</strong> Your edits will
                      be reviewed by an administrator before appearing live.
                    </span>
                  </div>
                )}

                <div className="flex gap-3 w-full md:w-auto shrink-0">
                  {isEdit && userRole === "admin" && (
                    <button
                      type="button"
                      onClick={() => setShowConfirmDelete(true)}
                      disabled={isSubmitting}
                      className="px-6 py-4 rounded-[1.5rem] font-bold text-m3-error dark:text-m3-error-dark bg-m3-error/10 hover:bg-m3-error/20 dark:bg-m3-error-dark/10 dark:hover:bg-m3-error-dark/20 transition-transform active:scale-95 duration-200 disabled:opacity-50 cursor-pointer"
                    >
                      Delete
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 px-8 py-4 rounded-[1.5rem] font-bold transition-transform duration-200 active:scale-95 disabled:opacity-50 cursor-pointer"
                  >
                    <span className="material-symbols-rounded text-[1.4rem]">
                      {userRole === "contributor"
                        ? "send"
                        : isEdit
                        ? "save"
                        : "publish"}
                    </span>
                    <span className="whitespace-nowrap">
                      {isSubmitting
                        ? isEdit
                          ? "Saving..."
                          : "Publishing..."
                        : userRole === "contributor"
                        ? "Submit for Approval"
                        : isEdit
                        ? "Save Changes"
                        : "Publish"}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>

        {/* Delete Bandish Confirmation Dialog Overlay (sibling of transformed card so fixed positioning & blur work at any scroll depth) */}
        {showConfirmDelete && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              if (!isSubmitting) setShowConfirmDelete(false);
            }}
            className="fixed inset-0 z-70 flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm animate-backdrop-enter"
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="confirm-delete-bandish-title"
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-m3-surface-container-dark p-6 md:p-8 rounded-[2rem] max-w-md w-full border border-m3-surface-high dark:border-m3-surface-high-dark animate-modal-enter"
            >
              <div className="w-12 h-12 rounded-2xl bg-m3-error/10 text-m3-error dark:text-m3-error-dark flex items-center justify-center mb-4">
                <span className="material-symbols-rounded text-2xl">
                  delete_forever
                </span>
              </div>
              <h3
                id="confirm-delete-bandish-title"
                className="text-xl font-bold text-gray-900 dark:text-white mb-2"
              >
                Delete &ldquo;{bandish?.title}&rdquo;?
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-6 leading-relaxed">
                Are you sure you want to permanently remove this bandish and
                all of its lyric versions from the live database?
              </p>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowConfirmDelete(false)}
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-full font-bold text-sm text-gray-700 dark:text-gray-300 bg-m3-surface-container dark:bg-m3-surface-high-dark hover:opacity-85 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-full font-bold text-sm text-white bg-m3-error hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? "Deleting..." : "Delete Permanently"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
