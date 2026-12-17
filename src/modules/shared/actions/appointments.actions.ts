"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import { createClient } from "@/lib/supabase/server";
import { verifyVerticalActionAccess } from "@/modules/shared/guards";
import type { AppointmentStatus } from "@/types/database";

const serviceSchema = z.object({
  name: z.string().trim().min(1, "Nama layanan wajib diisi").max(160),
  durationMinutes: z.coerce.number().int().min(5).max(480),
  price: z.coerce.number().min(0),
  description: z.string().trim().max(300).optional().or(z.literal("")),
});

const appointmentSchema = z.object({
  customerName: z.string().trim().min(1, "Nama pelanggan wajib diisi").max(140),
  customerPhone: z.string().trim().max(40).optional().or(z.literal("")),
  serviceId: z.string().uuid("Pilih layanan"),
  staffMemberId: z.string().uuid("Pilih barber / stylist"),
  appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid"),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Jam mulai tidak valid"),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Jam selesai tidak valid"),
  notes: z.string().trim().max(400).optional().or(z.literal("")),
});

export type AppointmentActionResult = { ok: true } | { ok: false; error: string };

export async function createAppointmentServiceAction(
  input: z.infer<typeof serviceSchema>,
): Promise<AppointmentActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["barbershop", "salon"],
    [PERMISSIONS.APPOINTMENTS_MANAGE],
  );
  if (!guard.ok) return guard;

  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data layanan tidak valid." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("business_services").insert({
    business_id: guard.ctx.tenant.business.id,
    name: parsed.data.name,
    duration_minutes: parsed.data.durationMinutes,
    price: parsed.data.price,
    description: parsed.data.description || null,
    unit: "service",
  });

  if (error) return { ok: false, error: "Gagal menambahkan layanan." };

  revalidatePath("/dashboard/barbershop");
  revalidatePath("/dashboard/salon");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function createAppointmentAction(
  input: z.infer<typeof appointmentSchema>,
): Promise<AppointmentActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["barbershop", "salon"],
    [PERMISSIONS.APPOINTMENTS_MANAGE],
  );
  if (!guard.ok) return guard;

  const { tenant } = guard.ctx;
  if (!tenant.branch) return { ok: false, error: "Pilih cabang aktif terlebih dahulu." };

  const parsed = appointmentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Data booking tidak valid." };
  }

  if (parsed.data.endTime <= parsed.data.startTime) {
    return { ok: false, error: "Jam selesai harus lebih lambat dari jam mulai." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("appointments").insert({
    business_id: tenant.business.id,
    branch_id: tenant.branch.id,
    customer_name: parsed.data.customerName,
    customer_phone: parsed.data.customerPhone || null,
    service_id: parsed.data.serviceId,
    staff_member_id: parsed.data.staffMemberId,
    appointment_date: parsed.data.appointmentDate,
    start_time: parsed.data.startTime,
    end_time: parsed.data.endTime,
    status: "confirmed",
    notes: parsed.data.notes || null,
  });

  if (error) {
    if (error.code === "23P01") {
      return {
        ok: false,
        error: "Jadwal bentrok! Staff yang dipilih sudah memiliki booking pada jam tersebut.",
      };
    }
    return { ok: false, error: "Gagal menyimpan booking appointment." };
  }

  revalidatePath("/dashboard/barbershop");
  revalidatePath("/dashboard/salon");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function updateAppointmentStatusAction(
  appointmentId: string,
  status: AppointmentStatus,
): Promise<AppointmentActionResult> {
  const guard = await verifyVerticalActionAccess(
    ["barbershop", "salon"],
    [PERMISSIONS.APPOINTMENTS_MANAGE],
  );
  if (!guard.ok) return guard;

  const supabase = await createClient();
  const { error } = await supabase
    .from("appointments")
    .update({ status })
    .eq("id", appointmentId)
    .eq("business_id", guard.ctx.tenant.business.id);

  if (error) return { ok: false, error: "Gagal memperbarui status appointment." };

  revalidatePath("/dashboard/barbershop");
  revalidatePath("/dashboard/salon");
  revalidatePath("/dashboard");
  return { ok: true };
}
