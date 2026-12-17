"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import { createClient } from "@/lib/supabase/server";
import { verifyVerticalActionAccess } from "@/modules/shared/guards";

const unitSchema = z.object({
  productId: z.string().uuid("Produk tidak valid"),
  unitName: z.enum(["pcs", "kg", "gram", "liter", "ml", "dus", "pack"]),
  conversionFactor: z.coerce.number().positive("Faktor konversi harus > 0"),
  unitPrice: z.coerce.number().min(0, "Harga satuan tidak valid"),
  wholesalePrice: z.union([z.coerce.number().min(0), z.literal(""), z.null()]).optional(),
  isWeighable: z.boolean().default(false),
});

export type GroceryActionResult =
  | { ok: true; conversion?: { unit_name: string; base_quantity: number; unit_price: number; line_subtotal: number } }
  | { ok: false; error: string };

export async function createProductUnitAction(
  input: z.infer<typeof unitSchema>,
): Promise<GroceryActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["grocery"],
    [PERMISSIONS.GROCERY_MANAGE, PERMISSIONS.PRODUCTS_MANAGE],
  );
  if (!guard.ok) return guard;

  const parsed = unitSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data satuan tidak valid." };
  }

  const wholesalePrice =
    parsed.data.wholesalePrice === "" || parsed.data.wholesalePrice == null
      ? null
      : Number(parsed.data.wholesalePrice);

  const supabase = await createClient();
  const { error } = await supabase.from("product_units").insert({
    business_id: guard.ctx.tenant.business.id,
    product_id: parsed.data.productId,
    unit_name: parsed.data.unitName,
    conversion_factor: parsed.data.conversionFactor,
    unit_price: parsed.data.unitPrice,
    wholesale_price: wholesalePrice,
    is_weighable: parsed.data.isWeighable,
  });

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Satuan tersebut sudah dikonfigurasi untuk produk ini." };
    }
    return { ok: false, error: "Gagal menyimpan satuan produk." };
  }

  revalidatePath("/dashboard/grocery");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function deleteProductUnitAction(unitId: string): Promise<GroceryActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["grocery"],
    [PERMISSIONS.GROCERY_MANAGE, PERMISSIONS.PRODUCTS_MANAGE],
  );
  if (!guard.ok) return guard;

  const supabase = await createClient();
  const { error } = await supabase
    .from("product_units")
    .delete()
    .eq("id", unitId)
    .eq("business_id", guard.ctx.tenant.business.id);

  if (error) return { ok: false, error: "Gagal menghapus satuan produk." };

  revalidatePath("/dashboard/grocery");
  revalidatePath("/dashboard");
  return { ok: true };
}

/**
 * Live server-side conversion via `convert_grocery_unit_quantity` PostgreSQL RPC.
 */
export async function simulateGroceryConversionAction(input: {
  productId: string;
  unitName: string;
  quantity: number;
}): Promise<GroceryActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["grocery"],
    [PERMISSIONS.GROCERY_MANAGE, PERMISSIONS.PRODUCTS_VIEW, PERMISSIONS.POS_ACCESS],
  );
  if (!guard.ok) return guard;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("convert_grocery_unit_quantity", {
    p_business_id: guard.ctx.tenant.business.id,
    p_product_id: input.productId,
    p_unit_name: input.unitName,
    p_quantity: input.quantity,
  });

  if (error || !data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, error: error?.message ?? "Konversi satuan gagal dihitung server." };
  }

  const raw = data as Record<string, unknown>;
  return {
    ok: true,
    conversion: {
      unit_name: String(raw.unit_name ?? input.unitName),
      base_quantity: Number(raw.base_quantity ?? 0),
      unit_price: Number(raw.unit_price ?? 0),
      line_subtotal: Number(raw.line_subtotal ?? 0),
    },
  };
}
