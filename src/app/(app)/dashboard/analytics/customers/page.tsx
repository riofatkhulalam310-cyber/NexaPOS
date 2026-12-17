import { redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PERMISSIONS } from "@/config/permissions";
import { AnalyticsHeader } from "@/features/analytics/components/analytics-header";
import { resolveAnalyticsDateRange } from "@/features/analytics/lib/date-range";
import { getCustomerAnalytics } from "@/features/analytics/services/analytics.service";
import { requireBusinessContext } from "@/services/tenant.service";
import { formatCurrency } from "@/utils/format";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
};

export default async function CustomerAnalyticsPage({ searchParams }: Props) {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.ANALYTICS_CUSTOMERS_VIEW)) {
    redirect("/dashboard/analytics?notice=insufficient_permission");
  }

  const sp = await searchParams;
  const range = resolveAnalyticsDateRange(sp.range, sp.from, sp.to);
  const cust = await getCustomerAnalytics(tenant.business.id, tenant.branch?.id ?? null, range);
  const currency = tenant.business.currency;

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        title="Customer Analytics"
        subtitle="Berdasarkan relasi pelanggan nyata pada tabel customers dan business_orders"
        range={range}
        permissions={tenant.permissions}
        exportType="customers"
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Total Customers</div>
            <div className="mt-1 text-2xl font-bold text-white">{cust.totalCustomers}</div>
            <div className="text-[11px] text-[#1EC1CB]">+{cust.newCustomersInPeriod} baru periode ini</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Active Customers</div>
            <div className="mt-1 text-2xl font-bold text-white">{cust.activeCustomersInPeriod}</div>
            <div className="text-[11px] text-[#A1A1B5]">Bertransaksi pada periode ini</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Repeat Customers</div>
            <div className="mt-1 text-2xl font-bold text-emerald-300">{cust.repeatCustomersCount}</div>
            <div className="text-[11px] text-[#A1A1B5]">≥ 2 order pada periode ini</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Average Customer Spending</div>
            <div className="mt-1 text-2xl font-bold text-[#1EC1CB]">
              {formatCurrency(cust.averageCustomerSpending, currency)}
            </div>
            <div className="text-[11px] text-[#A1A1B5]">Rata-rata belanja pelanggan aktif</div>
          </CardContent>
        </Card>
      </div>

      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader><CardTitle className="text-base text-white">Top Customers</CardTitle></CardHeader>
        <CardContent>
          {cust.topCustomers.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#A1A1B5]">
              Belum ada order yang terhubung dengan pelanggan pada periode ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#A1A1B5]">
                  <tr>
                    <th className="py-2 pr-3">Pelanggan</th>
                    <th className="py-2 pr-3">Tipe</th>
                    <th className="py-2 pr-3 text-right">Frekuensi Order</th>
                    <th className="py-2 text-right">Total Belanja</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-white">
                  {cust.topCustomers.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium">{c.name}</div>
                        <div className="text-[11px] text-[#A1A1B5]">{c.phone ?? "-"}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant="outline" className="border-[#1EC1CB]/35 text-[10px] uppercase text-[#1EC1CB]">
                          {c.customer_type}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-right">{c.orderCount}×</td>
                      <td className="py-2.5 text-right font-semibold text-[#1EC1CB]">
                        {formatCurrency(c.totalSpent, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
