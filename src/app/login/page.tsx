"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import AuthFormCard from "@/components/AuthFormCard";

function LoginPageContent() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";
  const errorParam = searchParams.get("error");

  const initialError =
    errorParam === "auth_failed"
      ? "Authentication could not be completed. Please try signing in again."
      : errorParam === "verification_failed"
      ? "That email link has expired or was already used. Please request a fresh link."
      : null;

  return (
    <main className="min-h-[calc(100dvh-76px)] bg-transparent flex flex-col items-center justify-center px-4 py-6 sm:py-10">
      <div className="w-full max-w-[460px] animate-page-enter space-y-3.5">
        <div className="flex items-center">
          <Link
            href="/"
            className="touch-hit-expand inline-flex items-center gap-1.5 py-1.5 px-2.5 -ml-2.5 rounded-full text-m3-primary dark:text-m3-primary-dark font-bold text-sm [@media(hover:hover)]:hover:bg-m3-surface-container dark:[@media(hover:hover)]:hover:bg-m3-surface-container-dark active:scale-[0.98] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
          >
            <span className="material-symbols-rounded text-lg" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Wiki</span>
          </Link>
        </div>

        <div className="w-full bg-m3-surface dark:bg-m3-surface-dark rounded-[2rem] p-5 sm:p-8 md:p-10 border border-m3-surface-high dark:border-m3-surface-high-dark">
          <AuthFormCard
            variant="page"
            redirectPath={nextPath}
            initialError={initialError}
          />
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[calc(100dvh-76px)] flex items-center justify-center px-4">
          <div className="w-full max-w-[460px] h-[480px] rounded-[2rem] bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark animate-pulse" />
        </main>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
