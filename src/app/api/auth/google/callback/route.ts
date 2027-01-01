import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/utils/supabase/server";

const OAUTH_COOKIE_NAME = "bw_google_oauth";

interface StoredOAuthState {
  state: string;
  rawNonce: string;
  next: string;
}

function sanitizeNextPath(rawNext: unknown): string {
  if (
    typeof rawNext !== "string" ||
    !rawNext.startsWith("/") ||
    rawNext.startsWith("//") ||
    rawNext.startsWith("/login")
  ) {
    return "/";
  }
  return rawNext;
}

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function clearOAuthCookie(response: NextResponse) {
  response.cookies.set(OAUTH_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const searchParams = request.nextUrl.searchParams;
  const googleError = searchParams.get("error");
  const code = searchParams.get("code");
  const returnedState = searchParams.get("state");

  const rawCookie = request.cookies.get(OAUTH_COOKIE_NAME)?.value;
  let stored: StoredOAuthState | null = null;
  if (rawCookie) {
    try {
      const parsed = JSON.parse(rawCookie) as Partial<StoredOAuthState>;
      if (
        typeof parsed.state === "string" &&
        typeof parsed.rawNonce === "string"
      ) {
        stored = {
          state: parsed.state,
          rawNonce: parsed.rawNonce,
          next: sanitizeNextPath(parsed.next),
        };
      }
    } catch {
      stored = null;
    }
  }

  const nextPath = stored?.next ?? "/";

  // User dismissed or cancelled Google consent screen
  if (googleError) {
    const dest =
      googleError === "access_denied"
        ? `${origin}${nextPath}`
        : `${origin}/login?error=auth_failed`;
    const res = NextResponse.redirect(dest);
    clearOAuthCookie(res);
    return res;
  }

  if (!code || !returnedState || !stored || !safeCompare(returnedState, stored.state)) {
    console.error("Google OAuth callback state mismatch or missing code.");
    const res = NextResponse.redirect(`${origin}/login?error=auth_failed`);
    clearOAuthCookie(res);
    return res;
  }

  const clientId = (
    process.env.GOOGLE_CLIENT_ID ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    ""
  ).trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();

  if (!clientId || !clientSecret) {
    console.error("Google OAuth callback called without GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET.");
    const res = NextResponse.redirect(`${origin}/login?error=auth_failed`);
    clearOAuthCookie(res);
    return res;
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      const errBody = await tokenRes.text();
      console.error("Google token exchange failed:", tokenRes.status, errBody);
      const res = NextResponse.redirect(`${origin}/login?error=auth_failed`);
      clearOAuthCookie(res);
      return res;
    }

    const tokenJson = (await tokenRes.json()) as { id_token?: string };
    if (!tokenJson.id_token) {
      console.error("Google token response did not include id_token.");
      const res = NextResponse.redirect(`${origin}/login?error=auth_failed`);
      clearOAuthCookie(res);
      return res;
    }

    const supabase = await createClient();
    const { error: signInErr } = await supabase.auth.signInWithIdToken({
      provider: "google",
      token: tokenJson.id_token,
      nonce: stored.rawNonce,
    });

    if (signInErr) {
      console.error("Supabase signInWithIdToken error:", signInErr);
      const res = NextResponse.redirect(`${origin}/login?error=auth_failed`);
      clearOAuthCookie(res);
      return res;
    }

    const successRes = NextResponse.redirect(`${origin}${nextPath}`);
    clearOAuthCookie(successRes);
    return successRes;
  } catch (err) {
    console.error("Unexpected Google OAuth callback error:", err);
    const res = NextResponse.redirect(`${origin}/login?error=auth_failed`);
    clearOAuthCookie(res);
    return res;
  }
}
