import { PERMISSIONS } from "@/config/permissions";
import { RetailWorkspace } from "@/modules/retail/components/retail-workspace";
import { getRetailWorkspaceData } from "@/modules/retail/services/retail.service";
import { requireVerticalPageAccess } from "@/modules/shared/guards";

export const dynamic = "force-dynamic";

export default async function RetailPage() {
  const { tenant } = await requireVerticalPageAccess(
    ["retail"],
    [PERMISSIONS.RETAIL_MANAGE, PERMISSIONS.PRODUCTS_VIEW],
  );

  const { products, variants } = await getRetailWorkspaceData(tenant.business.id);

  return (
    <RetailWorkspace
      products={products}
      variants={variants}
      currency={tenant.business.currency}
    />
  );
}
