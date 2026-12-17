"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import { createClient } from "@/lib/supabase/server";
import { requireBusinessContext } from "@/services/tenant.service";

const customerSchema = z.object({
  name: z.string().trim().min(1, "Nama pelanggan wajib diisi").max(140),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  email: z.string().trim().email("Format email tidak valid").max(160).optional().or(z.literal("")),
  customerType: z.enum(["regular", "vip", "wholesale"]).default("regular"),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export type CustomerActionResult = { ok: true; id?: string } | { ok: false; error: string };

export async function createCustomerAction(
  input: z.infer<typeof customerSchema>,
): Promise<CustomerActionResult> {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.CUSTOMERS_MANAGE)) {
    return { ok: false, error: "Anda tidak memiliki izin untuk menambah pelanggan." };
  }

  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data pelanggan tidak valid." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .insert({
      business_id: tenant.business.id,
      name: parsed.data.name,
      phone: parsed.data.phone || null,
      email: parsed.data.email || null,
      customer_type: parsed.data.customerType,
      address: parsed.data.address || null,
      notes: parsed.data.notes || null,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Nomor telepon atau email pelanggan sudah terdaftar di bisnis ini." };
    }
    return { ok: false, error: "Gagal menyimpan data pelanggan." };
  }

  revalidatePath("/dashboard/customers");
  revalidatePath("/dashboard");
  return { ok: true, id: data.id };
}

export async function updateCustomerAction(
  customerId: string,
  input: z.infer<typeof customerSchema>,
): Promise<CustomerActionResult> {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.CUSTOMERS_MANAGE)) {
    return { ok: false, error: "Anda tidak memiliki izin untuk mengubah pelanggan." };
  }

  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data pelanggan tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("customers")
    .update({
      name: parsed.data.name,
      phone: parsed.data.phone || null,
      email: parsed.data.email || null,
      customer_type: parsed.data.customerType,
      address: parsed.data.address || null,
      notes: parsed.data.notes || null,
    })
    .eq("id", customerId)
    .eq("business_id", tenant.business.id);

  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "Nomor telepon atau email pelanggan sudah digunakan pelanggan lain." };
    }
    return { ok: false, error: "Gagal memperbarui data pelanggan." };
  }

  revalidatePath("/dashboard/customers");
  return { ok: true, id: customerId };
}

export async function deleteCustomerAction(customerId: string): Promise<CustomerActionResult> {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.CUSTOMERS_MANAGE)) {
    return { ok: false, error: "Anda tidak memiliki izin untuk menghapus pelanggan." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("customers")
    .delete()
    .eq("id", customerId)
    .eq("business_id", tenant.business.id);

  if (error) {
    return { ok: false, error: "Gagal menghapus pelanggan." };
  }

  revalidatePath("/dashboard/customers");
  revalidatePath("/dashboard");
  return { ok: true };
}
