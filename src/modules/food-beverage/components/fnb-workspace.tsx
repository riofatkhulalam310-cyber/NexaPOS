"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import {
  ChefHat,
  Check,
  Copy,
  ExternalLink,
  Plus,
  QrCode,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";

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
  createFnbOrderAction,
  createFnbTableAction,
  deleteFnbTableAction,
  updateFnbOrderStatusAction,
  updateFnbTableStatusAction,
} from "@/modules/food-beverage/actions/fnb.actions";
import type {
  FnbMenuProduct,
  FnbOrderView,
  FnbTableRow,
} from "@/modules/food-beverage/services/fnb.service";
import type { FnbTableStatus } from "@/types/database";
import { formatCurrency } from "@/utils/format";

const FNB_TABLE_STATUS_LABELS: Record<FnbTableStatus, string> = {
  available: "Tersedia",
  occupied: "Terisi",
  reserved: "Dipesan",
  cleaning: "Dibersihkan",
};

type FnbWorkspaceProps = {
  tables: FnbTableRow[];
  orders: FnbOrderView[];
  products: FnbMenuProduct[];
  currency: string;
  branchName: string;
  canManageTables: boolean;
  canManageOrders: boolean;
};

const TABLE_STATUS_STYLES: Record<FnbTableStatus, string> = {
  available: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  occupied: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  reserved: "border-sky-500/30 bg-sky-500/10 text-sky-300",
  cleaning: "border-purple-500/30 bg-purple-500/10 text-purple-300",
};

export function FnbWorkspace({
  tables,
  orders,
  products,
  currency,
  branchName,
  canManageTables,
  canManageOrders,
}: FnbWorkspaceProps) {
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Table form
  const [tableNumber, setTableNumber] = useState("");
  const [tableArea, setTableArea] = useState("Main Hall");
  const [tableCapacity, setTableCapacity] = useState(4);

  // New Order form
  const [orderType, setOrderType] = useState<"fnb_dine_in" | "fnb_takeaway">("fnb_dine_in");
  const [selectedTableId, setSelectedTableId] = useState<string>("");
  const [orderNotes, setOrderNotes] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});

  function handleCopyQr(table: FnbTableRow) {
    const url = `${window.location.origin}/qr/${table.qr_token}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(table.id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  function handleCreateTable(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createFnbTableAction({
        tableNumber,
        area: tableArea,
        capacity: tableCapacity,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setTableModalOpen(false);
      setTableNumber("");
      setTableArea("Main Hall");
      setTableCapacity(4);
      setFeedback({ type: "success", text: "Meja baru berhasil ditambahkan." });
    });
  }

  function handleTableStatus(tableId: string, status: FnbTableStatus) {
    startTransition(async () => {
      const res = await updateFnbTableStatusAction(tableId, status);
      if (!res.ok) setFeedback({ type: "error", text: res.error });
    });
  }

  function handleDeleteTable(table: FnbTableRow) {
    if (!window.confirm(`Hapus meja ${table.table_number}?`)) return;
    startTransition(async () => {
      const res = await deleteFnbTableAction(table.id);
      if (!res.ok) setFeedback({ type: "error", text: res.error });
      else setFeedback({ type: "success", text: `Meja ${table.table_number} dihapus.` });
    });
  }

  function adjustCart(productId: string, delta: number) {
    setCart((prev) => {
      const nextQty = (prev[productId] ?? 0) + delta;
      if (nextQty <= 0) {
        const clone = { ...prev };
        delete clone[productId];
        return clone;
      }
      return { ...prev, [productId]: nextQty };
    });
  }

  function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    const items = Object.entries(cart).map(([product_id, quantity]) => ({ product_id, quantity }));
    if (items.length === 0) {
      setFeedback({ type: "error", text: "Pilih minimal satu menu terlebih dahulu." });
      return;
    }
    setFeedback(null);
    const idempotencyKey = `fnb-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    startTransition(async () => {
      const res = await createFnbOrderAction({
        orderType,
        tableId: orderType === "fnb_dine_in" && selectedTableId ? selectedTableId : null,
        notes: orderNotes || undefined,
        idempotencyKey,
        items,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setOrderModalOpen(false);
      setCart({});
      setOrderNotes("");
      setSelectedTableId("");
      setFeedback({ type: "success", text: "Pesanan dikirim ke Kitchen Display." });
    });
  }

  function handleOrderStatus(
    orderId: string,
    status: "preparing" | "ready" | "served" | "completed" | "cancelled",
  ) {
    startTransition(async () => {
      const res = await updateFnbOrderStatusAction(orderId, status);
      if (!res.ok) setFeedback({ type: "error", text: res.error });
    });
  }

  const cartTotal = Object.entries(cart).reduce((sum, [pid, qty]) => {
    const p = products.find((x) => x.id === pid);
    return sum + (p ? p.selling_price * qty : 0);
  }, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Food &amp; Beverage Operations
          </h1>
          <p className="text-sm text-[#A1A1B5]">
            Cabang {branchName} • Manajemen meja, QR ordering, dan pesanan dine-in/takeaway.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" className="border-white/15 bg-white/[0.04] text-white hover:bg-white/10">
            <Link href="/dashboard/fnb/kitchen">
              <ChefHat className="mr-2 size-4 text-[#1EC1CB]" />
              Kitchen Display
            </Link>
          </Button>
          {canManageOrders && (
            <Button
              onClick={() => setOrderModalOpen(true)}
              className="bg-[#1EC1CB] text-[#1C1C28] hover:bg-[#1EC1CB]/90"
            >
              <Plus className="mr-2 size-4" />
              Buat Pesanan
            </Button>
          )}
          {canManageTables && (
            <Button
              onClick={() => setTableModalOpen(true)}
              variant="outline"
              className="border-[#1EC1CB]/40 bg-[#1EC1CB]/10 text-[#1EC1CB] hover:bg-[#1EC1CB]/20"
            >
              <Plus className="mr-2 size-4" />
              Tambah Meja
            </Button>
          )}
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

      <Tabs defaultValue="tables" className="space-y-4">
        <TabsList className="border border-white/12 bg-white/[0.05]">
          <TabsTrigger value="tables">Meja &amp; QR Ordering ({tables.length})</TabsTrigger>
          <TabsTrigger value="orders">Pesanan Aktif ({orders.length})</TabsTrigger>
        </TabsList>

        {/* TABLES TAB */}
        <TabsContent value="tables" className="space-y-4">
          {tables.length === 0 ? (
            <Card className="glass border-white/12 bg-white/[0.04]">
              <CardContent className="flex flex-col items-center justify-center py-14 text-center">
                <UtensilsCrossed className="mb-3 size-10 text-[#1EC1CB]/70" />
                <h3 className="text-base font-medium text-white">Belum ada meja terdaftar</h3>
                <p className="mt-1 max-w-md text-sm text-[#A1A1B5]">
                  Tambahkan meja untuk mulai menerima pesanan dine-in dan mengaktifkan tautan QR Ordering pelanggan.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {tables.map((t) => (
                <Card key={t.id} className="glass border-white/12 bg-white/[0.05]">
                  <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-3">
                    <div>
                      <CardTitle className="text-lg font-semibold text-white">
                        Meja {t.table_number}
                      </CardTitle>
                      <p className="text-xs text-[#A1A1B5]">
                        {t.area} • {t.capacity} kursi
                      </p>
                    </div>
                    <Badge variant="outline" className={TABLE_STATUS_STYLES[t.status]}>
                      {FNB_TABLE_STATUS_LABELS[t.status]}
                    </Badge>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex flex-wrap gap-1">
                      {(["available", "occupied", "reserved", "cleaning"] as const).map((st) => (
                        <Button
                          key={st}
                          size="xs"
                          variant={t.status === st ? "default" : "ghost"}
                          disabled={isPending || (!canManageTables && !canManageOrders)}
                          onClick={() => handleTableStatus(t.id, st)}
                          className={
                            t.status === st
                              ? "h-6 bg-[#1EC1CB] px-2 text-[11px] text-[#1C1C28]"
                              : "h-6 px-2 text-[11px] text-[#A1A1B5] hover:bg-white/10 hover:text-white"
                          }
                        >
                          {FNB_TABLE_STATUS_LABELS[st]}
                        </Button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleCopyQr(t)}
                          className="h-7 px-2 text-xs text-[#1EC1CB] hover:bg-[#1EC1CB]/10"
                        >
                          {copiedId === t.id ? (
                            <Check className="mr-1 size-3.5" />
                          ) : (
                            <Copy className="mr-1 size-3.5" />
                          )}
                          {copiedId === t.id ? "Tersalin" : "Salin QR"}
                        </Button>
                        <Button
                          asChild
                          size="icon-sm"
                          variant="ghost"
                          className="h-7 w-7 text-[#A1A1B5] hover:text-white"
                          title="Buka Menu QR"
                        >
                          <Link href={`/qr/${t.qr_token}`} target="_blank">
                            <ExternalLink className="size-3.5" />
                          </Link>
                        </Button>
                      </div>
                      {canManageTables && (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() => handleDeleteTable(t)}
                          className="h-7 w-7 text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ORDERS TAB */}
        <TabsContent value="orders" className="space-y-3">
          {orders.length === 0 ? (
            <Card className="glass border-white/12 bg-white/[0.04]">
              <CardContent className="flex flex-col items-center justify-center py-14 text-center">
                <QrCode className="mb-3 size-10 text-[#1EC1CB]/70" />
                <h3 className="text-base font-medium text-white">Belum ada pesanan F&amp;B</h3>
                <p className="mt-1 text-sm text-[#A1A1B5]">
                  Buat pesanan dine-in atau terima pesanan dari QR meja pelanggan.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {orders.map((ord) => (
                <Card key={ord.id} className="glass border-white/12 bg-white/[0.05]">
                  <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                    <div>
                      <CardTitle className="text-sm font-semibold text-white">
                        {ord.order_number}
                      </CardTitle>
                      <p className="text-xs text-[#A1A1B5]">
                        {ord.table_number ? `Meja ${ord.table_number}` : "Takeaway"} •{" "}
                        {ord.order_type === "fnb_qr" ? "QR Order" : "Staff Order"}
                        {ord.customer_name ? ` • ${ord.customer_name}` : ""}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className="border-[#1EC1CB]/40 bg-[#1EC1CB]/10 uppercase text-[10px] text-[#1EC1CB]"
                    >
                      {ord.status}
                    </Badge>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="space-y-1 text-xs">
                      {ord.items.map((it) => (
                        <div key={it.id} className="flex justify-between text-white/90">
                          <span>
                            {it.quantity}× {it.item_name_snapshot}
                          </span>
                          <span className="text-[#A1A1B5]">
                            {formatCurrency(it.subtotal, currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                    {ord.notes && (
                      <p className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-200">
                        Catatan: {ord.notes}
                      </p>
                    )}
                    <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                      <span className="text-sm font-semibold text-[#1EC1CB]">
                        {formatCurrency(ord.grand_total, currency)}
                      </span>
                      {canManageOrders && ord.status !== "completed" && ord.status !== "cancelled" && (
                        <div className="flex gap-1.5">
                          {ord.status === "ready" && (
                            <Button
                              size="xs"
                              disabled={isPending}
                              onClick={() => handleOrderStatus(ord.id, "served")}
                              className="h-7 bg-emerald-500/20 px-2.5 text-xs text-emerald-200 hover:bg-emerald-500/30"
                            >
                              Disajikan
                            </Button>
                          )}
                          <Button
                            size="xs"
                            disabled={isPending}
                            onClick={() => handleOrderStatus(ord.id, "completed")}
                            className="h-7 bg-[#1EC1CB] px-2.5 text-xs text-[#1C1C28]"
                          >
                            Selesai
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Create Table Dialog */}
      <Dialog open={tableModalOpen} onOpenChange={setTableModalOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Meja Baru</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              QR Ordering token unik dibuat otomatis untuk setiap meja.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTable} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="tbl-num">Nomor Meja *</Label>
              <Input
                id="tbl-num"
                required
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
                placeholder="T-01"
                className="border-white/15 bg-white/[0.05] text-white"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tbl-area">Area</Label>
                <Input
                  id="tbl-area"
                  required
                  value={tableArea}
                  onChange={(e) => setTableArea(e.target.value)}
                  placeholder="Indoor / Outdoor"
                  className="border-white/15 bg-white/[0.05] text-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tbl-cap">Kapasitas</Label>
                <Input
                  id="tbl-cap"
                  type="number"
                  min={1}
                  max={100}
                  value={tableCapacity}
                  onChange={(e) => setTableCapacity(Number(e.target.value))}
                  className="border-white/15 bg-white/[0.05] text-white"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setTableModalOpen(false)}>
                Batal
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                className="bg-[#1EC1CB] text-[#1C1C28] hover:bg-[#1EC1CB]/90"
              >
                {isPending ? "Menyimpan..." : "Simpan Meja"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create F&B Order Dialog */}
      <Dialog open={orderModalOpen} onOpenChange={setOrderModalOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Buat Pesanan F&amp;B</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Harga dihitung ulang di server dan pesanan langsung tampil di Kitchen Display.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateOrder} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Tipe Pesanan</Label>
                <select
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value as "fnb_dine_in" | "fnb_takeaway")}
                  className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white"
                >
                  <option value="fnb_dine_in">Dine-In</option>
                  <option value="fnb_takeaway">Takeaway</option>
                </select>
              </div>
              {orderType === "fnb_dine_in" && (
                <div className="space-y-1.5">
                  <Label>Pilih Meja</Label>
                  <select
                    value={selectedTableId}
                    onChange={(e) => setSelectedTableId(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white"
                  >
                    <option value="">-- Tanpa Meja --</option>
                    {tables.map((t) => (
                      <option key={t.id} value={t.id}>
                        Meja {t.table_number} ({t.area})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Pilih Menu</Label>
              <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                {products.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#A1A1B5]">
                    Belum ada produk aktif. Tambahkan menu di halaman Products terlebih dahulu.
                  </p>
                ) : (
                  products.map((p) => {
                    const qty = cart[p.id] ?? 0;
                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="font-medium text-white">{p.name}</div>
                          <div className="text-[#A1A1B5]">
                            {formatCurrency(p.selling_price, currency)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            disabled={qty === 0}
                            onClick={() => adjustCart(p.id, -1)}
                            className="h-7 w-7 border border-white/10"
                          >
                            -
                          </Button>
                          <span className="w-5 text-center font-semibold text-white">{qty}</span>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => adjustCart(p.id, 1)}
                            className="h-7 w-7 border border-[#1EC1CB]/40 text-[#1EC1CB]"
                          >
                            +
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fnb-notes">Catatan Dapur</Label>
              <Input
                id="fnb-notes"
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="Contoh: Less sugar, pedas sedang"
                className="border-white/15 bg-white/[0.05] text-white"
              />
            </div>

            <DialogFooter className="flex items-center justify-between sm:justify-between">
              <div className="text-sm font-semibold text-[#1EC1CB]">
                Estimasi: {formatCurrency(cartTotal, currency)}
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={() => setOrderModalOpen(false)}>
                  Batal
                </Button>
                <Button
                  type="submit"
                  disabled={isPending || Object.keys(cart).length === 0}
                  className="bg-[#1EC1CB] text-[#1C1C28] hover:bg-[#1EC1CB]/90"
                >
                  {isPending ? "Mengirim..." : "Kirim ke Dapur"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
