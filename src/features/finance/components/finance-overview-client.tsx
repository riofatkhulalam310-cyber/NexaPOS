"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Landmark,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FinanceSubNav } from "@/features/finance/components/finance-sub-nav";
import type { FinanceAnalyticsPayload } from "@/features/finance/services/finance.service";
import { formatCurrency } from "@/utils/format";

type FinanceOverviewClientProps = {
  data: FinanceAnalyticsPayload;
  currency: string;
  branchName: string;
  canExport: boolean;
};

const PRESETS = [
  { key: "today", label: "Hari Ini" },
  { key: "7d", label: "7 Hari" },
  { key: "month", label: "Bulan Ini" },
  { key: "prev_month", label: "Bulan Lalu" },
] as const;

export function FinanceOverviewClient({
  data,
  currency,
  branchName,
  canExport,
}: FinanceOverviewClientProps) {
  const router = useRouter();
  const [fromDate, setFromDate] = useState(data.range.from);
  const [toDate, setToDate] = useState(data.range.to);
  const { summary } = data;

  function applyPreset(preset: string) {
    router.push(`/dashboard/finance?range=${preset}`);
  }

  function applyCustom(e: React.FormEvent) {
    e.preventDefault();
    router.push(`/dashboard/finance?range=custom&from=${fromDate}&to=${toDate}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Finance Dashboard</h1>
          <p className="text-sm text-[#A1A1B5]">
            Cabang {branchName} • Periode {data.range.from} s/d {data.range.to}
          </p>
        </div>
        {canExport && (
          <Button asChild variant="outline" className="border-white/15 bg-white/[0.04] text-white">
            <a href={`/api/finance/export?type=transactions&from=${data.range.from}&to=${data.range.to}`}>
              <Download className="mr-2 size-4 text-[#1EC1CB]" />
              Export CSV
            </a>
          </Button>
        )}
      </div>

      <FinanceSubNav />

      {/* Date Range Filter */}
      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <Button
                key={p.key}
                size="sm"
                variant={data.range.preset === p.key ? "default" : "ghost"}
                onClick={() => applyPreset(p.key)}
                className={
                  data.range.preset === p.key
                    ? "bg-[#1EC1CB] text-[#1C1C28]"
                    : "text-[#A1A1B5] hover:bg-white/10 hover:text-white"
                }
              >
                {p.label}
              </Button>
            ))}
          </div>
          <form onSubmit={applyCustom} className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-9 w-36 border-white/15 bg-white/[0.05] text-xs text-white"
            />
            <span className="text-xs text-[#A1A1B5]">s/d</span>
            <Input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-9 w-36 border-white/15 bg-white/[0.05] text-xs text-white"
            />
            <Button type="submit" size="sm" variant="outline" className="border-[#1EC1CB]/40 text-[#1EC1CB]">
              Terapkan
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-[#A1A1B5]">Total Revenue</CardTitle>
            <Wallet className="size-4 text-[#1EC1CB]" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-white">
              {formatCurrency(summary.totalRevenue, currency)}
            </div>
            <p className="mt-1 text-[11px] text-[#A1A1B5]">
              POS: {formatCurrency(summary.posRevenue, currency)} · Manual: {formatCurrency(summary.manualIncome, currency)}
            </p>
          </CardContent>
        </Card>

        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-[#A1A1B5]">Total Expenses</CardTitle>
            <ArrowUpRight className="size-4 text-rose-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-rose-300">
              {formatCurrency(summary.totalExpenses, currency)}
            </div>
            <p className="mt-1 text-[11px] text-[#A1A1B5]">Pengeluaran operasional tercatat</p>
          </CardContent>
        </Card>

        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-[#A1A1B5]">Gross Profit</CardTitle>
            <TrendingUp className="size-4 text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-white">
              {summary.grossProfit !== null
                ? formatCurrency(summary.grossProfit, currency)
                : "HPP Belum Lengkap"}
            </div>
            <p className="mt-1 text-[11px] text-[#A1A1B5]">
              {summary.cogsComplete
                ? `HPP: ${formatCurrency(summary.estimatedCogs ?? 0, currency)}`
                : "Terima PO untuk mencatat HPP riil"}
            </p>
          </CardContent>
        </Card>

        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-[#A1A1B5]">Net Profit</CardTitle>
            <Landmark className="size-4 text-[#1EC1CB]" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${summary.netProfit >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
              {formatCurrency(summary.netProfit, currency)}
            </div>
            <p className="mt-1 text-[11px] text-[#A1A1B5]">
              {summary.cogsComplete ? "Setelah HPP & biaya operasional" : "Sementara (belum termasuk HPP penuh)"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Cash vs Non-Cash + Outstanding Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-[#A1A1B5]">
              <span>Cash In (Tunai)</span>
              <ArrowDownLeft className="size-4 text-emerald-400" />
            </div>
            <div className="mt-1 text-xl font-bold text-emerald-300">
              {formatCurrency(summary.cashIn, currency)}
            </div>
            <div className="mt-0.5 text-[11px] text-[#A1A1B5]">
              Non-Tunai Masuk: {formatCurrency(summary.nonCashIn, currency)}
            </div>
          </CardContent>
        </Card>

        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-[#A1A1B5]">
              <span>Cash Out (Tunai)</span>
              <ArrowUpRight className="size-4 text-rose-400" />
            </div>
            <div className="mt-1 text-xl font-bold text-rose-300">
              {formatCurrency(summary.cashOut, currency)}
            </div>
            <div className="mt-0.5 text-[11px] text-[#A1A1B5]">
              Non-Tunai Keluar: {formatCurrency(summary.nonCashOut, currency)}
            </div>
          </CardContent>
        </Card>

        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs text-[#A1A1B5]">
              <span>Outstanding Payments</span>
              <AlertCircle className="size-4 text-amber-400" />
            </div>
            <div className="mt-1 text-xl font-bold text-amber-300">
              {formatCurrency(summary.outstandingPayments, currency)}
            </div>
            <div className="mt-0.5 text-[11px] text-[#A1A1B5]">Transaksi POS berstatus pending</div>
          </CardContent>
        </Card>
      </div>

      {/* Financial Overview Chart */}
      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base text-white">Financial Overview (Arus Harian)</CardTitle>
          <Badge variant="outline" className="border-[#1EC1CB]/35 bg-[#1EC1CB]/10 text-[11px] text-[#1EC1CB]">
            Live DB Data
          </Badge>
        </CardHeader>
        <CardContent>
          {data.dailySeries.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#A1A1B5]">
              Belum ada pergerakan keuangan pada periode ini.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.dailySeries}>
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
                  <Bar dataKey="cashIn" name="Cash In" fill="#1EC1CB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="nonCashIn" name="Non-Cash In" fill="#38BDF8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="cashOut" name="Cash Out" fill="#FB7185" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Actions */}
      <div className="flex flex-wrap gap-3">
        <Button asChild className="bg-[#1EC1CB] text-[#1C1C28]">
          <Link href="/dashboard/finance/income">Kelola Pemasukan</Link>
        </Button>
        <Button asChild variant="outline" className="border-white/15 bg-white/[0.04] text-white">
          <Link href="/dashboard/finance/expenses">Catat Pengeluaran</Link>
        </Button>
        <Button asChild variant="outline" className="border-white/15 bg-white/[0.04] text-white">
          <Link href="/dashboard/finance/profit-loss">Lihat Laba Rugi (P&amp;L)</Link>
        </Button>
      </div>
    </div>
  );
}
