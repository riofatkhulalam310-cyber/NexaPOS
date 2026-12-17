import { createClient } from "@/lib/supabase/server";
import type { CustomerType, Tables } from "@/types/database";

export type CustomerRow = Tables<"customers">;

export type CustomerOrderSummary = {
  id: string;
  order_number: string;
  order_type: string;
  status: string;
  grand_total: number;
  created_at: string;
};

export async function listBusinessCustomers(businessId: string): Promise<CustomerRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .eq("business_id", businessId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (error || !data) return [];
  return data;
}

export async function listRecentCustomerOrders(
  businessId: string,
  customerIds: readonly string[],
): Promise<Record<string, CustomerOrderSummary[]>> {
  if (customerIds.length === 0) return {};
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("business_orders")
    .select("id, customer_id, order_number, order_type, status, grand_total, created_at")
    .eq("business_id", businessId)
    .in("customer_id", [...customerIds])
    .order("created_at", { ascending: false })
    .limit(200);

  if (error || !data) return {};

  const map: Record<string, CustomerOrderSummary[]> = {};
  for (const row of data) {
    if (!row.customer_id) continue;
    const list = map[row.customer_id] ?? [];
    list.push({
      id: row.id,
      order_number: row.order_number,
      order_type: row.order_type,
      status: row.status,
      grand_total: Number(row.grand_total),
      created_at: row.created_at,
    });
    map[row.customer_id] = list;
  }
  return map;
}

export const CUSTOMER_TYPE_LABELS: Record<CustomerType, string> = {
  regular: "Regular",
  vip: "VIP",
  wholesale: "Wholesale",
};
