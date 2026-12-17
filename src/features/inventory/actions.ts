"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import type { ActionResult } from "@/features/auth/actions";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { resolveActiveTenant } from "@/services/tenant.service";

const adjustStockSchema = z.object({
  branchId: z.uuid("Cabang tidak valid."),
  productId: z.uuid("Produk tidak valid."),
  mode: z.enum(["opening", "purchase", "adjustment_in", "adjustment_out", "return_in", "set_stock"]),
  quantity: z.coerce.number().int("Kuantitas harus bilangan bulat."),
  notes: z.string().trim().min(2, "Alasan / catatan penyesuaian stok wajib diisi.").max(300),
  idempotencyKey: z.string().trim().min(8).max(128),
  minimumStock: z.coerce.number().int().min(0, "Minimum stok tidak boleh negatif.").optional(),
  allowNegativeStock: z.boolean().optional(),
});

const createTransferSchema = z
  .object({
    sourceBranchId: z.uuid("Cabang asal tidak valid."),
    destinationBranchId: z.uuid("Cabang tujuan tidak valid."),
    notes: z.string().trim().max(300).optional().or(z.literal("")),
    items: z
      .array(
        z.object({
          productId: z.uuid(),
          quantity: z.coerce.number().int().positive("Jumlah transfer minimal 1."),
        }),
      )
      .min(1, "Pilih minimal satu produk untuk ditransfer."),
  })
  .refine((v) => v.sourceBranchId !== v.destinationBranchId, {
    message: "Cabang asal dan cabang tujuan harus berbeda.",
    path: ["destinationBranchId"],
  });

function mapInventoryError(err: { message?: string } | null | undefined): string {
  const msg = (err?.message ?? "").toLowerCase();
  if (msg.includes("insufficient stock") || msg.includes("insufficient source stock")) {
    return "Stok tidak mencukupi untuk operasi ini.";
  }
  if (msg.includes("source branch has no inventory")) {
    return "Produk belum memiliki konfigurasi stok di cabang asal.";
  }
  if (msg.includes("permission") || msg.includes("access denied")) {
    return "Anda tidak memiliki izin atau akses cabang untuk tindakan ini.";
  }
  if (msg.includes("transfer cannot be completed") || msg.includes("only pending transfers")) {
    return "Transfer ini sudah selesai atau dibatalkan sehingga tidak dapat diproses ulang.";
  }
  return "Gagal memproses operasi inventori. Periksa data dan coba kembali.";
}

export async function adjustProductStockAction(
  input: z.input<typeof adjustStockSchema>,
): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase belum dikonfigurasi." };

  const parsed = adjustStockSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data penyesuaian stok tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan login kembali." };

  const resolved = await resolveActiveTenant(user.id);
  if (!resolved) return { ok: false, error: "Ruang kerja bisnis tidak ditemukan." };

  const tenant = resolved.active;
  const canAdjust =
    tenant.permissions.includes(PERMISSIONS.INVENTORY_ADJUST) ||
    tenant.permissions.includes(PERMISSIONS.INVENTORY_MANAGE);

  if (!canAdjust) {
    return { ok: false, error: "Anda tidak memiliki izin (inventory.adjust) untuk mengubah stok." };
  }

  const branchAllowed = tenant.branches.some((b) => b.id === parsed.data.branchId);
  if (!branchAllowed) {
    return { ok: false, error: "Anda tidak memiliki akses ke cabang tersebut." };
  }

  const { error } = await supabase.rpc("adjust_product_stock", {
    p_business_id: tenant.business.id,
    p_branch_id: parsed.data.branchId,
    p_product_id: parsed.data.productId,
    p_mode: parsed.data.mode,
    p_quantity: parsed.data.quantity,
    p_notes: parsed.data.notes,
    p_idempotency_key: parsed.data.idempotencyKey,
    p_minimum_stock: parsed.data.minimumStock ?? null,
    p_allow_negative_stock: parsed.data.allowNegativeStock ?? null,
  });

  if (error) return { ok: false, error: mapInventoryError(error) };

  revalidatePath("/dashboard/inventory");
  revalidatePath("/dashboard/pos");
  revalidatePath("/dashboard");
  return { ok: true, message: "Penyesuaian stok berhasil disimpan dan dicatat dalam riwayat mutasi." };
}

export async function createStockTransferAction(
  input: z.input<typeof createTransferSchema>,
): Promise<ActionResult<{ transferId: string }>> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase belum dikonfigurasi." };

  const parsed = createTransferSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data transfer tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan login kembali." };

  const resolved = await resolveActiveTenant(user.id);
  if (!resolved) return { ok: false, error: "Ruang kerja bisnis tidak ditemukan." };

  const tenant = resolved.active;
  const canTransfer =
    tenant.permissions.includes(PERMISSIONS.INVENTORY_TRANSFER) ||
    tenant.permissions.includes(PERMISSIONS.INVENTORY_MANAGE);

  if (!canTransfer) {
    return { ok: false, error: "Anda tidak memiliki izin (inventory.transfer) untuk membuat transfer stok." };
  }

  const { data, error } = await supabase.rpc("create_stock_transfer", {
    p_business_id: tenant.business.id,
    p_source_branch_id: parsed.data.sourceBranchId,
    p_destination_branch_id: parsed.data.destinationBranchId,
    p_items: parsed.data.items.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
    p_notes: parsed.data.notes ? parsed.data.notes.trim() : null,
  });

  if (error || !data) return { ok: false, error: mapInventoryError(error) };

  revalidatePath("/dashboard/inventory/transfers");
  return { ok: true, message: "Draft transfer stok berhasil dibuat (status: Pending).", data: { transferId: data } };
}

export async function completeStockTransferAction(transferId: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase belum dikonfigurasi." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan login kembali." };

  const resolved = await resolveActiveTenant(user.id);
  if (!resolved) return { ok: false, error: "Ruang kerja bisnis tidak ditemukan." };

  const tenant = resolved.active;
  const canTransfer =
    tenant.permissions.includes(PERMISSIONS.INVENTORY_TRANSFER) ||
    tenant.permissions.includes(PERMISSIONS.INVENTORY_MANAGE);

  if (!canTransfer) {
    return { ok: false, error: "Anda tidak memiliki izin untuk mengonfirmasi transfer stok." };
  }

  const { error } = await supabase.rpc("complete_stock_transfer", {
    p_business_id: tenant.business.id,
    p_transfer_id: transferId,
  });

  if (error) return { ok: false, error: mapInventoryError(error) };

  revalidatePath("/dashboard/inventory");
  revalidatePath("/dashboard/inventory/transfers");
  revalidatePath("/dashboard");
  return { ok: true, message: "Transfer stok berhasil diselesaikan. Stok kedua cabang telah diperbarui." };
}

export async function cancelStockTransferAction(transferId: string): Promise<ActionResult> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase belum dikonfigurasi." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesi berakhir. Silakan login kembali." };

  const resolved = await resolveActiveTenant(user.id);
  if (!resolved) return { ok: false, error: "Ruang kerja bisnis tidak ditemukan." };

  const tenant = resolved.active;
  const canTransfer =
    tenant.permissions.includes(PERMISSIONS.INVENTORY_TRANSFER) ||
    tenant.permissions.includes(PERMISSIONS.INVENTORY_MANAGE);

  if (!canTransfer) {
    return { ok: false, error: "Anda tidak memiliki izin untuk membatalkan transfer stok." };
  }

  const { error } = await supabase.rpc("cancel_stock_transfer", {
    p_business_id: tenant.business.id,
    p_transfer_id: transferId,
  });

  if (error) return { ok: false, error: mapInventoryError(error) };

  revalidatePath("/dashboard/inventory/transfers");
  return { ok: true, message: "Transfer stok berhasil dibatalkan." };
}
