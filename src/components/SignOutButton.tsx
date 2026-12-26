"use client";

import { useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { signOutAction } from "@/app/actions";
import { useToast } from "./ToastProvider";

export default function SignOutButton() {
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
      className="min-h-[44px] flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-m3-error/10 hover:bg-m3-error/20 dark:bg-m3-error-dark/12 dark:hover:bg-m3-error-dark/22 text-m3-error dark:text-m3-error-dark rounded-full font-bold text-sm transition-all duration-300 active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100 whitespace-nowrap cursor-pointer" 
      title={isSigningOut ? "Signing out..." : "Sign Out"}
    >
      <span className={`material-symbols-rounded text-[1.25rem] ${isSigningOut ? "animate-spin" : ""}`}>
        {isSigningOut ? "progress_activity" : "logout"}
      </span>
      <span>{isSigningOut ? "Signing out..." : "Sign Out"}</span>
    </button>
  );
}

