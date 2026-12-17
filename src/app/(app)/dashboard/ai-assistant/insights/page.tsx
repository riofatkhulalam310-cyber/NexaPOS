import { AlertTriangle, ArrowLeft, CheckCircle2, Info, Lightbulb } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PERMISSIONS } from "@/config/permissions";
import { getAutomatedBusinessInsights } from "@/features/ai/services/ai.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ range?: string }>;
};

export default async function AiInsightsPage({ searchParams }: Props) {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.AI_INSIGHTS_VIEW)) {
    redirect("/dashboard?notice=insufficient_permission");
  }

  const sp = await searchParams;
  const { periodLabel, insights, recentUsageCount } = await getAutomatedBusinessInsights(
    tenant,
    sp.range,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-white">
            <Lightbulb className="size-6 text-[#1EC1CB]" />
            AI Business Insights
          </h1>
          <p className="text-sm text-[#A1A1B5]">
            {tenant.business.name} · Periode <span className="font-mono text-white/90">{periodLabel}</span> · {recentUsageCount} total permintaan AI tercatat
          </p>
        </div>
        <Button asChild variant="outline" className="border-white/15 bg-white/[0.04] text-white">
          <Link href="/dashboard/ai-assistant">
            <ArrowLeft className="mr-2 size-4" />
            Kembali ke AI Chat
          </Link>
        </Button>
      </div>

      {/* Period quick switcher */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: "today", label: "Hari Ini" },
          { key: "7d", label: "7 Hari Terakhir" },
          { key: "this_month", label: "Bulan Ini" },
          { key: "last_month", label: "Bulan Lalu" },
        ].map((p) => (
          <Button
            key={p.key}
            asChild
            size="sm"
            variant={(sp.range || "this_month") === p.key ? "default" : "outline"}
            className={
              (sp.range || "this_month") === p.key
                ? "bg-[#1EC1CB] text-[#1C1C28]"
                : "border-white/15 bg-white/[0.04] text-[#A1A1B5]"
            }
          >
            <Link href={`/dashboard/ai-assistant/insights?range=${p.key}`}>{p.label}</Link>
          </Button>
        ))}
      </div>

      {/* Insights Grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {insights.map((ins) => {
          const Icon =
            ins.severity === "warning"
              ? AlertTriangle
              : ins.severity === "positive"
                ? CheckCircle2
                : Info;
          const iconColor =
            ins.severity === "warning"
              ? "text-amber-300"
              : ins.severity === "positive"
                ? "text-emerald-300"
                : "text-[#1EC1CB]";

          return (
            <Card key={ins.id} className="glass border-white/12 bg-white/[0.05]">
              <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                <div className="flex items-center gap-2">
                  <Icon className={`size-4 ${iconColor}`} />
                  <CardTitle className="text-base text-white">{ins.title}</CardTitle>
                </div>
                <Badge variant="outline" className="border-[#1EC1CB]/35 bg-[#1EC1CB]/10 text-[10px] text-[#1EC1CB]">
                  {ins.domain}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="leading-relaxed text-white/90">{ins.summary}</p>
                {ins.limitation && (
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    <strong>Keterbatasan Data:</strong> {ins.limitation}
                  </div>
                )}
                <div className="border-t border-white/10 pt-2 text-[11px] text-[#A1A1B5]">
                  Periode: {ins.period} · Sumber: <span className="font-mono">{ins.source}</span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
