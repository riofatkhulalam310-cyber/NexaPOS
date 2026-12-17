import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export type GroceryProductOption = {
  id: string;
  name: string;
  sku: string | null;
  selling_price: number;
};

export type GroceryUnitRow = Tables<"product_units"> & {
  product_name: string;
};

export async function getGroceryWorkspaceData(businessId: string): Promise<{
  products: GroceryProductOption[];
  units: GroceryUnitRow[];
}> {
  const supabase = await createClient();

  const [{ data: productsData }, { data: unitsData }] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, sku, selling_price")
      .eq("business_id", businessId)
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("product_units")
      .select("*")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false }),
  ]);

  const products: GroceryProductOption[] = (productsData ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    sku: p.sku,
    selling_price: Number(p.selling_price),
  }));

  const prodMap = new Map(products.map((p) => [p.id, p.name]));
  const units: GroceryUnitRow[] = (unitsData ?? []).map((u) => ({
    ...u,
    conversion_factor: Number(u.conversion_factor),
    unit_price: Number(u.unit_price),
    wholesale_price: u.wholesale_price !== null ? Number(u.wholesale_price) : null,
    product_name: prodMap.get(u.product_id) ?? "Produk",
  }));

  return { products, units };
}
