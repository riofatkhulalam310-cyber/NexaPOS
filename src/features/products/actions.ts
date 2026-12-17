"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import type { ActionResult } from "@/features/auth/actions";
import { isSupabaseConfigured } from "@/lib/env";
import { mapDatabaseError } from "@/lib/supabase/auth-errors";
import { createClient } from "@/lib/supabase/server";
import { resolveActiveTenant } from "@/services/tenant.service";

const productInputSchema = z.object({
  name: z.string().trim().min(1, "Nama produk wajib diisi.").max(160),
  sku: z.string().trim().max(40).optional().or(z.literal("")),
  barcode: z.string().trim().max(64).optional().or(z.literal("")),
  category: z.string().trim().min(1, "Kategori produk wajib diisi.").max(60),
  sellingPrice: z.coerce.number().min(0, "Harga jual tidak boleh negatif.").max(999_999_999_999),
  imageUrl: z
    .url("URL gambar tidak valid.")
    .refine((u) => u.startsWith("https://") || u.startsWith("http://"), "URL gambar harus http:// atau https://.")
    .optional()
    .or(z.literal("")),
  isActive: z.boolean().default(true),
});

export type ProductFormInput = z.input<typeof productInputSchema>;

async function requireProductManager() {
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

  if (!resolved.active.permissions.includes(PERMISSIONS.PRODUCTS_MANAGE)) {
    return { ok: false as const, error: "Anda tidak memiliki izin untuk mengelola katalog produk." };
  }

  return { ok: true as const, supabase, tenant: resolved.active };
}

export async function createProductAction(input: ProductFormInput): Promise<ActionResult<{ productId: string }>> {
  const parsed = productInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data produk tidak valid." };
  }

  const ctx = await requireProductManager();
  if (!ctx.ok) return { ok: false, error: ctx.error };

  const { data, error } = await ctx.supabase
    .from("products")
    .insert({
      business_id: ctx.tenant.business.id,
      name: parsed.data.name,
      sku: parsed.data.sku ? parsed.data.sku.trim().toUpperCase() : null,
      barcode: parsed.data.barcode ? parsed.data.barcode.trim() : null,
      category: parsed.data.category,
      selling_price: parsed.data.sellingPrice,
      image_url: parsed.data.imageUrl ? parsed.data.imageUrl.trim() : null,
      is_active: parsed.data.isActive,
    })
    .select("id")
    .single();

  if (error) return { ok: false, error: mapDatabaseError(error) };

  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard/pos");
  revalidatePath("/dashboard");
  return { ok: true, message: `Produk "${parsed.data.name}" berhasil ditambahkan.`, data: { productId: data.id } };
}

export async function updateProductAction(productId: string, input: ProductFormInput): Promise<ActionResult> {
  const parsed = productInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data produk tidak valid." };
  }

  const ctx = await requireProductManager();
  if (!ctx.ok) return { ok: false, error: ctx.error };

  const { error } = await ctx.supabase
    .from("products")
    .update({
      name: parsed.data.name,
      sku: parsed.data.sku ? parsed.data.sku.trim().toUpperCase() : null,
      barcode: parsed.data.barcode ? parsed.data.barcode.trim() : null,
      category: parsed.data.category,
      selling_price: parsed.data.sellingPrice,
      image_url: parsed.data.imageUrl ? parsed.data.imageUrl.trim() : null,
      is_active: parsed.data.isActive,
    })
    .eq("id", productId)
    .eq("business_id", ctx.tenant.business.id);

  if (error) return { ok: false, error: mapDatabaseError(error) };

  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard/pos");
  return { ok: true, message: "Produk berhasil diperbarui." };
}

export async function toggleProductStatusAction(productId: string, nextActive: boolean): Promise<ActionResult> {
  const ctx = await requireProductManager();
  if (!ctx.ok) return { ok: false, error: ctx.error };

  const { error } = await ctx.supabase
    .from("products")
    .update({ is_active: nextActive })
    .eq("id", productId)
    .eq("business_id", ctx.tenant.business.id);

  if (error) return { ok: false, error: mapDatabaseError(error) };

  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard/pos");
  return { ok: true, message: nextActive ? "Produk diaktifkan." : "Produk dinonaktifkan." };
}

export async function deleteProductAction(productId: string): Promise<ActionResult> {
  const ctx = await requireProductManager();
  if (!ctx.ok) return { ok: false, error: ctx.error };

  const { error } = await ctx.supabase
    .from("products")
    .delete()
    .eq("id", productId)
    .eq("business_id", ctx.tenant.business.id);

  if (error) return { ok: false, error: mapDatabaseError(error) };

  revalidatePath("/dashboard/products");
  revalidatePath("/dashboard/pos");
  revalidatePath("/dashboard");
  return { ok: true, message: "Produk berhasil dihapus." };
}
