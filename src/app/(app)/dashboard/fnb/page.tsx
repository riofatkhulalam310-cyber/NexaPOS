import { PERMISSIONS } from "@/config/permissions";
import { FnbWorkspace } from "@/modules/food-beverage/components/fnb-workspace";
import {
  listActiveFnbProducts,
  listFnbOrders,
  listFnbTables,
} from "@/modules/food-beverage/services/fnb.service";
import { requireVerticalPageAccess } from "@/modules/shared/guards";

export const dynamic = "force-dynamic";

export default async function FnbPage() {
  const { tenant } = await requireVerticalPageAccess(
    ["food_beverage"],
    [PERMISSIONS.FNB_ORDERS_VIEW, PERMISSIONS.FNB_MANAGE],
  );

  const branchId = tenant.branch?.id;
  const [tables, orders, products] = await Promise.all([
    branchId ? listFnbTables(tenant.business.id, branchId) : Promise.resolve([]),
    branchId ? listFnbOrders(tenant.business.id, branchId) : Promise.resolve([]),
    listActiveFnbProducts(tenant.business.id),
  ]);

  return (
    <FnbWorkspace
      tables={tables}
      orders={orders}
      products={products}
      currency={tenant.business.currency}
      branchName={tenant.branch?.name ?? "Main Branch"}
      canManageTables={tenant.permissions.includes(PERMISSIONS.FNB_MANAGE)}
      canManageOrders={
        tenant.permissions.includes(PERMISSIONS.FNB_ORDERS_MANAGE) ||
        tenant.permissions.includes(PERMISSIONS.FNB_MANAGE)
      }
    />
  );
}
