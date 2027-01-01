"use client";

import { useState, useId, useEffect, useCallback } from "react";
import { useRouter, usePathname } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { useToast } from "./ToastProvider";
import { SegmentedControl } from "./SegmentedControl";
import GoogleSignInButton from "./GoogleSignInButton";

type AuthMode = "signin" | "signup" | "magic" | "reset";

interface AuthFormCardProps {
  /** Optional explicit redirect path after sign-in; defaults to current pathname (or "/" from /login). */
  redirectPath?: string;
  /** Optional initial error message (e.g. from OAuth callback query param). */
  initialError?: string | null;
  /** Called after an immediate password sign-in succeeds so modals can close cleanly. */
  onAuthSuccess?: () => void;
  /** Whether rendered inside a modal (affects heading element level h2 vs h1). */
  variant?: "modal" | "page";
  /** Optional id applied to the heading element for aria-labelledby wiring. */
  headingId?: string;
  /** Optional override for the sign-in heading title. */
  signInTitle?: string;
}

function sanitizeNextPath(path?: string | null): string {
  if (!path || !path.startsWith("/") || path.startsWith("//") || path.startsWith("/login")) {
    return "/";
  }
  return path;
}

export default function AuthFormCard({
  redirectPath,
  initialError = null,
  onAuthSuccess,
  variant = "modal",
  headingId,
  signInTitle,
}: AuthFormCardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const supabase = createClient();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const idPrefix = useId();
  const emailId = `${idPrefix}-email`;
  const passwordId = `${idPrefix}-password`;
  const nameId = `${idPrefix}-name`;

  const resolvedNext = sanitizeNextPath(redirectPath ?? (pathname === "/login" ? "/" : pathname));

  useEffect(() => {
    if (initialError) {
      showToast({ id: "auth-initial-error", type: "error", message: initialError });
    }
  }, [initialError, showToast]);

  const handleResendConfirmation = useCallback(async (targetEmail: string) => {
    const trimmedEmail = targetEmail.trim().toLowerCase();
    if (!trimmedEmail) return;
    const { error: resendErr } = await supabase.auth.resend({
      type: "signup",
      email: trimmedEmail,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(resolvedNext)}`,
      },
    });
    if (resendErr) {
      showToast({ type: "error", message: resendErr.message });
    } else {
      showToast({
        type: "success",
        icon: "mark_email_read",
        message: `Verification email re-sent to ${trimmedEmail}.`,
      });
    }
  }, [resolvedNext, showToast, supabase]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      showToast({ type: "error", message: "Please enter a valid email address." });
      return;
    }

    const callbackUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(resolvedNext)}`;
    setLoading(true);

    try {
      if (mode === "signin") {
        if (!password) {
          showToast({ type: "error", message: "Please enter your password." });
          setLoading(false);
          return;
        }
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInErr) {
          if (signInErr.message.toLowerCase().includes("email not confirmed")) {
            showToast({
              type: "warning",
              icon: "mark_email_unread",
              title: "Email Not Confirmed",
              message: "Check your inbox or resend the verification link.",
              actionLabel: "Resend Email",
              onAction: () => {
                void handleResendConfirmation(trimmedEmail);
              },
              duration: 8000,
            });
          } else {
            showToast({ type: "error", message: signInErr.message });
          }
          setLoading(false);
          return;
        }
        showToast({
          id: "auth-signin",
          type: "success",
          icon: "login",
          message: "Signed in successfully.",
        });
        onAuthSuccess?.();
        router.push(resolvedNext);
        router.refresh();
        return;
      }

      if (mode === "signup") {
        if (password.length < 6) {
          showToast({ type: "error", message: "Password must be at least 6 characters long." });
          setLoading(false);
          return;
        }
        const cleanName = displayName.trim() || trimmedEmail.split("@")[0];
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: callbackUrl,
            data: {
              contributor_name: cleanName,
              full_name: cleanName,
            },
          },
        });
        if (signUpErr) {
          showToast({ type: "error", message: signUpErr.message });
          setLoading(false);
          return;
        }
        // Supabase returns an empty identities array if the email is already registered
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          showToast({
            type: "error",
            message: "An account with this email already exists. Try signing in with your password, Magic Link, or Google.",
          });
          setLoading(false);
          return;
        }
        if (data.session) {
          showToast({
            id: "auth-signin",
            type: "success",
            icon: "person_add",
            message: "Account created! Welcome to The Bandish Wiki.",
          });
          onAuthSuccess?.();
          router.push(resolvedNext);
          router.refresh();
          return;
        }
        showToast({
          type: "success",
          icon: "mark_email_read",
          title: "Confirmation Link Sent",
          message: `Open the link sent to ${trimmedEmail} to activate your account.`,
          actionLabel: "Resend",
          onAction: () => {
            void handleResendConfirmation(trimmedEmail);
          },
          duration: 8500,
        });
        setLoading(false);
        return;
      }

      if (mode === "magic") {
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email: trimmedEmail,
          options: {
            emailRedirectTo: callbackUrl,
            shouldCreateUser: true,
          },
        });
        if (otpErr) {
          showToast({ type: "error", message: otpErr.message });
          setLoading(false);
          return;
        }
        showToast({
          type: "success",
          icon: "mark_email_read",
          title: "Magic Link Sent",
          message: `Check ${trimmedEmail} for your one-time sign-in link.`,
          duration: 7000,
        });
        setLoading(false);
        return;
      }

      if (mode === "reset") {
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
          redirectTo: `${window.location.origin}/auth/callback?next=/editor`,
        });
        if (resetErr) {
          showToast({ type: "error", message: resetErr.message });
          setLoading(false);
          return;
        }
        showToast({
          type: "success",
          icon: "lock_reset",
          title: "Reset Link Sent",
          message: `Password reset instructions sent to ${trimmedEmail}.`,
          duration: 7000,
        });
        setLoading(false);
      }
    } catch (unexpected) {
      showToast({
        type: "error",
        message: unexpected instanceof Error ? unexpected.message : "Something went wrong. Please try again.",
      });
      setLoading(false);
    }
  };

  const HeadingTag = variant === "page" ? "h1" : "h2";

  const headingCopy: Record<AuthMode, { title: string; subtitle: string }> = {
    signin: {
      title: signInTitle ?? "Sign in to Bandish Wiki",
      subtitle: "Access your account, submit compositions, or apply as a contributor.",
    },
    signup: {
      title: "Create an Account",
      subtitle: "Join the Hindustani classical music archive with your email.",
    },
    magic: {
      title: "Email Magic Link",
      subtitle: "Receive a one-time passwordless sign-in link in your inbox.",
    },
    reset: {
      title: "Reset Password",
      subtitle: "We'll send a secure link to update your password.",
    },
  };

  return (
    <div className="w-full space-y-5">
      {/* Header */}
      <div className={variant === "modal" ? "pr-11" : "text-center"}>
        <HeadingTag
          id={headingId}
          className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white tracking-tight leading-tight"
          style={{ fontVariationSettings: '"wght" 900, "wdth" 135, "ROND" 50' }}
        >
          {headingCopy[mode].title}
        </HeadingTag>
        <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-300 font-medium leading-relaxed text-pretty">
          {headingCopy[mode].subtitle}
        </p>
      </div>

      {/* Google Sign-In (Google Identity Services + Supabase signInWithIdToken, with OAuth fallback) */}
      <GoogleSignInButton
        resolvedNext={resolvedNext}
        disabled={loading}
        onAuthSuccess={onAuthSuccess}
        onLoadingChange={setGoogleLoading}
      />

      {/* Divider */}
      <div className="relative flex items-center gap-3 py-0.5">
        <div className="flex-1 h-px bg-m3-surface-high dark:bg-m3-surface-high-dark" />
        <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 select-none">
          or use email
        </span>
        <div className="flex-1 h-px bg-m3-surface-high dark:bg-m3-surface-high-dark" />
      </div>

      {/* Mode Switcher Tabs */}
      <SegmentedControl<"signin" | "signup" | "magic">
        role="tablist"
        ariaLabel="Email authentication method"
        fullWidth
        scrollable
        size="md"
        surface="container"
        value={mode === "reset" ? "signin" : mode}
        onChange={switchMode}
        options={[
          { value: "signin", label: "Sign In" },
          { value: "signup", label: "Sign Up" },
          { value: "magic", label: "Magic Link" },
        ]}
      />

      {/* Email Form */}
      <form onSubmit={handleEmailSubmit} className="space-y-3.5" noValidate>
        {mode === "signup" && (
          <div>
            <label
              htmlFor={nameId}
              className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5"
            >
              Display Name
            </label>
            <input
              id={nameId}
              type="text"
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Pandit Ravi / Your Name"
              className="w-full min-h-[46px] px-5 py-2.5 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark border-2 border-transparent text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-base sm:text-sm font-medium transition-colors duration-150 focus:outline-none focus:border-m3-primary dark:focus:border-m3-primary-dark"
            />
          </div>
        )}

        <div>
          <label
            htmlFor={emailId}
            className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1.5"
          >
            Email Address
          </label>
          <input
            id={emailId}
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full min-h-[46px] px-5 py-2.5 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark border-2 border-transparent text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-base sm:text-sm font-medium transition-colors duration-150 focus:outline-none focus:border-m3-primary dark:focus:border-m3-primary-dark"
          />
        </div>

        {(mode === "signin" || mode === "signup") && (
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor={passwordId}
                className="block text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300"
              >
                Password
              </label>
              {mode === "signin" && (
                <button
                  type="button"
                  onClick={() => switchMode("reset")}
                  className="touch-hit-expand inline-flex items-center px-1.5 py-0.5 rounded-full text-xs font-bold text-m3-primary dark:text-m3-primary-dark hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id={passwordId}
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "At least 6 characters" : "Enter your password"}
                className="w-full min-h-[46px] pl-5 pr-12 py-2.5 rounded-full bg-m3-surface-container dark:bg-m3-surface-dark border-2 border-transparent text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 text-base sm:text-sm font-medium transition-colors duration-150 focus:outline-none focus:border-m3-primary dark:focus:border-m3-primary-dark"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-full text-gray-500 dark:text-gray-400 hover:bg-m3-surface-high/60 dark:hover:bg-m3-surface-high-dark hover:text-gray-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <span className="material-symbols-rounded text-[1.15rem]" aria-hidden="true">
                  {showPassword ? "visibility_off" : "visibility"}
                </span>
              </button>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={loading || googleLoading}
          className="w-full min-h-[48px] px-5 py-3 rounded-full bg-m3-primary hover:bg-m3-primary/90 dark:bg-m3-primary-dark dark:hover:bg-m3-primary-dark/90 text-white dark:text-gray-900 font-bold text-sm sm:text-base transition-colors duration-200 active:scale-[0.98] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m3-primary dark:focus-visible:outline-m3-primary-dark"
        >
          <span className="material-symbols-rounded text-[1.15rem]" aria-hidden="true">
            {mode === "signin"
              ? "login"
              : mode === "signup"
              ? "person_add"
              : mode === "magic"
              ? "mail"
              : "lock_reset"}
          </span>
          <span>
            {loading
              ? mode === "signin"
                ? "Signing in..."
                : mode === "signup"
                ? "Creating account..."
                : "Sending email..."
              : mode === "signin"
              ? "Sign In with Email"
              : mode === "signup"
              ? "Create Account"
              : mode === "magic"
              ? "Send Magic Link"
              : "Send Reset Link"}
          </span>
        </button>

        {mode === "reset" && (
          <button
            type="button"
            onClick={() => switchMode("signin")}
            className="w-full min-h-[44px] sm:min-h-[36px] py-2 text-xs font-bold text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white cursor-pointer rounded-full"
          >
            Back to Sign In
          </button>
        )}
      </form>
    </div>
  );
}
