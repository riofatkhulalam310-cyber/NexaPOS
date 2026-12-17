import { createClient } from "@/lib/supabase/server";
import type { FnbTableStatus, Tables } from "@/types/database";

export type FnbTableRow = Tables<"fnb_tables">;

export type FnbOrderItemView = {
  id: string;
  item_name_snapshot: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
};

export type FnbOrderView = {
  id: string;
  order_number: string;
  order_type: string;
  status: string;
  subtotal: number;
  discount_amount: number;
  grand_total: number;
  notes: string | null;
  table_id: string | null;
  table_number: string | null;
  customer_name: string | null;
  created_at: string;
  items: FnbOrderItemView[];
};

export type FnbMenuProduct = {
  id: string;
  name: string;
  category: string;
  selling_price: number;
  image_url: string | null;
};

export type PublicQrMenuPayload = {
  business_name: string;
  branch_name: string;
  table_number: string;
  area: string;
  currency: string;
  products: FnbMenuProduct[];
};

export async function listFnbTables(businessId: string, branchId: string): Promise<FnbTableRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("fnb_tables")
    .select("*")
    .eq("business_id", businessId)
    .eq("branch_id", branchId)
    .order("table_number", { ascending: true });

  if (error || !data) return [];
  return data;
}

export async function listFnbOrders(businessId: string, branchId: string): Promise<FnbOrderView[]> {
  const supabase = await createClient();
  const { data: orders, error } = await supabase
    .from("business_orders")
    .select("id, order_number, order_type, status, subtotal, discount_amount, grand_total, notes, table_id, metadata, created_at")
    .eq("business_id", businessId)
    .eq("branch_id", branchId)
    .in("order_type", ["fnb_dine_in", "fnb_qr", "fnb_takeaway"])
    .order("created_at", { ascending: false })
    .limit(60);

  if (error || !orders || orders.length === 0) return [];

  const orderIds = orders.map((o) => o.id);
  const tableIds = Array.from(new Set(orders.map((o) => o.table_id).filter(Boolean) as string[]));

  const [{ data: items }, { data: tables }] = await Promise.all([
    supabase
      .from("business_order_items")
      .select("id, order_id, item_name_snapshot, quantity, unit_price, subtotal")
      .eq("business_id", businessId)
      .in("order_id", orderIds),
    tableIds.length > 0
      ? supabase.from("fnb_tables").select("id, table_number").in("id", tableIds)
      : Promise.resolve({ data: [] as { id: string; table_number: string }[] }),
  ]);

  const tableMap = new Map((tables ?? []).map((t) => [t.id, t.table_number]));
  const itemMap = new Map<string, FnbOrderItemView[]>();
  for (const it of items ?? []) {
    const list = itemMap.get(it.order_id) ?? [];
    list.push({
      id: it.id,
      item_name_snapshot: it.item_name_snapshot,
      quantity: Number(it.quantity),
      unit_price: Number(it.unit_price),
      subtotal: Number(it.subtotal),
    });
    itemMap.set(it.order_id, list);
  }

  return orders.map((o) => {
    const meta = (o.metadata && typeof o.metadata === "object" && !Array.isArray(o.metadata)
      ? o.metadata
      : {}) as Record<string, unknown>;
    return {
      id: o.id,
      order_number: o.order_number,
      order_type: o.order_type,
      status: o.status,
      subtotal: Number(o.subtotal),
      discount_amount: Number(o.discount_amount),
      grand_total: Number(o.grand_total),
      notes: o.notes,
      table_id: o.table_id,
      table_number: (o.table_id ? tableMap.get(o.table_id) : null) ?? (typeof meta.table_number === "string" ? meta.table_number : null),
      customer_name: typeof meta.customer_name === "string" ? meta.customer_name : null,
      created_at: o.created_at,
      items: itemMap.get(o.id) ?? [],
    };
  });
}

export async function listActiveFnbProducts(businessId: string): Promise<FnbMenuProduct[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("id, name, category, selling_price, image_url")
    .eq("business_id", businessId)
    .eq("is_active", true)
    .order("category", { ascending: true })
    .order("name", { ascending: true });

  if (error || !data) return [];
  return data.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    selling_price: Number(p.selling_price),
    image_url: p.image_url,
  }));
}

export async function getPublicQrMenu(qrToken: string): Promise<PublicQrMenuPayload | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_qr_menu", {
    p_qr_token: qrToken,
  });

  if (error || !data || typeof data !== "object" || Array.isArray(data)) {
    return null;
  }

  const raw = data as Record<string, unknown>;
  const rawProducts = Array.isArray(raw.products) ? raw.products : [];
  return {
    business_name: String(raw.business_name ?? ""),
    branch_name: String(raw.branch_name ?? ""),
    table_number: String(raw.table_number ?? ""),
    area: String(raw.area ?? "Main Hall"),
    currency: String(raw.currency ?? "IDR"),
    products: rawProducts.map((p) => {
      const item = p as Record<string, unknown>;
      return {
        id: String(item.id ?? ""),
        name: String(item.name ?? ""),
        category: String(item.category ?? "Menu"),
        selling_price: Number(item.selling_price ?? 0),
        image_url: typeof item.image_url === "string" ? item.image_url : null,
      };
    }),
  };
}

export const FNB_TABLE_STATUS_LABELS: Record<FnbTableStatus, string> = {
  available: "Tersedia",
  occupied: "Terisi",
  reserved: "Dipesan",
  cleaning: "Dibersihkan",
};
