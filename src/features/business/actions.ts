"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { BUSINESS_TYPES } from "@/config/business-types";
import type { ActionResult } from "@/features/auth/actions";
import { isSupabaseConfigured } from "@/lib/env";
import { mapDatabaseError } from "@/lib/supabase/auth-errors";
import { createClient } from "@/lib/supabase/server";
import { resolveActiveTenant } from "@/services/tenant.service";
import type { BusinessType } from "@/types/database";

const ALLOWED_TYPES = BUSINESS_TYPES.map((b) => b.value) as [BusinessType, ...BusinessType[]];
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB

const updateBusinessSchema = z.object({
  name: z.string().trim().min(2, "Nama bisnis minimal 2 karakter.").max(120),
  businessType: z.enum(ALLOWED_TYPES),
  currency: z.string().trim().length(3, "Kode mata uang harus 3 huruf."),
  timezone: z.string().trim().min(2, "Zona waktu wajib dipilih.").max(64),
  email: z.email("Format email bisnis tidak valid.").optional().or(z.literal("")),
  phone: z.string().trim().max(30, "Nomor telepon maksimal 30 karakter.").optional().or(z.literal("")),
  address: z.string().trim().max(300, "Alamat maksimal 300 karakter.").optional().or(z.literal("")),
});

export type UpdateBusinessInput = z.infer<typeof updateBusinessSchema>;

/**
 * Updates core business profile & configuration.
 * Strictly Owner-only — verified on the server AND enforced by PostgreSQL RLS (`businesses_update_owner`).
 */
export async function updateBusinessProfileAction(input: UpdateBusinessInput): Promise<ActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Konfigurasi Supabase belum tersedia." };
  }

  const parsed = updateBusinessSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data bisnis tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesi Anda telah berakhir. Silakan masuk kembali." };

  const resolved = await resolveActiveTenant(user.id);
  if (!resolved) return { ok: false, error: "Ruang kerja bisnis tidak ditemukan." };

  if (!resolved.active.isOwner) {
    return { ok: false, error: "Hanya pemilik bisnis (Owner) yang dapat mengubah pengaturan bisnis." };
  }

  const businessId = resolved.active.business.id;
  const { error } = await supabase
    .from("businesses")
    .update({
      name: parsed.data.name,
      business_type: parsed.data.businessType,
      currency: parsed.data.currency.toUpperCase(),
      timezone: parsed.data.timezone,
      email: parsed.data.email ? parsed.data.email.trim() : null,
      phone: parsed.data.phone ? parsed.data.phone.trim() : null,
      address: parsed.data.address ? parsed.data.address.trim() : null,
    })
    .eq("id", businessId);

  if (error) {
    return { ok: false, error: mapDatabaseError(error) };
  }

  // Keep business_settings JSONB in sync with currency & timezone.
  const currentSettings =
    resolved.active.settings && typeof resolved.active.settings === "object" && !Array.isArray(resolved.active.settings)
      ? resolved.active.settings
      : {};

  await supabase
    .from("business_settings")
    .update({
      settings: {
        ...currentSettings,
        currency: parsed.data.currency.toUpperCase(),
        timezone: parsed.data.timezone,
      },
    })
    .eq("business_id", businessId);

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Profil dan konfigurasi bisnis berhasil disimpan." };
}

/**
 * Uploads a business logo to Supabase Storage (`business-logos/{business_id}/logo.{ext}`)
 * and updates `businesses.logo_url`. Owner-only, validated on server + Storage RLS.
 */
export async function uploadBusinessLogoAction(formData: FormData): Promise<ActionResult<{ logoUrl: string }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Konfigurasi Supabase belum tersedia." };
  }

  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Pilih file gambar logo terlebih dahulu." };
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return { ok: false, error: "Format logo harus PNG, JPG, atau WEBP." };
  }
  if (file.size > MAX_LOGO_BYTES) {
    return { ok: false, error: "Ukuran file logo maksimal 2 MB." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesi Anda telah berakhir. Silakan masuk kembali." };

  const resolved = await resolveActiveTenant(user.id);
  if (!resolved) return { ok: false, error: "Ruang kerja bisnis tidak ditemukan." };
  if (!resolved.active.isOwner) {
    return { ok: false, error: "Hanya pemilik bisnis (Owner) yang dapat mengunggah logo bisnis." };
  }

  const businessId = resolved.active.business.id;
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const storagePath = `${businessId}/logo.${ext}`;

  const arrayBuffer = await file.arrayBuffer();
  const { error: uploadError } = await supabase.storage
    .from("business-logos")
    .upload(storagePath, arrayBuffer, {
      contentType: file.type,
      upsert: true,
    });

  if (uploadError) {
    return { ok: false, error: "Gagal mengunggah logo ke penyimpanan. Pastikan ukuran & format gambar valid." };
  }

  const { data: publicData } = supabase.storage.from("business-logos").getPublicUrl(storagePath);
  const versionedUrl = `${publicData.publicUrl}?v=${Date.now()}`;

  const { error: dbError } = await supabase
    .from("businesses")
    .update({ logo_url: versionedUrl })
    .eq("id", businessId);

  if (dbError) {
    return { ok: false, error: mapDatabaseError(dbError) };
  }

  revalidatePath("/dashboard", "layout");
  return {
    ok: true,
    message: "Logo bisnis berhasil diperbarui.",
    data: { logoUrl: versionedUrl },
  };
}
