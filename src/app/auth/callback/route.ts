import { NextResponse } from "next/server";

import { isSupabaseConfigured } from "@/lib/env";
import { getSafeRedirectPath } from "@/lib/supabase/auth-errors";
import { createClient } from "@/lib/supabase/server";

/**
 * OAuth / PKCE callback handler for email verification and password recovery links.
 * Exchanges the one-time `code` for an HTTP cookie-backed Supabase session.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = getSafeRedirectPath(searchParams.get("next"), "/dashboard");

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=supabase_not_configured`);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
