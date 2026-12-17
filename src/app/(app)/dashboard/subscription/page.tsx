import { redirect } from "next/navigation";

import { PERMISSIONS } from "@/config/permissions";
import { SubscriptionWorkspace } from "@/features/subscription/components/subscription-workspace";
import { getMidtransConfig } from "@/features/subscription/providers/midtrans";
import {
  getBusinessSubscriptionSummary,
  listPublicSubscriptionPlans,
} from "@/features/subscription/services/subscription.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ plan?: string; cycle?: string; order_id?: string }>;
};

export default async function SubscriptionDashboardPage({ searchParams }: Props) {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.SUBSCRIPTION_VIEW)) {
    redirect("/dashboard?notice=insufficient_permission");
  }

  const sp = await searchParams;
  const [summary, plans] = await Promise.all([
    getBusinessSubscriptionSummary(tenant.business.id),
    listPublicSubscriptionPlans(),
  ]);

  const initialCycle = sp.cycle === "yearly" ? "yearly" : "monthly";

  return (
    <SubscriptionWorkspace
      businessName={tenant.business.name}
      canManage={tenant.permissions.includes(PERMISSIONS.SUBSCRIPTION_MANAGE)}
      summary={summary}
      plans={plans}
      midtransStatus={getMidtransConfig()}
      initialPlanKey={sp.plan}
      initialCycle={initialCycle}
      returnedOrderId={sp.order_id}
    />
  );
}
