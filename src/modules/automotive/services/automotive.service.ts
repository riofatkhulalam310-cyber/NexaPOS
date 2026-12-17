import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export type VehicleRow = Tables<"customer_vehicles"> & {
  customer_name: string | null;
};

export type AutoCatalogItem = {
  id: string;
  name: string;
  price: number;
  kind: "service" | "part";
};

export type AutoOrderView = {
  id: string;
  order_number: string;
  status: string;
  grand_total: number;
  notes: string | null;
  plate_number: string | null;
  mechanic_name: string | null;
  created_at: string;
  items: { id: string; item_name_snapshot: string; quantity: number; unit_price: number; subtotal: number }[];
};

export async function getAutomotiveWorkspaceData(businessId: string, branchId: string): Promise<{
  vehicles: VehicleRow[];
  customers: { id: string; name: string }[];
  catalog: AutoCatalogItem[];
  orders: AutoOrderView[];
}> {
  const supabase = await createClient();

  const [{ data: vehData }, { data: custData }, { data: svcData }, { data: partData }, { data: ordData }] =
    await Promise.all([
      supabase
        .from("customer_vehicles")
        .select("*")
        .eq("business_id", businessId)
        .order("created_at", { ascending: false }),
      supabase
        .from("customers")
        .select("id, name")
        .eq("business_id", businessId)
        .order("name", { ascending: true })
        .limit(200),
      supabase
        .from("business_services")
        .select("id, name, price")
        .eq("business_id", businessId)
        .eq("is_active", true)
        .order("name", { ascending: true }),
      supabase
        .from("products")
        .select("id, name, selling_price")
        .eq("business_id", businessId)
        .eq("is_active", true)
        .order("name", { ascending: true }),
      supabase
        .from("business_orders")
        .select("id, order_number, status, grand_total, notes, metadata, created_at")
        .eq("business_id", businessId)
        .eq("branch_id", branchId)
        .eq("order_type", "automotive")
        .order("created_at", { ascending: false })
        .limit(60),
    ]);

  const customers = custData ?? [];
  const custMap = new Map(customers.map((c) => [c.id, c.name]));

  const vehicles: VehicleRow[] = (vehData ?? []).map((v) => ({
    ...v,
    customer_name: v.customer_id ? custMap.get(v.customer_id) ?? null : null,
  }));

  const catalog: AutoCatalogItem[] = [
    ...(svcData ?? []).map((s) => ({ id: s.id, name: s.name, price: Number(s.price), kind: "service" as const })),
    ...(partData ?? []).map((p) => ({ id: p.id, name: p.name, price: Number(p.selling_price), kind: "part" as const })),
  ];

  const rawOrders = ordData ?? [];
  if (rawOrders.length === 0) {
    return { vehicles, customers, catalog, orders: [] };
  }

  const { data: itemsData } = await supabase
    .from("business_order_items")
    .select("id, order_id, item_name_snapshot, quantity, unit_price, subtotal")
    .eq("business_id", businessId)
    .in("order_id", rawOrders.map((o) => o.id));

  const itemMap = new Map<string, AutoOrderView["items"]>();
  for (const it of itemsData ?? []) {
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

  const orders: AutoOrderView[] = rawOrders.map((o) => {
    const meta = (o.metadata && typeof o.metadata === "object" && !Array.isArray(o.metadata)
      ? o.metadata
      : {}) as Record<string, unknown>;
    return {
      id: o.id,
      order_number: o.order_number,
      status: o.status,
      grand_total: Number(o.grand_total),
      notes: o.notes,
      plate_number: typeof meta.plate_number === "string" ? meta.plate_number : null,
      mechanic_name: typeof meta.mechanic_name === "string" ? meta.mechanic_name : null,
      created_at: o.created_at,
      items: itemMap.get(o.id) ?? [],
    };
  });

  return { vehicles, customers, catalog, orders };
}
