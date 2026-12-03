"use client";

import { useState, useRef, useEffect } from "react";
import { useToast } from "./ToastProvider";

interface CopyButtonProps {
  textToCopy: string;
  label?: string;
}

export default function CopyButton({
  textToCopy,
  label = "Copy to clipboard",
}: CopyButtonProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  const { showToast } = useToast();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(textToCopy);
      setStatus("copied");
      showToast({
        id: "clipboard-copy",
        type: "success",
        icon: "content_copy",
        message: "Copied to clipboard.",
        duration: 2400,
      });
    } catch {
      setStatus("error");
      showToast({
        id: "clipboard-copy",
        type: "error",
        message: "Could not copy automatically. Please select and copy manually.",
      });
    }
    timerRef.current = setTimeout(() => setStatus("idle"), 2400);
  };

  return (
    <div className="inline-flex items-center">
      <button
        type="button"
        onClick={handleCopy}
        aria-label={
          status === "copied"
            ? `${label} — copied`
            : status === "error"
            ? `${label} — copy failed`
            : label
        }
        aria-pressed={status === "copied"}
        title={
          status === "copied"
            ? "Copied!"
            : status === "error"
            ? "Copy failed — please select text manually"
            : label
        }
        className={`inline-flex items-center justify-center min-w-[44px] min-h-[44px] px-2.5 gap-1.5 rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark ${
          status === "copied"
            ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
            : status === "error"
            ? "bg-m3-error/10 dark:bg-m3-error-dark/15 border-m3-error/30 dark:border-m3-error-dark/30 text-m3-error dark:text-m3-error-dark"
            : "border-transparent text-gray-600 dark:text-gray-300 hover:text-m3-primary dark:hover:text-m3-primary-dark hover:bg-m3-surface-container dark:hover:bg-m3-surface-container-dark hover:border-m3-surface-high dark:hover:border-m3-surface-high-dark"
        }`}
      >
        <span
          className="material-symbols-rounded text-[1.2rem]"
          aria-hidden="true"
        >
          {status === "copied"
            ? "check"
            : status === "error"
            ? "error"
            : "content_copy"}
        </span>
        {status === "copied" && (
          <span className="text-xs font-bold pr-1">Copied</span>
        )}
        {status === "error" && (
          <span className="text-xs font-bold pr-1">Failed</span>
        )}
      </button>
      <span className="sr-only" aria-live="polite" role="status">
        {status === "copied"
          ? "Copied to clipboard."
          : status === "error"
          ? "Could not copy to clipboard automatically. Please select and copy the text manually."
          : ""}
      </span>
    </div>
  );
}
