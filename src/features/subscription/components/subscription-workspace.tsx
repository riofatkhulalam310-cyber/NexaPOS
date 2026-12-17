"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  cancelBusinessSubscriptionAction,
  scheduleSubscriptionDowngradeAction,
} from "@/features/subscription/actions/subscription.actions";
import type { MidtransConfigStatus } from "@/features/subscription/providers/midtrans";
import type {
  BusinessSubscriptionSummary,
  PlanWithFeatures,
} from "@/features/subscription/services/subscription.service";
import { formatCurrency } from "@/utils/format";

type Props = {
  businessName: string;
  canManage: boolean;
  summary: BusinessSubscriptionSummary;
  plans: PlanWithFeatures[];
  midtransStatus: MidtransConfigStatus;
  initialPlanKey?: string;
  initialCycle?: "monthly" | "yearly";
  returnedOrderId?: string;
};

const STATUS_STYLE: Record<string, string> = {
  trialing: "border-sky-400/40 bg-sky-500/15 text-sky-200",
  active: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
  pending: "border-amber-400/40 bg-amber-500/15 text-amber-200",
  past_due: "border-orange-400/40 bg-orange-500/15 text-orange-200",
  cancelled: "border-rose-400/40 bg-rose-500/15 text-rose-200",
  expired: "border-rose-500/40 bg-rose-500/20 text-rose-200",
};

export function SubscriptionWorkspace({
  businessName,
  canManage,
  summary,
  plans,
  midtransStatus,
  initialPlanKey,
  initialCycle = "monthly",
  returnedOrderId,
}: Props) {
  const router = useRouter();
  const [cycle, setCycle] = useState<"monthly" | "yearly">(initialCycle);
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [reconcilingOrder, setReconcilingOrder] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    returnedOrderId
      ? {
          type: "ok",
          text: `Kembali dari Midtrans untuk order ${returnedOrderId}. Status pembayaran hanya diperbarui setelah verifikasi resmi Midtrans (klik "Cek Status" atau tunggu notifikasi webhook).`,
        }
      : null,
  );
  const [isPending, startTransition] = useTransition();

  const sub = summary.subscription;
  const activePlan = summary.plan;

  async function handleCheckout(planKey: string) {
    if (!canManage) return;
    setBusyPlan(planKey);
    setNotice(null);

    try {
      const idempotencyKey = `chk-${planKey}-${cycle}-${crypto.randomUUID()}`;
      const res = await fetch("/api/subscription/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planKey,
          billingCycle: cycle,
          idempotencyKey,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        unconfigured?: boolean;
        orderId?: string;
        redirectUrl?: string;
      };

      if (!res.ok) {
        setNotice({
          type: "err",
          text: data.error ?? "Gagal memulai checkout Midtrans.",
        });
        router.refresh();
        return;
      }

      if (data.redirectUrl) {
        window.open(data.redirectUrl, "_blank", "noopener,noreferrer");
        setNotice({
          type: "ok",
          text: `Sesi pembayaran Midtrans (${midtransStatus.environment}) dibuat untuk Order ${data.orderId}. Selesaikan pembayaran di halaman Snap Midtrans.`,
        });
        router.refresh();
      }
    } catch {
      setNotice({ type: "err", text: "Koneksi ke server checkout gagal." });
    } finally {
      setBusyPlan(null);
    }
  }

  async function handleReconcile(orderId: string) {
    setReconcilingOrder(orderId);
    setNotice(null);
    try {
      const res = await fetch("/api/subscription/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const data = (await res.json()) as { error?: string; transactionStatus?: string };
      if (!res.ok) {
        setNotice({ type: "err", text: data.error ?? "Gagal memverifikasi status transaksi." });
        return;
      }
      setNotice({
        type: "ok",
        text: `Status resmi Midtrans untuk ${orderId}: ${data.transactionStatus}.`,
      });
      router.refresh();
    } catch {
      setNotice({ type: "err", text: "Gagal menghubungi server rekonsiliasi." });
    } finally {
      setReconcilingOrder(null);
    }
  }

  function handleDowngrade(planKey: string) {
    if (!window.confirm(`Jadwalkan downgrade ke paket ${planKey.toUpperCase()} di akhir periode berjalan? Data bisnis Anda tidak akan dihapus.`)) {
      return;
    }
    setNotice(null);
    startTransition(async () => {
      const res = await scheduleSubscriptionDowngradeAction({ planKey, billingCycle: cycle });
      setNotice({ type: res.ok ? "ok" : "err", text: res.ok ? res.message : res.error });
      router.refresh();
    });
  }

  function handleCancel() {
    if (!window.confirm("Jadwalkan pembatalan langganan di akhir periode berjalan? Data bisnis Anda tetap tersimpan dengan aman.")) {
      return;
    }
    setNotice(null);
    startTransition(async () => {
      const res = await cancelBusinessSubscriptionAction(false);
      setNotice({ type: res.ok ? "ok" : "err", text: res.ok ? res.message : res.error });
      router.refresh();
    });
  }

  const usageItems = [
    { label: "Cabang Aktif", used: summary.usage.branches, key: "max_branches" },
    { label: "Karyawan Aktif", used: summary.usage.employees, key: "max_employees" },
    { label: "Produk Aktif", used: summary.usage.products, key: "max_products" },
    { label: "Transaksi POS (Bulan Ini)", used: summary.usage.monthlyTransactions, key: "max_monthly_transactions" },
    { label: "Kuota AI Assistant (Bulan Ini)", used: summary.usage.monthlyAiRequests, key: "ai_monthly_quota" },
  ];

  const paidPlans = plans.filter((p) => p.key !== "free_trial");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-white">
            <CreditCard className="size-6 text-[#1EC1CB]" />
            Subscription &amp; Billing
          </h1>
          <p className="text-sm text-[#A1A1B5]">
            Kelola paket langganan, kuota fitur, dan riwayat pembayaran {businessName}.
          </p>
        </div>
        <Badge
          variant="outline"
          className={
            midtransStatus.configured
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              : "border-amber-500/40 bg-amber-500/10 text-amber-200"
          }
        >
          {midtransStatus.configured
            ? `Midtrans ${midtransStatus.environment.toUpperCase()} Ready`
            : "Midtrans Sandbox Belum Dikonfigurasi"}
        </Badge>
      </div>

      {!midtransStatus.configured && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" />
          <div>
            <strong>Konfigurasi Midtrans Sandbox:</strong> Isi `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, dan `MIDTRANS_IS_PRODUCTION=false` di `.env.local` server untuk mengaktifkan sesi Snap Sandbox. NexaPOS tidak pernah mensimulasikan pembayaran berhasil.
          </div>
        </div>
      )}

      {notice && (
        <div
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-xs ${
            notice.type === "ok"
              ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
              : "border-rose-500/35 bg-rose-500/10 text-rose-200"
          }`}
        >
          {notice.type === "ok" ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" />
          ) : (
            <XCircle className="mt-0.5 size-4 shrink-0 text-rose-300" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Active Subscription Summary + Usage Meters */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="glass border-white/12 bg-white/[0.04] lg:col-span-5">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base text-white">Paket Aktif</CardTitle>
              {sub && (
                <Badge variant="outline" className={STATUS_STYLE[sub.status] ?? "border-white/20 text-white"}>
                  {sub.status.toUpperCase()}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div>
              <div className="text-2xl font-bold text-white">{activePlan?.name ?? "Belum Ada Paket"}</div>
              <p className="mt-1 text-[#A1A1B5]">{activePlan?.tagline}</p>
            </div>

            {sub && (
              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div>
                  <div className="text-[#A1A1B5]">Siklus</div>
                  <div className="mt-0.5 font-semibold capitalize text-white">{sub.billing_cycle}</div>
                </div>
                <div>
                  <div className="text-[#A1A1B5]">Sisa Masa Trial</div>
                  <div className="mt-0.5 font-semibold text-[#1EC1CB]">
                    {summary.trialDaysRemaining !== null ? `${summary.trialDaysRemaining} hari` : "-"}
                  </div>
                </div>
                <div>
                  <div className="text-[#A1A1B5]">Mulai Periode</div>
                  <div className="mt-0.5 text-white">
                    {new Date(sub.current_period_start).toLocaleDateString("id-ID")}
                  </div>
                </div>
                <div>
                  <div className="text-[#A1A1B5]">Berakhir Periode</div>
                  <div className="mt-0.5 text-white">
                    {new Date(sub.current_period_end).toLocaleDateString("id-ID")}
                  </div>
                </div>
              </div>
            )}

            {summary.pendingPlan && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-200">
                Downgrade terjadwal ke <strong>{summary.pendingPlan.name}</strong> ({sub?.pending_billing_cycle}) pada akhir periode berjalan.
              </div>
            )}

            {sub?.cancel_at_period_end && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-rose-200">
                Langganan dijadwalkan berhenti pada akhir periode. Data bisnis Anda tetap tersimpan dengan aman.
              </div>
            )}

            {canManage && sub && ["active", "trialing"].includes(sub.status) && !sub.cancel_at_period_end && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPending}
                onClick={handleCancel}
                className="w-full border-rose-500/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20"
              >
                Batalkan Perpanjangan di Akhir Periode
              </Button>
            )}
          </CardContent>
        </Card>

        <Card className="glass border-white/12 bg-white/[0.04] lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-white">
              <ShieldCheck className="size-4 text-[#1EC1CB]" />
              Penggunaan Kuota &amp; Entitlement Fitur
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {usageItems.map((u) => {
              const rule = summary.entitlements[u.key];
              const limit = rule?.limit_value ?? null;
              const enabled = rule?.is_enabled ?? false;
              const pct = limit && limit > 0 ? Math.min(100, Math.round((u.used / limit) * 100)) : 0;
              return (
                <div key={u.key} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-white">{u.label}</span>
                    <span className="font-mono text-[#A1A1B5]">
                      {!enabled
                        ? "Tidak termasuk"
                        : limit === null
                          ? `${u.used.toLocaleString("id-ID")} / Unlimited`
                          : `${u.used.toLocaleString("id-ID")} / ${limit.toLocaleString("id-ID")}`}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full ${pct >= 90 ? "bg-rose-400" : "bg-[#1EC1CB]"}`}
                      style={{ width: !enabled ? "0%" : limit === null ? "20%" : `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Plan Upgrade / Downgrade Grid */}
      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base text-white">Pilih atau Ubah Paket Langganan</CardTitle>
            <p className="text-xs text-[#A1A1B5]">
              Harga bersumber langsung dari konfigurasi terpusat database NexaPOS.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-white/12 bg-white/[0.04] p-1 text-xs">
            <button
              type="button"
              onClick={() => setCycle("monthly")}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                cycle === "monthly" ? "bg-[#1EC1CB] text-[#1C1C28]" : "text-[#A1A1B5] hover:text-white"
              }`}
            >
              Bulanan
            </button>
            <button
              type="button"
              onClick={() => setCycle("yearly")}
              className={`rounded-lg px-3 py-1.5 font-medium ${
                cycle === "yearly" ? "bg-[#1EC1CB] text-[#1C1C28]" : "text-[#A1A1B5] hover:text-white"
              }`}
            >
              Tahunan (Hemat 15%)
            </button>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {paidPlans.map((p) => {
            const isCurrent = activePlan?.id === p.id;
            const isLower =
              activePlan && !p.is_custom_price && activePlan.sort_order > p.sort_order && activePlan.key !== "free_trial";
            const isPreselected = initialPlanKey === p.key;
            const price = cycle === "yearly" ? Number(p.yearly_price_idr) : Number(p.monthly_price_idr);

            return (
              <div
                key={p.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 ${
                  p.is_highlighted || isPreselected
                    ? "border-[#1EC1CB]/60 bg-[#1EC1CB]/10"
                    : "border-white/12 bg-white/[0.03]"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white">{p.name}</span>
                    {isCurrent && (
                      <Badge className="bg-[#1EC1CB] text-[10px] text-[#1C1C28]">Aktif</Badge>
                    )}
                    {!isCurrent && p.is_highlighted && (
                      <Badge variant="outline" className="border-[#1EC1CB]/50 text-[10px] text-[#1EC1CB]">
                        <Sparkles className="mr-1 size-3" /> Popular
                      </Badge>
                    )}
                  </div>
                  <div className="text-xl font-bold text-white">
                    {p.is_custom_price ? "Custom" : formatCurrency(price, "IDR")}
                    {!p.is_custom_price && (
                      <span className="text-xs font-normal text-[#A1A1B5]">
                        /{cycle === "yearly" ? "tahun" : "bulan"}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#A1A1B5]">{p.tagline}</p>
                </div>

                <div className="mt-4">
                  {p.is_custom_price ? (
                    <Button asChild size="sm" variant="outline" className="w-full border-white/15 text-xs text-white">
                      <Link href="/#contact">Hubungi Tim Enterprise</Link>
                    </Button>
                  ) : !canManage ? (
                    <Button size="sm" disabled variant="outline" className="w-full text-xs">
                      Khusus Owner
                    </Button>
                  ) : isLower ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handleDowngrade(p.key)}
                      className="w-full border-white/20 text-xs text-white hover:bg-white/10"
                    >
                      Jadwalkan Downgrade
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      disabled={busyPlan !== null}
                      onClick={() => void handleCheckout(p.key)}
                      className="w-full bg-[#1EC1CB] text-xs font-semibold text-[#1C1C28] hover:bg-[#1EC1CB]/90"
                    >
                      {busyPlan === p.key
                        ? "Membuat Sesi..."
                        : isCurrent
                          ? "Perpanjang Paket"
                          : "Upgrade via Midtrans"}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Payment History Table */}
      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader>
          <CardTitle className="text-base text-white">Riwayat Pembayaran</CardTitle>
        </CardHeader>
        <CardContent>
          {summary.payments.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#A1A1B5]">
              Belum ada transaksi pembayaran langganan.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#A1A1B5]">
                  <tr>
                    <th className="py-2 pr-3">Order ID</th>
                    <th className="py-2 pr-3">Paket</th>
                    <th className="py-2 pr-3">Nominal</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-white">
                  {summary.payments.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 pr-3 font-mono text-[11px]">{tx.order_id}</td>
                      <td className="py-2.5 pr-3">
                        {tx.plan_name} <span className="text-[#A1A1B5]">({tx.billing_cycle})</span>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-[#1EC1CB]">
                        {formatCurrency(Number(tx.amount_idr), tx.currency)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge variant="outline" className="border-white/20 text-[10px] uppercase">
                          {tx.status}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-[#A1A1B5]">
                        {new Date(tx.created_at).toLocaleString("id-ID")}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {tx.status === "pending" && tx.snap_redirect_url && (
                            <a
                              href={tx.snap_redirect_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-[#1EC1CB] px-2.5 py-1 text-[11px] font-semibold text-[#1C1C28]"
                            >
                              Bayar <ArrowUpRight className="size-3" />
                            </a>
                          )}
                          {tx.status === "pending" && midtransStatus.configured && (
                            <Button
                              size="xs"
                              variant="outline"
                              disabled={reconcilingOrder === tx.order_id}
                              onClick={() => void handleReconcile(tx.order_id)}
                              className="h-7 border-white/15 text-[11px] text-white"
                            >
                              <RefreshCw className="mr-1 size-3" />
                              {reconcilingOrder === tx.order_id ? "Cek..." : "Cek Status"}
                            </Button>
                          )}
                        </div>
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
