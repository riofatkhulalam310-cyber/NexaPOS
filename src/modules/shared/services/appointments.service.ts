import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { AppointmentStatus, Tables } from "@/types/database";

export type AppointmentServiceRow = Tables<"business_services">;

export type StaffMemberOption = {
  id: string;
  name: string;
  role: string;
};

export type AppointmentView = {
  id: string;
  customer_name: string;
  customer_phone: string | null;
  service_name: string;
  service_price: number;
  staff_name: string;
  appointment_date: string;
  start_time: string;
  end_time: string;
  status: AppointmentStatus;
  notes: string | null;
};

export async function getAppointmentsWorkspaceData(businessId: string, branchId: string): Promise<{
  services: AppointmentServiceRow[];
  staff: StaffMemberOption[];
  appointments: AppointmentView[];
}> {
  const supabase = await createClient();

  const [{ data: svcData }, { data: membersData }, { data: apptData }] = await Promise.all([
    supabase
      .from("business_services")
      .select("*")
      .eq("business_id", businessId)
      .order("name", { ascending: true }),
    supabase
      .from("business_members")
      .select("id, role, user_id")
      .eq("business_id", businessId)
      .eq("status", "active"),
    supabase
      .from("appointments")
      .select("*")
      .eq("business_id", businessId)
      .eq("branch_id", branchId)
      .order("appointment_date", { ascending: false })
      .order("start_time", { ascending: true })
      .limit(80),
  ]);

  const members = membersData ?? [];
  const userIds = Array.from(new Set(members.map((m) => m.user_id)));
  const { data: profilesData } =
    userIds.length > 0
      ? await supabase.from("profiles").select("id, full_name, email").in("id", userIds)
      : { data: [] as { id: string; full_name: string | null; email: string | null }[] };

  const profileMap = new Map(
    (profilesData ?? []).map((p) => [p.id, p.full_name?.trim() || p.email || "Staff"]),
  );

  const staff: StaffMemberOption[] = members.map((m) => ({
    id: m.id,
    name: profileMap.get(m.user_id) ?? "Staff",
    role: m.role,
  }));

  const services: AppointmentServiceRow[] = (svcData ?? []).map((s) => ({
    ...s,
    price: Number(s.price),
  }));

  const svcMap = new Map(services.map((s) => [s.id, s]));
  const staffMap = new Map(staff.map((st) => [st.id, st.name]));

  const appointments: AppointmentView[] = (apptData ?? []).map((a) => {
    const svc = svcMap.get(a.service_id);
    return {
      id: a.id,
      customer_name: a.customer_name,
      customer_phone: a.customer_phone,
      service_name: svc?.name ?? "Layanan",
      service_price: svc?.price ?? 0,
      staff_name: staffMap.get(a.staff_member_id) ?? "Staff",
      appointment_date: a.appointment_date,
      start_time: a.start_time.slice(0, 5),
      end_time: a.end_time.slice(0, 5),
      status: a.status,
      notes: a.notes,
    };
  });

  return { services, staff, appointments };
}
