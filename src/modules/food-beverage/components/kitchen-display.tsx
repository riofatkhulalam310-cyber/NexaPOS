"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ArrowLeft, ChefHat, Clock, RefreshCw, Wifi, WifiOff } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { updateFnbOrderStatusAction } from "@/modules/food-beverage/actions/fnb.actions";
import type { FnbOrderView } from "@/modules/food-beverage/services/fnb.service";

type KitchenDisplayProps = {
  businessId: string;
  branchId: string;
  branchName: string;
  orders: FnbOrderView[];
};

const COLUMNS = [
  {
    key: "received",
    title: "Pesanan Baru",
    accent: "border-amber-500/35 bg-amber-500/10 text-amber-200",
    nextStatus: "preparing" as const,
    nextLabel: "Mulai Masak",
  },
  {
    key: "preparing",
    title: "Sedang Diproses",
    accent: "border-sky-500/35 bg-sky-500/10 text-sky-200",
    nextStatus: "ready" as const,
    nextLabel: "Siap Saji",
  },
  {
    key: "ready",
    title: "Siap Diantar",
    accent: "border-emerald-500/35 bg-emerald-500/10 text-emerald-200",
    nextStatus: "served" as const,
    nextLabel: "Tandai Disajikan",
  },
];

export function KitchenDisplay({ businessId, branchId, branchName, orders }: KitchenDisplayProps) {
  const router = useRouter();
  const [realtimeLive, setRealtimeLive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`kds-${businessId}-${branchId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "business_orders",
          filter: `business_id=eq.${businessId}`,
        },
        () => {
          router.refresh();
        },
      )
      .subscribe((status) => {
        setRealtimeLive(status === "SUBSCRIBED");
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [businessId, branchId, router]);

  function advanceOrder(orderId: string, nextStatus: "preparing" | "ready" | "served") {
    setErrorMsg(null);
    startTransition(async () => {
      const res = await updateFnbOrderStatusAction(orderId, nextStatus, `KDS -> ${nextStatus}`);
      if (!res.ok) setErrorMsg(res.error);
      else router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ChefHat className="size-6 text-[#1EC1CB]" />
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Kitchen Display System
            </h1>
          </div>
          <p className="text-sm text-[#A1A1B5]">
            Cabang {branchName} • Antrean pesanan dapur secara real-time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className={
              realtimeLive
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/40 bg-amber-500/10 text-amber-300"
            }
          >
            {realtimeLive ? <Wifi className="mr-1.5 size-3.5" /> : <WifiOff className="mr-1.5 size-3.5" />}
            {realtimeLive ? "Realtime Aktif" : "Mode Refresh Manual"}
          </Badge>
          <Button
            size="sm"
            variant="outline"
            onClick={() => router.refresh()}
            className="border-white/15 bg-white/[0.04] text-white hover:bg-white/10"
          >
            <RefreshCw className="mr-1.5 size-3.5" />
            Refresh
          </Button>
          <Button
            asChild
            size="sm"
            variant="ghost"
            className="text-[#A1A1B5] hover:text-white"
          >
            <Link href="/dashboard/fnb">
              <ArrowLeft className="mr-1.5 size-3.5" />
              Kembali ke F&amp;B
            </Link>
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        {COLUMNS.map((col) => {
          const colOrders = orders.filter((o) => o.status === col.key);
          return (
            <div key={col.key} className="space-y-3">
              <div className={`flex items-center justify-between rounded-xl border px-4 py-2.5 ${col.accent}`}>
                <span className="text-sm font-semibold">{col.title}</span>
                <span className="rounded-full bg-black/25 px-2.5 py-0.5 text-xs font-bold">
                  {colOrders.length}
                </span>
              </div>

              {colOrders.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/12 bg-white/[0.02] py-10 text-center text-xs text-[#A1A1B5]">
                  Tidak ada pesanan di kolom ini
                </div>
              ) : (
                colOrders.map((ord) => (
                  <Card key={ord.id} className="glass border-white/12 bg-white/[0.05]">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base font-bold text-white">
                          {ord.table_number ? `Meja ${ord.table_number}` : "Takeaway"}
                        </CardTitle>
                        <span className="flex items-center gap-1 text-xs text-[#A1A1B5]">
                          <Clock className="size-3" />
                          {new Date(ord.created_at).toLocaleTimeString("id-ID", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-[#A1A1B5]">
                        {ord.order_number}
                        {ord.order_type === "fnb_qr" ? " • QR Order" : ""}
                      </p>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <ul className="space-y-1.5 text-sm">
                        {ord.items.map((it) => (
                          <li key={it.id} className="flex items-center gap-2 text-white">
                            <span className="inline-flex min-w-6 items-center justify-center rounded bg-[#1EC1CB]/20 px-1.5 py-0.5 text-xs font-bold text-[#1EC1CB]">
                              {it.quantity}×
                            </span>
                            <span>{it.item_name_snapshot}</span>
                          </li>
                        ))}
                      </ul>
                      {ord.notes && (
                        <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-200">
                          Catatan: {ord.notes}
                        </div>
                      )}
                      <Button
                        size="sm"
                        disabled={isPending}
                        onClick={() => advanceOrder(ord.id, col.nextStatus)}
                        className="w-full bg-[#1EC1CB] text-[#1C1C28] hover:bg-[#1EC1CB]/90"
                      >
                        {col.nextLabel}
                      </Button>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
