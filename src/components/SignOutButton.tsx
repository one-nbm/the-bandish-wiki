"use client";

import { useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { signOutAction } from "@/app/actions";
import { useToast } from "./ToastProvider";

interface SignOutButtonProps {
  /** Compact inline pill layout for modal footer rows (full-width on narrow phones). */
  compact?: boolean;
}

export default function SignOutButton({ compact = false }: SignOutButtonProps) {
  const [isSigningOut, setIsSigningOut] = useState(false);
  const { showToast } = useToast();
  const supabase = createClient();

  const handleSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);

    try {
      // 1. Purge client session (clears local cookies and storage immediately)
      await supabase.auth.signOut();
      // 2. Invoke server action to clear server-side session cookies and invalidate RSC layout cache
      await signOutAction();
      try {
        sessionStorage.setItem(
          "wiki_flash_toast",
          JSON.stringify({
            id: "auth-signout",
            type: "info",
            icon: "logout",
            message: "Signed out.",
          })
        );
      } catch {
        // ignore storage errors
      }
    } catch (err) {
      console.error("Sign out error:", err);
      showToast({ type: "error", message: "Could not complete sign out." });
    } finally {
      // 3. Immediately reset/redirect browser context. This flushes all React client state
      // and ensures the Server Component in layout.tsx (AuthButton) re-renders as unauthenticated.
      if (typeof window !== "undefined") {
        if (window.location.pathname === "/" && !window.location.search && !window.location.hash) {
          window.location.reload();
        } else {
          window.location.href = "/";
        }
      }
    }
  };

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={isSigningOut}
      aria-busy={isSigningOut}
      className={`${
        compact ? "w-full sm:w-auto min-h-[42px] px-4 py-2" : "w-full min-h-[44px] px-4 py-2.5"
      } inline-flex items-center justify-center gap-2 bg-m3-error/10 hover:bg-m3-error/20 dark:bg-m3-error-dark/14 dark:hover:bg-m3-error-dark/24 text-m3-error dark:text-m3-error-dark rounded-full font-bold text-sm transition-colors duration-200 active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark`}
      title={isSigningOut ? "Signing out..." : "Sign Out"}
    >
      <span
        aria-hidden="true"
        className={`material-symbols-rounded text-[1.15rem] ${isSigningOut ? "animate-spin" : ""}`}
      >
        {isSigningOut ? "progress_activity" : "logout"}
      </span>
      <span>{isSigningOut ? "Signing out..." : "Sign Out"}</span>
    </button>
  );
}
