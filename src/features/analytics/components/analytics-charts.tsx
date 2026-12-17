"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Button } from "@/components/ui/button";

const TOOLTIP_STYLE = {
  backgroundColor: "#1C1C28",
  border: "1px solid rgba(255,255,255,0.15)",
  borderRadius: "12px",
  color: "#FFFFFF",
  fontSize: "12px",
};

export function SalesGranularityChart({
  daily,
  weekly,
  monthly,
  yearly = [],
}: {
  daily: { date: string; revenue: number; transactions: number }[];
  weekly: { label: string; revenue: number; transactions: number }[];
  monthly: { label: string; revenue: number; transactions: number }[];
  yearly?: { label: string; revenue: number; transactions: number }[];
}) {
  const [mode, setMode] = useState<"daily" | "weekly" | "monthly" | "yearly">("daily");
  const chartData =
    mode === "daily"
      ? daily.map((d) => ({ label: d.date, revenue: d.revenue, transactions: d.transactions }))
      : mode === "weekly"
        ? weekly
        : mode === "monthly"
          ? monthly
          : yearly;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {(["daily", "weekly", "monthly", "yearly"] as const).map((m) => (
          <Button
            key={m}
            size="xs"
            variant={mode === m ? "default" : "ghost"}
            onClick={() => setMode(m)}
            className={
              mode === m
                ? "h-7 bg-[#1EC1CB] px-3 text-xs capitalize text-[#1C1C28]"
                : "h-7 px-3 text-xs capitalize text-[#A1A1B5]"
            }
          >
            {m}
          </Button>
        ))}
      </div>
      {chartData.length === 0 ? (
        <div className="py-12 text-center text-sm text-[#A1A1B5]">
          Belum ada data penjualan lunas pada periode ini.
        </div>
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
              <XAxis dataKey="label" stroke="#A1A1B5" fontSize={11} />
              <YAxis stroke="#A1A1B5" fontSize={11} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Area
                type="monotone"
                dataKey="revenue"
                name="Revenue"
                stroke="#1EC1CB"
                fill="#1EC1CB"
                fillOpacity={0.2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function HourlySalesChart({
  data,
}: {
  data: { label: string; revenue: number; transactions: number }[];
}) {
  if (data.length === 0) {
    return <div className="py-10 text-center text-sm text-[#A1A1B5]">Belum ada transaksi per jam.</div>;
  }
  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
          <XAxis dataKey="label" stroke="#A1A1B5" fontSize={11} />
          <YAxis stroke="#A1A1B5" fontSize={11} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Bar dataKey="revenue" name="Revenue" fill="#1EC1CB" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BranchRevenueChart({
  data,
}: {
  data: { branch_name: string; total_revenue: number; expenses: number }[];
}) {
  if (data.length === 0) {
    return <div className="py-10 text-center text-sm text-[#A1A1B5]">Belum ada data cabang.</div>;
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
          <XAxis dataKey="branch_name" stroke="#A1A1B5" fontSize={11} />
          <YAxis stroke="#A1A1B5" fontSize={11} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Bar dataKey="total_revenue" name="Total Revenue" fill="#1EC1CB" radius={[4, 4, 0, 0]} />
          <Bar dataKey="expenses" name="Expenses" fill="#FB7185" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function FinancialTrendChart({
  data,
}: {
  data: { date: string; cashIn: number; nonCashIn: number; cashOut: number }[];
}) {
  if (data.length === 0) {
    return <div className="py-10 text-center text-sm text-[#A1A1B5]">Belum ada pergerakan keuangan.</div>;
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
          <XAxis dataKey="date" stroke="#A1A1B5" fontSize={11} />
          <YAxis stroke="#A1A1B5" fontSize={11} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Bar dataKey="cashIn" name="Cash In" fill="#1EC1CB" radius={[4, 4, 0, 0]} />
          <Bar dataKey="nonCashIn" name="Non-Cash In" fill="#38BDF8" radius={[4, 4, 0, 0]} />
          <Bar dataKey="cashOut" name="Cash Out" fill="#FB7185" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
