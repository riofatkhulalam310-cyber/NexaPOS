import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export type WholesaleProductOption = {
  id: string;
  name: string;
  selling_price: number;
};

export type WholesaleTierRow = Tables<"wholesale_price_tiers"> & {
  product_name: string;
  product_base_price: number;
};

export async function getWholesaleWorkspaceData(businessId: string): Promise<{
  products: WholesaleProductOption[];
  tiers: WholesaleTierRow[];
}> {
  const supabase = await createClient();

  const [{ data: prodData }, { data: tierData }] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, selling_price")
      .eq("business_id", businessId)
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("wholesale_price_tiers")
      .select("*")
      .eq("business_id", businessId)
      .order("min_quantity", { ascending: true }),
  ]);

  const products: WholesaleProductOption[] = (prodData ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    selling_price: Number(p.selling_price),
  }));

  const prodMap = new Map(products.map((p) => [p.id, p]));
  const tiers: WholesaleTierRow[] = (tierData ?? []).map((t) => {
    const prod = prodMap.get(t.product_id);
    return {
      ...t,
      unit_price: Number(t.unit_price),
      product_name: prod?.name ?? "Produk",
      product_base_price: prod?.selling_price ?? 0,
    };
  });

  return { products, tiers };
}
