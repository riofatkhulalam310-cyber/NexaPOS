"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import { createClient } from "@/lib/supabase/server";
import { verifyVerticalActionAccess } from "@/modules/shared/guards";

const moduleSettingSchema = z.object({
  moduleKey: z
    .string()
    .trim()
    .regex(/^[a-z0-9_]+$/, "Module key hanya boleh huruf kecil, angka, dan underscore")
    .min(2)
    .max(40),
  isEnabled: z.boolean(),
  label: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(240).optional(),
});

const customServiceSchema = z.object({
  name: z.string().trim().min(1, "Nama layanan wajib diisi").max(160),
  price: z.coerce.number().min(0),
  unit: z.string().trim().min(1).max(24).default("service"),
  description: z.string().trim().max(300).optional().or(z.literal("")),
});

export type OtherActionResult = { ok: true } | { ok: false; error: string };

export async function upsertModuleSettingAction(
  input: z.infer<typeof moduleSettingSchema>,
): Promise<OtherActionResult> {
  const guard = await verifyVerticalActionAccess(["other"], [PERMISSIONS.SETTINGS_MANAGE]);
  if (!guard.ok) return guard;

  const parsed = moduleSettingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Konfigurasi modul tidak valid." };
  }

  // Strictly validated JSONB schema (no arbitrary untrusted keys)
  const configuration = {
    label: parsed.data.label || parsed.data.moduleKey,
    notes: parsed.data.notes || "",
  };

  const supabase = await createClient();
  const { error } = await supabase.from("business_module_settings").upsert(
    {
      business_id: guard.ctx.tenant.business.id,
      module_key: parsed.data.moduleKey,
      is_enabled: parsed.data.isEnabled,
      configuration,
    },
    { onConflict: "business_id,module_key" },
  );

  if (error) {
    return { ok: false, error: "Hanya Owner bisnis yang dapat mengubah konfigurasi modul." };
  }

  revalidatePath("/dashboard/other");
  return { ok: true };
}

export async function createCustomServiceAction(
  input: z.infer<typeof customServiceSchema>,
): Promise<OtherActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["other"],
    [PERMISSIONS.PRODUCTS_MANAGE, PERMISSIONS.SETTINGS_MANAGE],
  );
  if (!guard.ok) return guard;

  const parsed = customServiceSchema.safeParse(input);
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

  if (error) return { ok: false, error: "Gagal menambahkan layanan kustom." };

  revalidatePath("/dashboard/other");
  return { ok: true };
}
