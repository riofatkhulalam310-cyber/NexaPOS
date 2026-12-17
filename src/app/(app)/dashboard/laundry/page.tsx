import { PERMISSIONS } from "@/config/permissions";
import { LaundryWorkspace } from "@/modules/laundry/components/laundry-workspace";
import { getLaundryWorkspaceData } from "@/modules/laundry/services/laundry.service";
import { requireVerticalPageAccess } from "@/modules/shared/guards";

export const dynamic = "force-dynamic";

export default async function LaundryPage() {
  const { tenant } = await requireVerticalPageAccess(["laundry"], [PERMISSIONS.LAUNDRY_MANAGE]);

  const branchId = tenant.branch?.id ?? "";
  const { services, customers, orders } = branchId
    ? await getLaundryWorkspaceData(tenant.business.id, branchId)
    : { services: [], customers: [], orders: [] };

  return (
    <LaundryWorkspace
      services={services}
      customers={customers}
      orders={orders}
      currency={tenant.business.currency}
      branchName={tenant.branch?.name ?? "Main Branch"}
    />
  );
}
