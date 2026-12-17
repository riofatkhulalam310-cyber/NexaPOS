import { AlertTriangle } from "lucide-react";
import { redirect } from "next/navigation";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PERMISSIONS } from "@/config/permissions";
import { FinanceSubNav } from "@/features/finance/components/finance-sub-nav";
import {
  getFinanceAnalytics,
  resolveDateRange,
} from "@/features/finance/services/finance.service";
import { requireBusinessContext } from "@/services/tenant.service";
import { formatCurrency } from "@/utils/format";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
};

export default async function ProfitLossPage({ searchParams }: Props) {
  const { tenant } = await requireBusinessContext();
  if (
    !tenant.permissions.includes(PERMISSIONS.FINANCE_REPORTS_VIEW) &&
    !tenant.permissions.includes(PERMISSIONS.FINANCE_VIEW)
  ) {
    redirect("/dashboard?notice=insufficient_permission");
  }

  const sp = await searchParams;
  const range = resolveDateRange(sp.range, sp.from, sp.to);
  const data = await getFinanceAnalytics(tenant.business.id, tenant.branch?.id ?? null, range);
  const { summary, expensesByCategory } = data;
  const currency = tenant.business.currency;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">Profit &amp; Loss Report</h1>
        <p className="text-sm text-[#A1A1B5]">
          {tenant.business.name} {tenant.branch ? `· ${tenant.branch.name}` : ""} • Periode {range.from} s/d {range.to}
        </p>
      </div>

      <FinanceSubNav />

      {!summary.cogsComplete && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm text-amber-200">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-300" />
          <div>
            <div className="font-semibold">Data HPP (Cost of Goods Sold) Belum Lengkap</div>
            <p className="mt-0.5 text-xs text-amber-200/85">
              NexaPOS tidak mengarang nilai modal. Lakukan penerimaan Purchase Order (Goods Receiving) agar riwayat biaya perolehan produk (`product_cost_history`) tercatat dan Laba Kotor / Laba Bersih menjadi akurat.
            </p>
          </div>
        </div>
      )}

      <Card className="glass border-white/12 bg-white/[0.05]">
        <CardHeader>
          <CardTitle className="text-base text-white">Laporan Laba Rugi (Ringkasan)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="space-y-2 border-b border-white/10 pb-4">
            <div className="flex justify-between text-[#A1A1B5]">
              <span>Penjualan POS (Lunas)</span>
              <span className="text-white">{formatCurrency(summary.posRevenue, currency)}</span>
            </div>
            <div className="flex justify-between text-[#A1A1B5]">
              <span>Pemasukan Manual Lainnya</span>
              <span className="text-white">{formatCurrency(summary.manualIncome, currency)}</span>
            </div>
            <div className="flex justify-between pt-1 font-semibold text-white">
              <span>Total Revenue</span>
              <span className="text-[#1EC1CB]">{formatCurrency(summary.totalRevenue, currency)}</span>
            </div>
          </div>

          <div className="space-y-2 border-b border-white/10 pb-4">
            <div className="flex justify-between text-[#A1A1B5]">
              <span>Cost of Goods Sold (HPP Terdata)</span>
              <span className="text-amber-200">
                {summary.estimatedCogs !== null
                  ? `-${formatCurrency(summary.estimatedCogs, currency)}`
                  : "Belum tersedia"}
              </span>
            </div>
            <div className="flex justify-between font-semibold text-white">
              <span>Gross Profit</span>
              <span>
                {summary.grossProfit !== null
                  ? formatCurrency(summary.grossProfit, currency)
                  : "Belum lengkap (HPP belum ada)"}
              </span>
            </div>
          </div>

          <div className="space-y-2 border-b border-white/10 pb-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#A1A1B5]">
              Operating Expenses
            </div>
            {expensesByCategory.length === 0 ? (
              <div className="text-xs text-[#A1A1B5]">Tidak ada biaya operasional tercatat.</div>
            ) : (
              expensesByCategory.map((cat) => (
                <div key={cat.name} className="flex justify-between text-[#A1A1B5]">
                  <span>{cat.name}</span>
                  <span className="text-rose-300">-{formatCurrency(cat.total, currency)}</span>
                </div>
              ))
            )}
            <div className="flex justify-between pt-1 font-semibold text-white">
              <span>Total Operating Expenses</span>
              <span className="text-rose-300">-{formatCurrency(summary.totalExpenses, currency)}</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1 text-lg font-bold">
            <span className="text-white">
              Net Profit {!summary.cogsComplete ? "(Sementara)" : ""}
            </span>
            <span className={summary.netProfit >= 0 ? "text-emerald-300" : "text-rose-300"}>
              {formatCurrency(summary.netProfit, currency)}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
