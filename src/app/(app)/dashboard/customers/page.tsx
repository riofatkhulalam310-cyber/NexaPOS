import { redirect } from "next/navigation";

import { PERMISSIONS } from "@/config/permissions";
import { CustomerManager } from "@/modules/shared/components/customer-manager";
import {
  listBusinessCustomers,
  listRecentCustomerOrders,
} from "@/modules/shared/services/customers.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const { tenant } = await requireBusinessContext();

  if (!tenant.permissions.includes(PERMISSIONS.CUSTOMERS_VIEW)) {
    redirect("/dashboard?notice=insufficient_permission");
  }

  const customers = await listBusinessCustomers(tenant.business.id);
  const ordersByCustomer = await listRecentCustomerOrders(
    tenant.business.id,
    customers.map((c) => c.id),
  );

  return (
    <CustomerManager
      customers={customers}
      ordersByCustomer={ordersByCustomer}
      currency={tenant.business.currency}
      canManage={tenant.permissions.includes(PERMISSIONS.CUSTOMERS_MANAGE)}
    />
  );
}
