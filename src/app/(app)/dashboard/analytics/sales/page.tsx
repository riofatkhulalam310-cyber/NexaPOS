import Link from "next/link";
import { redirect } from "next/navigation";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PERMISSIONS } from "@/config/permissions";
import { PAYMENT_METHOD_LABELS } from "@/config/pos";
import {
  HourlySalesChart,
  SalesGranularityChart,
} from "@/features/analytics/components/analytics-charts";
import { AnalyticsHeader } from "@/features/analytics/components/analytics-header";
import { resolveAnalyticsDateRange } from "@/features/analytics/lib/date-range";
import { getSalesAnalytics } from "@/features/analytics/services/analytics.service";
import { requireBusinessContext } from "@/services/tenant.service";
import type { PaymentMethod } from "@/types/database";
import { formatCurrency } from "@/utils/format";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ range?: string; from?: string; to?: string; method?: string }>;
};

const METHODS: ("all" | PaymentMethod)[] = [
  "all",
  "cash",
  "manual_transfer",
  "qris_manual",
  "card_manual",
];

export default async function SalesAnalyticsPage({ searchParams }: Props) {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.ANALYTICS_SALES_VIEW)) {
    redirect("/dashboard/analytics?notice=insufficient_permission");
  }

  const sp = await searchParams;
  const range = resolveAnalyticsDateRange(sp.range, sp.from, sp.to);
  const methodFilter =
    sp.method && ["cash", "manual_transfer", "qris_manual", "card_manual"].includes(sp.method)
      ? (sp.method as PaymentMethod)
      : null;

  const sales = await getSalesAnalytics(
    tenant.business.id,
    tenant.branch?.id ?? null,
    range,
    methodFilter,
  );
  const currency = tenant.business.currency;

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        title="Sales Analytics"
        subtitle={`Cabang ${tenant.branch?.name ?? "Semua"} · Transaksi voided & pending dikecualikan dari pendapatan lunas`}
        range={range}
        permissions={tenant.permissions}
        exportType="sales"
      />

      {/* Payment Method Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {METHODS.map((m) => {
          const active = (m === "all" && !methodFilter) || m === methodFilter;
          const baseQs = range.preset === "custom" ? `range=custom&from=${range.from}&to=${range.to}` : `range=${range.preset}`;
          const href = m === "all" ? `/dashboard/analytics/sales?${baseQs}` : `/dashboard/analytics/sales?${baseQs}&method=${m}`;
          return (
            <Link
              key={m}
              href={href}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? "bg-[#1EC1CB] text-[#1C1C28]"
                  : "border border-white/12 bg-white/[0.04] text-[#A1A1B5] hover:text-white"
              }`}
            >
              {m === "all" ? "Semua Metode" : PAYMENT_METHOD_LABELS[m]}
            </Link>
          );
        })}
      </div>

      {/* Period Comparison KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Paid Sales Revenue</div>
            <div className="mt-1 text-2xl font-bold text-white">
              {formatCurrency(sales.current.paidRevenue, currency)}
            </div>
            <div className="mt-1 text-[11px] text-[#1EC1CB]">{sales.revenueGrowth.label}</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Paid Transactions</div>
            <div className="mt-1 text-2xl font-bold text-white">{sales.current.paidCount}</div>
            <div className="mt-1 text-[11px] text-[#A1A1B5]">{sales.txGrowth.label}</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Average Order Value</div>
            <div className="mt-1 text-2xl font-bold text-white">
              {formatCurrency(sales.current.averageOrderValue, currency)}
            </div>
            <div className="mt-1 text-[11px] text-[#A1A1B5]">{sales.aovGrowth.label}</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Excluded (Pending / Voided)</div>
            <div className="mt-1 text-lg font-bold text-amber-300">
              {formatCurrency(sales.current.pendingAmount, currency)}
            </div>
            <div className="mt-1 text-[11px] text-[#A1A1B5]">
              {sales.current.pendingCount} pending · {sales.current.voidedCount} voided
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="glass border-white/12 bg-white/[0.04] lg:col-span-7">
          <CardHeader><CardTitle className="text-base text-white">Sales Trend</CardTitle></CardHeader>
          <CardContent>
            <SalesGranularityChart
              daily={sales.current.daily}
              weekly={sales.current.weekly}
              monthly={sales.current.monthly}
              yearly={sales.current.yearly}
            />
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.04] lg:col-span-5">
          <CardHeader><CardTitle className="text-base text-white">Sales by Hour (UTC)</CardTitle></CardHeader>
          <CardContent>
            <HourlySalesChart data={sales.current.hourly} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
