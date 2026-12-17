import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { isSupabaseConfigured } from "@/lib/env";
import { getSafeRedirectPath } from "@/lib/supabase/auth-errors";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_TYPES: readonly EmailOtpType[] = [
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
];

/**
 * Handles token_hash confirmation links sent by Supabase Auth email templates
 * (e.g., `/auth/confirm?token_hash=...&type=recovery&next=/reset-password`).
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const typeParam = searchParams.get("type");
  const fallbackNext = typeParam === "recovery" ? "/reset-password" : "/dashboard";
  const next = getSafeRedirectPath(searchParams.get("next"), fallbackNext);

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=supabase_not_configured`);
  }

  if (tokenHash && typeParam && ALLOWED_TYPES.includes(typeParam as EmailOtpType)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({
      type: typeParam as EmailOtpType,
      token_hash: tokenHash,
    });

    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=link_expired`);
}
