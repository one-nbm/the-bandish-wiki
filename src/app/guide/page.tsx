import React, { Suspense } from "react";
import type { Metadata } from "next";
import HeroSamayBackdrop from "@/components/HeroSamayBackdrop";
import WikiGuideClient from "./WikiGuideClient";

export const metadata: Metadata = {
  title: "Wiki Guide — Using the Archive, Raag Terms & Sur Notation | The Bandish Wiki",
  description:
    "Learn how to search, filter, and navigate The Bandish Wiki, explore Hindustani classical music terms (Thaat, Samay, Vadi, Ang, Taal), and read Romanized Sur notation.",
  alternates: {
    canonical: "https://bandish-wiki.vercel.app/guide",
  },
  openGraph: {
    title: "Wiki Guide | The Bandish Wiki",
    description:
      "Complete reference guide for searching The Bandish Wiki, Hindustani classical Raag terms, and Romanized Sur notation.",
    url: "https://bandish-wiki.vercel.app/guide",
    type: "article",
  },
};

export default function WikiGuidePage() {
  return (
    <main className="min-h-screen bg-transparent relative overflow-x-clip">
      <HeroSamayBackdrop samay="Evening" />

      <Suspense
        fallback={
          <div className="max-w-6xl mx-auto page-safe-x pt-6 pb-16 relative z-10 space-y-6 animate-pulse">
            <div className="h-4 w-36 rounded-full bg-m3-surface-high/60 dark:bg-m3-surface-high-dark" />
            <div className="h-10 w-64 rounded-full bg-m3-surface-high/70 dark:bg-m3-surface-high-dark" />
            <div className="h-11 w-full max-w-md rounded-full bg-m3-surface-high/50 dark:bg-m3-surface-high-dark" />
          </div>
        }
      >
        <WikiGuideClient />
      </Suspense>
    </main>
  );
}
