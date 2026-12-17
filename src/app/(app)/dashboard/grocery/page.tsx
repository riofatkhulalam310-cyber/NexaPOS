import { PERMISSIONS } from "@/config/permissions";
import { GroceryWorkspace } from "@/modules/grocery/components/grocery-workspace";
import { getGroceryWorkspaceData } from "@/modules/grocery/services/grocery.service";
import { requireVerticalPageAccess } from "@/modules/shared/guards";

export const dynamic = "force-dynamic";

export default async function GroceryPage() {
  const { tenant } = await requireVerticalPageAccess(
    ["grocery"],
    [PERMISSIONS.GROCERY_MANAGE, PERMISSIONS.PRODUCTS_VIEW],
  );

  const { products, units } = await getGroceryWorkspaceData(tenant.business.id);

  return (
    <GroceryWorkspace
      products={products}
      units={units}
      currency={tenant.business.currency}
    />
  );
}
