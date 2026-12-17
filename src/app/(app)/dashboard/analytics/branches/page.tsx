import { redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PERMISSIONS } from "@/config/permissions";
import { BranchRevenueChart } from "@/features/analytics/components/analytics-charts";
import { AnalyticsHeader } from "@/features/analytics/components/analytics-header";
import { resolveAnalyticsDateRange } from "@/features/analytics/lib/date-range";
import { getBranchAnalytics } from "@/features/analytics/services/analytics.service";
import { requireBusinessContext } from "@/services/tenant.service";
import { formatCurrency } from "@/utils/format";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
};

export default async function BranchAnalyticsPage({ searchParams }: Props) {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.ANALYTICS_BRANCHES_VIEW)) {
    redirect("/dashboard/analytics?notice=insufficient_permission");
  }

  const sp = await searchParams;
  const range = resolveAnalyticsDateRange(sp.range, sp.from, sp.to);
  const branches = await getBranchAnalytics(tenant.business.id, range);
  const currency = tenant.business.currency;

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        title="Branch Performance Analytics"
        subtitle="Perbandingan lintas cabang yang diizinkan oleh RBAC & private.can_access_branch"
        range={range}
        permissions={tenant.permissions}
        exportType="branches"
      />

      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader><CardTitle className="text-base text-white">Revenue vs Expenses per Cabang</CardTitle></CardHeader>
        <CardContent>
          <BranchRevenueChart data={branches} />
        </CardContent>
      </Card>

      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader><CardTitle className="text-base text-white">Ranking Performa Cabang</CardTitle></CardHeader>
        <CardContent>
          {branches.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#A1A1B5]">Tidak ada data cabang yang dapat diakses.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#A1A1B5]">
                  <tr>
                    <th className="py-2 pr-3">Cabang</th>
                    <th className="py-2 pr-3 text-right">Transaksi</th>
                    <th className="py-2 pr-3 text-right">AOV</th>
                    <th className="py-2 pr-3 text-right">Total Revenue</th>
                    <th className="py-2 pr-3 text-right">Expenses</th>
                    <th className="py-2 pr-3 text-right">Net Operating</th>
                    <th className="py-2 text-right">Pertumbuhan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-white">
                  {branches.map((b, i) => (
                    <tr key={b.branch_id}>
                      <td className="py-2.5 pr-3 font-medium">
                        #{i + 1} {b.branch_name}{" "}
                        {b.is_main && (
                          <Badge variant="outline" className="ml-1 border-[#1EC1CB]/35 text-[10px] text-[#1EC1CB]">
                            Main
                          </Badge>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right">{b.transactions}</td>
                      <td className="py-2.5 pr-3 text-right text-[#A1A1B5]">
                        {formatCurrency(b.average_order_value, currency)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-[#1EC1CB]">
                        {formatCurrency(b.total_revenue, currency)}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-rose-300">
                        {formatCurrency(b.expenses, currency)}
                      </td>
                      <td className={`py-2.5 pr-3 text-right font-semibold ${b.net_operating >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                        {formatCurrency(b.net_operating, currency)}
                      </td>
                      <td className="py-2.5 text-right text-[#A1A1B5]">{b.growth.label}</td>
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
