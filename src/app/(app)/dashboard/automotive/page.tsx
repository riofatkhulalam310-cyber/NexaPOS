import { PERMISSIONS } from "@/config/permissions";
import { AutomotiveWorkspace } from "@/modules/automotive/components/automotive-workspace";
import { getAutomotiveWorkspaceData } from "@/modules/automotive/services/automotive.service";
import { requireVerticalPageAccess } from "@/modules/shared/guards";

export const dynamic = "force-dynamic";

export default async function AutomotivePage() {
  const { tenant } = await requireVerticalPageAccess(["automotive"], [PERMISSIONS.AUTOMOTIVE_MANAGE]);

  const branchId = tenant.branch?.id ?? "";
  const { vehicles, customers, catalog, orders } = branchId
    ? await getAutomotiveWorkspaceData(tenant.business.id, branchId)
    : { vehicles: [], customers: [], catalog: [], orders: [] };

  return (
    <AutomotiveWorkspace
      vehicles={vehicles}
      customers={customers}
      catalog={catalog}
      orders={orders}
      currency={tenant.business.currency}
      branchName={tenant.branch?.name ?? "Main Branch"}
    />
  );
}
