import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/utils/supabase/server";

const OAUTH_COOKIE_NAME = "bw_google_oauth";

function sanitizeNextPath(rawNext: string | null): string {
  if (
    !rawNext ||
    !rawNext.startsWith("/") ||
    rawNext.startsWith("//") ||
    rawNext.startsWith("/login")
  ) {
    return "/";
  }
  return rawNext;
}

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const safeNext = sanitizeNextPath(request.nextUrl.searchParams.get("next"));

  const clientId = (
    process.env.GOOGLE_CLIENT_ID ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    ""
  ).trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();

  // Fallback gracefully to Supabase OAuth if GOOGLE_CLIENT_SECRET isn't configured yet
  if (!clientId || !clientSecret) {
    const supabase = await createClient();
    const callbackUrl = `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}`;
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: callbackUrl,
        skipBrowserRedirect: true,
      },
    });
    if (error || !data?.url) {
      return NextResponse.redirect(`${origin}/login?error=auth_failed`);
    }
    return NextResponse.redirect(data.url);
  }

  // Generate CSRF state and OIDC nonce pair (Google receives SHA-256 hex; Supabase verifies rawNonce)
  const state = crypto.randomBytes(24).toString("base64url");
  const rawNonce = crypto.randomBytes(32).toString("base64url");
  const hashedNonce = crypto.createHash("sha256").update(rawNonce).digest("hex");

  const redirectUri = `${origin}/api/auth/google/callback`;
  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", clientId);
  googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("state", state);
  googleAuthUrl.searchParams.set("nonce", hashedNonce);
  googleAuthUrl.searchParams.set("prompt", "select_account");

  const response = NextResponse.redirect(googleAuthUrl.toString());
  response.cookies.set(
    OAUTH_COOKIE_NAME,
    JSON.stringify({ state, rawNonce, next: safeNext }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    }
  );

  return response;
}
