import { AlertTriangle } from "lucide-react";
import { redirect } from "next/navigation";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PERMISSIONS } from "@/config/permissions";
import { FinancialTrendChart } from "@/features/analytics/components/analytics-charts";
import { AnalyticsHeader } from "@/features/analytics/components/analytics-header";
import {
  computeGrowth,
  resolveAnalyticsDateRange,
} from "@/features/analytics/lib/date-range";
import { getFinanceAnalytics } from "@/features/finance/services/finance.service";
import { requireBusinessContext } from "@/services/tenant.service";
import { formatCurrency } from "@/utils/format";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
};

export default async function FinancialAnalyticsPage({ searchParams }: Props) {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.ANALYTICS_FINANCIAL_VIEW)) {
    redirect("/dashboard/analytics?notice=insufficient_permission");
  }

  const sp = await searchParams;
  const range = resolveAnalyticsDateRange(sp.range, sp.from, sp.to);
  const businessId = tenant.business.id;
  const branchId = tenant.branch?.id ?? null;
  const currency = tenant.business.currency;

  const [curr, prev] = await Promise.all([
    getFinanceAnalytics(businessId, branchId, { preset: "custom", from: range.from, to: range.to }),
    getFinanceAnalytics(businessId, branchId, { preset: "custom", from: range.prevFrom, to: range.prevTo }),
  ]);

  const revGrowth = computeGrowth(curr.summary.totalRevenue, prev.summary.totalRevenue);
  const expGrowth = computeGrowth(curr.summary.totalExpenses, prev.summary.totalExpenses);
  const netGrowth = computeGrowth(curr.summary.netProfit, prev.summary.netProfit);

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        title="Financial Analytics"
        subtitle="Anti-double-counting POS, pemisahan arus kas tunai vs non-tunai, dan HPP transparan"
        range={range}
        permissions={tenant.permissions}
        exportType="financial"
      />

      {!curr.summary.cogsComplete && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" />
          <div>
            <strong>Peringatan HPP Parsial:</strong> Data biaya perolehan produk (`product_cost_history`) belum mencakup seluruh produk terjual. Nilai Net Profit bersifat sementara hingga HPP lengkap.
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Total Revenue</div>
            <div className="mt-1 text-2xl font-bold text-white">{formatCurrency(curr.summary.totalRevenue, currency)}</div>
            <div className="mt-1 text-[11px] text-[#1EC1CB]">{revGrowth.label}</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Total Expenses</div>
            <div className="mt-1 text-2xl font-bold text-rose-300">{formatCurrency(curr.summary.totalExpenses, currency)}</div>
            <div className="mt-1 text-[11px] text-[#A1A1B5]">{expGrowth.label}</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Net Profit</div>
            <div className={`mt-1 text-2xl font-bold ${curr.summary.netProfit >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
              {formatCurrency(curr.summary.netProfit, currency)}
            </div>
            <div className="mt-1 text-[11px] text-[#A1A1B5]">{netGrowth.label}</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Cash In vs Cash Out</div>
            <div className="mt-1 text-lg font-bold text-emerald-300">
              +{formatCurrency(curr.summary.cashIn, currency)}
            </div>
            <div className="text-xs text-rose-300">-{formatCurrency(curr.summary.cashOut, currency)} (Tunai)</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="glass border-white/12 bg-white/[0.04] lg:col-span-8">
          <CardHeader><CardTitle className="text-base text-white">Cash &amp; Non-Cash Trend</CardTitle></CardHeader>
          <CardContent>
            <FinancialTrendChart data={curr.dailySeries} />
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.04] lg:col-span-4">
          <CardHeader><CardTitle className="text-base text-white">Expenses by Category</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {curr.expensesByCategory.length === 0 ? (
              <p className="text-[#A1A1B5]">Belum ada pengeluaran pada periode ini.</p>
            ) : (
              curr.expensesByCategory.map((c) => (
                <div key={c.name} className="flex justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                  <span className="text-white">{c.name}</span>
                  <span className="font-semibold text-rose-300">{formatCurrency(c.total, currency)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
