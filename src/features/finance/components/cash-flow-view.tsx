"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FinanceSubNav } from "@/features/finance/components/finance-sub-nav";
import type { FinanceAnalyticsPayload } from "@/features/finance/services/finance.service";
import { formatCurrency } from "@/utils/format";

type CashFlowViewProps = {
  data: FinanceAnalyticsPayload;
  currency: string;
  branchName: string;
};

export function CashFlowView({ data, currency, branchName }: CashFlowViewProps) {
  const { summary, dailySeries } = data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">Cash Flow Management</h1>
        <p className="text-sm text-[#A1A1B5]">
          Cabang {branchName} • Periode {data.range.from} s/d {data.range.to} — Memisahkan transaksi tunai (Cash) dan non-tunai.
        </p>
      </div>

      <FinanceSubNav />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Opening Cash Balance</div>
            <div className="mt-1 text-2xl font-bold text-white">
              {formatCurrency(summary.openingCashBalance, currency)}
            </div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Cash In (Tunai)</div>
            <div className="mt-1 text-2xl font-bold text-emerald-300">
              +{formatCurrency(summary.cashIn, currency)}
            </div>
            <div className="mt-0.5 text-[11px] text-[#A1A1B5]">
              Non-Tunai: {formatCurrency(summary.nonCashIn, currency)}
            </div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Cash Out (Tunai)</div>
            <div className="mt-1 text-2xl font-bold text-rose-300">
              -{formatCurrency(summary.cashOut, currency)}
            </div>
            <div className="mt-0.5 text-[11px] text-[#A1A1B5]">
              Non-Tunai: {formatCurrency(summary.nonCashOut, currency)}
            </div>
          </CardContent>
        </Card>
        <Card className="glass border-[#1EC1CB]/35 bg-[#1EC1CB]/10">
          <CardContent className="p-4">
            <div className="text-xs text-[#1EC1CB]">Closing Cash Balance</div>
            <div className="mt-1 text-2xl font-bold text-white">
              {formatCurrency(summary.closingCashBalance, currency)}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader>
          <CardTitle className="text-base text-white">Cash Flow Chart (Tunai Masuk vs Keluar)</CardTitle>
        </CardHeader>
        <CardContent>
          {dailySeries.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#A1A1B5]">Belum ada pergerakan kas pada periode ini.</p>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="date" stroke="#A1A1B5" fontSize={11} />
                  <YAxis stroke="#A1A1B5" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#1C1C28",
                      border: "1px solid rgba(255,255,255,0.15)",
                      borderRadius: "12px",
                      color: "#fff",
                    }}
                  />
                  <Area type="monotone" dataKey="cashIn" name="Cash In" stroke="#1EC1CB" fill="#1EC1CB" fillOpacity={0.2} />
                  <Area type="monotone" dataKey="cashOut" name="Cash Out" stroke="#FB7185" fill="#FB7185" fillOpacity={0.2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader>
          <CardTitle className="text-base text-white">Daily Cash Movement</CardTitle>
        </CardHeader>
        <CardContent>
          {dailySeries.length === 0 ? (
            <p className="text-sm text-[#A1A1B5]">Tidak ada pergerakan harian.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#A1A1B5]">
                  <tr>
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 pr-3 text-right">Cash In</th>
                    <th className="py-2 pr-3 text-right">Non-Cash In</th>
                    <th className="py-2 pr-3 text-right">Cash Out</th>
                    <th className="py-2 pr-3 text-right">Non-Cash Out</th>
                    <th className="py-2 text-right">Net Cash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-white">
                  {dailySeries.map((d) => (
                    <tr key={d.date}>
                      <td className="py-2.5 pr-3 font-mono text-[#A1A1B5]">{d.date}</td>
                      <td className="py-2.5 pr-3 text-right text-emerald-300">{formatCurrency(d.cashIn, currency)}</td>
                      <td className="py-2.5 pr-3 text-right text-sky-300">{formatCurrency(d.nonCashIn, currency)}</td>
                      <td className="py-2.5 pr-3 text-right text-rose-300">{formatCurrency(d.cashOut, currency)}</td>
                      <td className="py-2.5 pr-3 text-right text-amber-300">{formatCurrency(d.nonCashOut, currency)}</td>
                      <td className={`py-2.5 text-right font-semibold ${d.netCash >= 0 ? "text-[#1EC1CB]" : "text-rose-300"}`}>
                        {formatCurrency(d.netCash, currency)}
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
