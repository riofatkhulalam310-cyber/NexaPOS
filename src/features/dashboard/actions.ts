"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import type { ActionResult } from "@/features/auth/actions";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_BRANCH_COOKIE, resolveActiveTenant } from "@/services/tenant.service";

/**
 * Switches the active branch cookie after validating on the server that:
 *  1. The user is authenticated (`supabase.auth.getUser()`).
 *  2. The requested `branchId` belongs to the user's currently active business
 *     and passes any `member_branches` restrictions enforced by RLS.
 */
export async function switchActiveBranchAction(branchId: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Konfigurasi Supabase belum tersedia." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Sesi Anda telah berakhir. Silakan masuk kembali." };
  }

  const resolved = await resolveActiveTenant(user.id);
  if (!resolved) {
    return { ok: false, error: "Ruang kerja bisnis tidak ditemukan." };
  }

  const validBranch = resolved.active.branches.find((b) => b.id === branchId);
  if (!validBranch) {
    return { ok: false, error: "Cabang tidak valid atau bukan bagian dari bisnis aktif Anda." };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_BRANCH_COOKIE, validBranch.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath("/dashboard");
  return { ok: true };
}
