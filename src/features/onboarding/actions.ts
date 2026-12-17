"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";

import { BUSINESS_TYPES } from "@/config/business-types";
import type { ActionResult } from "@/features/auth/actions";
import { isSupabaseConfigured } from "@/lib/env";
import { mapDatabaseError } from "@/lib/supabase/auth-errors";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_BRANCH_COOKIE, ACTIVE_BUSINESS_COOKIE, createBusiness } from "@/services/tenant.service";
import type { BusinessType } from "@/types/database";
import { slugify } from "@/utils/format";

const ALLOWED_BUSINESS_TYPES = BUSINESS_TYPES.map((b) => b.value) as [BusinessType, ...BusinessType[]];

const onboardingSchema = z.object({
  ownerFullName: z.string().trim().min(2, "Nama lengkap minimal 2 karakter.").max(100),
  name: z.string().trim().min(2, "Nama bisnis minimal 2 karakter.").max(120),
  businessType: z.enum(ALLOWED_BUSINESS_TYPES),
  email: z.email("Format email bisnis tidak valid.").optional().or(z.literal("")),
  phone: z.string().trim().max(30, "Nomor telepon terlalu panjang.").optional().or(z.literal("")),
  address: z.string().trim().max(300, "Alamat maksimal 300 karakter.").optional().or(z.literal("")),
  currency: z.string().trim().length(3, "Kode mata uang harus 3 huruf."),
  timezone: z.string().trim().min(2, "Zona waktu wajib dipilih.").max(64),
  logoUrl: z
    .url("URL logo harus berupa tautan http/https yang valid.")
    .refine((u) => u.startsWith("https://") || u.startsWith("http://"), "URL logo harus diawali http:// atau https://.")
    .optional()
    .or(z.literal("")),
});

export type OnboardingPayload = z.infer<typeof onboardingSchema>;

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 6);
}

/**
 * Server-side onboarding submission.
 * Validates session & payload, updates owner profile, atomically creates the
 * business + roles + owner membership + main branch + settings via RPC.
 */
export async function completeOnboardingAction(
  input: OnboardingPayload,
): Promise<ActionResult<{ businessId: string; redirectTo: string }>> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Konfigurasi Supabase (.env.local) belum diatur.",
    };
  }

  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Periksa kembali informasi bisnis Anda.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { ok: false, error: "Sesi Anda telah berakhir. Silakan masuk kembali." };
  }

  // Ensure owner profile has up-to-date full name (without mutating email).
  await supabase
    .from("profiles")
    .update({ full_name: parsed.data.ownerFullName })
    .eq("id", user.id);

  const baseSlug = slugify(parsed.data.name) || `business-${randomSuffix()}`;

  // Retry once with a unique suffix if the generated slug is already taken.
  let businessId: string | null = null;
  let lastError: { code?: string; message?: string } | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const candidateSlug = attempt === 0 ? baseSlug : `${baseSlug.slice(0, 52)}-${randomSuffix()}`;
    try {
      businessId = await createBusiness(supabase, {
        name: parsed.data.name,
        slug: candidateSlug,
        businessType: parsed.data.businessType,
        email: parsed.data.email || null,
        phone: parsed.data.phone || null,
        address: parsed.data.address || null,
        currency: parsed.data.currency.toUpperCase(),
        timezone: parsed.data.timezone,
        logoUrl: parsed.data.logoUrl || null,
        settings: {
          currency: parsed.data.currency.toUpperCase(),
          timezone: parsed.data.timezone,
        },
      });
      lastError = null;
      break;
    } catch (err) {
      const dbErr = err as { code?: string; message?: string };
      lastError = dbErr;
      if (dbErr?.code !== "23505") {
        break;
      }
    }
  }

  if (!businessId) {
    return { ok: false, error: mapDatabaseError(lastError) };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_BUSINESS_COOKIE, businessId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath("/dashboard");
  revalidatePath("/onboarding");

  return {
    ok: true,
    message: "Bisnis Anda berhasil dibuat! Mengarahkan ke dashboard...",
    data: { businessId, redirectTo: "/dashboard" },
  };
}

/**
 * Switches the active business cookie after verifying the caller is an active member
 * of the requested business via PostgreSQL RLS.
 */
export async function switchActiveBusinessAction(businessId: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase belum dikonfigurasi." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Tidak terautentikasi." };
  }

  // Server-side membership check enforced by RLS.
  const { data: membership, error } = await supabase
    .from("business_members")
    .select("business_id")
    .eq("business_id", businessId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (error || !membership) {
    return { ok: false, error: "Anda tidak memiliki akses ke bisnis tersebut." };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_BUSINESS_COOKIE, businessId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  // Reset branch selection so a branch from a previous business never carries over.
  cookieStore.delete(ACTIVE_BRANCH_COOKIE);

  revalidatePath("/dashboard");
  return { ok: true };
}
