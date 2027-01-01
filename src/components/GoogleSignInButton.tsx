"use client";

import { useState } from "react";

interface GoogleSignInButtonProps {
  /** Sanitized post-login redirect path (e.g. "/" or current route). */
  resolvedNext: string;
  /** External busy/disabled state from sibling form controls. */
  disabled?: boolean;
  /** Optional callback for compatibility with parent auth cards. */
  onAuthSuccess?: () => void;
  /** Notifies parent when Google sign-in navigation starts. */
  onLoadingChange?: (loading: boolean) => void;
}

/**
 * Native M3E "Continue with Google" pill button that initiates our own Next.js
 * OAuth 2.0 route (`/api/auth/google`), which exchanges Google's ID token with
 * `supabase.auth.signInWithIdToken`. Keeps 100% custom M3E styling with zero
 * cross-origin Google iframe and shows this site's domain instead of `*.supabase.co`.
 */
export default function GoogleSignInButton({
  resolvedNext,
  disabled = false,
  onLoadingChange,
}: GoogleSignInButtonProps) {
  const [isConnecting, setIsConnecting] = useState(false);

  const handleClick = () => {
    if (disabled || isConnecting) return;
    setIsConnecting(true);
    onLoadingChange?.(true);
    window.location.assign(`/api/auth/google?next=${encodeURIComponent(resolvedNext)}`);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || isConnecting}
      className="w-full min-h-[48px] flex items-center justify-center gap-3 bg-m3-surface-container hover:bg-m3-surface-high/75 dark:bg-m3-surface-high-dark/80 dark:hover:bg-m3-surface-high-dark text-gray-900 dark:text-white px-5 py-3 rounded-full font-bold text-sm sm:text-base transition-colors duration-200 active:scale-[0.98] disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
    >
      <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        />
        <path
          fill="#FBBC05"
          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        />
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        />
      </svg>
      <span>{isConnecting ? "Connecting to Google..." : "Continue with Google"}</span>
    </button>
  );
}
