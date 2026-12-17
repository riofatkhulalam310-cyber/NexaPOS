"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import { createClient } from "@/lib/supabase/server";
import { verifyVerticalActionAccess } from "@/modules/shared/guards";

const variantSchema = z.object({
  productId: z.string().uuid("Produk tidak valid"),
  sku: z.string().trim().max(64).optional().or(z.literal("")),
  barcode: z.string().trim().max(64).optional().or(z.literal("")),
  size: z.string().trim().max(40).optional().or(z.literal("")),
  color: z.string().trim().max(40).optional().or(z.literal("")),
  model: z.string().trim().max(60).optional().or(z.literal("")),
  sellingPriceOverride: z.union([z.coerce.number().min(0), z.literal(""), z.null()]).optional(),
  isActive: z.boolean().default(true),
});

export type RetailActionResult = { ok: true } | { ok: false; error: string };

async function checkBarcodeCollisionWithBaseProducts(
  businessId: string,
  barcode: string | null,
): Promise<boolean> {
  if (!barcode) return false;
  const supabase = await createClient();
  const { count } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("business_id", businessId)
    .eq("barcode", barcode);
  return (count ?? 0) > 0;
}

export async function createProductVariantAction(
  input: z.infer<typeof variantSchema>,
): Promise<RetailActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["retail"],
    [PERMISSIONS.RETAIL_MANAGE, PERMISSIONS.PRODUCTS_MANAGE],
  );
  if (!guard.ok) return guard;

  const parsed = variantSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data varian tidak valid." };
  }

  const businessId = guard.ctx.tenant.business.id;
  const barcode = parsed.data.barcode || null;

  if (await checkBarcodeCollisionWithBaseProducts(businessId, barcode)) {
    return {
      ok: false,
      error: "Barcode varian bertabrakan dengan barcode produk utama. Gunakan barcode unik.",
    };
  }

  const priceOverride =
    parsed.data.sellingPriceOverride === "" || parsed.data.sellingPriceOverride == null
      ? null
      : Number(parsed.data.sellingPriceOverride);

  const supabase = await createClient();
  const { error } = await supabase.from("product_variants").insert({
    business_id: businessId,
    product_id: parsed.data.productId,
    sku: parsed.data.sku || null,
    barcode,
    size: parsed.data.size || null,
    color: parsed.data.color || null,
    model: parsed.data.model || null,
    selling_price_override: priceOverride,
    is_active: parsed.data.isActive,
  });

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "SKU atau barcode varian sudah digunakan di bisnis ini." };
    }
    return { ok: false, error: "Gagal menambahkan varian produk." };
  }

  revalidatePath("/dashboard/retail");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updateProductVariantAction(
  variantId: string,
  input: z.infer<typeof variantSchema>,
): Promise<RetailActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["retail"],
    [PERMISSIONS.RETAIL_MANAGE, PERMISSIONS.PRODUCTS_MANAGE],
  );
  if (!guard.ok) return guard;

  const parsed = variantSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data varian tidak valid." };
  }

  const businessId = guard.ctx.tenant.business.id;
  const barcode = parsed.data.barcode || null;

  if (await checkBarcodeCollisionWithBaseProducts(businessId, barcode)) {
    return {
      ok: false,
      error: "Barcode varian bertabrakan dengan barcode produk utama. Gunakan barcode unik.",
    };
  }

  const priceOverride =
    parsed.data.sellingPriceOverride === "" || parsed.data.sellingPriceOverride == null
      ? null
      : Number(parsed.data.sellingPriceOverride);

  const supabase = await createClient();
  const { error } = await supabase
    .from("product_variants")
    .update({
      sku: parsed.data.sku || null,
      barcode,
      size: parsed.data.size || null,
      color: parsed.data.color || null,
      model: parsed.data.model || null,
      selling_price_override: priceOverride,
      is_active: parsed.data.isActive,
    })
    .eq("id", variantId)
    .eq("business_id", businessId);

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "SKU atau barcode varian sudah digunakan varian lain." };
    }
    return { ok: false, error: "Gagal memperbarui varian produk." };
  }

  revalidatePath("/dashboard/retail");
  return { ok: true };
}

export async function deleteProductVariantAction(variantId: string): Promise<RetailActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["retail"],
    [PERMISSIONS.RETAIL_MANAGE, PERMISSIONS.PRODUCTS_MANAGE],
  );
  if (!guard.ok) return guard;

  const supabase = await createClient();
  const { error } = await supabase
    .from("product_variants")
    .delete()
    .eq("id", variantId)
    .eq("business_id", guard.ctx.tenant.business.id);

  if (error) {
    return { ok: false, error: "Gagal menghapus varian produk." };
  }

  revalidatePath("/dashboard/retail");
  revalidatePath("/dashboard");
  return { ok: true };
}
