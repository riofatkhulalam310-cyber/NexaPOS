import { redirect } from "next/navigation";

import type { PermissionKey } from "@/config/permissions";
import { requireBusinessContext } from "@/services/tenant.service";
import type { BusinessType } from "@/types/database";

/**
 * Authoritative server-side guard for vertical routes.
 * Enforces BOTH `business_type` match AND optional RBAC permission(s)
 * so businesses cannot access another vertical's module via direct URL.
 */
export async function requireVerticalPageAccess(
  allowedBusinessTypes: readonly BusinessType[],
  requiredPermissions?: readonly PermissionKey[],
) {
  const ctx = await requireBusinessContext();

  if (!allowedBusinessTypes.includes(ctx.tenant.business.business_type)) {
    redirect("/dashboard?notice=module_not_enabled");
  }

  if (requiredPermissions && requiredPermissions.length > 0) {
    const allowed = requiredPermissions.some((p) => ctx.tenant.permissions.includes(p));
    if (!allowed) {
      redirect("/dashboard?notice=insufficient_permission");
    }
  }

  return ctx;
}

/**
 * Authoritative server-side guard for vertical Server Actions.
 * Returns `{ ok: false, error }` instead of redirecting.
 */
export async function verifyVerticalActionAccess(
  allowedBusinessTypes: readonly BusinessType[],
  requiredPermissions: readonly PermissionKey[],
) {
  const ctx = await requireBusinessContext();

  if (!allowedBusinessTypes.includes(ctx.tenant.business.business_type)) {
    return {
      ok: false as const,
      error: "Modul ini tidak aktif untuk kategori bisnis Anda.",
    };
  }

  const allowed = requiredPermissions.some((p) => ctx.tenant.permissions.includes(p));
  if (!allowed) {
    return {
      ok: false as const,
      error: "Anda tidak memiliki izin untuk operasi ini.",
    };
  }

  return { ok: true as const, ctx };
}
