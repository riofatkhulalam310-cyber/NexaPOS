"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import { createClient } from "@/lib/supabase/server";
import { requireBusinessContext } from "@/services/tenant.service";

const supplierSchema = z.object({
  companyName: z.string().trim().min(1, "Nama perusahaan supplier wajib diisi").max(160),
  contactName: z.string().trim().max(120).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  email: z.string().trim().email("Format email tidak valid").max(160).optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  notes: z.string().trim().max(400).optional().or(z.literal("")),
  isActive: z.boolean().default(true),
});

const createPoSchema = z.object({
  supplierId: z.string().uuid("Pilih supplier"),
  discountAmount: z.coerce.number().min(0).default(0),
  additionalCost: z.coerce.number().min(0).default(0),
  status: z.enum(["draft", "pending"]).default("pending"),
  notes: z.string().trim().max(400).optional().or(z.literal("")),
  idempotencyKey: z.string().trim().min(8).max(120),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        quantity: z.coerce.number().int().min(1),
        unit_cost: z.coerce.number().min(0),
      }),
    )
    .min(1, "Tambahkan minimal satu produk"),
});

const receivePoSchema = z.object({
  purchaseOrderId: z.string().uuid(),
  idempotencyKey: z.string().trim().min(8).max(120),
  notes: z.string().trim().max(400).optional().or(z.literal("")),
  items: z
    .array(
      z.object({
        purchase_order_item_id: z.string().uuid(),
        quantity_received: z.coerce.number().int().min(0),
        quantity_damaged: z.coerce.number().int().min(0).default(0),
        notes: z.string().trim().max(200).optional(),
      }),
    )
    .min(1, "Masukkan minimal satu item yang diterima"),
});

export type ProcurementActionResult = { ok: true; id?: string } | { ok: false; error: string };

export async function createSupplierAction(
  input: z.infer<typeof supplierSchema>,
): Promise<ProcurementActionResult> {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.SUPPLIERS_MANAGE)) {
    return { ok: false, error: "Anda tidak memiliki izin mengelola supplier." };
  }

  const parsed = supplierSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data supplier tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("suppliers").insert({
    business_id: tenant.business.id,
    company_name: parsed.data.companyName,
    contact_name: parsed.data.contactName || null,
    phone: parsed.data.phone || null,
    email: parsed.data.email || null,
    address: parsed.data.address || null,
    notes: parsed.data.notes || null,
    is_active: parsed.data.isActive,
  });

  if (error) {
    if (error.code === "23505") return { ok: false, error: "Nama perusahaan supplier sudah terdaftar." };
    return { ok: false, error: "Gagal menambahkan supplier." };
  }

  revalidatePath("/dashboard/suppliers");
  revalidatePath("/dashboard/purchases");
  return { ok: true };
}

export async function updateSupplierAction(
  supplierId: string,
  input: z.infer<typeof supplierSchema>,
): Promise<ProcurementActionResult> {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.SUPPLIERS_MANAGE)) {
    return { ok: false, error: "Anda tidak memiliki izin mengubah supplier." };
  }

  const parsed = supplierSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data supplier tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("suppliers")
    .update({
      company_name: parsed.data.companyName,
      contact_name: parsed.data.contactName || null,
      phone: parsed.data.phone || null,
      email: parsed.data.email || null,
      address: parsed.data.address || null,
      notes: parsed.data.notes || null,
      is_active: parsed.data.isActive,
    })
    .eq("id", supplierId)
    .eq("business_id", tenant.business.id);

  if (error) return { ok: false, error: "Gagal memperbarui supplier." };

  revalidatePath("/dashboard/suppliers");
  revalidatePath("/dashboard/purchases");
  return { ok: true };
}

export async function createPurchaseOrderAction(
  input: z.infer<typeof createPoSchema>,
): Promise<ProcurementActionResult> {
  const { tenant } = await requireBusinessContext();
  if (!tenant.branch) return { ok: false, error: "Pilih cabang tujuan terlebih dahulu." };
  if (!tenant.permissions.includes(PERMISSIONS.PURCHASES_MANAGE)) {
    return { ok: false, error: "Anda tidak memiliki izin membuat Purchase Order." };
  }

  const parsed = createPoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data Purchase Order tidak valid." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_purchase_order", {
    p_business_id: tenant.business.id,
    p_branch_id: tenant.branch.id,
    p_supplier_id: parsed.data.supplierId,
    p_items: parsed.data.items,
    p_discount_amount: parsed.data.discountAmount,
    p_additional_cost: parsed.data.additionalCost,
    p_status: parsed.data.status,
    p_notes: parsed.data.notes || null,
    p_idempotency_key: parsed.data.idempotencyKey,
  });

  if (error) return { ok: false, error: error.message || "Gagal membuat Purchase Order." };

  revalidatePath("/dashboard/purchases");
  revalidatePath("/dashboard/suppliers");
  return { ok: true, id: data };
}

export async function approvePurchaseOrderAction(poId: string): Promise<ProcurementActionResult> {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.PURCHASES_APPROVE)) {
    return { ok: false, error: "Anda tidak memiliki izin menyetujui Purchase Order." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_purchase_order", {
    p_business_id: tenant.business.id,
    p_purchase_order_id: poId,
  });

  if (error) return { ok: false, error: error.message || "Gagal menyetujui Purchase Order." };

  revalidatePath("/dashboard/purchases");
  return { ok: true };
}

export async function receivePurchaseOrderAction(
  input: z.infer<typeof receivePoSchema>,
): Promise<ProcurementActionResult> {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.PURCHASES_RECEIVE)) {
    return { ok: false, error: "Anda tidak memiliki izin menerima barang (Goods Receiving)." };
  }

  const parsed = receivePoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data penerimaan tidak valid." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("receive_purchase_order", {
    p_business_id: tenant.business.id,
    p_purchase_order_id: parsed.data.purchaseOrderId,
    p_items: parsed.data.items,
    p_idempotency_key: parsed.data.idempotencyKey,
    p_notes: parsed.data.notes || null,
  });

  if (error) return { ok: false, error: error.message || "Gagal memproses penerimaan barang." };

  revalidatePath("/dashboard/purchases");
  revalidatePath("/dashboard/inventory");
  revalidatePath("/dashboard");
  return { ok: true, id: data };
}

export async function cancelPurchaseOrderAction(poId: string): Promise<ProcurementActionResult> {
  const { tenant } = await requireBusinessContext();
  if (
    !tenant.permissions.includes(PERMISSIONS.PURCHASES_MANAGE) &&
    !tenant.permissions.includes(PERMISSIONS.PURCHASES_APPROVE)
  ) {
    return { ok: false, error: "Anda tidak memiliki izin membatalkan Purchase Order." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_purchase_order", {
    p_business_id: tenant.business.id,
    p_purchase_order_id: poId,
  });

  if (error) return { ok: false, error: error.message || "Gagal membatalkan Purchase Order." };

  revalidatePath("/dashboard/purchases");
  return { ok: true };
}
