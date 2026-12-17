import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export type LaundryServiceRow = Tables<"business_services">;

export type LaundryCustomerOption = {
  id: string;
  name: string;
  phone: string | null;
};

export type LaundryOrderView = {
  id: string;
  order_number: string;
  status: string;
  grand_total: number;
  notes: string | null;
  customer_name: string | null;
  estimated_ready_at: string | null;
  created_at: string;
  items: { id: string; item_name_snapshot: string; quantity: number; unit_price: number; subtotal: number }[];
  status_logs: { id: string; from_status: string | null; to_status: string; notes: string | null; created_at: string }[];
};

export async function getLaundryWorkspaceData(businessId: string, branchId: string): Promise<{
  services: LaundryServiceRow[];
  customers: LaundryCustomerOption[];
  orders: LaundryOrderView[];
}> {
  const supabase = await createClient();

  const [{ data: svcData }, { data: custData }, { data: ordData }] = await Promise.all([
    supabase
      .from("business_services")
      .select("*")
      .eq("business_id", businessId)
      .order("name", { ascending: true }),
    supabase
      .from("customers")
      .select("id, name, phone")
      .eq("business_id", businessId)
      .order("name", { ascending: true })
      .limit(200),
    supabase
      .from("business_orders")
      .select("id, order_number, status, grand_total, notes, customer_id, metadata, created_at")
      .eq("business_id", businessId)
      .eq("branch_id", branchId)
      .eq("order_type", "laundry")
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  const services = (svcData ?? []).map((s) => ({ ...s, price: Number(s.price) }));
  const customers = custData ?? [];
  const custMap = new Map(customers.map((c) => [c.id, c.name]));
  const rawOrders = ordData ?? [];

  if (rawOrders.length === 0) {
    return { services, customers, orders: [] };
  }

  const orderIds = rawOrders.map((o) => o.id);
  const [{ data: itemsData }, { data: logsData }] = await Promise.all([
    supabase
      .from("business_order_items")
      .select("id, order_id, item_name_snapshot, quantity, unit_price, subtotal")
      .eq("business_id", businessId)
      .in("order_id", orderIds),
    supabase
      .from("business_order_status_logs")
      .select("id, order_id, from_status, to_status, notes, created_at")
      .eq("business_id", businessId)
      .in("order_id", orderIds)
      .order("created_at", { ascending: false }),
  ]);

  const itemMap = new Map<string, LaundryOrderView["items"]>();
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

  const logMap = new Map<string, LaundryOrderView["status_logs"]>();
  for (const lg of logsData ?? []) {
    const list = logMap.get(lg.order_id) ?? [];
    list.push({
      id: lg.id,
      from_status: lg.from_status,
      to_status: lg.to_status,
      notes: lg.notes,
      created_at: lg.created_at,
    });
    logMap.set(lg.order_id, list);
  }

  const orders: LaundryOrderView[] = rawOrders.map((o) => {
    const meta = (o.metadata && typeof o.metadata === "object" && !Array.isArray(o.metadata)
      ? o.metadata
      : {}) as Record<string, unknown>;
    return {
      id: o.id,
      order_number: o.order_number,
      status: o.status,
      grand_total: Number(o.grand_total),
      notes: o.notes,
      customer_name: (o.customer_id ? custMap.get(o.customer_id) : null) ?? (typeof meta.customer_name === "string" ? meta.customer_name : null),
      estimated_ready_at: typeof meta.estimated_ready_at === "string" ? meta.estimated_ready_at : null,
      created_at: o.created_at,
      items: itemMap.get(o.id) ?? [],
      status_logs: logMap.get(o.id) ?? [],
    };
  });

  return { services, customers, orders };
}
