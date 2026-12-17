"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import { createClient } from "@/lib/supabase/server";
import { verifyVerticalActionAccess } from "@/modules/shared/guards";

const laundryServiceSchema = z.object({
  name: z.string().trim().min(1, "Nama layanan wajib diisi").max(160),
  price: z.coerce.number().min(0, "Harga tidak valid"),
  unit: z.enum(["kg", "pcs", "pasang", "item"]).default("kg"),
  description: z.string().trim().max(300).optional().or(z.literal("")),
});

const laundryOrderSchema = z.object({
  customerId: z.string().uuid().optional().nullable(),
  serviceId: z.string().uuid("Pilih layanan laundry"),
  weightQty: z.coerce.number().positive("Berat / jumlah harus > 0").max(500),
  estimatedReadyAt: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(400).optional(),
  idempotencyKey: z.string().trim().min(8).max(120),
});

export type LaundryStatus =
  | "received"
  | "washing"
  | "drying"
  | "ironing"
  | "ready"
  | "completed"
  | "cancelled";
export type LaundryActionResult = { ok: true } | { ok: false; error: string };

export async function createLaundryServiceAction(
  input: z.infer<typeof laundryServiceSchema>,
): Promise<LaundryActionResult> {
  const guard = await verifyVerticalActionAccess(["laundry"], [PERMISSIONS.LAUNDRY_MANAGE]);
  if (!guard.ok) return guard;

  const parsed = laundryServiceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data layanan tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("business_services").insert({
    business_id: guard.ctx.tenant.business.id,
    name: parsed.data.name,
    price: parsed.data.price,
    unit: parsed.data.unit,
    description: parsed.data.description || null,
  });

  if (error) return { ok: false, error: "Gagal menambahkan layanan laundry." };

  revalidatePath("/dashboard/laundry");
  return { ok: true };
}

export async function createLaundryOrderAction(
  input: z.infer<typeof laundryOrderSchema>,
): Promise<LaundryActionResult> {
  const guard = await verifyVerticalActionAccess(["laundry"], [PERMISSIONS.LAUNDRY_MANAGE]);
  if (!guard.ok) return guard;

  const { tenant } = guard.ctx;
  if (!tenant.branch) return { ok: false, error: "Pilih cabang aktif terlebih dahulu." };

  const parsed = laundryOrderSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data order laundry tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_business_order", {
    p_business_id: tenant.business.id,
    p_branch_id: tenant.branch.id,
    p_order_type: "laundry",
    p_items: [{ service_id: parsed.data.serviceId, quantity: parsed.data.weightQty }],
    p_customer_id: parsed.data.customerId ?? null,
    p_notes: parsed.data.notes || null,
    p_metadata: {
      estimated_ready_at: parsed.data.estimatedReadyAt || null,
    },
    p_idempotency_key: parsed.data.idempotencyKey,
  });

  if (error) return { ok: false, error: error.message || "Gagal membuat order laundry." };

  revalidatePath("/dashboard/laundry");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updateLaundryStatusAction(
  orderId: string,
  newStatus: LaundryStatus,
  notes?: string,
): Promise<LaundryActionResult> {
  const guard = await verifyVerticalActionAccess(["laundry"], [PERMISSIONS.LAUNDRY_MANAGE]);
  if (!guard.ok) return guard;

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_business_order_status", {
    p_business_id: guard.ctx.tenant.business.id,
    p_order_id: orderId,
    p_new_status: newStatus,
    p_notes: notes || null,
  });

  if (error) return { ok: false, error: error.message || "Gagal memperbarui status laundry." };

  revalidatePath("/dashboard/laundry");
  revalidatePath("/dashboard");
  return { ok: true };
}
