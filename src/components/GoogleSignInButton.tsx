"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { useTheme } from "@/app/ThemeProvider";
import { useToast } from "./ToastProvider";

interface GoogleCredentialResponse {
  credential?: string;
  select_by?: string;
}

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    nonce?: string;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    itp_support?: boolean;
    use_fedcm_for_prompt?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: "standard" | "icon";
      theme?: "outline" | "filled_blue" | "filled_black";
      size?: "large" | "medium" | "small";
      text?: "signin_with" | "signup_with" | "continue_with" | "signin";
      shape?: "rectangular" | "pill" | "circle" | "square";
      logo_alignment?: "left" | "center";
      width?: number;
      locale?: string;
    }
  ) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

const GSI_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
const GSI_LOAD_TIMEOUT_MS = 6000;

let gsiLoadPromise: Promise<GoogleAccountsId> | null = null;

function loadGoogleGsiScript(): Promise<GoogleAccountsId> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Google Identity Services requires a browser environment."));
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve(window.google.accounts.id);
  }
  if (gsiLoadPromise) {
    return gsiLoadPromise;
  }

  gsiLoadPromise = new Promise<GoogleAccountsId>((resolve, reject) => {
    let settled = false;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      if (err) {
        gsiLoadPromise = null;
        reject(err);
      } else if (window.google?.accounts?.id) {
        resolve(window.google.accounts.id);
      } else {
        gsiLoadPromise = null;
        reject(new Error("Google Identity Services initialized without accounts.id."));
      }
    };

    const timeoutId = window.setTimeout(() => {
      finish(new Error("Timed out loading Google Identity Services."));
    }, GSI_LOAD_TIMEOUT_MS);

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GSI_SCRIPT_SRC}"]`
    );
    if (existing) {
      if (window.google?.accounts?.id) {
        finish();
        return;
      }
      existing.addEventListener("load", () => finish(), { once: true });
      existing.addEventListener(
        "error",
        () => finish(new Error("Failed to load Google Identity Services.")),
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => finish();
    script.onerror = () =>
      finish(new Error("Google Identity Services script could not be loaded."));
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

async function generateNoncePair(): Promise<{ rawNonce: string; hashedNonce: string }> {
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  const rawNonce = btoa(String.fromCharCode(...randomBytes));
  const encoded = new TextEncoder().encode(rawNonce);
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoded);
  const hashedNonce = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return { rawNonce, hashedNonce };
}

interface GoogleSignInButtonProps {
  /** Sanitized post-login redirect path (e.g. "/" or current route). */
  resolvedNext: string;
  /** External busy/disabled state from sibling form controls. */
  disabled?: boolean;
  /** Called when immediate Google ID token sign-in succeeds (e.g. closes SignInModal). */
  onAuthSuccess?: () => void;
  /** Notifies parent when Google sign-in starts or finishes loading. */
  onLoadingChange?: (loading: boolean) => void;
}

/**
 * Renders Google Identity Services ("Continue with Google" pill button) backed by
 * `supabase.auth.signInWithIdToken` so users sign in directly on this site's origin
 * instead of seeing a raw `*.supabase.co` callback domain.
 *
 * Automatically falls back to the standard styled OAuth redirect button if
 * `NEXT_PUBLIC_GOOGLE_CLIENT_ID` is unset, `crypto.subtle` is unavailable, or the
 * GIS script is blocked by a browser extension.
 */
export default function GoogleSignInButton({
  resolvedNext,
  disabled = false,
  onAuthSuccess,
  onLoadingChange,
}: GoogleSignInButtonProps) {
  const router = useRouter();
  const supabase = createClient();
  const { isDarkMode } = useTheme();
  const { showToast } = useToast();

  const clientId = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "").trim();
  const [hasCryptoSubtle, setHasCryptoSubtle] = useState(false);
  const [nonceVersion, setNonceVersion] = useState(0);
  const canUseGsi = Boolean(clientId) && hasCryptoSubtle;

  useEffect(() => {
    setHasCryptoSubtle(Boolean(typeof window !== "undefined" && window.crypto?.subtle));
  }, []);

  const [gsiReady, setGsiReady] = useState(false);
  const [gsiFailed, setGsiFailed] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [buttonWidth, setButtonWidth] = useState<number>(360);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const gsiHostRef = useRef<HTMLDivElement | null>(null);
  const rawNonceRef = useRef<string | null>(null);
  const resolvedNextRef = useRef(resolvedNext);
  const onAuthSuccessRef = useRef(onAuthSuccess);
  const onLoadingChangeRef = useRef(onLoadingChange);

  useEffect(() => {
    resolvedNextRef.current = resolvedNext;
    onAuthSuccessRef.current = onAuthSuccess;
    onLoadingChangeRef.current = onLoadingChange;
  }, [resolvedNext, onAuthSuccess, onLoadingChange]);

  const setBusy = useCallback((busy: boolean) => {
    setIsConnecting(busy);
    onLoadingChangeRef.current?.(busy);
  }, []);

  // Keep Google's rendered pill button width aligned to the card width (GIS max is 400px)
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const updateWidth = () => {
      const measured = Math.floor(el.getBoundingClientRect().width);
      if (measured > 0) {
        setButtonWidth(Math.max(220, Math.min(400, measured)));
      }
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleFallbackOAuth = useCallback(async () => {
    setBusy(true);
    const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
      resolvedNextRef.current
    )}`;
    const { error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: callbackUrl,
      },
    });
    if (oauthErr) {
      showToast({ type: "error", message: oauthErr.message });
      setBusy(false);
    }
  }, [setBusy, showToast, supabase]);

  const initAndRenderGsi = useCallback(async () => {
    if (!canUseGsi || gsiFailed) return;
    const host = gsiHostRef.current;
    if (!host) return;

    try {
      const [gsi, noncePair] = await Promise.all([
        loadGoogleGsiScript(),
        generateNoncePair(),
      ]);

      rawNonceRef.current = noncePair.rawNonce;

      gsi.initialize({
        client_id: clientId,
        nonce: noncePair.hashedNonce,
        auto_select: false,
        cancel_on_tap_outside: true,
        itp_support: true,
        use_fedcm_for_prompt: true,
        callback: async (response: GoogleCredentialResponse) => {
          const token = response?.credential;
          const activeRawNonce = rawNonceRef.current;
          if (!token || !activeRawNonce) {
            showToast({
              type: "error",
              message: "Google did not return a sign-in token. Please try again.",
            });
            return;
          }

          setBusy(true);
          try {
            const { error: idTokenErr } = await supabase.auth.signInWithIdToken({
              provider: "google",
              token,
              nonce: activeRawNonce,
            });

            if (idTokenErr) {
              showToast({ type: "error", message: idTokenErr.message });
              setBusy(false);
              // Rotate nonce after a failed attempt so the next click uses a fresh nonce
              setNonceVersion((v) => v + 1);
              return;
            }

            showToast({
              id: "auth-signin",
              type: "success",
              icon: "login",
              message: "Signed in successfully.",
            });
            onAuthSuccessRef.current?.();
            router.push(resolvedNextRef.current);
            router.refresh();
          } catch (unexpected) {
            showToast({
              type: "error",
              message:
                unexpected instanceof Error
                  ? unexpected.message
                  : "Google sign-in failed. Please try again.",
            });
            setBusy(false);
            setNonceVersion((v) => v + 1);
          }
        },
      });

      host.innerHTML = "";
      gsi.renderButton(host, {
        type: "standard",
        theme: isDarkMode ? "filled_black" : "outline",
        size: "large",
        text: "continue_with",
        shape: "pill",
        logo_alignment: "center",
        width: buttonWidth,
      });

      setGsiReady(true);
    } catch {
      setGsiFailed(true);
      setGsiReady(false);
    }
  }, [buttonWidth, canUseGsi, clientId, gsiFailed, isDarkMode, router, setBusy, showToast, supabase]);

  useEffect(() => {
    if (!canUseGsi || gsiFailed) return;
    let active = true;
    void (async () => {
      if (active) await initAndRenderGsi();
    })();
    return () => {
      active = false;
    };
  }, [canUseGsi, gsiFailed, nonceVersion, initAndRenderGsi]);

  const showGsiButton = canUseGsi && !gsiFailed;

  return (
    <div ref={wrapperRef} className="w-full relative">
      {showGsiButton && (
        <div
          className={`w-full flex items-center justify-center transition-opacity duration-150 ${
            gsiReady && !isConnecting ? "opacity-100" : "opacity-0 pointer-events-none absolute inset-0"
          } ${disabled ? "pointer-events-none opacity-50" : ""}`}
        >
          <div
            ref={gsiHostRef}
            className="min-h-[44px] flex items-center justify-center overflow-hidden rounded-full"
          />
        </div>
      )}

      {(!showGsiButton || !gsiReady || isConnecting) && (
        <button
          type="button"
          onClick={handleFallbackOAuth}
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
          <span>{isConnecting ? "Signing in with Google..." : "Continue with Google"}</span>
        </button>
      )}
    </div>
  );
}
