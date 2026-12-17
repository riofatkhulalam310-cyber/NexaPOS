import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export type RetailProductOption = {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  category: string;
  selling_price: number;
  is_active: boolean;
};

export type ProductVariantRow = Tables<"product_variants">;

export type RetailVariantWithProduct = ProductVariantRow & {
  product_name: string;
  product_base_price: number;
  product_category: string;
};

export async function getRetailWorkspaceData(businessId: string): Promise<{
  products: RetailProductOption[];
  variants: RetailVariantWithProduct[];
}> {
  const supabase = await createClient();

  const [{ data: productsData }, { data: variantsData }] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, sku, barcode, category, selling_price, is_active")
      .eq("business_id", businessId)
      .order("name", { ascending: true }),
    supabase
      .from("product_variants")
      .select("*")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false }),
  ]);

  const products: RetailProductOption[] = (productsData ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    sku: p.sku,
    barcode: p.barcode,
    category: p.category,
    selling_price: Number(p.selling_price),
    is_active: p.is_active,
  }));

  const prodMap = new Map(products.map((p) => [p.id, p]));
  const variants: RetailVariantWithProduct[] = (variantsData ?? []).map((v) => {
    const prod = prodMap.get(v.product_id);
    return {
      ...v,
      selling_price_override:
        v.selling_price_override !== null ? Number(v.selling_price_override) : null,
      product_name: prod?.name ?? "Produk",
      product_base_price: prod?.selling_price ?? 0,
      product_category: prod?.category ?? "General",
    };
  });

  return { products, variants };
}
