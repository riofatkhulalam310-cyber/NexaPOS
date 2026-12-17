import type { PermissionKey } from "@/config/permissions";
import type { TenantContext } from "@/types/tenant";

/**
 * UI-level permission check against an already-resolved tenant context.
 * Never rely on this for security — RLS in Postgres is authoritative.
 */
export function can(ctx: Pick<TenantContext, "permissions"> | null, permission: PermissionKey): boolean {
  return ctx?.permissions.includes(permission) ?? false;
}
