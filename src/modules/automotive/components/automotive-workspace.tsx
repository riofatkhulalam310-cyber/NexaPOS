"use client";

import { useState, useTransition } from "react";
import { Car, Plus, Wrench } from "lucide-react";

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
  createAutoOrderAction,
  createAutoServiceAction,
  createVehicleAction,
  updateAutoOrderStatusAction,
  type AutoOrderStatus,
} from "@/modules/automotive/actions/automotive.actions";
import type {
  AutoCatalogItem,
  AutoOrderView,
  VehicleRow,
} from "@/modules/automotive/services/automotive.service";
import { formatCurrency } from "@/utils/format";

const AUTO_FLOW: { key: AutoOrderStatus; label: string }[] = [
  { key: "received", label: "Diterima" },
  { key: "inspection", label: "Inspeksi" },
  { key: "waiting_approval", label: "Tunggu Persetujuan" },
  { key: "in_progress", label: "Dikerjakan" },
  { key: "completed", label: "Selesai Servis" },
  { key: "delivered", label: "Diserahkan" },
];

type AutomotiveWorkspaceProps = {
  vehicles: VehicleRow[];
  customers: { id: string; name: string }[];
  catalog: AutoCatalogItem[];
  orders: AutoOrderView[];
  currency: string;
  branchName: string;
};

export function AutomotiveWorkspace({
  vehicles,
  customers,
  catalog,
  orders,
  currency,
  branchName,
}: AutomotiveWorkspaceProps) {
  const [vehOpen, setVehOpen] = useState(false);
  const [svcOpen, setSvcOpen] = useState(false);
  const [ordOpen, setOrdOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Vehicle form
  const [plateNumber, setPlateNumber] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [customerId, setCustomerId] = useState("");

  // Service form
  const [svcName, setSvcName] = useState("");
  const [svcPrice, setSvcPrice] = useState("");

  // Order form
  const [selectedVehicleId, setSelectedVehicleId] = useState(vehicles[0]?.id ?? "");
  const [mechanicName, setMechanicName] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [cart, setCart] = useState<Record<string, { kind: "service" | "part"; qty: number }>>({});

  function handleCreateVehicle(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createVehicleAction({
        customerId: customerId || null,
        plateNumber,
        brand,
        model,
        year: year === "" ? null : Number(year),
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setVehOpen(false);
      setPlateNumber("");
      setBrand("");
      setModel("");
      setYear("");
      setFeedback({ type: "success", text: "Kendaraan pelanggan berhasil didaftarkan." });
    });
  }

  function handleCreateService(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createAutoServiceAction({ name: svcName, price: Number(svcPrice) });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setSvcOpen(false);
      setSvcName("");
      setSvcPrice("");
      setFeedback({ type: "success", text: "Jasa servis ditambahkan." });
    });
  }

  function toggleCartItem(item: AutoCatalogItem, delta: number) {
    setCart((prev) => {
      const curr = prev[item.id]?.qty ?? 0;
      const next = curr + delta;
      if (next <= 0) {
        const clone = { ...prev };
        delete clone[item.id];
        return clone;
      }
      return { ...prev, [item.id]: { kind: item.kind, qty: next } };
    });
  }

  function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    const items = Object.entries(cart).map(([id, v]) =>
      v.kind === "service"
        ? { service_id: id, quantity: v.qty }
        : { product_id: id, quantity: v.qty },
    );
    if (items.length === 0) return;

    const veh = vehicles.find((v) => v.id === selectedVehicleId);
    const idempotencyKey = `auto-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

    startTransition(async () => {
      const res = await createAutoOrderAction({
        vehicleId: veh?.id ?? null,
        plateNumber: veh?.plate_number,
        mechanicName: mechanicName || undefined,
        notes: orderNotes || undefined,
        idempotencyKey,
        items,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setOrdOpen(false);
      setCart({});
      setMechanicName("");
      setOrderNotes("");
      setFeedback({ type: "success", text: "Service order bengkel berhasil dibuat." });
    });
  }

  function handleAdvance(orderId: string, nextStatus: AutoOrderStatus) {
    startTransition(async () => {
      const res = await updateAutoOrderStatusAction(orderId, nextStatus);
      if (!res.ok) setFeedback({ type: "error", text: res.error });
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-white">
            <Car className="size-6 text-[#1EC1CB]" />
            Automotive — Workshop &amp; Service Orders
          </h1>
          <p className="text-sm text-[#A1A1B5]">
            Cabang {branchName} • Data kendaraan pelanggan, jasa servis, spare parts, dan snapshot biaya order.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setSvcOpen(true)} className="border-white/15 bg-white/[0.04] text-white">
            <Wrench className="mr-2 size-4 text-[#1EC1CB]" />
            Jasa Servis
          </Button>
          <Button variant="outline" onClick={() => setVehOpen(true)} className="border-[#1EC1CB]/40 bg-[#1EC1CB]/10 text-[#1EC1CB]">
            <Plus className="mr-2 size-4" />
            Daftar Kendaraan
          </Button>
          <Button onClick={() => setOrdOpen(true)} disabled={catalog.length === 0} className="bg-[#1EC1CB] text-[#1C1C28]">
            <Plus className="mr-2 size-4" />
            Service Order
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
          <TabsTrigger value="orders">Service Orders ({orders.length})</TabsTrigger>
          <TabsTrigger value="vehicles">Kendaraan Pelanggan ({vehicles.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="orders">
          {orders.length === 0 ? (
            <Card className="glass border-white/12 bg-white/[0.04]">
              <CardContent className="flex flex-col items-center py-14 text-center">
                <Wrench className="mb-3 size-10 text-[#1EC1CB]/70" />
                <h3 className="text-base font-medium text-white">Belum ada service order</h3>
                <p className="mt-1 text-sm text-[#A1A1B5]">
                  Daftarkan kendaraan dan jasa servis, lalu buat service order dengan snapshot harga otomatis.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {orders.map((ord) => {
                const idx = AUTO_FLOW.findIndex((s) => s.key === ord.status);
                const next = idx >= 0 && idx < AUTO_FLOW.length - 1 ? AUTO_FLOW[idx + 1] : null;
                return (
                  <Card key={ord.id} className="glass border-white/12 bg-white/[0.05]">
                    <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                      <div>
                        <CardTitle className="text-base font-semibold text-white">
                          {ord.order_number} {ord.plate_number ? `· ${ord.plate_number}` : ""}
                        </CardTitle>
                        <p className="text-xs text-[#A1A1B5]">
                          {ord.mechanic_name ? `Teknisi: ${ord.mechanic_name}` : "Teknisi belum ditentukan"}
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
                            <span>{it.quantity}× {it.item_name_snapshot}</span>
                            <span className="text-[#A1A1B5]">{formatCurrency(it.subtotal, currency)}</span>
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                        <span className="text-sm font-bold text-[#1EC1CB]">
                          {formatCurrency(ord.grand_total, currency)}
                        </span>
                        {next && (
                          <Button
                            size="xs"
                            disabled={isPending}
                            onClick={() => handleAdvance(ord.id, next.key)}
                            className="h-7 bg-[#1EC1CB] px-3 text-xs text-[#1C1C28]"
                          >
                            Lanjut: {next.label}
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="vehicles">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {vehicles.map((v) => (
              <Card key={v.id} className="glass border-white/12 bg-white/[0.05]">
                <CardHeader className="pb-2">
                  <CardTitle className="font-mono text-base text-[#1EC1CB]">{v.plate_number}</CardTitle>
                  <p className="text-sm font-medium text-white">
                    {v.brand} {v.model} {v.year ? `(${v.year})` : ""}
                  </p>
                </CardHeader>
                <CardContent className="text-xs text-[#A1A1B5]">
                  Pemilik: {v.customer_name ?? "Walk-in"}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Register Vehicle Dialog */}
      <Dialog open={vehOpen} onOpenChange={setVehOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Daftarkan Kendaraan Pelanggan</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">Nomor polisi unik per bisnis.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateVehicle} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nomor Polisi *</Label>
              <Input required value={plateNumber} onChange={(e) => setPlateNumber(e.target.value)} placeholder="B 1234 XYZ" className="border-white/15 bg-white/[0.05] uppercase" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Merek *</Label>
                <Input required value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Toyota / Honda" className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Model *</Label>
                <Input required value={model} onChange={(e) => setModel(e.target.value)} placeholder="Avanza / Vario" className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Tahun</Label>
                <Input type="number" min={1950} max={2100} value={year} onChange={(e) => setYear(e.target.value)} placeholder="2023" className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Pelanggan</Label>
                <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                  <option value="">-- Walk-in --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setVehOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">Simpan</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Service Dialog */}
      <Dialog open={svcOpen} onOpenChange={setSvcOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Jasa Servis</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">Jasa servis dapat digabungkan dengan spare parts di service order.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateService} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nama Jasa *</Label>
              <Input required value={svcName} onChange={(e) => setSvcName(e.target.value)} placeholder="Tune Up & Ganti Oli" className="border-white/15 bg-white/[0.05]" />
            </div>
            <div className="space-y-1.5">
              <Label>Biaya Jasa *</Label>
              <Input type="number" min={0} required value={svcPrice} onChange={(e) => setSvcPrice(e.target.value)} placeholder="150000" className="border-white/15 bg-white/[0.05]" />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setSvcOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">Simpan</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Service Order Dialog */}
      <Dialog open={ordOpen} onOpenChange={setOrdOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Buat Service Order Bengkel</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Harga jasa &amp; spare parts disimpan sebagai snapshot permanen di PostgreSQL.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateOrder} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Kendaraan</Label>
                <select value={selectedVehicleId} onChange={(e) => setSelectedVehicleId(e.target.value)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                  <option value="">-- Tanpa data kendaraan --</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>{v.plate_number} ({v.brand} {v.model})</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Teknisi / Mekanik</Label>
                <Input value={mechanicName} onChange={(e) => setMechanicName(e.target.value)} placeholder="Nama teknisi" className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Pilih Jasa Servis &amp; Spare Parts</Label>
              <div className="max-h-52 space-y-2 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                {catalog.map((item) => {
                  const qty = cart[item.id]?.qty ?? 0;
                  return (
                    <div key={item.id} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2 text-xs">
                      <div>
                        <span className="font-medium text-white">{item.name}</span>{" "}
                        <Badge variant="outline" className="ml-1 border-white/15 text-[10px]">
                          {item.kind === "service" ? "Jasa" : "Part"}
                        </Badge>
                        <div className="text-[#A1A1B5]">{formatCurrency(item.price, currency)}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button type="button" size="icon-sm" variant="ghost" disabled={qty === 0} onClick={() => toggleCartItem(item, -1)} className="h-7 w-7 border border-white/10">-</Button>
                        <span className="w-5 text-center font-semibold">{qty}</span>
                        <Button type="button" size="icon-sm" variant="ghost" onClick={() => toggleCartItem(item, 1)} className="h-7 w-7 border border-[#1EC1CB]/40 text-[#1EC1CB]">+</Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Catatan Pekerjaan</Label>
              <Input value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} placeholder="Keluhan rem / servis rutin 10.000 km" className="border-white/15 bg-white/[0.05]" />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOrdOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending || Object.keys(cart).length === 0} className="bg-[#1EC1CB] text-[#1C1C28]">Simpan Service Order</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
