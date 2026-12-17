import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import { requireAuth, type AuthenticatedUser } from "@/services/auth.service";
import type { BusinessType, Database, Json } from "@/types/database";
import type { BranchSummary, TenantContext } from "@/types/tenant";

type Client = SupabaseClient<Database>;

export const ACTIVE_BUSINESS_COOKIE = "nexapos_business_id";
export const ACTIVE_BRANCH_COOKIE = "nexapos_branch_id";

export type MembershipSummary = {
  memberId: string;
  status: Database["public"]["Enums"]["member_status"];
  business: {
    id: string;
    name: string;
    slug: string;
    business_type: BusinessType;
    email: string | null;
    phone: string | null;
    address: string | null;
    currency: string;
    timezone: string;
    logo_url: string | null;
    owner_id: string;
  };
  role: { id: string; key: string; name: string };
};

export type CreateBusinessInput = {
  name: string;
  slug: string;
  businessType: BusinessType;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  currency?: string;
  timezone?: string;
  logoUrl?: string | null;
  settings?: Json;
};

/**
 * Lists all active businesses the signed-in user belongs to.
 * Relies on PostgreSQL RLS: the query can only ever return the caller's own memberships.
 */
export async function listMyMemberships(supabase: Client, userId: string): Promise<MembershipSummary[]> {
  const { data, error } = await supabase
    .from("business_members")
    .select(
      "id, status, business:businesses!inner(id, name, slug, business_type, email, phone, address, currency, timezone, logo_url, owner_id), role:roles!inner(id, key, name)",
    )
    .eq("user_id", userId)
    .eq("status", "active")
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Failed to load memberships: ${error.message}`);

  return (data ?? []).map((row) => ({
    memberId: row.id,
    status: row.status,
    business: row.business,
    role: row.role,
  }));
}

/**
 * Resolves the active tenant + branch context for the authenticated user on the server.
 * Validates both business membership and branch ownership strictly against PostgreSQL RLS —
 * ignores any forged or cross-tenant cookie values.
 */
export const resolveActiveTenant = cache(
  async (
    userId: string,
  ): Promise<{ active: TenantContext; memberships: MembershipSummary[] } | null> => {
    const supabase = await createClient();
    const memberships = await listMyMemberships(supabase, userId);

    if (memberships.length === 0) return null;

    const cookieStore = await cookies();
    const preferredBusinessId = cookieStore.get(ACTIVE_BUSINESS_COOKIE)?.value;
    const selected = memberships.find((m) => m.business.id === preferredBusinessId) ?? memberships[0]!;

    const [branchesRes, restrictedBranchesRes, permsRes, settingsRes] = await Promise.all([
      supabase
        .from("branches")
        .select("id, name, code, address, is_main")
        .eq("business_id", selected.business.id)
        .eq("is_active", true)
        .order("is_main", { ascending: false })
        .order("created_at", { ascending: true }),
      supabase
        .from("member_branches")
        .select("branch_id")
        .eq("business_id", selected.business.id)
        .eq("member_id", selected.memberId),
      supabase
        .from("role_permissions")
        .select("permission_key")
        .eq("role_id", selected.role.id),
      supabase
        .from("business_settings")
        .select("settings")
        .eq("business_id", selected.business.id)
        .maybeSingle(),
    ]);

    const allBranches: BranchSummary[] = branchesRes.data ?? [];
    const restrictedIds = (restrictedBranchesRes.data ?? []).map((r) => r.branch_id);

    // If `member_branches` has rows for this member, restrict access strictly to those branches.
    // Empty `member_branches` means access to all branches of the active business.
    const allowedBranches =
      restrictedIds.length > 0
        ? allBranches.filter((b) => restrictedIds.includes(b.id))
        : allBranches;

    const preferredBranchId = cookieStore.get(ACTIVE_BRANCH_COOKIE)?.value;
    const activeBranch =
      allowedBranches.find((b) => b.id === preferredBranchId) ?? allowedBranches[0] ?? null;

    const active: TenantContext = {
      business: selected.business,
      branch: activeBranch,
      branches: allowedBranches,
      role: selected.role,
      isOwner: selected.business.owner_id === userId || selected.role.key === "owner",
      permissions: (permsRes.data ?? []).map((p) => p.permission_key),
      memberStatus: selected.status,
      settings: settingsRes.data?.settings ?? null,
    };

    return { active, memberships };
  },
);

/**
 * Authoritative server-side guard for dashboard and business-scoped pages.
 * 1. Unauthenticated -> redirect `/login`
 * 2. Authenticated without a business -> redirect `/onboarding`
 * 3. Authenticated with business -> returns verified user + tenant context
 */
export async function requireBusinessContext(): Promise<{
  user: AuthenticatedUser;
  tenant: TenantContext;
  memberships: MembershipSummary[];
}> {
  const user = await requireAuth("/dashboard");
  const resolved = await resolveActiveTenant(user.id);

  if (!resolved) {
    redirect("/onboarding");
  }

  return {
    user,
    tenant: resolved.active,
    memberships: resolved.memberships,
  };
}

/** Atomically creates a business + default roles + owner membership + main branch + settings. */
export async function createBusiness(supabase: Client, input: CreateBusinessInput): Promise<string> {
  const { data, error } = await supabase.rpc("create_business", {
    p_name: input.name,
    p_slug: input.slug,
    p_business_type: input.businessType,
    p_email: input.email ?? null,
    p_phone: input.phone ?? null,
    p_address: input.address ?? null,
    p_currency: input.currency ?? "IDR",
    p_timezone: input.timezone ?? "Asia/Jakarta",
    p_logo_url: input.logoUrl ?? null,
    p_settings: input.settings ?? {},
  });

  if (error) {
    throw error;
  }

  return data;
}
