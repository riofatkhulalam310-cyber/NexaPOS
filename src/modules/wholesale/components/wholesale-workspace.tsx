"use client";

import { useState, useTransition } from "react";
import { Calculator, Layers, Plus, Trash2 } from "lucide-react";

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
import {
  createWholesaleTierAction,
  deleteWholesaleTierAction,
  simulateWholesalePriceAction,
} from "@/modules/wholesale/actions/wholesale.actions";
import type {
  WholesaleProductOption,
  WholesaleTierRow,
} from "@/modules/wholesale/services/wholesale.service";
import type { CustomerType } from "@/types/database";
import { formatCurrency } from "@/utils/format";

type WholesaleWorkspaceProps = {
  products: WholesaleProductOption[];
  tiers: WholesaleTierRow[];
  currency: string;
};

export function WholesaleWorkspace({ products, tiers, currency }: WholesaleWorkspaceProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Add Tier form
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [minQuantity, setMinQuantity] = useState("10");
  const [unitPrice, setUnitPrice] = useState("");
  const [customerType, setCustomerType] = useState<CustomerType>("wholesale");
  const [packageName, setPackageName] = useState("");

  // Server Price Simulator
  const [simProdId, setSimProdId] = useState(products[0]?.id ?? "");
  const [simQty, setSimQty] = useState("25");
  const [simType, setSimType] = useState<CustomerType>("wholesale");
  const [simUnitPrice, setSimUnitPrice] = useState<number | null>(null);

  function handleCreateTier(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createWholesaleTierAction({
        productId,
        minQuantity: Number(minQuantity),
        unitPrice: Number(unitPrice),
        customerType,
        packageName,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setModalOpen(false);
      setUnitPrice("");
      setPackageName("");
      setFeedback({ type: "success", text: "Tingkatan harga grosir disimpan." });
    });
  }

  function handleDelete(t: WholesaleTierRow) {
    if (!window.confirm(`Hapus tier min ${t.min_quantity} untuk ${t.product_name}?`)) return;
    startTransition(async () => {
      const res = await deleteWholesaleTierAction(t.id);
      if (!res.ok) setFeedback({ type: "error", text: res.error });
      else setFeedback({ type: "success", text: "Tingkatan harga dihapus." });
    });
  }

  function handleSimulate(e: React.FormEvent) {
    e.preventDefault();
    if (!simProdId) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await simulateWholesalePriceAction({
        productId: simProdId,
        quantity: Number(simQty),
        customerType: simType,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setSimUnitPrice(res.resolvedPrice ?? null);
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-white">
            <Layers className="size-6 text-[#1EC1CB]" />
            Wholesale — Tiered Pricing
          </h1>
          <p className="text-sm text-[#A1A1B5]">
            Atur harga grosir berdasarkan minimum quantity &amp; tipe pelanggan dengan resolusi harga otomatis di server.
          </p>
        </div>
        <Button
          onClick={() => setModalOpen(true)}
          disabled={products.length === 0}
          className="bg-[#1EC1CB] text-[#1C1C28]"
        >
          <Plus className="mr-2 size-4" />
          Tambah Tier Harga
        </Button>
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

      {/* Server-side Tier Price Simulator */}
      {products.length > 0 && (
        <Card className="glass border-[#1EC1CB]/25 bg-white/[0.04]">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-white">
              <Calculator className="size-4 text-[#1EC1CB]" />
              Simulasi Harga Grosir (Server RPC)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSimulate} className="grid gap-3 sm:grid-cols-4 sm:items-end">
              <div className="space-y-1">
                <Label className="text-xs text-[#A1A1B5]">Produk</Label>
                <select value={simProdId} onChange={(e) => setSimProdId(e.target.value)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-[#A1A1B5]">Tipe Pelanggan</Label>
                <select value={simType} onChange={(e) => setSimType(e.target.value as CustomerType)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                  <option value="wholesale">Wholesale</option>
                  <option value="vip">VIP</option>
                  <option value="regular">Regular</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-[#A1A1B5]">Qty Pembelian</Label>
                <Input type="number" min={1} value={simQty} onChange={(e) => setSimQty(e.target.value)} className="border-white/15 bg-white/[0.05] text-white" />
              </div>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">
                Cek Harga Server
              </Button>
            </form>
            {simUnitPrice !== null && (
              <div className="mt-4 flex flex-wrap gap-6 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs">
                <div>
                  <span className="text-[#A1A1B5]">Harga Sah / Unit (Server):</span>
                  <div className="text-base font-bold text-[#1EC1CB]">
                    {formatCurrency(simUnitPrice, currency)}
                  </div>
                </div>
                <div>
                  <span className="text-[#A1A1B5]">Estimasi Total ({simQty} unit):</span>
                  <div className="text-base font-bold text-white">
                    {formatCurrency(simUnitPrice * Number(simQty || 0), currency)}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tiers Grid */}
      {tiers.length === 0 ? (
        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardContent className="flex flex-col items-center py-14 text-center">
            <Layers className="mb-3 size-10 text-[#1EC1CB]/70" />
            <h3 className="text-base font-medium text-white">Belum ada tingkatan harga grosir</h3>
            <p className="mt-1 text-sm text-[#A1A1B5]">
              Tambahkan aturan minimum pembelian agar server otomatis menerapkan harga grosir yang sah.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {tiers.map((t) => (
            <Card key={t.id} className="glass border-white/12 bg-white/[0.05]">
              <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                <div>
                  <CardTitle className="text-base font-semibold text-white">{t.product_name}</CardTitle>
                  <div className="mt-1 flex gap-1.5">
                    <Badge variant="outline" className="border-[#1EC1CB]/40 bg-[#1EC1CB]/10 uppercase text-[10px] text-[#1EC1CB]">
                      {t.customer_type}
                    </Badge>
                    {t.package_name && (
                      <Badge variant="outline" className="border-white/15 text-[10px]">
                        {t.package_name}
                      </Badge>
                    )}
                  </div>
                </div>
                <Button size="icon-sm" variant="ghost" disabled={isPending} onClick={() => handleDelete(t)}>
                  <Trash2 className="size-3.5 text-rose-400" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-[#A1A1B5]">
                <div>Minimal Beli: <strong className="text-white">≥ {t.min_quantity} unit</strong></div>
                <div>Harga Dasar: {formatCurrency(t.product_base_price, currency)}</div>
                <div className="pt-1 text-sm font-bold text-[#1EC1CB]">
                  Harga Grosir: {formatCurrency(t.unit_price, currency)} / unit
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add Tier Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Tier Harga Grosir</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Harga tier otomatis dipilih server saat jumlah pembelian memenuhi syarat.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTier} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Produk *</Label>
              <select required value={productId} onChange={(e) => setProductId(e.target.value)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({formatCurrency(p.selling_price, currency)})</option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Min. Quantity *</Label>
                <Input type="number" min={1} required value={minQuantity} onChange={(e) => setMinQuantity(e.target.value)} className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Harga per Unit *</Label>
                <Input type="number" min={0} required value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} placeholder="18000" className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Tipe Pelanggan</Label>
                <select value={customerType} onChange={(e) => setCustomerType(e.target.value as CustomerType)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                  <option value="wholesale">Wholesale</option>
                  <option value="vip">VIP</option>
                  <option value="regular">Regular</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Nama Paket (opsional)</Label>
                <Input value={packageName} onChange={(e) => setPackageName(e.target.value)} placeholder="Paket Karton" className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">Simpan Tier</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
