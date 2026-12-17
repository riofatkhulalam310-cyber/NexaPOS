"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import { createClient } from "@/lib/supabase/server";
import { verifyVerticalActionAccess } from "@/modules/shared/guards";
import type { FnbTableStatus } from "@/types/database";

const tableSchema = z.object({
  tableNumber: z.string().trim().min(1, "Nomor meja wajib diisi").max(32),
  area: z.string().trim().min(1, "Area wajib diisi").max(60),
  capacity: z.coerce.number().int().min(1).max(100),
});

const createFnbOrderSchema = z.object({
  orderType: z.enum(["fnb_dine_in", "fnb_takeaway"]),
  tableId: z.string().uuid().optional().nullable(),
  notes: z.string().trim().max(400).optional(),
  idempotencyKey: z.string().trim().min(8).max(120),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        quantity: z.coerce.number().int().min(1).max(100),
      }),
    )
    .min(1, "Pilih minimal satu menu"),
});

const qrOrderSchema = z.object({
  qrToken: z.string().trim().min(8).max(128),
  customerName: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(300).optional(),
  idempotencyKey: z.string().trim().min(8).max(120),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        quantity: z.coerce.number().int().min(1).max(50),
      }),
    )
    .min(1, "Pilih minimal satu menu"),
});

export type FnbActionResult = { ok: true; data?: Record<string, unknown> } | { ok: false; error: string };

export async function createFnbTableAction(
  input: z.infer<typeof tableSchema>,
): Promise<FnbActionResult> {
  const guard = await verifyVerticalActionAccess(["food_beverage"], [PERMISSIONS.FNB_MANAGE]);
  if (!guard.ok) return guard;

  const { tenant } = guard.ctx;
  if (!tenant.branch) return { ok: false, error: "Pilih cabang aktif terlebih dahulu." };

  const parsed = tableSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data meja tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("fnb_tables").insert({
    business_id: tenant.business.id,
    branch_id: tenant.branch.id,
    table_number: parsed.data.tableNumber,
    area: parsed.data.area,
    capacity: parsed.data.capacity,
  });

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Nomor meja sudah ada di cabang ini." };
    }
    return { ok: false, error: "Gagal menambahkan meja." };
  }

  revalidatePath("/dashboard/fnb");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updateFnbTableStatusAction(
  tableId: string,
  status: FnbTableStatus,
): Promise<FnbActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["food_beverage"],
    [PERMISSIONS.FNB_MANAGE, PERMISSIONS.FNB_ORDERS_MANAGE],
  );
  if (!guard.ok) return guard;

  const { tenant } = guard.ctx;
  const supabase = await createClient();
  const { error } = await supabase
    .from("fnb_tables")
    .update({ status })
    .eq("id", tableId)
    .eq("business_id", tenant.business.id);

  if (error) {
    return { ok: false, error: "Gagal memperbarui status meja." };
  }

  revalidatePath("/dashboard/fnb");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function deleteFnbTableAction(tableId: string): Promise<FnbActionResult> {
  const guard = await verifyVerticalActionAccess(["food_beverage"], [PERMISSIONS.FNB_MANAGE]);
  if (!guard.ok) return guard;

  const { tenant } = guard.ctx;
  const supabase = await createClient();
  const { error } = await supabase
    .from("fnb_tables")
    .delete()
    .eq("id", tableId)
    .eq("business_id", tenant.business.id);

  if (error) {
    return { ok: false, error: "Gagal menghapus meja." };
  }

  revalidatePath("/dashboard/fnb");
  return { ok: true };
}

export async function createFnbOrderAction(
  input: z.infer<typeof createFnbOrderSchema>,
): Promise<FnbActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["food_beverage"],
    [PERMISSIONS.FNB_ORDERS_MANAGE, PERMISSIONS.FNB_MANAGE],
  );
  if (!guard.ok) return guard;

  const { tenant } = guard.ctx;
  if (!tenant.branch) return { ok: false, error: "Pilih cabang aktif terlebih dahulu." };

  const parsed = createFnbOrderSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data pesanan tidak valid." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_business_order", {
    p_business_id: tenant.business.id,
    p_branch_id: tenant.branch.id,
    p_order_type: parsed.data.orderType,
    p_items: parsed.data.items,
    p_table_id: parsed.data.tableId ?? null,
    p_notes: parsed.data.notes ?? null,
    p_idempotency_key: parsed.data.idempotencyKey,
  });

  if (error) {
    return { ok: false, error: error.message || "Gagal membuat pesanan F&B." };
  }

  revalidatePath("/dashboard/fnb");
  revalidatePath("/dashboard/fnb/kitchen");
  revalidatePath("/dashboard");
  return { ok: true, data: { orderId: data } };
}

export async function updateFnbOrderStatusAction(
  orderId: string,
  newStatus: "received" | "preparing" | "ready" | "served" | "completed" | "cancelled",
  notes?: string,
): Promise<FnbActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["food_beverage"],
    [PERMISSIONS.FNB_KITCHEN_VIEW, PERMISSIONS.FNB_ORDERS_MANAGE, PERMISSIONS.FNB_MANAGE],
  );
  if (!guard.ok) return guard;

  const { tenant } = guard.ctx;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_business_order_status", {
    p_business_id: tenant.business.id,
    p_order_id: orderId,
    p_new_status: newStatus,
    p_notes: notes ?? null,
  });

  if (error) {
    return { ok: false, error: error.message || "Gagal memperbarui status pesanan." };
  }

  revalidatePath("/dashboard/fnb");
  revalidatePath("/dashboard/fnb/kitchen");
  revalidatePath("/dashboard");
  return { ok: true };
}

/**
 * Public QR Ordering submission — no staff session required.
 * Server validates all prices & product availability inside `submit_qr_table_order` RPC.
 */
export async function submitQrOrderAction(
  input: z.infer<typeof qrOrderSchema>,
): Promise<FnbActionResult> {
  const parsed = qrOrderSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Pesanan tidak valid." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_qr_table_order", {
    p_qr_token: parsed.data.qrToken,
    p_items: parsed.data.items,
    p_customer_name: parsed.data.customerName ?? null,
    p_notes: parsed.data.notes ?? null,
    p_idempotency_key: parsed.data.idempotencyKey,
  });

  if (error) {
    return { ok: false, error: "Pesanan tidak dapat diproses. Pastikan menu masih tersedia." };
  }

  const result = (data && typeof data === "object" && !Array.isArray(data)
    ? data
    : {}) as Record<string, unknown>;

  return { ok: true, data: result };
}
