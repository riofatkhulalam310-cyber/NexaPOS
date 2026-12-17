"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  BarChart3,
  Boxes,
  Download,
  GitBranch,
  Package,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PERMISSIONS } from "@/config/permissions";
import {
  ANALYTICS_PRESETS,
  type AnalyticsDateRange,
} from "@/features/analytics/lib/date-range";

type AnalyticsHeaderProps = {
  title: string;
  subtitle: string;
  range: AnalyticsDateRange;
  permissions: readonly string[];
  exportType?: "sales" | "products" | "inventory" | "financial" | "customers" | "branches";
};

const NAV_TABS = [
  { href: "/dashboard/analytics", label: "Overview", icon: BarChart3, perm: PERMISSIONS.ANALYTICS_VIEW },
  { href: "/dashboard/analytics/sales", label: "Sales", icon: TrendingUp, perm: PERMISSIONS.ANALYTICS_SALES_VIEW },
  { href: "/dashboard/analytics/products", label: "Products", icon: Package, perm: PERMISSIONS.ANALYTICS_PRODUCTS_VIEW },
  { href: "/dashboard/analytics/inventory", label: "Inventory", icon: Boxes, perm: PERMISSIONS.ANALYTICS_INVENTORY_VIEW },
  { href: "/dashboard/analytics/financial", label: "Financial", icon: Wallet, perm: PERMISSIONS.ANALYTICS_FINANCIAL_VIEW },
  { href: "/dashboard/analytics/customers", label: "Customers", icon: Users, perm: PERMISSIONS.ANALYTICS_CUSTOMERS_VIEW },
  { href: "/dashboard/analytics/branches", label: "Branches", icon: GitBranch, perm: PERMISSIONS.ANALYTICS_BRANCHES_VIEW },
];

export function AnalyticsHeader({
  title,
  subtitle,
  range,
  permissions,
  exportType,
}: AnalyticsHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [fromDate, setFromDate] = useState(range.from);
  const [toDate, setToDate] = useState(range.to);

  const canExport = Boolean(exportType) && permissions.includes(PERMISSIONS.ANALYTICS_EXPORT);
  const visibleTabs = NAV_TABS.filter((t) => permissions.includes(t.perm));

  function applyPreset(preset: string) {
    router.push(`${pathname}?range=${preset}`);
  }

  function applyCustom(e: React.FormEvent) {
    e.preventDefault();
    router.push(`${pathname}?range=custom&from=${fromDate}&to=${toDate}`);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">{title}</h1>
          <p className="text-sm text-[#A1A1B5]">
            {subtitle} · Periode <span className="font-mono text-white/90">{range.from}</span> s/d{" "}
            <span className="font-mono text-white/90">{range.to}</span> (vs {range.prevFrom} s/d {range.prevTo})
          </p>
        </div>
        {canExport && exportType && (
          <Button asChild variant="outline" className="border-white/15 bg-white/[0.04] text-white">
            <a href={`/api/analytics/export?type=${exportType}&range=custom&from=${range.from}&to=${range.to}`}>
              <Download className="mr-2 size-4 text-[#1EC1CB]" />
              Export CSV
            </a>
          </Button>
        )}
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-white/12 bg-white/[0.04] p-1.5">
        {visibleTabs.map((tab) => {
          const active = pathname === tab.href;
          const Icon = tab.icon;
          const qs = range.preset === "custom" ? `?range=custom&from=${range.from}&to=${range.to}` : `?range=${range.preset}`;
          return (
            <Link
              key={tab.href}
              href={`${tab.href}${qs}`}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? "bg-[#1EC1CB] text-[#1C1C28]"
                  : "text-[#A1A1B5] hover:bg-white/10 hover:text-white"
              }`}
            >
              <Icon className="size-3.5" />
              {tab.label}
            </Link>
          );
        })}
      </div>

      {/* Global Date Filter Bar */}
      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardContent className="flex flex-col gap-3 p-3.5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap gap-1">
            {ANALYTICS_PRESETS.map((p) => (
              <Button
                key={p.key}
                size="xs"
                variant={range.preset === p.key ? "default" : "ghost"}
                onClick={() => applyPreset(p.key)}
                className={
                  range.preset === p.key
                    ? "h-7 bg-[#1EC1CB] px-2.5 text-[11px] text-[#1C1C28]"
                    : "h-7 px-2.5 text-[11px] text-[#A1A1B5] hover:bg-white/10 hover:text-white"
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
              className="h-8 w-36 border-white/15 bg-white/[0.05] text-xs text-white"
            />
            <span className="text-xs text-[#A1A1B5]">s/d</span>
            <Input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-8 w-36 border-white/15 bg-white/[0.05] text-xs text-white"
            />
            <Button type="submit" size="xs" variant="outline" className="h-8 border-[#1EC1CB]/40 px-3 text-xs text-[#1EC1CB]">
              Filter
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
