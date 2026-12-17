import { PERMISSIONS } from "@/config/permissions";
import { AppointmentsWorkspace } from "@/modules/shared/components/appointments-workspace";
import { requireVerticalPageAccess } from "@/modules/shared/guards";
import { getAppointmentsWorkspaceData } from "@/modules/shared/services/appointments.service";

export const dynamic = "force-dynamic";

export default async function BarbershopPage() {
  const { tenant } = await requireVerticalPageAccess(
    ["barbershop"],
    [PERMISSIONS.APPOINTMENTS_VIEW, PERMISSIONS.APPOINTMENTS_MANAGE],
  );

  const branchId = tenant.branch?.id ?? "";
  const { services, staff, appointments } = branchId
    ? await getAppointmentsWorkspaceData(tenant.business.id, branchId)
    : { services: [], staff: [], appointments: [] };

  return (
    <AppointmentsWorkspace
      vertical="barbershop"
      services={services}
      staff={staff}
      appointments={appointments}
      currency={tenant.business.currency}
      branchName={tenant.branch?.name ?? "Main Branch"}
      canManage={tenant.permissions.includes(PERMISSIONS.APPOINTMENTS_MANAGE)}
    />
  );
}
