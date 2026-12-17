"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import { createClient } from "@/lib/supabase/server";
import { verifyVerticalActionAccess } from "@/modules/shared/guards";
import type { CustomerType } from "@/types/database";

const tierSchema = z.object({
  productId: z.string().uuid("Produk tidak valid"),
  minQuantity: z.coerce.number().int().min(1, "Minimum quantity minimal 1"),
  unitPrice: z.coerce.number().min(0, "Harga grosir tidak valid"),
  customerType: z.enum(["regular", "vip", "wholesale"]).default("wholesale"),
  packageName: z.string().trim().max(80).optional().or(z.literal("")),
});

export type WholesaleActionResult =
  | { ok: true; resolvedPrice?: number }
  | { ok: false; error: string };

export async function createWholesaleTierAction(
  input: z.infer<typeof tierSchema>,
): Promise<WholesaleActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["wholesale"],
    [PERMISSIONS.WHOLESALE_MANAGE, PERMISSIONS.PRODUCTS_MANAGE],
  );
  if (!guard.ok) return guard;

  const parsed = tierSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data tingkatan harga tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("wholesale_price_tiers").insert({
    business_id: guard.ctx.tenant.business.id,
    product_id: parsed.data.productId,
    min_quantity: parsed.data.minQuantity,
    unit_price: parsed.data.unitPrice,
    customer_type: parsed.data.customerType,
    package_name: parsed.data.packageName || null,
  });

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Tingkatan min_quantity untuk produk & tipe pelanggan ini sudah ada." };
    }
    return { ok: false, error: "Gagal menyimpan tingkatan harga grosir." };
  }

  revalidatePath("/dashboard/wholesale");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function deleteWholesaleTierAction(tierId: string): Promise<WholesaleActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["wholesale"],
    [PERMISSIONS.WHOLESALE_MANAGE, PERMISSIONS.PRODUCTS_MANAGE],
  );
  if (!guard.ok) return guard;

  const supabase = await createClient();
  const { error } = await supabase
    .from("wholesale_price_tiers")
    .delete()
    .eq("id", tierId)
    .eq("business_id", guard.ctx.tenant.business.id);

  if (error) return { ok: false, error: "Gagal menghapus tingkatan harga." };

  revalidatePath("/dashboard/wholesale");
  revalidatePath("/dashboard");
  return { ok: true };
}

/**
 * Live server-side wholesale tier pricing via `resolve_wholesale_unit_price` PostgreSQL RPC.
 */
export async function simulateWholesalePriceAction(input: {
  productId: string;
  quantity: number;
  customerType: CustomerType;
}): Promise<WholesaleActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["wholesale"],
    [PERMISSIONS.WHOLESALE_MANAGE, PERMISSIONS.PRODUCTS_VIEW, PERMISSIONS.POS_ACCESS],
  );
  if (!guard.ok) return guard;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("resolve_wholesale_unit_price", {
    p_business_id: guard.ctx.tenant.business.id,
    p_product_id: input.productId,
    p_quantity: input.quantity,
    p_customer_type: input.customerType,
  });

  if (error || data === null || data === undefined) {
    return { ok: false, error: error?.message ?? "Gagal menghitung harga grosir di server." };
  }

  return { ok: true, resolvedPrice: Number(data) };
}
