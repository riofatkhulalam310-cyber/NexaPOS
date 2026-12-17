"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import { requirePlatformAdmin } from "@/features/subscription/services/subscription.service";
import { createClient } from "@/lib/supabase/server";
import { requireBusinessContext } from "@/services/tenant.service";

type ActionResult = { ok: true; message: string } | { ok: false; error: string };

const downgradeSchema = z.object({
  planKey: z.enum(["basic", "starter", "business", "pro"]),
  billingCycle: z.enum(["monthly", "yearly"]),
});

export async function scheduleSubscriptionDowngradeAction(input: {
  planKey: string;
  billingCycle: string;
}): Promise<ActionResult> {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.SUBSCRIPTION_MANAGE)) {
    return { ok: false, error: "Hanya Owner bisnis yang dapat mengubah paket langganan." };
  }

  const parsed = downgradeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Pilihan paket atau siklus tagihan tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("schedule_subscription_downgrade", {
    p_business_id: tenant.business.id,
    p_plan_key: parsed.data.planKey,
    p_billing_cycle: parsed.data.billingCycle,
  });

  if (error) {
    return { ok: false, error: error.message || "Gagal menjadwalkan downgrade paket." };
  }

  revalidatePath("/dashboard/subscription");
  return {
    ok: true,
    message: `Downgrade ke paket ${parsed.data.planKey.toUpperCase()} dijadwalkan aktif pada akhir periode berjalan tanpa menghapus data bisnis.`,
  };
}

export async function cancelBusinessSubscriptionAction(
  immediate = false,
): Promise<ActionResult> {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.SUBSCRIPTION_MANAGE)) {
    return { ok: false, error: "Hanya Owner bisnis yang dapat membatalkan langganan." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_business_subscription", {
    p_business_id: tenant.business.id,
    p_immediate: immediate,
  });

  if (error) {
    return { ok: false, error: error.message || "Gagal membatalkan langganan." };
  }

  revalidatePath("/dashboard/subscription");
  return {
    ok: true,
    message: immediate
      ? "Langganan dibatalkan. Seluruh data bisnis Anda tetap tersimpan dengan aman."
      : "Pembatalan dijadwalkan di akhir periode berjalan. Seluruh data bisnis tetap aman.",
  };
}

const updatePlanSchema = z.object({
  planId: z.string().uuid(),
  monthlyPriceIdr: z.number().min(0),
  yearlyPriceIdr: z.number().min(0),
  gracePeriodDays: z.number().int().min(0).max(60),
  isActive: z.boolean(),
});

export async function updatePlatformPlanAction(input: {
  planId: string;
  monthlyPriceIdr: number;
  yearlyPriceIdr: number;
  gracePeriodDays: number;
  isActive: boolean;
}): Promise<ActionResult> {
  await requirePlatformAdmin();
  const parsed = updatePlanSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Input konfigurasi paket tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("subscription_plans")
    .update({
      monthly_price_idr: parsed.data.monthlyPriceIdr,
      yearly_price_idr: parsed.data.yearlyPriceIdr,
      grace_period_days: parsed.data.gracePeriodDays,
      is_active: parsed.data.isActive,
    })
    .eq("id", parsed.data.planId);

  if (error) {
    return { ok: false, error: error.message || "Gagal memperbarui konfigurasi paket." };
  }

  revalidatePath("/platform-admin/subscriptions");
  revalidatePath("/pricing");
  revalidatePath("/dashboard/subscription");
  return { ok: true, message: "Konfigurasi paket berhasil diperbarui." };
}

const updateFeatureSchema = z.object({
  featureId: z.string().uuid(),
  isEnabled: z.boolean(),
  limitValue: z.number().int().min(0).nullable(),
});

export async function updatePlatformPlanFeatureAction(input: {
  featureId: string;
  isEnabled: boolean;
  limitValue: number | null;
}): Promise<ActionResult> {
  await requirePlatformAdmin();
  const parsed = updateFeatureSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Konfigurasi entitlement tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("plan_features")
    .update({
      is_enabled: parsed.data.isEnabled,
      limit_value: parsed.data.limitValue,
    })
    .eq("id", parsed.data.featureId);

  if (error) {
    return { ok: false, error: error.message || "Gagal memperbarui entitlement fitur." };
  }

  revalidatePath("/platform-admin/subscriptions");
  revalidatePath("/pricing");
  revalidatePath("/dashboard/subscription");
  return { ok: true, message: "Entitlement fitur berhasil diperbarui." };
}
