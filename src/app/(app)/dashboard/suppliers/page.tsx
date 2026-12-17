import { redirect } from "next/navigation";

import { PERMISSIONS } from "@/config/permissions";
import { SupplierManager } from "@/features/procurement/components/supplier-manager";
import { listSuppliersWithStats } from "@/features/procurement/services/procurement.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.SUPPLIERS_VIEW)) {
    redirect("/dashboard?notice=insufficient_permission");
  }

  const suppliers = await listSuppliersWithStats(tenant.business.id);

  return (
    <SupplierManager
      suppliers={suppliers}
      currency={tenant.business.currency}
      canManage={tenant.permissions.includes(PERMISSIONS.SUPPLIERS_MANAGE)}
    />
  );
}
