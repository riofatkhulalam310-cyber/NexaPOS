"use client";

import { useState, useTransition } from "react";
import { Clock, History, Plus, Shirt } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  createLaundryOrderAction,
  createLaundryServiceAction,
  updateLaundryStatusAction,
  type LaundryStatus,
} from "@/modules/laundry/actions/laundry.actions";
import type {
  LaundryCustomerOption,
  LaundryOrderView,
  LaundryServiceRow,
} from "@/modules/laundry/services/laundry.service";
import { formatCurrency } from "@/utils/format";

const LAUNDRY_FLOW: { key: LaundryStatus; label: string }[] = [
  { key: "received", label: "Diterima" },
  { key: "washing", label: "Dicuci" },
  { key: "drying", label: "Dikeringkan" },
  { key: "ironing", label: "Disetrika" },
  { key: "ready", label: "Siap Ambil" },
  { key: "completed", label: "Selesai" },
];

type LaundryWorkspaceProps = {
  services: LaundryServiceRow[];
  customers: LaundryCustomerOption[];
  orders: LaundryOrderView[];
  currency: string;
  branchName: string;
};

export function LaundryWorkspace({
  services,
  customers,
  orders,
  currency,
  branchName,
}: LaundryWorkspaceProps) {
  const [orderOpen, setOrderOpen] = useState(false);
  const [serviceOpen, setServiceOpen] = useState(false);
  const [detailOrder, setDetailOrder] = useState<LaundryOrderView | null>(null);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Service form
  const [svcName, setSvcName] = useState("");
  const [svcPrice, setSvcPrice] = useState("");
  const [svcUnit, setSvcUnit] = useState<"kg" | "pcs" | "pasang" | "item">("kg");

  // Order form
  const [customerId, setCustomerId] = useState("");
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [weightQty, setWeightQty] = useState("2.5");
  const [estimatedReadyAt, setEstimatedReadyAt] = useState("");
  const [notes, setNotes] = useState("");

  function handleCreateService(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createLaundryServiceAction({
        name: svcName,
        price: Number(svcPrice),
        unit: svcUnit,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setServiceOpen(false);
      setSvcName("");
      setSvcPrice("");
      setFeedback({ type: "success", text: "Layanan laundry ditambahkan." });
    });
  }

  function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const idempotencyKey = `lnd-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    startTransition(async () => {
      const res = await createLaundryOrderAction({
        customerId: customerId || null,
        serviceId,
        weightQty: Number(weightQty),
        estimatedReadyAt: estimatedReadyAt || undefined,
        notes: notes || undefined,
        idempotencyKey,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setOrderOpen(false);
      setWeightQty("2.5");
      setNotes("");
      setEstimatedReadyAt("");
      setFeedback({ type: "success", text: "Order laundry berhasil dicatat." });
    });
  }

  function handleNextStatus(orderId: string, status: LaundryStatus) {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateLaundryStatusAction(orderId, status);
      if (!res.ok) setFeedback({ type: "error", text: res.error });
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Laundry Operations</h1>
          <p className="text-sm text-[#A1A1B5]">
            Cabang {branchName} • Registrasi order berbasis berat/item, alur pengerjaan, dan pelacakan status.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => setServiceOpen(true)}
            className="border-[#1EC1CB]/40 bg-[#1EC1CB]/10 text-[#1EC1CB]"
          >
            <Plus className="mr-2 size-4" />
            Tambah Layanan
          </Button>
          <Button
            onClick={() => setOrderOpen(true)}
            disabled={services.length === 0}
            className="bg-[#1EC1CB] text-[#1C1C28] hover:bg-[#1EC1CB]/90"
          >
            <Plus className="mr-2 size-4" />
            Order Laundry Baru
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <Tabs defaultValue="orders" className="space-y-4">
        <TabsList className="border border-white/12 bg-white/[0.05]">
          <TabsTrigger value="orders">Order &amp; Tracking ({orders.length})</TabsTrigger>
          <TabsTrigger value="services">Layanan Laundry ({services.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="orders">
          {orders.length === 0 ? (
            <Card className="glass border-white/12 bg-white/[0.04]">
              <CardContent className="flex flex-col items-center py-14 text-center">
                <Shirt className="mb-3 size-10 text-[#1EC1CB]/70" />
                <h3 className="text-base font-medium text-white">Belum ada order laundry</h3>
                <p className="mt-1 text-sm text-[#A1A1B5]">
                  Buat layanan laundry (mis. Cuci Setrika /kg), lalu daftarkan order pelanggan pertama Anda.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {orders.map((ord) => {
                const idx = LAUNDRY_FLOW.findIndex((s) => s.key === ord.status);
                const nextStep = idx >= 0 && idx < LAUNDRY_FLOW.length - 1 ? LAUNDRY_FLOW[idx + 1] : null;
                return (
                  <Card key={ord.id} className="glass border-white/12 bg-white/[0.05]">
                    <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                      <div>
                        <CardTitle className="text-base font-semibold text-white">
                          {ord.order_number}
                        </CardTitle>
                        <p className="text-xs text-[#A1A1B5]">
                          {ord.customer_name ?? "Pelanggan Walk-in"}
                          {ord.estimated_ready_at ? ` · Est. selesai: ${ord.estimated_ready_at}` : ""}
                        </p>
                      </div>
                      <Badge variant="outline" className="border-[#1EC1CB]/40 bg-[#1EC1CB]/10 uppercase text-[10px] text-[#1EC1CB]">
                        {ord.status}
                      </Badge>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="space-y-1 text-xs">
                        {ord.items.map((it) => (
                          <div key={it.id} className="flex justify-between text-white/90">
                            <span>{it.item_name_snapshot} ({it.quantity})</span>
                            <span className="text-[#A1A1B5]">{formatCurrency(it.subtotal, currency)}</span>
                          </div>
                        ))}
                      </div>
                      {ord.notes && (
                        <p className="rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-xs text-[#A1A1B5]">
                          Catatan: {ord.notes}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                        <span className="text-sm font-bold text-[#1EC1CB]">
                          {formatCurrency(ord.grand_total, currency)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="xs"
                            variant="ghost"
                            onClick={() => setDetailOrder(ord)}
                            className="h-7 px-2 text-xs text-[#A1A1B5] hover:text-white"
                          >
                            <History className="mr-1 size-3" />
                            Log ({ord.status_logs.length})
                          </Button>
                          {nextStep && (
                            <Button
                              size="xs"
                              disabled={isPending}
                              onClick={() => handleNextStatus(ord.id, nextStep.key)}
                              className="h-7 bg-[#1EC1CB] px-3 text-xs text-[#1C1C28]"
                            >
                              Lanjut: {nextStep.label}
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="services">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => (
              <Card key={s.id} className="glass border-white/12 bg-white/[0.05]">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base text-white">{s.name}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-[#1EC1CB] font-semibold">
                  {formatCurrency(s.price, currency)} / {s.unit}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* New Service Dialog */}
      <Dialog open={serviceOpen} onOpenChange={setServiceOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Layanan Laundry</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Harga dihitung otomatis oleh server berdasarkan berat/kuantitas order.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateService} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nama Layanan *</Label>
              <Input required value={svcName} onChange={(e) => setSvcName(e.target.value)} placeholder="Cuci Setrika Reguler" className="border-white/15 bg-white/[0.05]" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Harga *</Label>
                <Input type="number" min={0} required value={svcPrice} onChange={(e) => setSvcPrice(e.target.value)} placeholder="8000" className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Satuan</Label>
                <select value={svcUnit} onChange={(e) => setSvcUnit(e.target.value as "kg" | "pcs" | "pasang" | "item")} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                  <option value="kg">per kg</option>
                  <option value="pcs">per pcs</option>
                  <option value="pasang">per pasang</option>
                  <option value="item">per item</option>
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setServiceOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">Simpan</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Order Dialog */}
      <Dialog open={orderOpen} onOpenChange={setOrderOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Order Laundry Baru</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Subtotal dihitung aman di PostgreSQL menggunakan snapshot harga layanan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateOrder} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Pelanggan (opsional)</Label>
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                <option value="">-- Walk-in --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} {c.phone ? `(${c.phone})` : ""}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Layanan *</Label>
              <select required value={serviceId} onChange={(e) => setServiceId(e.target.value)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                {services.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({formatCurrency(s.price, currency)}/{s.unit})</option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Berat / Jumlah *</Label>
                <Input type="number" step="0.1" min="0.1" required value={weightQty} onChange={(e) => setWeightQty(e.target.value)} className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Estimasi Selesai</Label>
                <Input type="date" value={estimatedReadyAt} onChange={(e) => setEstimatedReadyAt(e.target.value)} className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Catatan Khusus</Label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Pisahkan baju putih, parfum lembut" className="border-white/15 bg-white/[0.05]" />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOrderOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">Simpan Order</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Status Log Detail Dialog */}
      <Dialog open={!!detailOrder} onOpenChange={(o) => !o && setDetailOrder(null)}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-md">
          {detailOrder && (
            <>
              <DialogHeader>
                <DialogTitle>Riwayat Status {detailOrder.order_number}</DialogTitle>
                <DialogDescription className="text-[#A1A1B5]">
                  Audit trail perubahan status pengerjaan laundry.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2.5 max-h-64 overflow-y-auto">
                {detailOrder.status_logs.map((lg) => (
                  <div key={lg.id} className="rounded-lg border border-white/10 bg-white/[0.04] p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold uppercase text-[#1EC1CB]">
                        {lg.from_status ? `${lg.from_status} → ${lg.to_status}` : lg.to_status}
                      </span>
                      <span className="flex items-center gap-1 text-[#A1A1B5]">
                        <Clock className="size-3" />
                        {new Date(lg.created_at).toLocaleString("id-ID")}
                      </span>
                    </div>
                    {lg.notes && <div className="mt-1 text-[#A1A1B5]">{lg.notes}</div>}
                  </div>
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
