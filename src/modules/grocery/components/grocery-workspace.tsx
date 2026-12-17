"use client";

import { useState, useTransition } from "react";
import { Calculator, Plus, Scale, Trash2 } from "lucide-react";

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
  createProductUnitAction,
  deleteProductUnitAction,
  simulateGroceryConversionAction,
} from "@/modules/grocery/actions/grocery.actions";
import type {
  GroceryProductOption,
  GroceryUnitRow,
} from "@/modules/grocery/services/grocery.service";
import { formatCurrency } from "@/utils/format";

const GROCERY_UNITS = ["pcs", "kg", "gram", "liter", "ml", "dus", "pack"] as const;

type GroceryWorkspaceProps = {
  products: GroceryProductOption[];
  units: GroceryUnitRow[];
  currency: string;
};

export function GroceryWorkspace({ products, units, currency }: GroceryWorkspaceProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Add unit form
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [unitName, setUnitName] = useState<(typeof GROCERY_UNITS)[number]>("dus");
  const [conversionFactor, setConversionFactor] = useState("12");
  const [unitPrice, setUnitPrice] = useState("");
  const [wholesalePrice, setWholesalePrice] = useState("");
  const [isWeighable, setIsWeighable] = useState(false);

  // Server-side conversion calculator
  const [simUnitId, setSimUnitId] = useState(units[0]?.id ?? "");
  const [simQty, setSimQty] = useState("1.5");
  const [simResult, setSimResult] = useState<{
    unit_name: string;
    base_quantity: number;
    unit_price: number;
    line_subtotal: number;
  } | null>(null);

  function handleCreateUnit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createProductUnitAction({
        productId,
        unitName,
        conversionFactor: Number(conversionFactor),
        unitPrice: Number(unitPrice),
        wholesalePrice: wholesalePrice === "" ? null : Number(wholesalePrice),
        isWeighable,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setModalOpen(false);
      setUnitPrice("");
      setWholesalePrice("");
      setFeedback({ type: "success", text: "Konfigurasi satuan berhasil disimpan." });
    });
  }

  function handleDelete(u: GroceryUnitRow) {
    if (!window.confirm(`Hapus satuan "${u.unit_name}" untuk ${u.product_name}?`)) return;
    startTransition(async () => {
      const res = await deleteProductUnitAction(u.id);
      if (!res.ok) setFeedback({ type: "error", text: res.error });
      else setFeedback({ type: "success", text: "Satuan dihapus." });
    });
  }

  function handleSimulate(e: React.FormEvent) {
    e.preventDefault();
    const target = units.find((u) => u.id === simUnitId);
    if (!target) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await simulateGroceryConversionAction({
        productId: target.product_id,
        unitName: target.unit_name,
        quantity: Number(simQty),
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setSimResult(res.conversion ?? null);
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Grocery — Multi-Unit &amp; Conversion
          </h1>
          <p className="text-sm text-[#A1A1B5]">
            Kelola satuan produk (pcs, kg, gram, liter, dus, pack), produk timbang desimal, dan validasi konversi di server.
          </p>
        </div>
        <Button
          onClick={() => setModalOpen(true)}
          disabled={products.length === 0}
          className="bg-[#1EC1CB] text-[#1C1C28] hover:bg-[#1EC1CB]/90"
        >
          <Plus className="mr-2 size-4" />
          Tambah Satuan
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

      {/* Server-side Conversion Calculator */}
      {units.length > 0 && (
        <Card className="glass border-[#1EC1CB]/25 bg-white/[0.04]">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-white">
              <Calculator className="size-4 text-[#1EC1CB]" />
              Kalkulator Konversi Satuan (Server RPC)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSimulate} className="grid gap-3 sm:grid-cols-4 sm:items-end">
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs text-[#A1A1B5]">Produk &amp; Satuan</Label>
                <select
                  value={simUnitId}
                  onChange={(e) => setSimUnitId(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white"
                >
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.product_name} ({u.unit_name} · ×{u.conversion_factor})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-[#A1A1B5]">Kuantitas (Desimal OK)</Label>
                <Input
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={simQty}
                  onChange={(e) => setSimQty(e.target.value)}
                  className="border-white/15 bg-white/[0.05] text-white"
                />
              </div>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">
                Hitung di Server
              </Button>
            </form>

            {simResult && (
              <div className="mt-4 grid gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-[#A1A1B5]">Kuantitas Dasar:</span>
                  <div className="text-base font-bold text-white">{simResult.base_quantity}</div>
                </div>
                <div>
                  <span className="text-[#A1A1B5]">Harga / {simResult.unit_name}:</span>
                  <div className="text-base font-bold text-white">
                    {formatCurrency(simResult.unit_price, currency)}
                  </div>
                </div>
                <div>
                  <span className="text-[#A1A1B5]">Subtotal Validasi Server:</span>
                  <div className="text-base font-bold text-[#1EC1CB]">
                    {formatCurrency(simResult.line_subtotal, currency)}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Units List */}
      {units.length === 0 ? (
        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardContent className="flex flex-col items-center py-14 text-center">
            <Scale className="mb-3 size-10 text-[#1EC1CB]/70" />
            <h3 className="text-base font-medium text-white">Belum ada satuan produk</h3>
            <p className="mt-1 text-sm text-[#A1A1B5]">
              Tambahkan konversi satuan seperti dus, pack, atau kg untuk produk sembako/grocery Anda.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {units.map((u) => (
            <Card key={u.id} className="glass border-white/12 bg-white/[0.05]">
              <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                <div>
                  <CardTitle className="text-base font-semibold text-white">{u.product_name}</CardTitle>
                  <div className="mt-1 flex gap-1.5">
                    <Badge variant="outline" className="border-[#1EC1CB]/40 bg-[#1EC1CB]/10 uppercase text-[11px] text-[#1EC1CB]">
                      {u.unit_name}
                    </Badge>
                    {u.is_weighable && (
                      <Badge variant="outline" className="border-amber-500/35 bg-amber-500/10 text-[11px] text-amber-200">
                        Produk Timbang
                      </Badge>
                    )}
                  </div>
                </div>
                <Button size="icon-sm" variant="ghost" disabled={isPending} onClick={() => handleDelete(u)}>
                  <Trash2 className="size-3.5 text-rose-400" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-[#A1A1B5]">
                <div>Faktor Konversi: <strong className="text-white">1 {u.unit_name} = {u.conversion_factor} unit dasar</strong></div>
                <div>Harga Satuan: <strong className="text-[#1EC1CB]">{formatCurrency(u.unit_price, currency)}</strong></div>
                {u.wholesale_price !== null && (
                  <div>Harga Grosir: <strong className="text-white">{formatCurrency(u.wholesale_price, currency)}</strong></div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add Unit Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Konversi Satuan</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Tentukan satuan penjualan dan faktor konversi ke unit stok dasar.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateUnit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Produk *</Label>
              <select
                required
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Satuan *</Label>
                <select
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value as (typeof GROCERY_UNITS)[number])}
                  className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white"
                >
                  {GROCERY_UNITS.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Faktor Konversi *</Label>
                <Input
                  type="number"
                  step="0.0001"
                  min="0.0001"
                  required
                  value={conversionFactor}
                  onChange={(e) => setConversionFactor(e.target.value)}
                  className="border-white/15 bg-white/[0.05]"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Harga per Satuan *</Label>
                <Input
                  type="number"
                  min={0}
                  required
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  placeholder="24000"
                  className="border-white/15 bg-white/[0.05]"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Harga Grosir (opsional)</Label>
                <Input
                  type="number"
                  min={0}
                  value={wholesalePrice}
                  onChange={(e) => setWholesalePrice(e.target.value)}
                  placeholder="22000"
                  className="border-white/15 bg-white/[0.05]"
                />
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-white">
              <input
                type="checkbox"
                checked={isWeighable}
                onChange={(e) => setIsWeighable(e.target.checked)}
                className="size-4 accent-[#1EC1CB]"
              />
              Produk Timbang (dukung kuantitas desimal)
            </label>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">
                {isPending ? "Menyimpan..." : "Simpan Satuan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
