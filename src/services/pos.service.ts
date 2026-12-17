import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { PaymentMethod, PaymentStatus, Tables } from "@/types/database";

export type ProductRecord = Tables<"products">;

export type TransactionItemRecord = {
  id: string;
  productId: string | null;
  productName: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
};

export type TransactionDetailRecord = {
  id: string;
  transactionNumber: string;
  businessId: string;
  branchId: string;
  branchName: string;
  cashierId: string;
  cashierName: string;
  subtotal: number;
  discountAmount: number;
  grandTotal: number;
  amountTendered: number | null;
  changeAmount: number | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  notes: string | null;
  createdAt: string;
  items: TransactionItemRecord[];
};

export async function listBusinessProducts(
  businessId: string,
  options?: { activeOnly?: boolean },
): Promise<ProductRecord[]> {
  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select("*")
    .eq("business_id", businessId)
    .order("category", { ascending: true })
    .order("name", { ascending: true });

  if (options?.activeOnly) {
    query = query.eq("is_active", true);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Failed to load products: ${error.message}`);

  return (data ?? []).map((p) => ({
    ...p,
    selling_price: Number(p.selling_price),
  }));
}

export async function getTransactionDetail(
  businessId: string,
  transactionId: string,
): Promise<TransactionDetailRecord | null> {
  const supabase = await createClient();

  const { data: tx, error } = await supabase
    .from("transactions")
    .select("*, branch:branches!inner(name)")
    .eq("business_id", businessId)
    .eq("id", transactionId)
    .maybeSingle();

  if (error || !tx) return null;

  const { data: items } = await supabase
    .from("transaction_items")
    .select("*")
    .eq("business_id", businessId)
    .eq("transaction_id", tx.id)
    .order("created_at", { ascending: true });

  return {
    id: tx.id,
    transactionNumber: tx.transaction_number,
    businessId: tx.business_id,
    branchId: tx.branch_id,
    branchName: tx.branch.name,
    cashierId: tx.cashier_id,
    cashierName: tx.cashier_name_snapshot,
    subtotal: Number(tx.subtotal),
    discountAmount: Number(tx.discount_amount),
    grandTotal: Number(tx.grand_total),
    amountTendered: tx.amount_tendered !== null ? Number(tx.amount_tendered) : null,
    changeAmount: tx.change_amount !== null ? Number(tx.change_amount) : null,
    paymentMethod: tx.payment_method,
    paymentStatus: tx.payment_status,
    notes: tx.notes,
    createdAt: tx.created_at,
    items: (items ?? []).map((item) => ({
      id: item.id,
      productId: item.product_id,
      productName: item.product_name_snapshot,
      unitPrice: Number(item.price_snapshot),
      quantity: item.quantity,
      subtotal: Number(item.subtotal),
    })),
  };
}

export async function listBusinessTransactions(
  businessId: string,
  filters?: {
    branchId?: string | null;
    search?: string;
    paymentMethod?: PaymentMethod | "all";
    dateFrom?: string;
    dateTo?: string;
    limit?: number;
  },
): Promise<TransactionDetailRecord[]> {
  const supabase = await createClient();

  let query = supabase
    .from("transactions")
    .select("*, branch:branches!inner(name)")
    .eq("business_id", businessId)
    .order("created_at", { ascending: false })
    .limit(filters?.limit ?? 100);

  if (filters?.branchId) {
    query = query.eq("branch_id", filters.branchId);
  }
  if (filters?.search?.trim()) {
    query = query.ilike("transaction_number", `%${filters.search.trim()}%`);
  }
  if (filters?.paymentMethod && filters.paymentMethod !== "all") {
    query = query.eq("payment_method", filters.paymentMethod);
  }
  if (filters?.dateFrom) {
    query = query.gte("created_at", `${filters.dateFrom}T00:00:00.000Z`);
  }
  if (filters?.dateTo) {
    query = query.lte("created_at", `${filters.dateTo}T23:59:59.999Z`);
  }

  const { data: txRows, error } = await query;
  if (error) throw new Error(`Failed to load transactions: ${error.message}`);

  const transactions = txRows ?? [];
  const txIds = transactions.map((t) => t.id);

  const itemsByTx = new Map<string, TransactionItemRecord[]>();
  if (txIds.length > 0) {
    const { data: allItems } = await supabase
      .from("transaction_items")
      .select("*")
      .eq("business_id", businessId)
      .in("transaction_id", txIds)
      .order("created_at", { ascending: true });

    for (const item of allItems ?? []) {
      const list = itemsByTx.get(item.transaction_id) ?? [];
      list.push({
        id: item.id,
        productId: item.product_id,
        productName: item.product_name_snapshot,
        unitPrice: Number(item.price_snapshot),
        quantity: item.quantity,
        subtotal: Number(item.subtotal),
      });
      itemsByTx.set(item.transaction_id, list);
    }
  }

  return transactions.map((tx) => ({
    id: tx.id,
    transactionNumber: tx.transaction_number,
    businessId: tx.business_id,
    branchId: tx.branch_id,
    branchName: tx.branch.name,
    cashierId: tx.cashier_id,
    cashierName: tx.cashier_name_snapshot,
    subtotal: Number(tx.subtotal),
    discountAmount: Number(tx.discount_amount),
    grandTotal: Number(tx.grand_total),
    amountTendered: tx.amount_tendered !== null ? Number(tx.amount_tendered) : null,
    changeAmount: tx.change_amount !== null ? Number(tx.change_amount) : null,
    paymentMethod: tx.payment_method,
    paymentStatus: tx.payment_status,
    notes: tx.notes,
    createdAt: tx.created_at,
    items: itemsByTx.get(tx.id) ?? [],
  }));
}
