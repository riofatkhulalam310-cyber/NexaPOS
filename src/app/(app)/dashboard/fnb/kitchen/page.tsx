import { PERMISSIONS } from "@/config/permissions";
import { KitchenDisplay } from "@/modules/food-beverage/components/kitchen-display";
import { listFnbOrders } from "@/modules/food-beverage/services/fnb.service";
import { requireVerticalPageAccess } from "@/modules/shared/guards";

export const dynamic = "force-dynamic";

export default async function KitchenDisplayPage() {
  const { tenant } = await requireVerticalPageAccess(
    ["food_beverage"],
    [PERMISSIONS.FNB_KITCHEN_VIEW, PERMISSIONS.FNB_MANAGE],
  );

  const branchId = tenant.branch?.id ?? "";
  const orders = branchId ? await listFnbOrders(tenant.business.id, branchId) : [];

  return (
    <KitchenDisplay
      businessId={tenant.business.id}
      branchId={branchId}
      branchName={tenant.branch?.name ?? "Main Branch"}
      orders={orders}
    />
  );
}
