"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import type { ActionResult } from "@/features/auth/actions";
import { isSupabaseConfigured } from "@/lib/env";
import { mapDatabaseError } from "@/lib/supabase/auth-errors";
import { createClient } from "@/lib/supabase/server";
import { resolveActiveTenant } from "@/services/tenant.service";

const updateMemberAccessSchema = z.object({
  memberId: z.uuid("ID anggota tidak valid."),
  roleId: z.uuid("ID peran tidak valid."),
  status: z.enum(["active", "suspended", "invited"]),
  /** Empty array means unrestricted access to all branches of the business. */
  branchIds: z.array(z.uuid()).max(100),
});

export type UpdateMemberAccessInput = z.infer<typeof updateMemberAccessSchema>;

/**
 * Updates an existing business member's role, status, and branch assignments.
 * Enforces strict server-side RBAC + anti-privilege-escalation checks on top of PostgreSQL RLS:
 *  - Caller must have `members.manage`
 *  - Caller cannot modify their own membership (prevents self-escalation)
 *  - Business Owner cannot be modified or downgraded
 *  - `owner` role cannot be assigned via this action
 *  - Target role & all branchIds must belong strictly to the active business
 */
export async function updateEmployeeAccessAction(input: UpdateMemberAccessInput): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Konfigurasi Supabase belum tersedia." };
  }

  const parsed = updateMemberAccessSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data anggota tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesi Anda telah berakhir. Silakan masuk kembali." };

  const resolved = await resolveActiveTenant(user.id);
  if (!resolved) return { ok: false, error: "Ruang kerja bisnis tidak ditemukan." };

  const tenant = resolved.active;
  if (!tenant.permissions.includes(PERMISSIONS.MEMBERS_MANAGE)) {
    return { ok: false, error: "Anda tidak memiliki izin untuk mengelola anggota tim." };
  }

  const businessId = tenant.business.id;

  // Verify target member belongs to active business
  const { data: targetMember } = await supabase
    .from("business_members")
    .select("id, user_id, role_id")
    .eq("id", parsed.data.memberId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (!targetMember) {
    return { ok: false, error: "Anggota tidak ditemukan pada bisnis aktif Anda." };
  }
  if (targetMember.user_id === user.id) {
    return { ok: false, error: "Anda tidak dapat mengubah peran atau status akun Anda sendiri." };
  }
  if (targetMember.user_id === tenant.business.owner_id) {
    return { ok: false, error: "Hak akses pemilik bisnis (Owner) dilindungi dan tidak dapat diubah." };
  }

  // Verify target role belongs to active business and is NOT owner
  const { data: targetRole } = await supabase
    .from("roles")
    .select("id, key")
    .eq("id", parsed.data.roleId)
    .eq("business_id", businessId)
    .maybeSingle();

  if (!targetRole) {
    return { ok: false, error: "Peran tidak ditemukan pada bisnis aktif Anda." };
  }
  if (targetRole.key === "owner") {
    return { ok: false, error: "Peran Owner tidak dapat diberikan melalui pengelolaan anggota." };
  }

  // Verify every requested branchId belongs to the active business
  const uniqueBranchIds = [...new Set(parsed.data.branchIds)];
  if (uniqueBranchIds.length > 0) {
    const { data: validBranches } = await supabase
      .from("branches")
      .select("id")
      .eq("business_id", businessId)
      .in("id", uniqueBranchIds);

    if ((validBranches?.length ?? 0) !== uniqueBranchIds.length) {
      return { ok: false, error: "Satu atau lebih cabang tidak valid untuk bisnis ini." };
    }
  }

  // Update member role & status (enforced by RLS + sync_member_role_key trigger)
  const { error: updateError } = await supabase
    .from("business_members")
    .update({
      role_id: targetRole.id,
      status: parsed.data.status,
    })
    .eq("id", targetMember.id)
    .eq("business_id", businessId);

  if (updateError) {
    return { ok: false, error: mapDatabaseError(updateError) };
  }

  // Sync member_branches assignments
  const { error: delErr } = await supabase
    .from("member_branches")
    .delete()
    .eq("business_id", businessId)
    .eq("member_id", targetMember.id);

  if (delErr) {
    return { ok: false, error: mapDatabaseError(delErr) };
  }

  if (uniqueBranchIds.length > 0) {
    const { error: insErr } = await supabase.from("member_branches").insert(
      uniqueBranchIds.map((branchId) => ({
        business_id: businessId,
        member_id: targetMember.id,
        branch_id: branchId,
      })),
    );
    if (insErr) {
      return { ok: false, error: mapDatabaseError(insErr) };
    }
  }

  revalidatePath("/dashboard/employees");
  return { ok: true, message: "Akses peran dan cabang anggota berhasil diperbarui." };
}
