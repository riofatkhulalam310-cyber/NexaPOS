import { redirect } from "next/navigation";

import { PERMISSIONS } from "@/config/permissions";
import { ExpenseManager } from "@/features/finance/components/expense-manager";
import {
  getFinanceAnalytics,
  resolveDateRange,
} from "@/features/finance/services/finance.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
};

export default async function FinanceExpensesPage({ searchParams }: Props) {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.FINANCE_VIEW)) {
    redirect("/dashboard?notice=insufficient_permission");
  }

  const sp = await searchParams;
  const range = resolveDateRange(sp.range, sp.from, sp.to);
  const data = await getFinanceAnalytics(tenant.business.id, tenant.branch?.id ?? null, range);

  return (
    <ExpenseManager
      expenses={data.expenseRows}
      categories={data.categories}
      suppliers={data.suppliers}
      currency={tenant.business.currency}
      rangeFrom={range.from}
      rangeTo={range.to}
      canManage={tenant.permissions.includes(PERMISSIONS.FINANCE_EXPENSES_MANAGE)}
      canExport={tenant.permissions.includes(PERMISSIONS.FINANCE_REPORTS_VIEW)}
    />
  );
}
