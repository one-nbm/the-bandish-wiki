"use client";

import React, { useState } from "react";
import CopyButton from "@/components/CopyButton";

type ScriptMode = "both" | "devanagari" | "english";

interface BandishLyricsViewerProps {
  devanagari?: string | null;
  english?: string | null;
}

const FONT_STEPS = [
  "text-xl md:text-2xl",
  "text-2xl md:text-3xl",
  "text-3xl md:text-4xl",
  "text-4xl md:text-5xl",
] as const;

export default function BandishLyricsViewer({
  devanagari,
  english,
}: BandishLyricsViewerProps) {
  const hasDevanagari = Boolean(devanagari && devanagari.trim().length > 0);
  const hasEnglish = Boolean(english && english.trim().length > 0);
  const hasBoth = hasDevanagari && hasEnglish;

  const [scriptMode, setScriptMode] = useState<ScriptMode>("both");
  const [fontStep, setFontStep] = useState<number>(1);

  if (!hasDevanagari && !hasEnglish) {
    return (
      <section className="max-w-4xl mt-10 p-6 rounded-[2rem] border border-m3-surface-high dark:border-m3-surface-high-dark bg-m3-surface-container/60 dark:bg-m3-surface-container-dark">
        <h2 className="text-sm font-bold uppercase tracking-widest text-m3-primary dark:text-m3-primary-dark mb-2">
          Lyrics
        </h2>
        <p className="text-gray-600 dark:text-gray-400">
          Lyrics have not been added for this composition yet.
        </p>
      </section>
    );
  }

  const showDevanagari =
    hasDevanagari && (!hasBoth || scriptMode === "both" || scriptMode === "devanagari");
  const showEnglish =
    hasEnglish && (!hasBoth || scriptMode === "both" || scriptMode === "english");

  const fontSizeClass = FONT_STEPS[fontStep];

  return (
    <section
      aria-label="Composition lyrics"
      className="max-w-4xl mt-10 animate-page-enter animate-page-delay-2"
    >
      {/* Riyaz Reading Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-8 pb-4 border-b border-m3-surface-high dark:border-m3-surface-high-dark">
        {hasBoth ? (
          <div
            role="group"
            aria-label="Script display mode"
            className="inline-flex items-center p-1 rounded-full bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark"
          >
            {(
              [
                { id: "both", label: "Both" },
                { id: "devanagari", label: "Devanagari" },
                { id: "english", label: "Transliteration" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={scriptMode === opt.id}
                onClick={() => setScriptMode(opt.id)}
                className={`px-3.5 min-h-[36px] rounded-full text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
                  scriptMode === opt.id
                    ? "bg-m3-primary text-white dark:bg-m3-primary-dark dark:text-gray-900"
                    : "text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-xs font-bold uppercase tracking-widest text-m3-primary dark:text-m3-primary-dark">
            Riyaz Reading View
          </span>
        )}

        <div
          role="group"
          aria-label="Lyrics font size"
          className="inline-flex items-center gap-1"
        >
          <button
            type="button"
            onClick={() => setFontStep((s) => Math.max(0, s - 1))}
            disabled={fontStep === 0}
            aria-label="Decrease lyrics font size"
            title="Decrease font size"
            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-container-dark text-gray-800 dark:text-gray-200 text-xs font-bold hover:border-m3-primary disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
          >
            A−
          </button>
          <button
            type="button"
            onClick={() => setFontStep((s) => Math.min(FONT_STEPS.length - 1, s + 1))}
            disabled={fontStep === FONT_STEPS.length - 1}
            aria-label="Increase lyrics font size"
            title="Increase font size"
            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full border border-m3-surface-high dark:border-m3-surface-high-dark bg-white dark:bg-m3-surface-container-dark text-gray-800 dark:text-gray-200 text-xs font-bold hover:border-m3-primary disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
          >
            A+
          </button>
        </div>
      </div>

      {/* Lyrics Blocks */}
      <div className="space-y-12">
        {showDevanagari && devanagari && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-widest">
                Devanagari
              </h2>
              <CopyButton textToCopy={devanagari} label="Copy Devanagari lyrics" />
            </div>
            <p
              lang="hi"
              className={`text-gray-900 dark:text-white ${fontSizeClass} leading-[1.8] whitespace-pre-wrap font-medium transition-[font-size] duration-150`}
            >
              {devanagari}
            </p>
          </div>
        )}

        {showEnglish && english && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs font-bold text-m3-primary dark:text-m3-primary-dark uppercase tracking-widest">
                Transliteration
              </h2>
              <CopyButton textToCopy={english} label="Copy transliterated lyrics" />
            </div>
            <p
              className={`text-gray-900 dark:text-white ${fontSizeClass} leading-[1.8] whitespace-pre-wrap font-medium transition-[font-size] duration-150`}
            >
              {english}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
