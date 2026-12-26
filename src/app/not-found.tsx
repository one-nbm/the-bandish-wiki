"use client";

import Link from "next/link";
import { motion } from "framer-motion";

export default function NotFound() {
  return (
    <main className="min-h-[70dvh] flex flex-col items-center justify-center p-4 text-center">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="flex flex-col items-center"
      >
        <div className="w-24 h-24 sm:w-32 sm:h-32 bg-m3-surface-container dark:bg-m3-surface-container-dark rounded-full flex items-center justify-center mb-6 border border-m3-surface-high dark:border-m3-surface-high-dark">
          <span
            className="material-symbols-rounded text-5xl sm:text-6xl text-m3-primary dark:text-m3-primary-dark opacity-80"
            style={{ fontVariationSettings: '"wght" 300' }}
            aria-hidden="true"
          >
            music_off
          </span>
        </div>

        <h1
          className="text-4xl md:text-5xl font-bold text-gray-900 dark:text-white mb-3"
          style={{ fontVariationSettings: '"wdth" 110' }}
        >
          404 Not Found
        </h1>

        <p className="text-lg text-gray-700 dark:text-gray-300 mb-8 max-w-md leading-relaxed">
          Oops! Looks like this composition got lost in the aalap. The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>

        <Link
          href="/"
          className="inline-flex items-center gap-2 min-h-[48px] px-8 py-3 rounded-full font-bold text-white dark:text-gray-900 bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark focus-visible:ring-offset-2"
        >
          <span className="material-symbols-rounded text-[1.2rem]" aria-hidden="true">
            home
          </span>
          <span>Return to Home</span>
        </Link>
      </motion.div>
    </main>
  );
}
