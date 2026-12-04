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
  const [browsingHome, setBrowsingHome] = useState(false);

  useEffect(() => {
    if (pathname !== "/") return;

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
      <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-8 py-3.5 sm:py-4 flex items-center justify-between gap-3 relative">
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
          className="inline-flex items-center gap-3 hover:opacity-85 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-105 active:scale-95 shrink-0 relative z-10 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
        >
          <Image
            src="/icon.svg"
            alt="The Bandish Wiki"
            width={40}
            height={40}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full"
            priority
          />
        </Link>

        {/* Centered App Title for Layout Animation */}
        <div className="absolute inset-0 items-center justify-center pointer-events-none hidden lg:flex">
          {showTitle && (
            <motion.span
              layoutId="app-title"
              className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white tracking-tight pointer-events-auto m-0"
              style={{ fontVariationSettings: '"wght" 900, "wdth" 141, "ROND" 50' }}
            >
              The Bandish Wiki
            </motion.span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 relative z-10">
          <GlobalSettingsButton />
          {!isLoginPage && children}
        </div>
      </div>
    </header>
  );
}
