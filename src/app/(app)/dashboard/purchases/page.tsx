import { redirect } from "next/navigation";

import { PERMISSIONS } from "@/config/permissions";
import { PurchaseOrderWorkspace } from "@/features/procurement/components/purchase-order-workspace";
import { getPurchaseOrdersWorkspaceData } from "@/features/procurement/services/procurement.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const dynamic = "force-dynamic";

export default async function PurchasesPage() {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.PURCHASES_VIEW)) {
    redirect("/dashboard?notice=insufficient_permission");
  }

  const { suppliers, products, purchaseOrders } = await getPurchaseOrdersWorkspaceData(
    tenant.business.id,
    tenant.branch?.id ?? null,
  );

  return (
    <PurchaseOrderWorkspace
      suppliers={suppliers}
      products={products}
      purchaseOrders={purchaseOrders}
      currency={tenant.business.currency}
      branchName={tenant.branch?.name ?? "Main Branch"}
      canManage={tenant.permissions.includes(PERMISSIONS.PURCHASES_MANAGE)}
      canApprove={tenant.permissions.includes(PERMISSIONS.PURCHASES_APPROVE)}
      canReceive={tenant.permissions.includes(PERMISSIONS.PURCHASES_RECEIVE)}
    />
  );
}
