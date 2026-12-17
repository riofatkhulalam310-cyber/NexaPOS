import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { StockMovementType, StockTransferStatus } from "@/types/database";

export type StockStatus = "in_stock" | "low_stock" | "out_of_stock" | "unconfigured";

export type BranchInventoryItem = {
  productId: string;
  productName: string;
  sku: string | null;
  category: string;
  sellingPrice: number;
  isActive: boolean;
  inventoryId: string | null;
  branchId: string;
  stockQuantity: number | null;
  minimumStock: number;
  allowNegativeStock: boolean;
  status: StockStatus;
  updatedAt: string | null;
};

export type StockMovementRecord = {
  id: string;
  branchId: string;
  branchName: string;
  productId: string;
  productName: string;
  movementType: StockMovementType;
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  referenceType: string;
  referenceId: string | null;
  notes: string | null;
  performedByName: string;
  createdAt: string;
};

export type StockTransferRecord = {
  id: string;
  transferNumber: string;
  sourceBranchId: string;
  sourceBranchName: string;
  destinationBranchId: string;
  destinationBranchName: string;
  status: StockTransferStatus;
  notes: string | null;
  createdAt: string;
  completedAt: string | null;
  items: {
    id: string;
    productId: string;
    productName: string;
    quantity: number;
  }[];
};

export function computeStockStatus(
  stockQuantity: number | null,
  minimumStock: number,
): StockStatus {
  if (stockQuantity === null) return "unconfigured";
  if (stockQuantity <= 0) return "out_of_stock";
  if (stockQuantity <= minimumStock) return "low_stock";
  return "in_stock";
}

/**
 * Lists all products of the business merged with their inventory state for `branchId`.
 * Scoped strictly to `businessId` + `branchId` under PostgreSQL RLS.
 */
export async function listBranchInventory(
  businessId: string,
  branchId: string,
): Promise<BranchInventoryItem[]> {
  const supabase = await createClient();

  const [productsRes, invRes] = await Promise.all([
    supabase
      .from("products")
      .select("id, name, sku, category, selling_price, is_active")
      .eq("business_id", businessId)
      .order("category", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("product_inventory")
      .select("*")
      .eq("business_id", businessId)
      .eq("branch_id", branchId),
  ]);

  if (productsRes.error) throw new Error(`Failed to load products: ${productsRes.error.message}`);
  if (invRes.error) throw new Error(`Failed to load inventory: ${invRes.error.message}`);

  const invByProduct = new Map((invRes.data ?? []).map((row) => [row.product_id, row]));

  return (productsRes.data ?? []).map((prod) => {
    const inv = invByProduct.get(prod.id);
    const stockQuantity = inv ? inv.stock_quantity : null;
    const minimumStock = inv ? inv.minimum_stock : 5;
    return {
      productId: prod.id,
      productName: prod.name,
      sku: prod.sku,
      category: prod.category,
      sellingPrice: Number(prod.selling_price),
      isActive: prod.is_active,
      inventoryId: inv?.id ?? null,
      branchId,
      stockQuantity,
      minimumStock,
      allowNegativeStock: inv?.allow_negative_stock ?? false,
      status: computeStockStatus(stockQuantity, minimumStock),
      updatedAt: inv?.updated_at ?? null,
    };
  });
}

/** Lists recent immutable stock movements for a branch (and optionally a specific product). */
export async function listStockMovements(
  businessId: string,
  branchId: string,
  options?: { productId?: string; limit?: number },
): Promise<StockMovementRecord[]> {
  const supabase = await createClient();

  let query = supabase
    .from("stock_movements")
    .select("*, branch:branches!inner(name), product:products!inner(name)")
    .eq("business_id", businessId)
    .eq("branch_id", branchId)
    .order("created_at", { ascending: false })
    .limit(options?.limit ?? 80);

  if (options?.productId) {
    query = query.eq("product_id", options.productId);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Failed to load stock movements: ${error.message}`);

  const rows = data ?? [];
  const userIds = [...new Set(rows.map((r) => r.performed_by))];
  const profileMap = new Map<string, string>();
  if (userIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .in("id", userIds);
    for (const p of profiles ?? []) {
      profileMap.set(p.id, p.full_name?.trim() || p.email || "User");
    }
  }

  return rows.map((row) => ({
    id: row.id,
    branchId: row.branch_id,
    branchName: row.branch.name,
    productId: row.product_id,
    productName: row.product.name,
    movementType: row.movement_type,
    quantity: row.quantity,
    stockBefore: row.stock_before,
    stockAfter: row.stock_after,
    referenceType: row.reference_type,
    referenceId: row.reference_id,
    notes: row.notes,
    performedByName: profileMap.get(row.performed_by) ?? "Staff",
    createdAt: row.created_at,
  }));
}

/** Lists inter-branch stock transfers for the active business with line items. */
export async function listStockTransfers(businessId: string): Promise<StockTransferRecord[]> {
  const supabase = await createClient();

  const [trfRes, branchesRes] = await Promise.all([
    supabase
      .from("stock_transfers")
      .select("*")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("branches").select("id, name").eq("business_id", businessId),
  ]);

  if (trfRes.error) throw new Error(`Failed to load stock transfers: ${trfRes.error.message}`);

  const branchNameMap = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));
  const transfers = trfRes.data ?? [];
  const trfIds = transfers.map((t) => t.id);

  const itemsByTransfer = new Map<
    string,
    { id: string; productId: string; productName: string; quantity: number }[]
  >();

  if (trfIds.length > 0) {
    const { data: items } = await supabase
      .from("stock_transfer_items")
      .select("*")
      .eq("business_id", businessId)
      .in("transfer_id", trfIds)
      .order("created_at", { ascending: true });

    for (const item of items ?? []) {
      const list = itemsByTransfer.get(item.transfer_id) ?? [];
      list.push({
        id: item.id,
        productId: item.product_id,
        productName: item.product_name_snapshot,
        quantity: item.quantity,
      });
      itemsByTransfer.set(item.transfer_id, list);
    }
  }

  return transfers.map((t) => ({
    id: t.id,
    transferNumber: t.transfer_number,
    sourceBranchId: t.source_branch_id,
    sourceBranchName: branchNameMap.get(t.source_branch_id) ?? "Cabang Asal",
    destinationBranchId: t.destination_branch_id,
    destinationBranchName: branchNameMap.get(t.destination_branch_id) ?? "Cabang Tujuan",
    status: t.status,
    notes: t.notes,
    createdAt: t.created_at,
    completedAt: t.completed_at,
    items: itemsByTransfer.get(t.id) ?? [],
  }));
}
