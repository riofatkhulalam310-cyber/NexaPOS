import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { PurchaseOrderStatus, Tables } from "@/types/database";

export type SupplierRow = Tables<"suppliers">;

export type SupplierWithStats = SupplierRow & {
  po_count: number;
  total_purchased: number;
};

export type PurchaseOrderItemView = {
  id: string;
  product_id: string;
  product_name_snapshot: string;
  sku_snapshot: string | null;
  quantity_ordered: number;
  quantity_received: number;
  unit_cost: number;
  subtotal: number;
};

export type PurchaseOrderView = {
  id: string;
  po_number: string;
  status: PurchaseOrderStatus;
  supplier_id: string;
  supplier_name: string;
  branch_id: string;
  subtotal: number;
  discount_amount: number;
  additional_cost: number;
  grand_total: number;
  notes: string | null;
  created_at: string;
  approved_at: string | null;
  received_at: string | null;
  items: PurchaseOrderItemView[];
};

export async function listSuppliersWithStats(businessId: string): Promise<SupplierWithStats[]> {
  const supabase = await createClient();
  const [{ data: suppliers }, { data: pos }] = await Promise.all([
    supabase
      .from("suppliers")
      .select("*")
      .eq("business_id", businessId)
      .order("company_name", { ascending: true }),
    supabase
      .from("purchase_orders")
      .select("supplier_id, grand_total, status")
      .eq("business_id", businessId)
      .neq("status", "cancelled"),
  ]);

  const statsMap = new Map<string, { count: number; total: number }>();
  for (const po of pos ?? []) {
    const curr = statsMap.get(po.supplier_id) ?? { count: 0, total: 0 };
    curr.count += 1;
    curr.total += Number(po.grand_total);
    statsMap.set(po.supplier_id, curr);
  }

  return (suppliers ?? []).map((s) => {
    const st = statsMap.get(s.id) ?? { count: 0, total: 0 };
    return {
      ...s,
      po_count: st.count,
      total_purchased: st.total,
    };
  });
}

export async function getPurchaseOrdersWorkspaceData(businessId: string, branchId: string | null): Promise<{
  suppliers: { id: string; company_name: string }[];
  products: { id: string; name: string; sku: string | null }[];
  purchaseOrders: PurchaseOrderView[];
}> {
  const supabase = await createClient();

  let poQ = supabase
    .from("purchase_orders")
    .select("*")
    .eq("business_id", businessId)
    .order("created_at", { ascending: false })
    .limit(60);

  if (branchId) poQ = poQ.eq("branch_id", branchId);

  const [{ data: supData }, { data: prodData }, { data: poData }] = await Promise.all([
    supabase
      .from("suppliers")
      .select("id, company_name")
      .eq("business_id", businessId)
      .eq("is_active", true)
      .order("company_name", { ascending: true }),
    supabase
      .from("products")
      .select("id, name, sku")
      .eq("business_id", businessId)
      .eq("is_active", true)
      .order("name", { ascending: true }),
    poQ,
  ]);

  const suppliers = supData ?? [];
  const products = prodData ?? [];
  const supMap = new Map(suppliers.map((s) => [s.id, s.company_name]));
  const rawPos = poData ?? [];

  if (rawPos.length === 0) {
    return { suppliers, products, purchaseOrders: [] };
  }

  const { data: itemsData } = await supabase
    .from("purchase_order_items")
    .select("*")
    .eq("business_id", businessId)
    .in("purchase_order_id", rawPos.map((p) => p.id));

  const itemMap = new Map<string, PurchaseOrderItemView[]>();
  for (const it of itemsData ?? []) {
    const list = itemMap.get(it.purchase_order_id) ?? [];
    list.push({
      id: it.id,
      product_id: it.product_id,
      product_name_snapshot: it.product_name_snapshot,
      sku_snapshot: it.sku_snapshot,
      quantity_ordered: it.quantity_ordered,
      quantity_received: it.quantity_received,
      unit_cost: Number(it.unit_cost),
      subtotal: Number(it.subtotal),
    });
    itemMap.set(it.purchase_order_id, list);
  }

  const purchaseOrders: PurchaseOrderView[] = rawPos.map((po) => ({
    id: po.id,
    po_number: po.po_number,
    status: po.status,
    supplier_id: po.supplier_id,
    supplier_name: supMap.get(po.supplier_id) ?? "Supplier",
    branch_id: po.branch_id,
    subtotal: Number(po.subtotal),
    discount_amount: Number(po.discount_amount),
    additional_cost: Number(po.additional_cost),
    grand_total: Number(po.grand_total),
    notes: po.notes,
    created_at: po.created_at,
    approved_at: po.approved_at,
    received_at: po.received_at,
    items: itemMap.get(po.id) ?? [],
  }));

  return { suppliers, products, purchaseOrders };
}
