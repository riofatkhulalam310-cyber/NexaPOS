"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ShieldAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { updatePlatformPlanAction } from "@/features/subscription/actions/subscription.actions";
import type { PlanWithFeatures } from "@/features/subscription/services/subscription.service";
import type { Tables } from "@/types/database";
import { formatCurrency } from "@/utils/format";

type Props = {
  plans: PlanWithFeatures[];
  subscriptions: (Tables<"business_subscriptions"> & {
    business_name: string;
    business_type: string;
    plan_name: string;
    plan_key: string;
  })[];
  payments: (Tables<"payment_transactions"> & {
    business_name: string;
    plan_name: string;
  })[];
  webhooks: Tables<"payment_webhook_events">[];
  stats: {
    totalTenants: number;
    trialing: number;
    active: number;
    pastDue: number;
    expiredOrCancelled: number;
    totalSettledIdr: number;
  };
};

export function PlatformAdminBillingConsole({
  plans,
  subscriptions,
  payments,
  webhooks,
  stats,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<
    Record<string, { monthly: string; yearly: string; grace: string; active: boolean }>
  >(() =>
    Object.fromEntries(
      plans.map((p) => [
        p.id,
        {
          monthly: String(p.monthly_price_idr),
          yearly: String(p.yearly_price_idr),
          grace: String(p.grace_period_days),
          active: p.is_active,
        },
      ]),
    ),
  );

  function savePlan(planId: string) {
    const d = drafts[planId];
    if (!d) return;
    setNotice(null);
    startTransition(async () => {
      const res = await updatePlatformPlanAction({
        planId,
        monthlyPriceIdr: Number(d.monthly) || 0,
        yearlyPriceIdr: Number(d.yearly) || 0,
        gracePeriodDays: Number(d.grace) || 0,
        isActive: d.active,
      });
      setNotice(res.ok ? res.message : res.error);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <ShieldAlert className="size-6 text-[#1EC1CB]" />
            Platform Subscription Administration
          </h1>
          <p className="text-xs text-[#A1A1B5]">
            Akses terisolasi khusus Platform Administrator (`public.platform_admins`). Terpisah dari role Owner/Admin tenant.
          </p>
        </div>
        <Badge variant="outline" className="border-[#1EC1CB]/40 bg-[#1EC1CB]/10 text-[#1EC1CB]">
          Platform Admin Scope
        </Badge>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="size-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* Platform KPI Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {[
          { label: "Total Tenant", value: String(stats.totalTenants) },
          { label: "Trialing", value: String(stats.trialing) },
          { label: "Active Paid", value: String(stats.active) },
          { label: "Past Due", value: String(stats.pastDue) },
          { label: "Expired / Cancel", value: String(stats.expiredOrCancelled) },
          { label: "Settled Billing", value: formatCurrency(stats.totalSettledIdr, "IDR") },
        ].map((s) => (
          <Card key={s.label} className="glass border-white/12 bg-white/[0.04]">
            <CardContent className="p-4">
              <div className="text-[11px] text-[#A1A1B5]">{s.label}</div>
              <div className="mt-1 text-lg font-bold text-white">{s.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Plan Pricing & Grace Period Management */}
      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader>
          <CardTitle className="text-base text-white">Manajemen Paket &amp; Harga Terpusat</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {plans.map((p) => {
            const d = drafts[p.id];
            if (!d) return null;
            return (
              <div
                key={p.id}
                className="grid items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs md:grid-cols-12"
              >
                <div className="md:col-span-3">
                  <div className="font-semibold text-white">{p.name}</div>
                  <div className="font-mono text-[10px] text-[#A1A1B5]">{p.key} · {p.features.length} entitlements</div>
                </div>
                <div className="md:col-span-3">
                  <label className="text-[10px] text-[#A1A1B5]">Bulanan (IDR)</label>
                  <Input
                    type="number"
                    value={d.monthly}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [p.id]: { ...d, monthly: e.target.value },
                      }))
                    }
                    className="mt-1 h-8 border-white/15 bg-white/[0.05] text-xs text-white"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="text-[10px] text-[#A1A1B5]">Tahunan (IDR)</label>
                  <Input
                    type="number"
                    value={d.yearly}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [p.id]: { ...d, yearly: e.target.value },
                      }))
                    }
                    className="mt-1 h-8 border-white/15 bg-white/[0.05] text-xs text-white"
                  />
                </div>
                <div className="md:col-span-1">
                  <label className="text-[10px] text-[#A1A1B5]">Grace (hr)</label>
                  <Input
                    type="number"
                    value={d.grace}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [p.id]: { ...d, grace: e.target.value },
                      }))
                    }
                    className="mt-1 h-8 border-white/15 bg-white/[0.05] text-xs text-white"
                  />
                </div>
                <div className="flex items-end justify-end md:col-span-2">
                  <Button
                    size="sm"
                    disabled={isPending}
                    onClick={() => savePlan(p.id)}
                    className="h-8 bg-[#1EC1CB] text-xs text-[#1C1C28]"
                  >
                    Simpan
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Tenant Subscriptions Table */}
      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader>
          <CardTitle className="text-base text-white">Daftar Langganan Tenant ({subscriptions.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-[#A1A1B5]">
              <tr>
                <th className="py-2 pr-3">Bisnis</th>
                <th className="py-2 pr-3">Kategori</th>
                <th className="py-2 pr-3">Paket</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Berakhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 text-white">
              {subscriptions.map((s) => (
                <tr key={s.id}>
                  <td className="py-2 pr-3 font-medium">{s.business_name}</td>
                  <td className="py-2 pr-3 text-[#A1A1B5]">{s.business_type}</td>
                  <td className="py-2 pr-3">{s.plan_name} ({s.billing_cycle})</td>
                  <td className="py-2 pr-3">
                    <Badge variant="outline" className="border-white/20 text-[10px] uppercase">{s.status}</Badge>
                  </td>
                  <td className="py-2 text-[#A1A1B5]">
                    {new Date(s.current_period_end).toLocaleDateString("id-ID")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Payments & Webhook Audit Logs */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardHeader><CardTitle className="text-base text-white">Riwayat Pembayaran ({payments.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {payments.length === 0 ? (
              <p className="text-[#A1A1B5]">Belum ada transaksi pembayaran.</p>
            ) : (
              payments.slice(0, 15).map((p) => (
                <div key={p.id} className="flex justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                  <div>
                    <div className="font-mono text-white">{p.order_id}</div>
                    <div className="text-[11px] text-[#A1A1B5]">{p.business_name} · {p.plan_name}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold text-[#1EC1CB]">{formatCurrency(Number(p.amount_idr), "IDR")}</div>
                    <div className="text-[10px] uppercase text-[#A1A1B5]">{p.status}</div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardHeader><CardTitle className="text-base text-white">Midtrans Webhook Events ({webhooks.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {webhooks.length === 0 ? (
              <p className="text-[#A1A1B5]">Belum ada event webhook diterima.</p>
            ) : (
              webhooks.slice(0, 15).map((w) => (
                <div key={w.id} className="flex justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                  <div>
                    <div className="font-mono text-white">{w.order_id}</div>
                    <div className="text-[11px] text-[#A1A1B5]">
                      {w.transaction_status} · sig: {w.signature_valid ? "valid" : "INVALID"}
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px] text-[#1EC1CB]">
                    {w.processing_result ?? "pending"}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
