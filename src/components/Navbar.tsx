"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { GlobalSettingsButton } from "@/components/PreferencesProvider";

export default function Navbar({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLoginPage = pathname === "/login";
  const isCompactStudio = pathname === "/editor/verify";
  const [browsingHome, setBrowsingHome] = useState(false);

  useEffect(() => {
    if (pathname !== "/") {
      setBrowsingHome(false);
      return;
    }

    const handleStart = () => setBrowsingHome(true);
    const handleReset = () => setBrowsingHome(false);

    window.addEventListener("start-browsing", handleStart);
    window.addEventListener("reset-browsing", handleReset);

    return () => {
      window.removeEventListener("start-browsing", handleStart);
      window.removeEventListener("reset-browsing", handleReset);
    };
  }, [pathname]);

  const showTitle = pathname !== "/" || browsingHome;

  return (
    <header className="relative w-full z-40 bg-transparent transition-colors duration-500">
      <div
        className={`mx-auto flex items-center justify-between md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 relative ${
          isCompactStudio
            ? "max-w-[1600px] px-4 sm:px-5 lg:px-4 py-2.5 lg:py-1.5"
            : "max-w-6xl page-safe-x py-3.5 sm:py-4"
        }`}
      >
        <Link
          href="/"
          aria-label="The Bandish Wiki Home"
          onClick={(e) => {
            if (pathname === "/") {
              e.preventDefault();
              setBrowsingHome(false);
              window.dispatchEvent(new Event("reset-browsing"));
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
          }}
          className="justify-self-start inline-flex items-center gap-3 hover:opacity-85 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-105 active:scale-95 shrink-0 relative z-10 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
        >
          <Image
            src="/icon.svg"
            alt="The Bandish Wiki"
            width={40}
            height={40}
            className={
              isCompactStudio
                ? "w-9 h-9 lg:w-8 lg:h-8 rounded-full"
                : "w-10 h-10 rounded-full"
            }
            priority
          />
        </Link>

        {/* Non-overlapping Grid Slot for Shared-Layout App Title */}
        <div className="justify-self-center min-w-0 max-w-full hidden md:flex items-center justify-center px-1">
          {showTitle && (
            <motion.span
              layoutId="app-title"
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              className={
                isCompactStudio
                  ? "text-sm lg:text-base font-bold text-gray-900 dark:text-white tracking-tight whitespace-nowrap truncate m-0"
                  : "text-lg lg:text-xl xl:text-[1.35rem] font-bold text-gray-900 dark:text-white tracking-tight whitespace-nowrap truncate m-0"
              }
              style={{
                fontVariationSettings: isCompactStudio
                  ? '"wght" 700, "wdth" 100, "ROND" 50'
                  : '"wght" 900, "wdth" 141, "ROND" 50',
              }}
            >
              The Bandish Wiki
            </motion.span>
          )}
        </div>

        <div className="justify-self-end flex items-center gap-2 shrink-0 relative z-10">
          <GlobalSettingsButton />
          {!isLoginPage && children}
        </div>
      </div>
    </header>
  );
}
