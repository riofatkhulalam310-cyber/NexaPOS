import { Building2, CheckCircle2, Layers, Store, TrendingUp, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCategoryProfile } from "@/config/business-categories";
import type { BusinessType } from "@/types/database";
import { formatCurrency } from "@/utils/format";

type SalesOverviewProps = {
  businessType: BusinessType;
  currency: string;
  averageOrderValue: number | null;
  completedOrders: number | null;
  grossMarginPercent: number | null;
  activeBranchesCount: number;
  activeMembersCount: number;
};

/**
 * Combines real Sales Overview metrics (showing `—` until transactions exist)
 * with modular category-specific operational focus tailored strictly to the active business type.
 */
export function SalesOverview({
  businessType,
  currency,
  averageOrderValue,
  completedOrders,
  grossMarginPercent,
  activeBranchesCount,
  activeMembersCount,
}: SalesOverviewProps) {
  const category = getCategoryProfile(businessType);

  return (
    <Card className="flex h-full flex-col justify-between">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base">Sales Overview</CardTitle>
          <Badge
            variant="outline"
            className="border-glass-border bg-white/[0.04] text-[10px]"
            style={{ color: category.accentHex }}
          >
            {category.label}
          </Badge>
        </div>
        <CardDescription>{category.headline}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Honest Sales Breakdown (null -> "—") */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-glass-border bg-[#1C1C28]/70 p-3">
            <p className="text-[11px] text-muted-foreground">Avg. {category.orderTerm}</p>
            <p className="mt-1 font-mono text-sm font-semibold text-foreground">
              {averageOrderValue !== null ? formatCurrency(averageOrderValue, currency) : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-glass-border bg-[#1C1C28]/70 p-3">
            <p className="text-[11px] text-muted-foreground">Selesai</p>
            <p className="mt-1 font-mono text-sm font-semibold text-foreground">
              {completedOrders !== null ? completedOrders.toLocaleString("id-ID") : "—"}
            </p>
          </div>
          <div className="rounded-xl border border-glass-border bg-[#1C1C28]/70 p-3">
            <p className="text-[11px] text-muted-foreground">Margin</p>
            <p className="mt-1 font-mono text-sm font-semibold text-foreground">
              {grossMarginPercent !== null ? `${grossMarginPercent.toFixed(1)}%` : "—"}
            </p>
          </div>
        </div>

        {/* Live Workspace Capacity (from real Supabase tables) */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex items-center gap-2.5 rounded-xl border border-glass-border bg-white/[0.03] px-3 py-2.5">
            <Store className="size-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">Cabang Aktif</p>
              <p className="font-mono text-sm font-semibold text-foreground">{activeBranchesCount}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 rounded-xl border border-glass-border bg-white/[0.03] px-3 py-2.5">
            <Users className="size-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">Tim Aktif</p>
              <p className="font-mono text-sm font-semibold text-foreground">{activeMembersCount}</p>
            </div>
          </div>
        </div>

        {/* Category-tailored operational modules */}
        <div className="space-y-2.5 rounded-2xl border border-glass-border bg-[#1C1C28]/65 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <Layers className="size-3.5 text-primary" />
            <span>Fokus Modul {category.label}</span>
          </div>
          <ul className="space-y-2">
            {category.operationalFocus.map((focus) => (
              <li key={focus} className="flex items-center gap-2 text-xs text-muted-foreground">
                <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                <span>{focus}</span>
              </li>
            ))}
          </ul>
          <p className="flex items-center gap-1.5 pt-1 text-[11px] text-muted-foreground/80">
            <TrendingUp className="size-3 text-primary" />
            <span>Konfigurasi khusus kategori {category.label} aktif.</span>
          </p>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <Building2 className="size-3.5 text-primary" />
          <span>Seluruh metrik dibatasi per bisnis aktif via Row-Level Security.</span>
        </div>
      </CardContent>
    </Card>
  );
}
