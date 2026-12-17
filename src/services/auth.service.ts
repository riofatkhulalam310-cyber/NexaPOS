import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import type { ShellUser } from "@/components/layout/user-chip";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export type AuthenticatedUser = ShellUser & {
  id: string;
  avatarUrl: string | null;
  phone: string | null;
};

/**
 * Returns the authenticated user for the current request, or `null`.
 * Uses `getUser()` which validates the JWT against Supabase Auth.
 * Memoized per request so layouts and pages share one auth round-trip.
 */
export const getCurrentUser = cache(async (): Promise<AuthenticatedUser | null> => {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  const authUser = data.user;
  const metaFullName =
    typeof authUser.user_metadata?.full_name === "string" ? authUser.user_metadata.full_name : null;
  const metaAvatar =
    typeof authUser.user_metadata?.avatar_url === "string" ? authUser.user_metadata.avatar_url : null;

  // Fetch profile from PostgreSQL (enforced by RLS: profiles_select_self_or_comember).
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, email, avatar_url, phone")
    .eq("id", authUser.id)
    .maybeSingle();

  // Self-heal profile row if missing (e.g. legacy user or trigger fallback).
  if (!profile) {
    await supabase.from("profiles").upsert(
      {
        id: authUser.id,
        full_name: metaFullName,
        email: authUser.email ?? null,
        avatar_url: metaAvatar,
      },
      { onConflict: "id" },
    );
  }

  return {
    id: authUser.id,
    email: profile?.email ?? authUser.email ?? "",
    fullName: profile?.full_name ?? metaFullName,
    avatarUrl: profile?.avatar_url ?? metaAvatar,
    phone: profile?.phone ?? null,
  };
});

/**
 * Server-side route guard. Redirects unauthenticated visitors to `/login`.
 */
export async function requireAuth(nextPath?: string): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    const query = nextPath ? `?next=${encodeURIComponent(nextPath)}` : "";
    redirect(`/login${query}`);
  }
  return user;
}
