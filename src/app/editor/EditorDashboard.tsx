"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { createClient } from "@/utils/supabase/client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { ReactLenis } from 'lenis/react';
import { LENIS_OPTIONS } from '@/components/SmoothScrolling';
import AddRaagModal from "./AddRaagModal";
import { parseTaalList } from "@/utils/traditionFormatters";
import RenditionsToIndexList from "./RenditionsToIndexList";
import AdminApprovalList from "./AdminApprovalList";
import RoleApplicationsList from "./RoleApplicationsList";
import ContributorSubmissionsList from "./ContributorSubmissionsList";
import { UserRole, type RoleApplicationRecord } from "@/app/actions";
import { useToast } from "@/components/ToastProvider";
import { SegmentedControl } from "@/components/SegmentedControl";
import { WikiIcon } from "@/components/WikiIcon";
import { usePreferences } from "@/components/PreferencesProvider";

interface ContributedBandish {
  id: string;
  title: string;
  raag: string;
  taal: string;
  composer?: string;
  lay?: string[];
  tradition?: string;
  is_published?: boolean;
}

interface ContributedRaag {
  id: string;
  name: string;
  slug: string;
  thaat?: string;
  samay?: string;
  vadi?: string;
  samvadi?: string;
}

interface EditorDashboardProps {
  initialName: string;
  userRole?: UserRole;
  bandishCount: number;
  raagCount: number;
  userBandishes?: ContributedBandish[];
  userRaags?: ContributedRaag[];
  allBandishes?: ContributedBandish[];
  allRaags?: ContributedRaag[];
  pendingContributions?: any[];
  pendingRoleApplications?: RoleApplicationRecord[];
  myContributions?: any[];
  stagingPendingCount?: number;
  stagingNeedsReviewCount?: number;
}

export default function EditorDashboard({
  initialName,
  userRole = "admin",
  bandishCount,
  raagCount,
  userBandishes = [],
  userRaags = [],
  allBandishes = [],
  allRaags = [],
  pendingContributions = [],
  pendingRoleApplications = [],
  myContributions = [],
  stagingPendingCount = 0,
  stagingNeedsReviewCount = 0
}: EditorDashboardProps) {
  const [name, setName] = useState(initialName);
  const [isEditingName, setIsEditingName] = useState(false);
  const [isSavingName, setIsSavingName] = useState(false);
  const { showToast } = useToast();

  // Dataset Scope State: User's contributions vs Full database
  const [datasetScope, setDatasetScope] = useState<"user" | "all">("user");

  // DOM element refs for accessibility and keyboard focus
  const searchInputRef = useRef<HTMLInputElement>(null);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  // Contributions Workspace State & Pagination
  const [activeTab, setActiveTab] = useState<"bandishes" | "raags">("bandishes");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 20;

  // Show unpublished drafts state (admins only, synced with global Preferences)
  const { showUnpublished, setShowUnpublished } = usePreferences();

  // Reset pagination to page 1 on search, tab change, or unpublished toggle
  const currentFilterKey = `${searchQuery}|${activeTab}|${showUnpublished}`;
  const [prevFilterKey, setPrevFilterKey] = useState(currentFilterKey);
  if (prevFilterKey !== currentFilterKey) {
    setPrevFilterKey(currentFilterKey);
    setCurrentPage(1);
  }

  // Graph View Category State
  const [bandishCategory, setBandishCategory] = useState<"raag" | "taal" | "tradition">("raag");
  const [raagCategory, setRaagCategory] = useState<"thaat" | "samay" | "vadi">("thaat");
  const [activeColumnIndex, setActiveColumnIndex] = useState<number>(0);
  const [hoveredColumnIndex, setHoveredColumnIndex] = useState<number | null>(null);

  // User-authored records lookup maps (used to compute personal split fills in Database view)
  const userStatsMaps = useMemo(() => {
    const userRaagMap: Record<string, number> = {};
    const userTaalMap: Record<string, number> = {};
    const userTraditionMap: Record<string, number> = {};
    const effectiveUserBandishes = userRole === "admin" && !showUnpublished
      ? userBandishes.filter((b) => b.is_published !== false)
      : userBandishes;
    effectiveUserBandishes.forEach((b) => {
      const r = b.raag?.trim() || "Unknown";
      userRaagMap[r] = (userRaagMap[r] || 0) + 1;
      const taals = parseTaalList(b.taal);
      if (taals.length === 0) {
        userTaalMap["Unspecified"] = (userTaalMap["Unspecified"] || 0) + 1;
      } else {
        taals.forEach((t) => {
          userTaalMap[t] = (userTaalMap[t] || 0) + 1;
        });
      }
      const tr = b.tradition?.trim() || "N/A";
      userTraditionMap[tr] = (userTraditionMap[tr] || 0) + 1;
    });

    const userThaatMap: Record<string, number> = {};
    const userSamayMap: Record<string, number> = {};
    const userVadiMap: Record<string, number> = {};
    userRaags.forEach((r) => {
      const th = r.thaat?.trim() || "Unassigned";
      userThaatMap[th] = (userThaatMap[th] || 0) + 1;
      const s = r.samay?.trim() || "Unspecified";
      userSamayMap[s] = (userSamayMap[s] || 0) + 1;
      const v = r.vadi?.trim() || "Unspecified";
      userVadiMap[v] = (userVadiMap[v] || 0) + 1;
    });

    return {
      userRaagMap,
      userTaalMap,
      userTraditionMap,
      userThaatMap,
      userSamayMap,
      userVadiMap
    };
  }, [userBandishes, userRaags, userRole, showUnpublished]);

  const supabase = createClient();
  const router = useRouter();

  const handleSaveName = async () => {
    if (!name.trim()) return;
    setIsSavingName(true);

    // Update user metadata in Supabase Auth
    const { error } = await supabase.auth.updateUser({
      data: { contributor_name: name.trim() }
    });

    setIsSavingName(false);

    if (error) {
      showToast({ type: "error", message: `Failed to update name: ${error.message}` });
    } else {
      setIsEditingName(false);
      showToast({ type: "success", message: "Contributor name updated successfully." });
      router.refresh();
    }
  };

  // Filtered lists based on search query and admin unpublished filter
  const filteredBandishes = useMemo(() => {
    let list = userBandishes;
    if (userRole === "admin" && !showUnpublished) {
      list = list.filter((b) => b.is_published !== false);
    }
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.raag.toLowerCase().includes(q) ||
        (b.composer && b.composer.toLowerCase().includes(q)) ||
        (b.tradition && b.tradition.toLowerCase().includes(q))
    );
  }, [userBandishes, searchQuery, userRole, showUnpublished]);

  const filteredRaags = useMemo(() => {
    if (!searchQuery.trim()) return userRaags;
    const q = searchQuery.toLowerCase();
    return userRaags.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.thaat && r.thaat.toLowerCase().includes(q)) ||
        (r.samay && r.samay.toLowerCase().includes(q))
    );
  }, [userRaags, searchQuery]);

  // Pagination computations for contributions workspace (20 items per page)
  const totalBandishPages = Math.max(1, Math.ceil(filteredBandishes.length / pageSize));
  const paginatedBandishes = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredBandishes.slice(start, start + pageSize);
  }, [filteredBandishes, currentPage, pageSize]);

  const totalRaagPages = Math.max(1, Math.ceil(filteredRaags.length / pageSize));
  const paginatedRaags = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRaags.slice(start, start + pageSize);
  }, [filteredRaags, currentPage, pageSize]);

  const currentTotalPages = activeTab === "bandishes" ? totalBandishPages : totalRaagPages;
  const currentTotalItems = activeTab === "bandishes" ? filteredBandishes.length : filteredRaags.length;

  // Active theme colors matching the active metric category
  const activeCategoryTheme = useMemo(() => {
    const isBlue =
      (activeTab === "bandishes" && bandishCategory === "taal") ||
      (activeTab === "raags" && raagCategory === "samay");
    const isAmber =
      (activeTab === "bandishes" && bandishCategory === "tradition") ||
      (activeTab === "raags" && raagCategory === "vadi");

    if (isBlue) {
      return {
        solidBg: "bg-[#3B82F6] dark:bg-[#60A5FA]",
        translucentBg: "bg-[#3B82F6]/30 dark:bg-[#60A5FA]/30 border-[#3B82F6]/50",
        text: "text-[#3B82F6] dark:text-[#60A5FA]"
      };
    }
    if (isAmber) {
      return {
        solidBg: "bg-[#F59E0B] dark:bg-[#FBBF24]",
        translucentBg: "bg-[#F59E0B]/30 dark:bg-[#FBBF24]/30 border-[#F59E0B]/50",
        text: "text-[#F59E0B] dark:text-[#FBBF24]"
      };
    }
    return {
      solidBg: "bg-[#00A88F] dark:bg-[#00C4A7]",
      translucentBg: "bg-[#00A88F]/30 dark:bg-[#00C4A7]/30 border-[#00A88F]/50",
      text: "text-[#00A88F] dark:text-[#00C4A7]"
    };
  }, [activeTab, bandishCategory, raagCategory]);

  // Published vs Unpublished metrics
  const bandishMetrics = useMemo(() => {
    const userPublished = userBandishes.filter((b) => b.is_published !== false).length;
    const userDrafts = userBandishes.filter((b) => b.is_published === false).length;

    const allPublished = allBandishes.filter((b) => b.is_published !== false).length;
    const allDrafts = allBandishes.filter((b) => b.is_published === false).length;

    const currentPublished = datasetScope === "all" ? allPublished : userPublished;
    const currentDrafts = datasetScope === "all" ? allDrafts : userDrafts;
    const currentTotal = datasetScope === "all" ? allBandishes.length : userBandishes.length;

    return {
      userPublished,
      userDrafts,
      allPublished,
      allDrafts,
      currentPublished,
      currentDrafts,
      currentTotal
    };
  }, [userBandishes, allBandishes, datasetScope]);

  // Active bandishes and raags based on dataset scope toggle & unpublished filter
  const activeBandishes = useMemo(() => {
    let list = datasetScope === "all" && allBandishes.length > 0 ? allBandishes : userBandishes;
    if (userRole === "admin" && !showUnpublished) {
      list = list.filter((b) => b.is_published !== false);
    }
    return list;
  }, [datasetScope, allBandishes, userBandishes, userRole, showUnpublished]);

  const activeRaags = useMemo(() => {
    if (datasetScope === "all" && allRaags.length > 0) {
      return allRaags;
    }
    return userRaags;
  }, [datasetScope, allRaags, userRaags]);

  // Analytics Computation for Bandishes
  const bandishAnalytics = useMemo(() => {
    const totalBandishes = activeBandishes.length;

    const raagMap: Record<string, number> = {};
    const taalMap: Record<string, number> = {};
    const traditionMap: Record<string, number> = {};
    let traditionBandishCount = 0;

    activeBandishes.forEach((b) => {
      const raagName = b.raag?.trim() || "Unknown";
      raagMap[raagName] = (raagMap[raagName] || 0) + 1;

      const taals = parseTaalList(b.taal);
      if (taals.length === 0) {
        taalMap["Unspecified"] = (taalMap["Unspecified"] || 0) + 1;
      } else {
        taals.forEach((taalName) => {
          taalMap[taalName] = (taalMap[taalName] || 0) + 1;
        });
      }

      const traditionName = b.tradition?.trim() || "N/A";
      traditionMap[traditionName] = (traditionMap[traditionName] || 0) + 1;
      if (traditionName !== "N/A") {
        traditionBandishCount += 1;
      }
    });

    const sortEntries = (map: Record<string, number>, userMap: Record<string, number>) =>
      Object.entries(map)
        .map(([label, count]) => {
          const userCount = datasetScope === "all" ? (userMap[label] || 0) : count;
          const userPortionPercent = count > 0 ? Math.min(100, Math.round((userCount / count) * 100)) : 100;
          return {
            label,
            count,
            percentage: totalBandishes > 0 ? Math.round((count / totalBandishes) * 100) : 0,
            userCount,
            userPortionPercent
          };
        })
        .sort((a, b) => b.count - a.count);

    const raagStats = sortEntries(raagMap, userStatsMaps.userRaagMap);
    const taalStats = sortEntries(taalMap, userStatsMaps.userTaalMap);
    const traditionStats = sortEntries(traditionMap, userStatsMaps.userTraditionMap);

    const distinctRaags = Object.keys(raagMap).length;
    const distinctTaals = Object.keys(taalMap).length;
    const distinctTraditions = Object.keys(traditionMap).filter((t) => t !== "N/A").length;

    return {
      totalBandishes,
      distinctRaags,
      distinctTaals,
      distinctTraditions,
      // True whole-dataset averages across all entries, not just top-7 slice:
      avgPerRaag: distinctRaags > 0 ? Math.round((totalBandishes / distinctRaags) * 10) / 10 : 0,
      avgPerTaal: distinctTaals > 0 ? Math.round((totalBandishes / distinctTaals) * 10) / 10 : 0,
      avgPerTradition: distinctTraditions > 0 ? Math.round((traditionBandishCount / distinctTraditions) * 10) / 10 : 0,
      raagStats: raagStats.slice(0, 7),
      taalStats: taalStats.slice(0, 7),
      traditionStats: traditionStats.slice(0, 7)
    };
  }, [activeBandishes, datasetScope, userStatsMaps]);

  // Analytics Computation for Raags
  const raagAnalytics = useMemo(() => {
    const totalRaags = activeRaags.length;

    const thaatMap: Record<string, number> = {};
    const samayMap: Record<string, number> = {};
    const vadiMap: Record<string, number> = {};

    activeRaags.forEach((r) => {
      const thaatName = r.thaat?.trim() || "Unassigned";
      thaatMap[thaatName] = (thaatMap[thaatName] || 0) + 1;

      const samayName = r.samay?.trim() || "Unspecified";
      samayMap[samayName] = (samayMap[samayName] || 0) + 1;

      const vadiName = r.vadi?.trim() || "Unspecified";
      vadiMap[vadiName] = (vadiMap[vadiName] || 0) + 1;
    });

    const sortEntries = (map: Record<string, number>, userMap: Record<string, number>) =>
      Object.entries(map)
        .map(([label, count]) => {
          const userCount = datasetScope === "all" ? (userMap[label] || 0) : count;
          const userPortionPercent = count > 0 ? Math.min(100, Math.round((userCount / count) * 100)) : 100;
          return {
            label,
            count,
            percentage: totalRaags > 0 ? Math.round((count / totalRaags) * 100) : 0,
            userCount,
            userPortionPercent
          };
        })
        .sort((a, b) => b.count - a.count);

    const thaatStats = sortEntries(thaatMap, userStatsMaps.userThaatMap);
    const samayStats = sortEntries(samayMap, userStatsMaps.userSamayMap);
    const vadiStats = sortEntries(vadiMap, userStatsMaps.userVadiMap);

    const distinctThaats = Object.keys(thaatMap).filter((t) => t !== "Unassigned").length;
    const distinctSamays = Object.keys(samayMap).filter((s) => s !== "Unspecified").length;
    const distinctVadis = Object.keys(vadiMap).filter((v) => v !== "Unspecified").length;

    return {
      totalRaags,
      distinctThaats,
      distinctSamays,
      distinctVadis,
      // True whole-dataset averages across all entries, not just top-7 slice:
      avgPerThaat: distinctThaats > 0 ? Math.round((totalRaags / distinctThaats) * 10) / 10 : 0,
      avgPerSamay: distinctSamays > 0 ? Math.round((totalRaags / distinctSamays) * 10) / 10 : 0,
      avgPerVadi: distinctVadis > 0 ? Math.round((totalRaags / distinctVadis) * 10) / 10 : 0,
      thaatStats: thaatStats.slice(0, 7),
      samayStats: samayStats.slice(0, 7),
      vadiStats: vadiStats.slice(0, 7)
    };
  }, [activeRaags, datasetScope, userStatsMaps]);

  // Active statistics for Google Health Style Graph
  const currentChartStats = useMemo(() => {
    if (activeTab === "bandishes") {
      if (bandishCategory === "raag") return bandishAnalytics.raagStats;
      if (bandishCategory === "taal") return bandishAnalytics.taalStats;
      return bandishAnalytics.traditionStats;
    } else {
      if (raagCategory === "thaat") return raagAnalytics.thaatStats;
      if (raagCategory === "samay") return raagAnalytics.samayStats;
      return raagAnalytics.vadiStats;
    }
  }, [activeTab, bandishCategory, raagCategory, bandishAnalytics, raagAnalytics]);

  const maxStatCount = useMemo(() => {
    return currentChartStats.length > 0 ? Math.max(...currentChartStats.map((s) => s.count)) : 1;
  }, [currentChartStats]);

  // True average across the whole dataset for current active category
  const avgStatCount = useMemo(() => {
    if (activeTab === "bandishes") {
      if (bandishCategory === "raag") return bandishAnalytics.avgPerRaag;
      if (bandishCategory === "taal") return bandishAnalytics.avgPerTaal;
      return bandishAnalytics.avgPerTradition;
    } else {
      if (raagCategory === "thaat") return raagAnalytics.avgPerThaat;
      if (raagCategory === "samay") return raagAnalytics.avgPerSamay;
      return raagAnalytics.avgPerVadi;
    }
  }, [activeTab, bandishCategory, raagCategory, bandishAnalytics, raagAnalytics]);

  const selectedItem = useMemo(() => {
    const idx = hoveredColumnIndex !== null ? hoveredColumnIndex : activeColumnIndex;
    return currentChartStats[idx] || currentChartStats[0] || null;
  }, [hoveredColumnIndex, activeColumnIndex, currentChartStats]);

  // Global & Chart Keyboard Accelerators (/ to search, arrows/numbers to scrub graph)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't hijack keys when typing in an input or textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement)?.isContentEditable
      ) {
        if (e.key === "Escape" && e.target === searchInputRef.current) {
          searchInputRef.current?.blur();
        }
        return;
      }

      // '/' to focus search input
      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      // ArrowLeft / ArrowRight to cycle active graph column
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveColumnIndex((prev) => (prev > 0 ? prev - 1 : Math.max(0, currentChartStats.length - 1)));
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setActiveColumnIndex((prev) => (prev < currentChartStats.length - 1 ? prev + 1 : 0));
        return;
      }

      // '1' - '7' to jump directly to column
      const num = parseInt(e.key, 10);
      if (!isNaN(num) && num >= 1 && num <= currentChartStats.length) {
        e.preventDefault();
        setActiveColumnIndex(num - 1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentChartStats.length]);

  return (
    <div className="relative z-10 flex flex-col gap-8">
      {/* Profile Settings Card */}
      <div className="bg-white dark:bg-m3-surface-container-dark p-5 sm:p-8 rounded-[2.25rem] animate-page-enter">
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4">
          <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2.5 min-w-0">
            <span className="material-symbols-rounded text-m3-primary dark:text-m3-primary-dark text-2xl shrink-0">person</span>
            <span className="truncate">Editor Profile Settings</span>
          </h2>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-m3-primary/10 text-m3-primary dark:bg-m3-primary-dark/15 dark:text-m3-primary-dark whitespace-nowrap shrink-0">
            Verified Editor
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex-1">
            <label className="block text-xs font-bold text-m3-secondary dark:text-m3-secondary-dark uppercase tracking-wider mb-1.5">
              Contributor Attribution Name
            </label>
            {isEditingName ? (
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveName();
                  if (e.key === "Escape") setIsEditingName(false);
                }}
                className="w-full px-5 py-2.5 rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface dark:bg-m3-surface-dark text-gray-900 dark:text-white focus:outline-none focus:border-m3-primary dark:focus:border-m3-primary-dark transition-all text-sm"
                placeholder="Enter your name as it should appear on wiki bandishes"
              />
            ) : (
              <p className="text-lg font-bold text-gray-900 dark:text-gray-100">{name}</p>
            )}
          </div>

          <div className="shrink-0 flex items-end">
            {isEditingName ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditingName(false)}
                  className="px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white hover:bg-m3-surface-high/40 dark:hover:bg-m3-surface-high-dark transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveName}
                  disabled={isSavingName}
                  className="px-6 py-2.5 bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 rounded-full font-bold text-xs sm:text-sm transition-transform duration-200 active:scale-95 disabled:opacity-50"
                >
                  {isSavingName ? "Saving..." : "Save Attribution"}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsEditingName(true)}
                className="px-5 py-2.5 bg-m3-surface-container hover:bg-m3-surface-high/70 dark:bg-m3-surface-dark dark:hover:bg-m3-surface-high-dark text-m3-primary dark:text-m3-primary-dark rounded-full font-bold text-xs sm:text-sm transition-all duration-200 active:scale-95 flex items-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-rounded text-base">edit</span>
                <span>Edit Name</span>
              </button>
            )}
          </div>
        </div>

        <p className="text-xs text-gray-500 dark:text-gray-400 mt-3">
          This attribution is credited on all bandishes and raags you author or import into the wiki.
        </p>
      </div>

      {/* Interactive Stats & Fast Action Triggers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-page-enter animate-page-delay-1">
        {/* Stat: Bandishes */}
        <button
          type="button"
          onClick={() => setActiveTab("bandishes")}
          className={`group p-5 rounded-[2rem] text-left transition-all duration-200 flex flex-col justify-between cursor-pointer active:scale-[0.98] ${
            activeTab === "bandishes"
              ? "bg-m3-primary/12 dark:bg-m3-primary-dark/16 ring-2 ring-inset ring-m3-primary/45 dark:ring-m3-primary-dark/50"
              : "bg-white dark:bg-m3-surface-container-dark hover:bg-m3-surface-container/70 dark:hover:bg-m3-surface-high-dark/60 hover:-translate-y-0.5"
          }`}
        >
          <div className="flex items-center justify-between w-full mb-3">
            <span className="material-symbols-rounded text-2xl sm:text-3xl text-m3-primary dark:text-m3-primary-dark">
              library_music
            </span>
            <span
              className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap transition-colors ${
                activeTab === "bandishes"
                  ? "bg-m3-primary/20 dark:bg-m3-primary-dark/25 text-m3-primary dark:text-m3-primary-dark"
                  : "bg-m3-surface-container dark:bg-m3-surface-dark text-gray-600 dark:text-gray-400 group-hover:bg-m3-primary/12 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark"
              }`}
            >
              <span>{activeTab === "bandishes" ? "Active" : "Filter"}</span>
              <span className="material-symbols-rounded text-[13px]">
                {activeTab === "bandishes" ? "check" : "arrow_forward"}
              </span>
            </span>
          </div>
          <div>
            <p className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white leading-tight tabular-nums">
              {bandishCount}
            </p>
            <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mt-1">
              Bandishes Authored
            </p>
            {userRole === "admin" && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1.5 text-xs font-medium text-gray-500 dark:text-gray-400 tabular-nums">
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">{bandishMetrics.userPublished} published</span>
                {bandishMetrics.userDrafts > 0 && (
                  <>
                    <span className="opacity-40">·</span>
                    <span className="text-gray-600 dark:text-gray-400 inline-flex items-center gap-1 font-semibold whitespace-nowrap">
                      <span className="material-symbols-rounded text-[13px]">lock</span>
                      {bandishMetrics.userDrafts} draft{bandishMetrics.userDrafts !== 1 ? "s" : ""}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-white/5 flex items-center justify-between text-xs font-medium text-gray-500 dark:text-gray-400 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors">
            <span>{activeTab === "bandishes" ? "Showing in table" : "Tap to view list"}</span>
            <span className="material-symbols-rounded text-sm">
              {activeTab === "bandishes" ? "expand_more" : "chevron_right"}
            </span>
          </div>
        </button>

        {/* Stat: Raags */}
        <button
          type="button"
          onClick={() => setActiveTab("raags")}
          className={`group p-5 rounded-[2rem] text-left transition-all duration-200 flex flex-col justify-between cursor-pointer active:scale-[0.98] ${
            activeTab === "raags"
              ? "bg-m3-primary/12 dark:bg-m3-primary-dark/16 ring-2 ring-inset ring-m3-primary/45 dark:ring-m3-primary-dark/50"
              : "bg-white dark:bg-m3-surface-container-dark hover:bg-m3-surface-container/70 dark:hover:bg-m3-surface-high-dark/60 hover:-translate-y-0.5"
          }`}
        >
          <div className="flex items-center justify-between w-full mb-3">
            <WikiIcon
              name="tanpura"
              className="text-2xl sm:text-3xl text-m3-primary dark:text-m3-primary-dark"
            />
            <span
              className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap transition-colors ${
                activeTab === "raags"
                  ? "bg-m3-primary/20 dark:bg-m3-primary-dark/25 text-m3-primary dark:text-m3-primary-dark"
                  : "bg-m3-surface-container dark:bg-m3-surface-dark text-gray-600 dark:text-gray-400 group-hover:bg-m3-primary/12 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark"
              }`}
            >
              <span>{activeTab === "raags" ? "Active" : "Filter"}</span>
              <span className="material-symbols-rounded text-[13px]">
                {activeTab === "raags" ? "check" : "arrow_forward"}
              </span>
            </span>
          </div>
          <div>
            <p className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white leading-tight tabular-nums">
              {raagCount}
            </p>
            <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mt-1">
              Raags Authored
            </p>
          </div>
          <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-white/5 flex items-center justify-between text-xs font-medium text-gray-500 dark:text-gray-400 group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors">
            <span>{activeTab === "raags" ? "Showing in table" : "Tap to view list"}</span>
            <span className="material-symbols-rounded text-sm">
              {activeTab === "raags" ? "expand_more" : "chevron_right"}
            </span>
          </div>
        </button>

        {/* Action: Add Raag Modal */}
        <div className="bg-white dark:bg-m3-surface-container-dark p-5 rounded-[2rem] flex flex-col justify-between">
          <div>
            <span className="material-symbols-rounded text-2xl sm:text-3xl text-m3-primary dark:text-m3-primary-dark mb-2 block">
              add_circle
            </span>
            <h3 className="font-bold text-gray-900 dark:text-white text-base">New Raag</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
              {userRole === "contributor" ? "Suggest a new canonical raag entry for review." : "Create a new canonical raag entry with scales & mood."}
            </p>
          </div>
          <div className="mt-4">
            <AddRaagModal contributorName={initialName} userRole={userRole} />
          </div>
        </div>

        {/* Action: Bulk Add Bandishes */}
        <div className={`bg-white dark:bg-m3-surface-container-dark p-5 rounded-[2rem] flex flex-col justify-between ${
          userRole !== "admin" ? "opacity-45" : ""
        }`}>
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="material-symbols-rounded text-2xl sm:text-3xl text-m3-primary dark:text-m3-primary-dark block">
                upload_file
              </span>
              {userRole !== "admin" && (
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 border border-gray-200 dark:border-gray-700 uppercase tracking-wider whitespace-nowrap">
                  Admin Only
                </span>
              )}
            </div>
            <h3 className="font-bold text-gray-900 dark:text-white text-base">Bulk Ingestion</h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
              {userRole === "admin" ? "Validate and batch upload multiple compositions." : "Batch upload tool is reserved for Level 3 Administrators."}
            </p>
          </div>
          <div className="mt-4 space-y-2">
            {userRole === "admin" ? (
              <>
                <Link
                  href="/editor/verify"
                  className="w-full min-h-[44px] py-2.5 px-4 bg-m3-primary hover:opacity-95 dark:bg-m3-primary-dark text-white dark:text-gray-950 rounded-full font-bold text-xs sm:text-sm transition-transform duration-200 active:scale-95 flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <span className="material-symbols-rounded text-lg shrink-0">fact_check</span>
                  <span>Verify OCR Queue</span>
                  {stagingPendingCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-white/20 dark:bg-black/20 tabular-nums shrink-0">
                      {stagingPendingCount}
                    </span>
                  )}
                </Link>
                <Link
                  href="/bulk"
                  className="w-full min-h-[40px] py-2 px-4 bg-m3-primary/10 hover:bg-m3-primary/18 dark:bg-m3-primary-dark/14 dark:hover:bg-m3-primary-dark/22 text-m3-primary dark:text-m3-primary-dark rounded-full font-bold text-xs transition-all duration-200 active:scale-95 flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <span className="material-symbols-rounded text-base shrink-0">cloud_upload</span>
                  <span>Bulk JSON Tool</span>
                  {stagingNeedsReviewCount > 0 && (
                    <span className="sr-only">({stagingNeedsReviewCount} flagged)</span>
                  )}
                </Link>
              </>
            ) : (
              <button
                type="button"
                disabled
                className="w-full min-h-[44px] py-2.5 px-4 bg-gray-100 dark:bg-gray-800/80 text-gray-600 dark:text-gray-400 rounded-full font-bold text-xs sm:text-sm flex items-center justify-center gap-2 border border-gray-200 dark:border-gray-700 cursor-not-allowed whitespace-nowrap"
                title="Bulk Ingestion requires Level 3 Administrator privileges"
              >
                <span className="material-symbols-rounded text-lg shrink-0">lock</span>
                <span>Admin Only</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Google Health Inspired Expressive Contributions Graph */}
      <div className="bg-white dark:bg-m3-surface-container-dark p-5 sm:p-8 rounded-[2.25rem] animate-page-enter animate-page-delay-2">
        {/* Header with Google Health Top Metric Hierarchy & Scope Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5 mb-6">
          <div className="min-w-0">
            <span className="text-xs font-bold uppercase tracking-wider text-m3-secondary dark:text-m3-secondary-dark block">
              {activeTab === "bandishes" ? "Repertoire Breakdown" : "Canonical Scale Distribution"}
            </span>

            {/* Title & Admin Metrics/Switch Row */}
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5 sm:gap-3">
              <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white tracking-tight whitespace-nowrap tabular-nums">
                {activeTab === "bandishes"
                  ? `${activeBandishes.length} ${activeBandishes.length === 1 ? "Bandish" : "Bandishes"}`
                  : `${activeRaags.length} ${activeRaags.length === 1 ? "Raag" : "Raags"}`}
              </h2>

              {/* Admin Metrics & Drafts Visibility Pills (Clean separate pills — zero orphaned dots) */}
              {activeTab === "bandishes" && userRole === "admin" && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-m3-surface-container/80 dark:bg-m3-surface-dark text-xs tabular-nums">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold whitespace-nowrap">
                      {bandishMetrics.currentPublished} Published
                    </span>
                    <span aria-hidden="true" className="text-gray-300 dark:text-gray-700">·</span>
                    <span className="text-gray-600 dark:text-gray-400 font-bold whitespace-nowrap inline-flex items-center gap-1">
                      <span className="material-symbols-rounded text-[13px]">lock</span>
                      {bandishMetrics.currentDrafts} Drafts
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showUnpublished}
                    onClick={() => setShowUnpublished(!showUnpublished)}
                    className="touch-hit-expand inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-m3-surface-container/80 hover:bg-m3-surface-high/60 dark:bg-m3-surface-dark dark:hover:bg-m3-surface-high-dark font-bold text-xs cursor-pointer transition-colors text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark"
                    title={showUnpublished ? "Click to hide unpublished bandishes from stats and table" : "Click to include unpublished bandishes in stats and table"}
                  >
                    <span className="text-xs uppercase tracking-wider text-gray-600 dark:text-gray-400 font-semibold whitespace-nowrap">
                      Drafts: {showUnpublished ? "Shown" : "Hidden"}
                    </span>
                    <div
                      className={`w-7 h-4 rounded-full transition-colors relative flex items-center p-0.5 shrink-0 ${
                        showUnpublished
                          ? "bg-m3-primary dark:bg-m3-primary-dark"
                          : "bg-gray-300 dark:bg-gray-700"
                      }`}
                    >
                      <div
                        className={`w-3 h-3 rounded-full bg-white dark:bg-gray-900 transition-transform duration-200 ${
                          showUnpublished ? "translate-x-3" : "translate-x-0"
                        }`}
                      />
                    </div>
                  </button>
                </div>
              )}
            </div>

            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-xl">
              {activeTab === "bandishes"
                ? datasetScope === "user"
                  ? "Distribution across your authored compositions, rhythmic cycles (taals), and gharanas."
                  : "Distribution across all cataloged compositions, rhythmic cycles (taals), and gharanas across the entire wiki."
                : datasetScope === "user"
                  ? "Distribution across your authored raags, performance times (samay), and dominant swaras (vadi)."
                  : "Distribution across all canonical raags, performance times (samay), and dominant swaras (vadi)."}
            </p>
          </div>

          {/* Controls: Scope Switcher + Metric Category Pills */}
          <div className="flex flex-wrap items-center gap-2.5 max-w-full self-start lg:self-auto">
            {/* Scope Switcher: My Stats vs Entire Database */}
            <SegmentedControl<"user" | "all">
              ariaLabel="Analytics dataset scope"
              size="sm"
              surface="surface"
              scrollable
              buttonClassName="px-3 sm:px-4 py-2"
              value={datasetScope}
              onChange={(next) => {
                setDatasetScope(next);
                setActiveColumnIndex(0);
              }}
              options={[
                { value: "user", label: "My Stats", icon: "person" },
                { value: "all", label: "Entire Database", icon: "public" },
              ]}
            />

            {/* Category Toggle Pills with Spring Transition */}
            {activeTab === "bandishes" ? (
              <SegmentedControl<"raag" | "taal" | "tradition">
                ariaLabel="Bandish chart category"
                size="sm"
                surface="surface"
                scrollable
                buttonClassName="px-3 sm:px-4 py-2"
                value={bandishCategory}
                onChange={(next) => {
                  setBandishCategory(next);
                  setActiveColumnIndex(0);
                }}
                options={[
                  {
                    value: "raag",
                    label: "By Raag",
                    activePillClassName: "bg-[#00A88F] dark:bg-[#00C4A7]",
                  },
                  {
                    value: "taal",
                    label: "By Taal",
                    activePillClassName: "bg-[#3B82F6] dark:bg-[#60A5FA]",
                  },
                  {
                    value: "tradition",
                    label: "Gharana",
                    activePillClassName: "bg-[#F59E0B] dark:bg-[#FBBF24]",
                  },
                ]}
              />
            ) : (
              <SegmentedControl<"thaat" | "samay" | "vadi">
                ariaLabel="Raag chart category"
                size="sm"
                surface="surface"
                scrollable
                buttonClassName="px-3 sm:px-4 py-2"
                value={raagCategory}
                onChange={(next) => {
                  setRaagCategory(next);
                  setActiveColumnIndex(0);
                }}
                options={[
                  {
                    value: "thaat",
                    label: "By Thaat",
                    activePillClassName: "bg-[#00A88F] dark:bg-[#00C4A7]",
                  },
                  {
                    value: "samay",
                    label: "By Samay (Time)",
                    activePillClassName: "bg-[#3B82F6] dark:bg-[#60A5FA]",
                  },
                  {
                    value: "vadi",
                    label: "Vadi Swara",
                    activePillClassName: "bg-[#F59E0B] dark:bg-[#FBBF24]",
                  },
                ]}
              />
            )}
          </div>
        </div>

        {/* Google Health Vertical Capsule Chart Canvas */}
        {currentChartStats.length === 0 ? (
          <div className="text-center py-12 px-6 rounded-3xl border border-dashed border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface/30 dark:bg-m3-surface-dark/30 my-6">
            <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/10 flex items-center justify-center text-m3-primary dark:text-m3-primary-dark">
              <span className="material-symbols-rounded text-3xl">library_add</span>
            </div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              Start Building Your Classical Archive
            </h3>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto mt-1.5 font-medium">
              You haven&apos;t authored any {activeTab === "bandishes" ? "bandishes" : "raags"} under this contributor attribution yet. Every composition you add is credited directly to your profile.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {activeTab === "bandishes" ? (
                userRole === "admin" ? (
                  <Link
                    href="/bulk"
                    className="px-5 py-2.5 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 font-bold text-xs sm:text-sm transition-transform duration-200 active:scale-95 flex items-center gap-1.5"
                  >
                    <span className="material-symbols-rounded text-base">cloud_upload</span>
                    <span>Bulk Ingestion Tool</span>
                  </Link>
                ) : (
                  <Link
                    href="/"
                    className="px-5 py-2.5 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 font-bold text-xs sm:text-sm transition-transform duration-200 active:scale-95 flex items-center gap-1.5"
                  >
                    <span className="material-symbols-rounded text-base">add_circle</span>
                    <span>Contribute a Bandish</span>
                  </Link>
                )
              ) : (
                <div className="inline-block">
                  <AddRaagModal contributorName={initialName} userRole={userRole} />
                </div>
              )}
              <button
                type="button"
                onClick={() => setDatasetScope("all")}
                className="px-5 py-2.5 rounded-full bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300 font-bold text-xs sm:text-sm hover:bg-m3-surface-high/30 transition-colors flex items-center gap-1.5"
              >
                <span className="material-symbols-rounded text-base">public</span>
                <span>View Entire Wiki Database</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="my-6">
            <div className="relative h-64 sm:h-72 w-full pt-8 pb-10 flex flex-col justify-end">
              {/* Benchmark / Average Horizontal Dashed Line (Google Health target benchmark) */}
              {avgStatCount > 0 && (
                <div
                  className="absolute left-0 right-0 z-0 pointer-events-none flex items-center"
                  style={{
                    bottom: `calc(40px + ${Math.min(80, Math.max(15, (avgStatCount / Math.max(1, maxStatCount)) * 65))}%)`
                  }}
                >
                  <div className="w-full border-b border-dashed border-[#00A88F]/40 dark:border-[#00C4A7]/40" />
                  {/* Positioned at right-0 in the clear gutter zone */}
                  <div className="absolute right-0 -translate-y-1/2 flex items-center z-20 pointer-events-auto">
                    <span className="text-xs sm:text-[11px] font-bold px-2.5 py-1 rounded-full bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-[#00A88F] dark:text-[#00C4A7] whitespace-nowrap">
                      Avg: {avgStatCount}
                    </span>
                  </div>
                </div>
              )}

              {/* 7 Vertical Pill Columns Grid - compact gutter on mobile so bars keep generous tap width */}
              <div
                className="grid gap-1.5 sm:gap-4 h-full items-end relative z-10 pr-12 sm:pr-24"
                style={{
                  gridTemplateColumns: `repeat(${currentChartStats.length}, minmax(0, 1fr))`
                }}
              >
                {currentChartStats.map((item, idx) => {
                  const isSelected = (hoveredColumnIndex ?? activeColumnIndex) === idx;
                  const isAboveAverage = item.count >= avgStatCount;
                  const heightPercent = Math.max(22, Math.round((item.count / maxStatCount) * 100));

                  const isBlue =
                    (activeTab === "bandishes" && bandishCategory === "taal") ||
                    (activeTab === "raags" && raagCategory === "samay");
                  const isAmber =
                    (activeTab === "bandishes" && bandishCategory === "tradition") ||
                    (activeTab === "raags" && raagCategory === "vadi");

                  // Solid color representing your authored work
                  const pillColor = isBlue
                    ? "bg-[#3B82F6] dark:bg-[#60A5FA]"
                    : isAmber
                    ? "bg-[#F59E0B] dark:bg-[#FBBF24]"
                    : "bg-[#00A88F] dark:bg-[#00C4A7]";

                  // Softer translucent tone representing total community records in database mode
                  const pillColorCommunityBg = isBlue
                    ? "bg-[#3B82F6]/25 dark:bg-[#60A5FA]/20 border border-[#3B82F6]/40 dark:border-[#60A5FA]/40"
                    : isAmber
                    ? "bg-[#F59E0B]/25 dark:bg-[#FBBF24]/20 border border-[#F59E0B]/40 dark:border-[#FBBF24]/40"
                    : "bg-[#00A88F]/25 dark:bg-[#00C4A7]/20 border border-[#00A88F]/40 dark:border-[#00C4A7]/40";

                  const userPortion = item.userPortionPercent ?? 100;

                  return (
                    <button
                      key={`${item.label}-${idx}`}
                      type="button"
                      onClick={() => setActiveColumnIndex(idx)}
                      onMouseEnter={() => setHoveredColumnIndex(idx)}
                      onMouseLeave={() => setHoveredColumnIndex(null)}
                      onFocus={() => setActiveColumnIndex(idx)}
                      aria-label={`${item.label}: ${item.count} total, ${item.percentage}% of repertoire${idx === 0 ? ", ranked #1" : ""}${datasetScope === "all" ? `, ${item.userCount} authored by you` : ""}`}
                      className="group flex flex-col items-center h-full justify-end cursor-pointer outline-none transition-transform duration-200"
                    >
                      {/* Vertical Capsule Bar Track */}
                      <div className="relative w-full max-w-[42px] sm:max-w-[48px] h-full flex flex-col justify-end items-center">
                        {/* Rounded Pill Fill */}
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: `${heightPercent}%` }}
                          transition={{ type: "spring", stiffness: 240, damping: 26, delay: idx * 0.03 }}
                          className={`w-full rounded-full relative flex flex-col items-center justify-between overflow-hidden transition-all duration-200 ${
                            datasetScope === "all"
                              ? `${pillColorCommunityBg}`
                              : `${pillColor} opacity-95 group-hover:opacity-100`
                          } ${isSelected ? "ring-2 ring-m3-primary dark:ring-m3-primary-dark" : ""}`}
                        >
                          {/* Top Badge: Golden Star Medallion for #1 or Crisp Checkmark for Above Average */}
                          <div className="pt-1.5 z-10 shrink-0">
                            {isAboveAverage && (
                              <div
                                className={`w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-full flex items-center justify-center shrink-0 border transition-all ${
                                  idx === 0
                                    ? "bg-amber-400 dark:bg-amber-300 text-amber-950 border-amber-300 dark:border-amber-200"
                                    : "bg-white/95 dark:bg-gray-950/95 text-emerald-600 dark:text-emerald-400 border-emerald-500/25 dark:border-emerald-400/25"
                                }`}
                              >
                                <span
                                  className="material-symbols-rounded text-[11px] sm:text-xs leading-none font-bold"
                                  style={idx === 0 ? { fontVariationSettings: "'FILL' 1" } : undefined}
                                >
                                  {idx === 0 ? "star" : "check"}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Dual-Tone Inner Fill: Authored by you (anchored at bottom) */}
                          {datasetScope === "all" && userPortion > 0 && (
                            <div
                              className={`absolute bottom-0 left-0 right-0 ${pillColor} rounded-b-full transition-all duration-300 ${
                                userPortion >= 92 ? "rounded-t-full" : "border-t border-white/40 dark:border-white/20"
                              }`}
                              style={{ height: `${userPortion}%` }}
                            />
                          )}
                        </motion.div>
                      </div>

                      {/* X-Axis Day / Category Label (Google Health style rounded letter pill) */}
                      <div className="mt-2.5 flex flex-col items-center">
                        <span
                          className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-xs sm:text-xs font-bold transition-all ${
                            isSelected
                              ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900 font-bold"
                              : "text-gray-500 dark:text-gray-400 group-hover:text-gray-900 dark:group-hover:text-white"
                          }`}
                        >
                          {item.label.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="text-xs font-mono text-gray-600 dark:text-gray-400 font-semibold mt-0.5">
                          {item.count}
                        </span>
                        {datasetScope === "all" && (
                          <span
                            className={`text-xs font-bold ${
                              item.userPortionPercent && item.userPortionPercent > 0
                                ? activeCategoryTheme.text
                                : "text-gray-400 dark:text-gray-600"
                            }`}
                          >
                            {item.userPortionPercent ?? 0}%
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Status Chip & Legend */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-m3-surface-high/70 dark:border-m3-surface-high-dark">
              {selectedItem ? (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-m3-surface-container/80 dark:bg-m3-surface-dark text-xs font-bold text-gray-800 dark:text-gray-200">
                  <span className={`material-symbols-rounded text-sm ${activeCategoryTheme.text}`}>
                    insights
                  </span>
                  <span>
                    <strong className="text-gray-900 dark:text-white">{selectedItem.label}</strong>:{" "}
                    {selectedItem.count}{" "}
                    {activeTab === "bandishes"
                      ? selectedItem.count === 1 ? "bandish" : "bandishes"
                      : selectedItem.count === 1 ? "raag" : "raags"}
                    {datasetScope === "all" ? (
                      <>
                        {" "}total •{" "}
                        <span className={`${activeCategoryTheme.text} font-bold`}>
                          {selectedItem.userCount ?? 0} authored by you ({selectedItem.userPortionPercent ?? 0}%)
                        </span>
                        {" "}
                        <span className="text-gray-500 dark:text-gray-400 font-normal">
                          ({selectedItem.percentage}% of database)
                        </span>
                      </>
                    ) : (
                      <> ({selectedItem.percentage}% of your repertoire)</>
                    )}
                  </span>
                </div>
              ) : (
                <div />
              )}

              <div className="flex flex-wrap items-center gap-3">
                {datasetScope === "all" && (
                  <div className="flex items-center gap-2.5 text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                    <span className="flex items-center gap-1">
                      <span className={`w-2.5 h-2.5 rounded-full ${activeCategoryTheme.solidBg} inline-block`} />
                      <span>Your authored</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className={`w-2.5 h-2.5 rounded-full ${activeCategoryTheme.translucentBg} border inline-block`} />
                      <span>Community total</span>
                    </span>
                  </div>
                )}
                <span className="dir-kbd-hint text-xs text-gray-600 dark:text-gray-400 font-medium">
                  Use ← → or 1–{currentChartStats.length} to scrub
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Metric Badges Row */}
        {activeTab === "bandishes" ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
            <div className="p-4 rounded-[1.5rem] bg-m3-surface-container/65 dark:bg-m3-surface-dark">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 block">
                Total Repertory
              </span>
              <div className="flex items-baseline justify-between gap-1 flex-wrap">
                <span className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
                  {bandishAnalytics.totalBandishes}
                </span>
                {userRole === "admin" && (
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">
                    {bandishMetrics.currentPublished} pub · {bandishMetrics.currentDrafts} draft
                  </span>
                )}
              </div>
            </div>

            <div className="p-4 rounded-[1.5rem] bg-m3-surface-container/65 dark:bg-m3-surface-dark">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 block">
                Raags Covered
              </span>
              <span className="text-xl sm:text-2xl font-bold text-m3-primary dark:text-m3-primary-dark">
                {bandishAnalytics.distinctRaags}
              </span>
            </div>

            <div className="p-4 rounded-[1.5rem] bg-m3-surface-container/65 dark:bg-m3-surface-dark">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 block">
                Taals Represented
              </span>
              <span className="text-xl sm:text-2xl font-bold text-m3-secondary dark:text-m3-secondary-dark">
                {bandishAnalytics.distinctTaals}
              </span>
            </div>

            <div className="p-4 rounded-[1.5rem] bg-m3-surface-container/65 dark:bg-m3-surface-dark">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 block">
                Gharana Traditions
              </span>
              <span className="text-xl sm:text-2xl font-bold text-m3-tertiary dark:text-m3-tertiary-dark">
                {bandishAnalytics.distinctTraditions}
              </span>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
            <div className="p-4 rounded-[1.5rem] bg-m3-surface-container/65 dark:bg-m3-surface-dark">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 block">
                {datasetScope === "user" ? "Raags Authored" : "Total Catalog"}
              </span>
              <span className="text-xl sm:text-2xl font-bold text-m3-primary dark:text-m3-primary-dark">
                {raagAnalytics.totalRaags}
              </span>
            </div>

            <div className="p-4 rounded-[1.5rem] bg-m3-surface-container/65 dark:bg-m3-surface-dark">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 block">
                Parent Thaats
              </span>
              <span className="text-xl sm:text-2xl font-bold text-m3-secondary dark:text-m3-secondary-dark">
                {raagAnalytics.distinctThaats}
              </span>
            </div>

            <div className="p-4 rounded-[1.5rem] bg-m3-surface-container/65 dark:bg-m3-surface-dark">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 block">
                Performance Samays
              </span>
              <span className="text-xl sm:text-2xl font-bold text-m3-tertiary dark:text-m3-tertiary-dark">
                {raagAnalytics.distinctSamays}
              </span>
            </div>

            <div className="p-4 rounded-[1.5rem] bg-m3-surface-container/65 dark:bg-m3-surface-dark">
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 block">
                Vadi Swaras
              </span>
              <span className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
                {raagAnalytics.distinctVadis}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Interactive "My Contributions" Management Workspace */}
      <div
        ref={tableContainerRef}
        className="bg-white dark:bg-m3-surface-container-dark p-5 sm:p-8 rounded-[2.25rem] animate-page-enter animate-page-delay-3"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2.5">
              <span className="material-symbols-rounded text-m3-primary dark:text-m3-primary-dark text-2xl">library_music</span>
              <span>My Contributions</span>
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Browse, inspect, and manage compositions and scales authored under your contributor name.
            </p>
          </div>

          {/* Tab Selector with Spring-Sliding Pill */}
          <SegmentedControl<"bandishes" | "raags">
            role="tablist"
            ariaLabel="Contribution type"
            size="sm"
            surface="surface"
            scrollable
            className="self-start md:self-auto"
            buttonClassName="px-4 sm:px-5 py-2.5"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              {
                value: "bandishes",
                label: `Bandishes (${userBandishes.length})`,
                icon: "library_music",
              },
              {
                value: "raags",
                label: `Raags (${userRaags.length})`,
                icon: "tanpura",
              },
            ]}
          />
        </div>

        {/* Search Filter Toolbar with Keyboard Shortcut Hint */}
        <div className="mb-4">
          <div className="relative">
            <span className="material-symbols-rounded absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 text-lg pointer-events-none">
              search
            </span>
            <input
              ref={searchInputRef}
              type="text"
              placeholder={
                activeTab === "bandishes"
                  ? "Filter your bandishes by title, raag, or composer..."
                  : "Filter your raags by name, thaat, or time..."
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[44px] pl-11 pr-12 sm:pr-14 py-2.5 rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface dark:bg-m3-surface-dark text-base sm:text-sm text-gray-900 dark:text-white outline-none focus:border-m3-primary dark:focus:border-m3-primary-dark transition-all placeholder:text-gray-500 dark:placeholder:text-gray-400"
            />
            <div className="absolute right-1.5 sm:right-3.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="w-10 h-10 sm:w-7 sm:h-7 text-gray-500 hover:text-gray-700 dark:hover:text-gray-200 rounded-full transition-colors flex items-center justify-center cursor-pointer"
                  aria-label="Clear search query"
                >
                  <span className="material-symbols-rounded text-base">close</span>
                </button>
              ) : (
                <kbd className="dir-kbd-hint hidden sm:inline-flex items-center justify-center w-6 h-6 text-xs font-mono font-bold text-gray-600 dark:text-gray-400 bg-white dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark rounded-full">
                  /
                </kbd>
              )}
            </div>
          </div>
        </div>

        {/* Content Table with Smooth Hover Lenis Scroll, Cutoff Protection, and Pagination */}
        {activeTab === "bandishes" ? (
          userBandishes.length === 0 ? (
            <div className="text-center py-12 px-6 rounded-2xl border border-dashed border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface/30 dark:bg-m3-surface-dark/30">
              <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/10 flex items-center justify-center text-m3-primary dark:text-m3-primary-dark">
                <span className="material-symbols-rounded text-2xl">library_music</span>
              </div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                No bandishes authored yet
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 max-w-sm mx-auto mt-1 font-medium">
                Compositions you author or upload using the bulk ingestion tool will be organized here.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                {userRole === "admin" ? (
                  <Link
                    href="/bulk"
                    className="px-4 py-2 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 font-bold text-xs hover:bg-m3-primary/90 transition-transform duration-200 active:scale-95 flex items-center gap-1.5"
                  >
                    <span className="material-symbols-rounded text-sm">cloud_upload</span>
                    <span>Bulk Ingestion Tool</span>
                  </Link>
                ) : (
                  <Link
                    href="/"
                    className="px-4 py-2 rounded-full bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900 font-bold text-xs hover:bg-m3-primary/90 transition-transform duration-200 active:scale-95 flex items-center gap-1.5"
                  >
                    <span className="material-symbols-rounded text-sm">add_circle</span>
                    <span>Contribute a Bandish</span>
                  </Link>
                )}
                <Link
                  href="/"
                  className="px-4 py-2 rounded-full bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300 font-bold text-xs hover:bg-m3-surface-high/30 transition-colors flex items-center gap-1.5"
                >
                  <span className="material-symbols-rounded text-sm">explore</span>
                  <span>Explore Wiki Archive</span>
                </Link>
              </div>
            </div>
          ) : filteredBandishes.length === 0 ? (
            <div className="text-center py-10 px-4 rounded-2xl border border-dashed border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface/30 dark:bg-m3-surface-dark/30">
              <span className="material-symbols-rounded text-3xl text-gray-400 mb-2">search_off</span>
              <p className="text-sm font-bold text-gray-700 dark:text-gray-300">
                No bandishes matching &quot;{searchQuery}&quot;
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Try searching by different keywords or clear your filter.
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="mt-3 px-4 py-1.5 rounded-full bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/10 transition-colors inline-flex items-center gap-1"
              >
                <span className="material-symbols-rounded text-sm">clear</span>
                <span>Clear filter</span>
              </button>
            </div>
          ) : (
            <ReactLenis
              options={LENIS_OPTIONS}
              data-lenis-prevent="true"
              className="max-h-[400px] overflow-y-auto m3-scrollbar rounded-[1.75rem] bg-m3-surface-container/55 dark:bg-m3-surface-dark/75 divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/60 overscroll-contain"
              onWheel={(e: React.WheelEvent) => e.stopPropagation()}
              onTouchMove={(e: React.TouchEvent) => e.stopPropagation()}
            >
              {paginatedBandishes.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 hover:bg-m3-surface-container/90 dark:hover:bg-m3-surface-high-dark/45 group transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      {b.is_published === false && (
                        <span
                          className="material-symbols-rounded text-gray-500 dark:text-gray-400 text-[15px] shrink-0"
                          title="Unpublished Draft (Admin Only)"
                        >
                          lock
                        </span>
                      )}
                      <Link
                        href={`/bandish/${b.id}`}
                        className="text-sm font-bold text-gray-900 dark:text-white group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors truncate"
                      >
                        {b.title}
                      </Link>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-xs">
                      <span className="font-semibold text-m3-primary dark:text-m3-primary-dark">
                        {b.raag}
                      </span>
                      {b.taal && (
                        <>
                          <span className="text-gray-300 dark:text-gray-600">·</span>
                          <span className="text-gray-600 dark:text-gray-300 font-medium">
                            {b.taal}
                          </span>
                        </>
                      )}
                      <span className="text-gray-300 dark:text-gray-600">·</span>
                      <span className="text-gray-500 dark:text-gray-400 truncate max-w-[200px]">
                        {b.composer || "unknown"}
                      </span>
                      {b.tradition && b.tradition !== "N/A" && (
                        <>
                          <span className="text-gray-300 dark:text-gray-600 hidden sm:inline">·</span>
                          <span className="text-m3-tertiary dark:text-m3-tertiary-dark font-medium hidden sm:inline">
                            {b.tradition}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <Link
                    href={`/bandish/${b.id}`}
                    aria-label={`Open ${b.title}`}
                    title={`Open ${b.title}`}
                    className="w-9 h-9 sm:w-auto sm:px-4 sm:py-1.5 inline-flex items-center justify-center gap-1.5 shrink-0 rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary hover:text-white dark:hover:bg-m3-primary-dark dark:hover:text-gray-950 active:scale-95 transition-all text-xs font-bold"
                  >
                    <span className="hidden sm:inline">Open</span>
                    <span className="material-symbols-rounded text-[1.05rem]" aria-hidden="true">
                      open_in_new
                    </span>
                  </Link>
                </div>
              ))}
            </ReactLenis>
          )
        ) : userRaags.length === 0 ? (
          <div className="text-center py-12 px-6 rounded-2xl border border-dashed border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface/30 dark:bg-m3-surface-dark/30">
            <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/10 flex items-center justify-center text-m3-primary dark:text-m3-primary-dark">
              <WikiIcon name="tanpura" className="text-2xl" />
            </div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white">
              No raags authored yet
            </h3>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 max-w-sm mx-auto mt-1 font-medium">
              Contribute canonical raag entries with ascending/descending scales, thaats, and moods.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <div className="inline-block">
                <AddRaagModal contributorName={initialName} userRole={userRole} />
              </div>
              <Link
                href="/"
                className="px-4 py-2 rounded-full bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-gray-700 dark:text-gray-300 font-bold text-xs hover:bg-m3-surface-high/30 transition-colors flex items-center gap-1.5"
              >
                <span className="material-symbols-rounded text-sm">explore</span>
                <span>Explore Wiki Archive</span>
              </Link>
            </div>
          </div>
        ) : filteredRaags.length === 0 ? (
          <div className="text-center py-10 px-4 rounded-2xl border border-dashed border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface/30 dark:bg-m3-surface-dark/30">
            <span className="material-symbols-rounded text-3xl text-gray-400 mb-2">search_off</span>
            <p className="text-sm font-bold text-gray-700 dark:text-gray-300">
              No raags matching &quot;{searchQuery}&quot;
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Try searching by different keywords or clear your filter.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="mt-3 px-4 py-1.5 rounded-full bg-m3-surface dark:bg-m3-surface-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary/10 transition-colors inline-flex items-center gap-1"
            >
              <span className="material-symbols-rounded text-sm">clear</span>
              <span>Clear filter</span>
            </button>
          </div>
        ) : (
          <ReactLenis
            options={LENIS_OPTIONS}
            data-lenis-prevent="true"
            className="max-h-[400px] overflow-y-auto m3-scrollbar rounded-[1.75rem] bg-m3-surface-container/55 dark:bg-m3-surface-dark/75 divide-y divide-m3-surface-high/60 dark:divide-m3-surface-high-dark/60 overscroll-contain"
            onWheel={(e: React.WheelEvent) => e.stopPropagation()}
            onTouchMove={(e: React.TouchEvent) => e.stopPropagation()}
          >
            {paginatedRaags.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 hover:bg-m3-surface-container/90 dark:hover:bg-m3-surface-high-dark/45 group transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <Link
                    href={`/raag/${r.slug}`}
                    className="text-sm font-bold text-gray-900 dark:text-white group-hover:text-m3-primary dark:group-hover:text-m3-primary-dark transition-colors truncate block"
                  >
                    {r.name}
                  </Link>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-xs">
                    <span className="font-semibold text-m3-primary dark:text-m3-primary-dark">
                      {r.thaat || "Unclassified Thaat"}
                    </span>
                    {r.samay && (
                      <>
                        <span className="text-gray-300 dark:text-gray-600">·</span>
                        <span className="text-gray-600 dark:text-gray-300 font-medium">
                          {r.samay}
                        </span>
                      </>
                    )}
                    {r.vadi && (
                      <>
                        <span className="text-gray-300 dark:text-gray-600 hidden sm:inline">·</span>
                        <span className="text-gray-500 dark:text-gray-400 hidden sm:inline">
                          Vadi: {r.vadi}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <Link
                  href={`/raag/${r.slug}`}
                  aria-label={`Open ${r.name}`}
                  title={`Open ${r.name}`}
                  className="w-9 h-9 sm:w-auto sm:px-4 sm:py-1.5 inline-flex items-center justify-center gap-1.5 shrink-0 rounded-full bg-m3-primary/10 dark:bg-m3-primary-dark/15 text-m3-primary dark:text-m3-primary-dark hover:bg-m3-primary hover:text-white dark:hover:bg-m3-primary-dark dark:hover:text-gray-950 active:scale-95 transition-all text-xs font-bold"
                >
                  <span className="hidden sm:inline">Open</span>
                  <span className="material-symbols-rounded text-[1.05rem]" aria-hidden="true">
                    open_in_new
                  </span>
                </Link>
              </div>
            ))}
          </ReactLenis>
        )}

        {/* Pagination Toolbar with Clean M3 Flat Controls */}
        {currentTotalItems > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 mt-3 border-t border-m3-surface-high dark:border-m3-surface-high-dark text-xs font-medium text-gray-600 dark:text-gray-400">
            <div>
              <span>
                Showing{" "}
                <strong className="text-gray-900 dark:text-white">
                  {(currentPage - 1) * pageSize + 1}
                </strong>
                –
                <strong className="text-gray-900 dark:text-white">
                  {Math.min(currentPage * pageSize, currentTotalItems)}
                </strong>{" "}
                of{" "}
                <strong className="text-gray-900 dark:text-white">
                  {currentTotalItems}
                </strong>{" "}
                {activeTab === "bandishes"
                  ? currentTotalItems === 1 ? "bandish" : "bandishes"
                  : currentTotalItems === 1 ? "raag" : "raags"}
              </span>
            </div>

            {currentTotalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => {
                    setCurrentPage((p) => Math.max(1, p - 1));
                    tableContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                  }}
                  className="dir-touch-pill px-3.5 py-1.5 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark text-gray-700 dark:text-gray-300 font-bold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-m3-surface-high/60 dark:hover:bg-m3-surface-high-dark transition-all flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-rounded text-base">chevron_left</span>
                  <span className="hidden sm:inline">Prev</span>
                </button>

                {/* Page number buttons */}
                <div className="flex items-center gap-1">
                  {Array.from({ length: currentTotalPages }, (_, i) => i + 1).map((pageNum) => {
                    // Display compact window around current page if many pages
                    if (
                      currentTotalPages > 6 &&
                      pageNum !== 1 &&
                      pageNum !== currentTotalPages &&
                      Math.abs(pageNum - currentPage) > 1
                    ) {
                      if (pageNum === 2 || pageNum === currentTotalPages - 1) {
                        return (
                          <span key={`ellipsis-${pageNum}`} className="px-1 text-gray-400">
                            …
                          </span>
                        );
                      }
                      return null;
                    }

                    const isActive = pageNum === currentPage;
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => {
                          setCurrentPage(pageNum);
                          tableContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                        }}
                        className={`dir-touch-action w-8 h-8 sm:w-8 sm:h-8 rounded-full text-xs font-bold transition-all flex items-center justify-center cursor-pointer ${
                          isActive
                            ? "bg-m3-primary dark:bg-m3-primary-dark text-white dark:text-gray-900"
                            : "bg-m3-surface-container/75 dark:bg-m3-surface-dark text-gray-700 dark:text-gray-300 hover:bg-m3-surface-high/60 dark:hover:bg-m3-surface-high-dark"
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={currentPage >= currentTotalPages}
                  onClick={() => {
                    setCurrentPage((p) => Math.min(currentTotalPages, p + 1));
                    tableContainerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                  }}
                  className="dir-touch-pill px-3.5 py-1.5 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark text-gray-700 dark:text-gray-300 font-bold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-m3-surface-high/60 dark:hover:bg-m3-surface-high-dark transition-all flex items-center gap-1 cursor-pointer"
                >
                  <span className="hidden sm:inline">Next</span>
                  <span className="material-symbols-rounded text-base">chevron_right</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Admin Role Applications Queue */}
      {userRole === "admin" && pendingRoleApplications.length > 0 && (
        <div>
          <RoleApplicationsList initialApplications={pendingRoleApplications} />
        </div>
      )}

      {/* Community Contributions & Review Staging */}
      <div>
        {userRole === "admin" ? (
          <AdminApprovalList initialPending={pendingContributions} />
        ) : (
          <ContributorSubmissionsList initialSubmissions={myContributions} />
        )}
      </div>

      {/* Reference Recording Staging Queue */}
      <div>
        <RenditionsToIndexList />
      </div>

      {/* Transliterator Reference Note (Unboxed Footer Strip) */}
      <footer className="pt-6 border-t border-m3-surface-high dark:border-m3-surface-high-dark flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-gray-600 dark:text-gray-400">
        <p className="max-w-[65ch] leading-relaxed">
          <strong className="font-bold text-gray-900 dark:text-white">Devanagari Transliterator:</strong>{" "}
          Preserves medial sung syllables (<span className="font-mono">badariyaa</span>), drops silent word-final <span className="font-mono">a</span>, and uses uppercase letters for retroflexes (<span className="font-mono">T, Th, D, Dh, R, Rh, N, Sh, L</span>) and vocalic <span className="font-mono">Ri</span>.
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 shrink-0">
          <a
            href="https://github.com/one-nbm/the-bandish-wiki/blob/main/scripts/transliterate.py"
            target="_blank"
            rel="noopener noreferrer"
            className="touch-hit-expand group inline-flex items-center gap-1 py-1 font-mono font-bold text-m3-primary dark:text-m3-primary-dark rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
          >
            <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">transliterate.py</span>
            <span className="material-symbols-rounded text-[14px] transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5 [@media(hover:hover)]:group-hover:-translate-y-0.5" aria-hidden="true">
              arrow_outward
            </span>
          </a>
          <a
            href="https://github.com/one-nbm/the-bandish-wiki/blob/main/src/utils/devanagariTransliterator.ts"
            target="_blank"
            rel="noopener noreferrer"
            className="touch-hit-expand group inline-flex items-center gap-1 py-1 font-mono font-semibold text-gray-700 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
          >
            <span className="[@media(hover:hover)]:group-hover:underline underline-offset-4">devanagariTransliterator.ts</span>
            <span className="material-symbols-rounded text-[14px] transition-transform duration-200 [@media(hover:hover)]:group-hover:translate-x-0.5 [@media(hover:hover)]:group-hover:-translate-y-0.5" aria-hidden="true">
              arrow_outward
            </span>
          </a>
        </div>
      </footer>
    </div>
  );
}
