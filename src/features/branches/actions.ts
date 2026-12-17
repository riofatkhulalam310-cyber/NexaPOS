"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import type { ActionResult } from "@/features/auth/actions";
import { isSupabaseConfigured } from "@/lib/env";
import { mapDatabaseError } from "@/lib/supabase/auth-errors";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_BRANCH_COOKIE, resolveActiveTenant } from "@/services/tenant.service";

const branchInputSchema = z.object({
  name: z.string().trim().min(1, "Nama cabang wajib diisi.").max(120),
  code: z
    .string()
    .trim()
    .max(20, "Kode cabang maksimal 20 karakter.")
    .regex(/^[A-Za-z0-9_-]*$/, "Kode cabang hanya boleh huruf, angka, tanda hubung, atau garis bawah.")
    .optional()
    .or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
});

export type BranchFormInput = z.infer<typeof branchInputSchema>;

async function requireBranchManager() {
  if (!isSupabaseConfigured()) {
    return { ok: false as const, error: "Konfigurasi Supabase belum tersedia." };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Sesi Anda telah berakhir. Silakan masuk kembali." };

  const resolved = await resolveActiveTenant(user.id);
  if (!resolved) return { ok: false as const, error: "Ruang kerja bisnis tidak ditemukan." };

  if (!resolved.active.permissions.includes(PERMISSIONS.BRANCHES_MANAGE)) {
    return { ok: false as const, error: "Anda tidak memiliki izin untuk mengelola cabang bisnis ini." };
  }

  return { ok: true as const, supabase, tenant: resolved.active };
}

export async function createBranchAction(input: BranchFormInput): Promise<ActionResult> {
  const parsed = branchInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data cabang tidak valid." };
  }

  const ctx = await requireBranchManager();
  if (!ctx.ok) return { ok: false, error: ctx.error };

  const { error } = await ctx.supabase.from("branches").insert({
    business_id: ctx.tenant.business.id,
    name: parsed.data.name,
    code: parsed.data.code ? parsed.data.code.toUpperCase() : null,
    address: parsed.data.address ? parsed.data.address.trim() : null,
    phone: parsed.data.phone ? parsed.data.phone.trim() : null,
    is_active: true,
    is_main: false,
  });

  if (error) return { ok: false, error: mapDatabaseError(error) };

  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard/branches");
  return { ok: true, message: `Cabang "${parsed.data.name}" berhasil ditambahkan.` };
}

export async function updateBranchAction(branchId: string, input: BranchFormInput): Promise<ActionResult> {
  const parsed = branchInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data cabang tidak valid." };
  }

  const ctx = await requireBranchManager();
  if (!ctx.ok) return { ok: false, error: ctx.error };

  const { error } = await ctx.supabase
    .from("branches")
    .update({
      name: parsed.data.name,
      code: parsed.data.code ? parsed.data.code.toUpperCase() : null,
      address: parsed.data.address ? parsed.data.address.trim() : null,
      phone: parsed.data.phone ? parsed.data.phone.trim() : null,
    })
    .eq("id", branchId)
    .eq("business_id", ctx.tenant.business.id);

  if (error) return { ok: false, error: mapDatabaseError(error) };

  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard/branches");
  return { ok: true, message: "Informasi cabang berhasil diperbarui." };
}

export async function toggleBranchStatusAction(branchId: string, nextActive: boolean): Promise<ActionResult> {
  const ctx = await requireBranchManager();
  if (!ctx.ok) return { ok: false, error: ctx.error };

  // Verify branch belongs to active business and check is_main protection on server.
  const { data: branch } = await ctx.supabase
    .from("branches")
    .select("id, name, is_main")
    .eq("id", branchId)
    .eq("business_id", ctx.tenant.business.id)
    .maybeSingle();

  if (!branch) {
    return { ok: false, error: "Cabang tidak ditemukan pada bisnis aktif Anda." };
  }
  if (branch.is_main && !nextActive) {
    return { ok: false, error: "Cabang utama (Main Branch) tidak dapat dinonaktifkan." };
  }

  const { error } = await ctx.supabase
    .from("branches")
    .update({ is_active: nextActive })
    .eq("id", branchId)
    .eq("business_id", ctx.tenant.business.id);

  if (error) return { ok: false, error: mapDatabaseError(error) };

  if (!nextActive) {
    const cookieStore = await cookies();
    if (cookieStore.get(ACTIVE_BRANCH_COOKIE)?.value === branchId) {
      cookieStore.delete(ACTIVE_BRANCH_COOKIE);
    }
  }

  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard/branches");
  return {
    ok: true,
    message: nextActive ? `Cabang "${branch.name}" diaktifkan.` : `Cabang "${branch.name}" dinonaktifkan.`,
  };
}

export async function deleteBranchAction(branchId: string): Promise<ActionResult> {
  const ctx = await requireBranchManager();
  if (!ctx.ok) return { ok: false, error: ctx.error };

  const { data: branch } = await ctx.supabase
    .from("branches")
    .select("id, name, is_main")
    .eq("id", branchId)
    .eq("business_id", ctx.tenant.business.id)
    .maybeSingle();

  if (!branch) {
    return { ok: false, error: "Cabang tidak ditemukan pada bisnis aktif Anda." };
  }
  if (branch.is_main) {
    return { ok: false, error: "Cabang utama (Main Branch) dilindungi sistem dan tidak dapat dihapus." };
  }

  const { error } = await ctx.supabase
    .from("branches")
    .delete()
    .eq("id", branchId)
    .eq("business_id", ctx.tenant.business.id);

  if (error) return { ok: false, error: mapDatabaseError(error) };

  const cookieStore = await cookies();
  if (cookieStore.get(ACTIVE_BRANCH_COOKIE)?.value === branchId) {
    cookieStore.delete(ACTIVE_BRANCH_COOKIE);
  }

  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard/branches");
  return { ok: true, message: `Cabang "${branch.name}" berhasil dihapus.` };
}
