import { redirect } from "next/navigation";

import { PERMISSIONS } from "@/config/permissions";
import { FinanceOverviewClient } from "@/features/finance/components/finance-overview-client";
import {
  getFinanceAnalytics,
  resolveDateRange,
} from "@/features/finance/services/finance.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
};

export default async function FinancePage({ searchParams }: Props) {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.FINANCE_VIEW)) {
    redirect("/dashboard?notice=insufficient_permission");
  }

  const sp = await searchParams;
  const range = resolveDateRange(sp.range, sp.from, sp.to);
  const data = await getFinanceAnalytics(tenant.business.id, tenant.branch?.id ?? null, range);

  return (
    <FinanceOverviewClient
      data={data}
      currency={tenant.business.currency}
      branchName={tenant.branch?.name ?? "Semua Cabang"}
      canExport={tenant.permissions.includes(PERMISSIONS.FINANCE_REPORTS_VIEW)}
    />
  );
}
