import { redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PERMISSIONS } from "@/config/permissions";
import { PAYMENT_METHOD_LABELS } from "@/config/pos";
import { SalesGranularityChart } from "@/features/analytics/components/analytics-charts";
import { AnalyticsHeader } from "@/features/analytics/components/analytics-header";
import { resolveAnalyticsDateRange } from "@/features/analytics/lib/date-range";
import {
  getBranchAnalytics,
  getCustomerAnalytics,
  getProductAnalytics,
  getSalesAnalytics,
  getVerticalAnalytics,
} from "@/features/analytics/services/analytics.service";
import { getFinanceAnalytics } from "@/features/finance/services/finance.service";
import { requireBusinessContext } from "@/services/tenant.service";
import { formatCurrency } from "@/utils/format";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
};

export default async function AnalyticsOverviewPage({ searchParams }: Props) {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.ANALYTICS_VIEW)) {
    redirect("/dashboard?notice=insufficient_permission");
  }

  const sp = await searchParams;
  const range = resolveAnalyticsDateRange(sp.range, sp.from, sp.to);
  const businessId = tenant.business.id;
  const branchId = tenant.branch?.id ?? null;
  const currency = tenant.business.currency;

  const canFinancial = tenant.permissions.includes(PERMISSIONS.ANALYTICS_FINANCIAL_VIEW);
  const canBranches = tenant.permissions.includes(PERMISSIONS.ANALYTICS_BRANCHES_VIEW);

  const [sales, products, customers, vertical, finance, branches] = await Promise.all([
    getSalesAnalytics(businessId, branchId, range),
    getProductAnalytics(businessId, branchId, range),
    getCustomerAnalytics(businessId, branchId, range),
    getVerticalAnalytics(businessId, branchId, tenant.business.business_type, range),
    canFinancial
      ? getFinanceAnalytics(businessId, branchId, { preset: "custom", from: range.from, to: range.to })
      : Promise.resolve(null),
    canBranches ? getBranchAnalytics(businessId, range) : Promise.resolve([]),
  ]);

  const totalRevenue = finance ? finance.summary.totalRevenue : sales.current.paidRevenue;

  const recentInsights: { label: string; detail: string }[] = [];
  if (sales.current.paidCount > 0) {
    recentInsights.push({
      label: "Performa Penjualan",
      detail: `${sales.current.paidCount} transaksi lunas menghasilkan ${formatCurrency(sales.current.paidRevenue, currency)} (${sales.revenueGrowth.label}).`,
    });
  } else {
    recentInsights.push({
      label: "Aktivitas Penjualan",
      detail: `Belum ada transaksi POS lunas pada periode ${range.from} s.d. ${range.to}.`,
    });
  }
  if (products.topByRevenue[0]) {
    const top = products.topByRevenue[0];
    recentInsights.push({
      label: "Produk Kontributor Terbesar",
      detail: `${top.name} menyumbang ${top.contributionPct}% (${formatCurrency(top.revenue, currency)} · ${top.units_sold} unit).`,
    });
  }
  if (finance && !finance.summary.cogsComplete) {
    recentInsights.push({
      label: "Kelengkapan Data HPP",
      detail: "Sebagian produk belum memiliki catatan biaya perolehan PO; laba bersih bersifat sementara.",
    });
  }
  if (sales.current.pendingCount > 0) {
    recentInsights.push({
      label: "Transaksi Pending",
      detail: `${sales.current.pendingCount} transaksi senilai ${formatCurrency(sales.current.pendingAmount, currency)} belum lunas dan dikecualikan dari revenue.`,
    });
  }

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        title="Analytics & Business Intelligence"
        subtitle={`${tenant.business.name}${tenant.branch ? ` · ${tenant.branch.name}` : ""}`}
        range={range}
        permissions={tenant.permissions}
        exportType="sales"
      />

      {/* 8 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Total Revenue</div>
            <div className="mt-1 text-2xl font-bold text-white">{formatCurrency(totalRevenue, currency)}</div>
            <div className="mt-1 text-[11px] text-[#1EC1CB]">{sales.revenueGrowth.label}</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Total Transactions (Paid)</div>
            <div className="mt-1 text-2xl font-bold text-white">{sales.current.paidCount.toLocaleString("id-ID")}</div>
            <div className="mt-1 text-[11px] text-[#A1A1B5]">{sales.txGrowth.label}</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Average Order Value</div>
            <div className="mt-1 text-2xl font-bold text-white">{formatCurrency(sales.current.averageOrderValue, currency)}</div>
            <div className="mt-1 text-[11px] text-[#A1A1B5]">{sales.aovGrowth.label}</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Sales Growth</div>
            <div className={`mt-1 text-2xl font-bold ${sales.revenueGrowth.trend === "down" ? "text-rose-300" : "text-emerald-300"}`}>
              {sales.revenueGrowth.percent !== null ? `${sales.revenueGrowth.percent > 0 ? "+" : ""}${sales.revenueGrowth.percent}%` : "N/A"}
            </div>
            <div className="mt-1 text-[11px] text-[#A1A1B5]">
              Selisih: {formatCurrency(sales.revenueGrowth.diff, currency)}
            </div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Gross Profit</div>
            <div className="mt-1 text-xl font-bold text-white">
              {finance
                ? finance.summary.grossProfit !== null
                  ? formatCurrency(finance.summary.grossProfit, currency)
                  : "HPP Belum Lengkap"
                : "Restricted"}
            </div>
            <div className="mt-1 text-[11px] text-[#A1A1B5]">
              {finance?.summary.cogsComplete ? "HPP lengkap dari PO" : "Berdasarkan data HPP riil"}
            </div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Net Profit</div>
            <div className={`mt-1 text-xl font-bold ${finance && finance.summary.netProfit < 0 ? "text-rose-300" : "text-emerald-300"}`}>
              {finance ? formatCurrency(finance.summary.netProfit, currency) : "Restricted"}
            </div>
            <div className="mt-1 text-[11px] text-[#A1A1B5]">
              {finance ? (finance.summary.cogsComplete ? "Akurat" : "Sementara (HPP parsial)") : "Perlu analytics.financial_view"}
            </div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Total Expenses</div>
            <div className="mt-1 text-xl font-bold text-rose-300">
              {finance ? formatCurrency(finance.summary.totalExpenses, currency) : "Restricted"}
            </div>
            <div className="mt-1 text-[11px] text-[#A1A1B5]">Biaya operasional aktif</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Total Customers</div>
            <div className="mt-1 text-xl font-bold text-white">{customers.totalCustomers.toLocaleString("id-ID")}</div>
            <div className="mt-1 text-[11px] text-[#1EC1CB]">+{customers.newCustomersInPeriod} baru periode ini</div>
          </CardContent>
        </Card>
      </div>

      {/* Vertical-Aware Insight Card */}
      {vertical && (
        <Card className="glass border-[#1EC1CB]/25 bg-white/[0.04]">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base text-white">{vertical.title}</CardTitle>
              <Badge variant="outline" className="border-[#1EC1CB]/40 bg-[#1EC1CB]/10 text-[10px] text-[#1EC1CB]">
                Vertical BI
              </Badge>
            </div>
            <p className="text-xs text-[#A1A1B5]">{vertical.subtitle}</p>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            {vertical.metrics.map((m) => (
              <div key={m.label} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="text-xs text-[#A1A1B5]">{m.label}</div>
                <div className="mt-1 text-2xl font-bold text-white">{m.value}</div>
                <div className="text-[11px] text-[#A1A1B5]">{m.hint}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Sales Performance + Payment Method Breakdown */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="glass border-white/12 bg-white/[0.04] lg:col-span-8">
          <CardHeader>
            <CardTitle className="text-base text-white">Sales Performance (Daily / Weekly / Monthly / Yearly)</CardTitle>
          </CardHeader>
          <CardContent>
            <SalesGranularityChart
              daily={sales.current.daily}
              weekly={sales.current.weekly}
              monthly={sales.current.monthly}
              yearly={sales.current.yearly}
            />
          </CardContent>
        </Card>

        <Card className="glass border-white/12 bg-white/[0.04] lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base text-white">Revenue Analysis (Payment Mix)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="text-[#A1A1B5]">Cash</div>
                <div className="mt-1 font-bold text-[#1EC1CB]">{formatCurrency(sales.current.cashRevenue, currency)}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="text-[#A1A1B5]">Non-Cash</div>
                <div className="mt-1 font-bold text-sky-300">{formatCurrency(sales.current.nonCashRevenue, currency)}</div>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              {sales.current.byPaymentMethod.length === 0 ? (
                <p className="text-[#A1A1B5]">Belum ada transaksi lunas.</p>
              ) : (
                sales.current.byPaymentMethod.map((pm) => (
                  <div key={pm.payment_method} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                    <span className="text-white">{PAYMENT_METHOD_LABELS[pm.payment_method]} ({pm.transactions})</span>
                    <span className="font-semibold text-[#1EC1CB]">{formatCurrency(pm.revenue, currency)}</span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Top Performance Grid */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardHeader><CardTitle className="text-sm text-white">Top Revenue Products</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {products.topByRevenue.slice(0, 5).length === 0 ? (
              <p className="text-[#A1A1B5]">Belum ada produk terjual.</p>
            ) : (
              products.topByRevenue.slice(0, 5).map((p) => (
                <div key={`${p.product_id}-${p.name}`} className="flex justify-between">
                  <span className="truncate text-white">{p.name} ({p.units_sold}×)</span>
                  <span className="font-semibold text-[#1EC1CB]">{formatCurrency(p.revenue, currency)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardHeader><CardTitle className="text-sm text-white">Least Selling Products</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {products.leastSelling.slice(0, 5).length === 0 ? (
              <p className="text-[#A1A1B5]">Belum ada data penjualan produk.</p>
            ) : (
              products.leastSelling.slice(0, 5).map((p) => (
                <div key={`${p.product_id}-${p.name}`} className="flex justify-between">
                  <span className="truncate text-white">{p.name}</span>
                  <span className="text-[#A1A1B5]">{p.units_sold} unit</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardHeader><CardTitle className="text-sm text-white">Top Performing Branches</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {!canBranches ? (
              <p className="text-[#A1A1B5]">Memerlukan permission analytics.branches_view.</p>
            ) : branches.length === 0 ? (
              <p className="text-[#A1A1B5]">Belum ada data cabang.</p>
            ) : (
              branches.slice(0, 5).map((b) => (
                <div key={b.branch_id} className="flex justify-between">
                  <span className="truncate text-white">{b.branch_name} ({b.transactions} tx)</span>
                  <span className="font-semibold text-[#1EC1CB]">{formatCurrency(b.total_revenue, currency)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Business Insights (Fact-Based, Non-Mock) */}
      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm text-white">Recent Business Insights ({range.from} — {range.to})</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {recentInsights.map((ins) => (
            <div key={ins.label} className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs">
              <div className="font-semibold text-[#1EC1CB]">{ins.label}</div>
              <p className="mt-1 text-[#A1A1B5]">{ins.detail}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
