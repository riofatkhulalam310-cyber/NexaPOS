"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, BarChart3, Landmark, Wallet } from "lucide-react";

const LINKS = [
  { href: "/dashboard/finance", label: "Overview", icon: Wallet },
  { href: "/dashboard/finance/income", label: "Income", icon: ArrowDownLeft },
  { href: "/dashboard/finance/expenses", label: "Expenses", icon: ArrowUpRight },
  { href: "/dashboard/finance/cash-flow", label: "Cash Flow", icon: Landmark },
  { href: "/dashboard/finance/profit-loss", label: "Profit & Loss", icon: BarChart3 },
];

export function FinanceSubNav() {
  const pathname = usePathname();
  return (
    <div className="flex flex-wrap gap-2 rounded-2xl border border-white/12 bg-white/[0.04] p-1.5">
      {LINKS.map((item) => {
        const active = pathname === item.href;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
              active
                ? "bg-[#1EC1CB] text-[#1C1C28]"
                : "text-[#A1A1B5] hover:bg-white/10 hover:text-white"
            }`}
          >
            <Icon className="size-3.5" />
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}
