import { PERMISSIONS } from "@/config/permissions";
import { requireVerticalPageAccess } from "@/modules/shared/guards";
import { WholesaleWorkspace } from "@/modules/wholesale/components/wholesale-workspace";
import { getWholesaleWorkspaceData } from "@/modules/wholesale/services/wholesale.service";

export const dynamic = "force-dynamic";

export default async function WholesalePage() {
  const { tenant } = await requireVerticalPageAccess(
    ["wholesale"],
    [PERMISSIONS.WHOLESALE_MANAGE, PERMISSIONS.PRODUCTS_VIEW],
  );

  const { products, tiers } = await getWholesaleWorkspaceData(tenant.business.id);

  return (
    <WholesaleWorkspace
      products={products}
      tiers={tiers}
      currency={tenant.business.currency}
    />
  );
}
