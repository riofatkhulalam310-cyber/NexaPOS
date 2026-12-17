"use client";

import { BarChart3 } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { EmptyState } from "@/components/dashboard/empty-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { RevenuePoint } from "@/services/dashboard.service";
import { formatCurrency } from "@/utils/format";

type RevenueChartProps = {
  data: readonly RevenuePoint[];
  currency: string;
  branchName?: string | null;
};

/**
 * Recharts-powered Revenue AreaChart.
 * Renders real time-series data when available, and displays a clean empty state
 * when no transaction records exist yet (never fabricates mock numbers).
 */
export function RevenueChart({ data, currency, branchName }: RevenueChartProps) {
  const hasData = data.length > 0;

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-base">Revenue Chart</CardTitle>
          <CardDescription>
            Tren pendapatan harian{branchName ? ` · ${branchName}` : ""} ({currency})
          </CardDescription>
        </div>
        <Badge variant="outline" className="border-glass-border bg-white/[0.03] font-mono text-[10px] text-muted-foreground">
          {hasData ? `${data.length} periode` : "Menunggu transaksi"}
        </Badge>
      </CardHeader>

      <CardContent className="flex-1">
        {hasData ? (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={[...data]} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="nexaposRevenueGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1EC1CB" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#1EC1CB" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#A1A1B5"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#A1A1B5"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val: number) =>
                    val >= 1_000_000 ? `${(val / 1_000_000).toFixed(1)}M` : `${Math.round(val / 1_000)}k`
                  }
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#252535",
                    borderColor: "rgba(255,255,255,0.12)",
                    borderRadius: "12px",
                    fontSize: "12px",
                    color: "#FFFFFF",
                  }}
                  formatter={(value) => [
                    typeof value === "number" ? formatCurrency(value, currency) : String(value ?? ""),
                    "Revenue",
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#1EC1CB"
                  strokeWidth={2.25}
                  fill="url(#nexaposRevenueGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState
            icon={BarChart3}
            title="Belum ada data pendapatan"
            description="Grafik tren pendapatan akan muncul otomatis setelah transaksi penjualan pertama tercatat melalui modul Point of Sale."
            className="min-h-[260px]"
          />
        )}
      </CardContent>
    </Card>
  );
}
