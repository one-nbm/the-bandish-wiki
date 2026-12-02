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
    <main className="min-h-[calc(100vh-76px)] bg-transparent flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-[460px] bg-m3-surface dark:bg-m3-surface-container-dark rounded-[2rem] p-6 sm:p-8 md:p-10 border border-m3-surface-high dark:border-m3-surface-high-dark animate-page-enter">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-full bg-m3-surface-container dark:bg-m3-surface-high-dark border border-m3-surface-high dark:border-m3-surface-high-dark text-m3-primary dark:text-m3-primary-dark font-bold text-sm hover:opacity-85 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary dark:focus-visible:ring-m3-primary-dark"
          >
            <span className="material-symbols-rounded text-lg" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to Wiki</span>
          </Link>
        </div>

        <AuthFormCard
          variant="page"
          redirectPath={nextPath}
          initialError={initialError}
        />
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[calc(100vh-76px)] flex items-center justify-center px-4">
          <div className="w-full max-w-[460px] h-[480px] rounded-[2rem] bg-m3-surface-container dark:bg-m3-surface-container-dark border border-m3-surface-high dark:border-m3-surface-high-dark animate-pulse" />
        </main>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
