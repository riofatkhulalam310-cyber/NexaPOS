"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import { createClient } from "@/lib/supabase/server";
import { verifyVerticalActionAccess } from "@/modules/shared/guards";

const vehicleSchema = z.object({
  customerId: z.string().uuid().optional().nullable(),
  plateNumber: z.string().trim().min(2, "Nomor polisi wajib diisi").max(24),
  brand: z.string().trim().min(1, "Merek kendaraan wajib diisi").max(60),
  model: z.string().trim().min(1, "Model kendaraan wajib diisi").max(80),
  year: z.union([z.coerce.number().int().min(1950).max(2100), z.literal(""), z.null()]).optional(),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
});

const autoServiceSchema = z.object({
  name: z.string().trim().min(1, "Nama jasa servis wajib diisi").max(160),
  price: z.coerce.number().min(0),
});

const autoOrderSchema = z.object({
  vehicleId: z.string().uuid().optional().nullable(),
  plateNumber: z.string().trim().max(24).optional(),
  mechanicName: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(400).optional(),
  idempotencyKey: z.string().trim().min(8).max(120),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid().optional(),
        service_id: z.string().uuid().optional(),
        quantity: z.coerce.number().positive(),
      }),
    )
    .min(1, "Pilih minimal satu jasa atau spare part"),
});

export type AutoOrderStatus =
  | "received"
  | "inspection"
  | "waiting_approval"
  | "in_progress"
  | "completed"
  | "delivered"
  | "cancelled";

export type AutoActionResult = { ok: true } | { ok: false; error: string };

export async function createVehicleAction(
  input: z.infer<typeof vehicleSchema>,
): Promise<AutoActionResult> {
  const guard = await verifyVerticalActionAccess(["automotive"], [PERMISSIONS.AUTOMOTIVE_MANAGE]);
  if (!guard.ok) return guard;

  const parsed = vehicleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data kendaraan tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("customer_vehicles").insert({
    business_id: guard.ctx.tenant.business.id,
    customer_id: parsed.data.customerId ?? null,
    plate_number: parsed.data.plateNumber.toUpperCase(),
    brand: parsed.data.brand,
    model: parsed.data.model,
    year: parsed.data.year === "" || parsed.data.year == null ? null : Number(parsed.data.year),
    notes: parsed.data.notes || null,
  });

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Nomor polisi kendaraan sudah terdaftar di bisnis ini." };
    }
    return { ok: false, error: "Gagal menyimpan data kendaraan." };
  }

  revalidatePath("/dashboard/automotive");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function createAutoServiceAction(
  input: z.infer<typeof autoServiceSchema>,
): Promise<AutoActionResult> {
  const guard = await verifyVerticalActionAccess(["automotive"], [PERMISSIONS.AUTOMOTIVE_MANAGE]);
  if (!guard.ok) return guard;

  const parsed = autoServiceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data jasa servis tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("business_services").insert({
    business_id: guard.ctx.tenant.business.id,
    name: parsed.data.name,
    price: parsed.data.price,
    unit: "service",
  });

  if (error) return { ok: false, error: "Gagal menambahkan jasa servis." };

  revalidatePath("/dashboard/automotive");
  return { ok: true };
}

export async function createAutoOrderAction(
  input: z.infer<typeof autoOrderSchema>,
): Promise<AutoActionResult> {
  const guard = await verifyVerticalActionAccess(["automotive"], [PERMISSIONS.AUTOMOTIVE_MANAGE]);
  if (!guard.ok) return guard;

  const { tenant } = guard.ctx;
  if (!tenant.branch) return { ok: false, error: "Pilih cabang aktif terlebih dahulu." };

  const parsed = autoOrderSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data service order tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_business_order", {
    p_business_id: tenant.business.id,
    p_branch_id: tenant.branch.id,
    p_order_type: "automotive",
    p_items: parsed.data.items,
    p_notes: parsed.data.notes || null,
    p_metadata: {
      vehicle_id: parsed.data.vehicleId ?? null,
      plate_number: parsed.data.plateNumber || null,
      mechanic_name: parsed.data.mechanicName || null,
    },
    p_idempotency_key: parsed.data.idempotencyKey,
  });

  if (error) return { ok: false, error: error.message || "Gagal membuat service order." };

  revalidatePath("/dashboard/automotive");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updateAutoOrderStatusAction(
  orderId: string,
  status: AutoOrderStatus,
): Promise<AutoActionResult> {
  const guard = await verifyVerticalActionAccess(["automotive"], [PERMISSIONS.AUTOMOTIVE_MANAGE]);
  if (!guard.ok) return guard;

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_business_order_status", {
    p_business_id: guard.ctx.tenant.business.id,
    p_order_id: orderId,
    p_new_status: status,
  });

  if (error) return { ok: false, error: error.message || "Gagal memperbarui status servis." };

  revalidatePath("/dashboard/automotive");
  revalidatePath("/dashboard");
  return { ok: true };
}
