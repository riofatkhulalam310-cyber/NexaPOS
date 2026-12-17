"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import { createClient } from "@/lib/supabase/server";
import { requireBusinessContext } from "@/services/tenant.service";

const txSchema = z.object({
  txType: z.enum(["income", "expense"]),
  amount: z.coerce.number().positive("Nominal harus lebih dari 0"),
  txDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid"),
  paymentMethod: z.enum(["cash", "manual_transfer", "qris_manual", "card_manual"]).default("cash"),
  categoryId: z.string().uuid().optional().nullable(),
  supplierId: z.string().uuid().optional().nullable(),
  notes: z.string().trim().max(400).optional().or(z.literal("")),
  attachmentUrl: z.string().trim().url("URL bukti tidak valid").max(500).optional().or(z.literal("")),
  idempotencyKey: z.string().trim().min(8).max(120),
});

const categorySchema = z.object({
  name: z.string().trim().min(1, "Nama kategori wajib diisi").max(100),
  type: z.enum(["income", "expense"]),
  color: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).default("#1EC1CB"),
});

export type FinanceActionResult = { ok: true; id?: string } | { ok: false; error: string };

export async function createFinancialTxAction(
  input: z.infer<typeof txSchema>,
): Promise<FinanceActionResult> {
  const { tenant } = await requireBusinessContext();
  if (!tenant.branch) return { ok: false, error: "Pilih cabang aktif terlebih dahulu." };

  const requiredPerm =
    input.txType === "income" ? PERMISSIONS.FINANCE_INCOME_MANAGE : PERMISSIONS.FINANCE_EXPENSES_MANAGE;
  if (!tenant.permissions.includes(requiredPerm)) {
    return { ok: false, error: "Anda tidak memiliki izin untuk mencatat transaksi ini." };
  }

  const parsed = txSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data transaksi tidak valid." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_financial_transaction", {
    p_business_id: tenant.business.id,
    p_branch_id: tenant.branch.id,
    p_tx_type: parsed.data.txType,
    p_amount: parsed.data.amount,
    p_tx_date: parsed.data.txDate,
    p_payment_method: parsed.data.paymentMethod,
    p_category_id: parsed.data.categoryId ?? null,
    p_supplier_id: parsed.data.supplierId ?? null,
    p_reference_type: "manual",
    p_notes: parsed.data.notes || null,
    p_attachment_url: parsed.data.attachmentUrl || null,
    p_idempotency_key: parsed.data.idempotencyKey,
  });

  if (error) {
    return { ok: false, error: error.message || "Gagal mencatat transaksi keuangan." };
  }

  revalidatePath("/dashboard/finance");
  revalidatePath("/dashboard/finance/income");
  revalidatePath("/dashboard/finance/expenses");
  revalidatePath("/dashboard/finance/cash-flow");
  revalidatePath("/dashboard/finance/profit-loss");
  return { ok: true, id: data };
}

export async function voidFinancialTxAction(
  txId: string,
  txType: "income" | "expense",
  reason: string,
): Promise<FinanceActionResult> {
  const { tenant } = await requireBusinessContext();
  const requiredPerm =
    txType === "income" ? PERMISSIONS.FINANCE_INCOME_MANAGE : PERMISSIONS.FINANCE_EXPENSES_MANAGE;
  if (!tenant.permissions.includes(requiredPerm)) {
    return { ok: false, error: "Anda tidak memiliki izin untuk membatalkan transaksi ini." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("void_financial_transaction", {
    p_business_id: tenant.business.id,
    p_tx_id: txId,
    p_reason: reason || "Dibatalkan pengguna",
  });

  if (error) {
    return { ok: false, error: error.message || "Gagal membatalkan transaksi." };
  }

  revalidatePath("/dashboard/finance");
  revalidatePath("/dashboard/finance/income");
  revalidatePath("/dashboard/finance/expenses");
  revalidatePath("/dashboard/finance/cash-flow");
  revalidatePath("/dashboard/finance/profit-loss");
  return { ok: true };
}

export async function createFinanceCategoryAction(
  input: z.infer<typeof categorySchema>,
): Promise<FinanceActionResult> {
  const { tenant } = await requireBusinessContext();
  if (
    !tenant.permissions.includes(PERMISSIONS.FINANCE_EXPENSES_MANAGE) &&
    !tenant.permissions.includes(PERMISSIONS.FINANCE_INCOME_MANAGE)
  ) {
    return { ok: false, error: "Anda tidak memiliki izin mengelola kategori keuangan." };
  }

  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data kategori tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("finance_categories").insert({
    business_id: tenant.business.id,
    name: parsed.data.name,
    type: parsed.data.type,
    color: parsed.data.color,
  });

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Nama kategori tersebut sudah ada." };
    }
    return { ok: false, error: "Gagal menambahkan kategori keuangan." };
  }

  revalidatePath("/dashboard/finance/income");
  revalidatePath("/dashboard/finance/expenses");
  return { ok: true };
}

export async function toggleFinanceCategoryAction(
  categoryId: string,
  isActive: boolean,
): Promise<FinanceActionResult> {
  const { tenant } = await requireBusinessContext();
  if (
    !tenant.permissions.includes(PERMISSIONS.FINANCE_EXPENSES_MANAGE) &&
    !tenant.permissions.includes(PERMISSIONS.FINANCE_INCOME_MANAGE)
  ) {
    return { ok: false, error: "Anda tidak memiliki izin mengelola kategori keuangan." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("finance_categories")
    .update({ is_active: isActive })
    .eq("id", categoryId)
    .eq("business_id", tenant.business.id);

  if (error) return { ok: false, error: "Gagal memperbarui status kategori." };

  revalidatePath("/dashboard/finance/income");
  revalidatePath("/dashboard/finance/expenses");
  return { ok: true };
}
