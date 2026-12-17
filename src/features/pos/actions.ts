"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import type { ActionResult } from "@/features/auth/actions";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { getTransactionDetail, type TransactionDetailRecord } from "@/services/pos.service";
import { resolveActiveTenant } from "@/services/tenant.service";

const createPosTxSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.uuid("Produk tidak valid."),
        quantity: z.number().int().positive("Jumlah item minimal 1.").max(10_000),
      }),
    )
    .min(1, "Keranjang tidak boleh kosong."),
  discountAmount: z.number().min(0, "Diskon tidak boleh negatif.").default(0),
  paymentMethod: z.enum(["cash", "manual_transfer", "qris_manual", "card_manual"]),
  paymentStatus: z.enum(["paid", "pending"]).default("paid"),
  amountTendered: z.number().min(0).nullable().optional(),
  idempotencyKey: z.string().trim().min(8, "Idempotency key tidak valid.").max(128),
  notes: z.string().trim().max(300).optional().or(z.literal("")),
});

export type CreatePosTransactionInput = z.infer<typeof createPosTxSchema>;

/**
 * Atomic, server-priced POS checkout Server Action.
 * - Never trusts client prices or totals: PostgreSQL RPC `create_pos_transaction`
 *   looks up live active products from DB and recomputes subtotal, discount, grand total, and change.
 * - Enforces `pos.access` permission, active business & branch ownership, and idempotency key deduplication.
 */
export async function createPosTransactionAction(
  input: CreatePosTransactionInput,
): Promise<ActionResult<{ transaction: TransactionDetailRecord }>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Konfigurasi Supabase belum tersedia." };
  }

  const parsed = createPosTxSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data transaksi tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesi Anda telah berakhir. Silakan masuk kembali." };

  const resolved = await resolveActiveTenant(user.id);
  if (!resolved) return { ok: false, error: "Ruang kerja bisnis tidak ditemukan." };

  const tenant = resolved.active;
  if (!tenant.permissions.includes(PERMISSIONS.POS_ACCESS)) {
    return { ok: false, error: "Anda tidak memiliki izin kasir (pos.access) untuk memproses transaksi." };
  }
  if (!tenant.branch) {
    return { ok: false, error: "Tidak ada cabang aktif yang dapat digunakan untuk transaksi." };
  }

  const rpcItems = parsed.data.items.map((i) => ({
    product_id: i.productId,
    quantity: i.quantity,
  }));

  const { data: txId, error: rpcError } = await supabase.rpc("create_pos_transaction", {
    p_business_id: tenant.business.id,
    p_branch_id: tenant.branch.id,
    p_items: rpcItems,
    p_discount_amount: parsed.data.discountAmount,
    p_payment_method: parsed.data.paymentMethod,
    p_payment_status: parsed.data.paymentStatus,
    p_amount_tendered: parsed.data.amountTendered ?? null,
    p_idempotency_key: parsed.data.idempotencyKey,
    p_notes: parsed.data.notes ? parsed.data.notes.trim() : null,
    p_metadata: {
      business_type: tenant.business.business_type,
    },
  });

  if (rpcError || !txId) {
    const rawMsg = (rpcError?.message ?? "").toLowerCase();
    if (rawMsg.includes("inventory not configured")) {
      return {
        ok: false,
        error: "Stok produk belum diatur pada cabang ini. Silakan atur stok awal di menu Inventory terlebih dahulu.",
      };
    }
    if (rawMsg.includes("insufficient stock")) {
      return { ok: false, error: "Stok produk tidak mencukupi untuk menyelesaikan transaksi ini." };
    }
    if (rawMsg.includes("cash tendered is less")) {
      return { ok: false, error: "Nominal uang tunai kurang dari total tagihan." };
    }
    if (rawMsg.includes("discount cannot exceed")) {
      return { ok: false, error: "Diskon tidak boleh melebihi subtotal." };
    }
    if (rawMsg.includes("product not found")) {
      return { ok: false, error: "Satu atau lebih produk tidak ditemukan atau sudah dinonaktifkan." };
    }
    if (rawMsg.includes("permission") || rawMsg.includes("branch access")) {
      return { ok: false, error: "Anda tidak memiliki izin untuk membuat transaksi pada cabang ini." };
    }
    return { ok: false, error: "Transaksi gagal disimpan. Silakan periksa keranjang dan coba lagi." };
  }

  const transaction = await getTransactionDetail(tenant.business.id, txId);
  if (!transaction) {
    return { ok: false, error: "Transaksi tersimpan, namun gagal memuat detail struk." };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/transactions");
  revalidatePath("/dashboard/inventory");
  return {
    ok: true,
    message: `Transaksi ${transaction.transactionNumber} berhasil dicatat.`,
    data: { transaction },
  };
}
