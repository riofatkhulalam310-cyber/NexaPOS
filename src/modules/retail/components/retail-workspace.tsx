"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { Barcode, ExternalLink, Package, Pencil, Plus, Search, Trash2 } from "lucide-react";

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
  createProductVariantAction,
  deleteProductVariantAction,
  updateProductVariantAction,
} from "@/modules/retail/actions/retail.actions";
import type {
  RetailProductOption,
  RetailVariantWithProduct,
} from "@/modules/retail/services/retail.service";
import { formatCurrency } from "@/utils/format";

type RetailWorkspaceProps = {
  products: RetailProductOption[];
  variants: RetailVariantWithProduct[];
  currency: string;
};

export function RetailWorkspace({ products, variants, currency }: RetailWorkspaceProps) {
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RetailVariantWithProduct | null>(null);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");
  const [model, setModel] = useState("");
  const [priceOverride, setPriceOverride] = useState("");
  const [isActive, setIsActive] = useState(true);

  const q = search.trim().toLowerCase();

  const exactBarcodeMatch = useMemo(() => {
    if (!q) return null;
    return variants.find((v) => (v.barcode ?? "").toLowerCase() === q) ?? null;
  }, [variants, q]);

  const filteredVariants = useMemo(() => {
    if (!q) return variants;
    return variants.filter(
      (v) =>
        v.product_name.toLowerCase().includes(q) ||
        (v.sku ?? "").toLowerCase().includes(q) ||
        (v.barcode ?? "").toLowerCase().includes(q) ||
        (v.size ?? "").toLowerCase().includes(q) ||
        (v.color ?? "").toLowerCase().includes(q) ||
        (v.model ?? "").toLowerCase().includes(q),
    );
  }, [variants, q]);

  function openCreate() {
    setEditing(null);
    setProductId(products[0]?.id ?? "");
    setSku("");
    setBarcode("");
    setSize("");
    setColor("");
    setModel("");
    setPriceOverride("");
    setIsActive(true);
    setFeedback(null);
    setModalOpen(true);
  }

  function openEdit(v: RetailVariantWithProduct) {
    setEditing(v);
    setProductId(v.product_id);
    setSku(v.sku ?? "");
    setBarcode(v.barcode ?? "");
    setSize(v.size ?? "");
    setColor(v.color ?? "");
    setModel(v.model ?? "");
    setPriceOverride(v.selling_price_override !== null ? String(v.selling_price_override) : "");
    setIsActive(v.is_active);
    setFeedback(null);
    setModalOpen(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const payload = {
        productId,
        sku,
        barcode,
        size,
        color,
        model,
        sellingPriceOverride: priceOverride === "" ? null : Number(priceOverride),
        isActive,
      };
      const res = editing
        ? await updateProductVariantAction(editing.id, payload)
        : await createProductVariantAction(payload);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setModalOpen(false);
      setFeedback({
        type: "success",
        text: editing ? "Varian produk diperbarui." : "Varian produk baru ditambahkan.",
      });
    });
  }

  function handleDelete(v: RetailVariantWithProduct) {
    if (!window.confirm(`Hapus varian "${v.product_name}" (${v.sku ?? v.barcode ?? "Tanpa SKU"})?`)) return;
    startTransition(async () => {
      const res = await deleteProductVariantAction(v.id);
      if (!res.ok) setFeedback({ type: "error", text: res.error });
      else setFeedback({ type: "success", text: "Varian dihapus." });
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Retail — Variants &amp; Barcode
          </h1>
          <p className="text-sm text-[#A1A1B5]">
            Kelola varian ukuran, warna, model, SKU, dan deteksi barcode unik terintegrasi dengan katalog produk.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="border-white/15 bg-white/[0.04] text-white">
            <Link href="/dashboard/pos">
              <ExternalLink className="mr-2 size-4 text-[#1EC1CB]" />
              Buka POS
            </Link>
          </Button>
          <Button
            onClick={openCreate}
            disabled={products.length === 0}
            className="bg-[#1EC1CB] text-[#1C1C28] hover:bg-[#1EC1CB]/90"
          >
            <Plus className="mr-2 size-4" />
            Tambah Varian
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

      {/* Barcode & SKU Scanner Search */}
      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardContent className="p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#1EC1CB]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Scan / ketik barcode, SKU, ukuran, warna, atau nama produk..."
              className="border-white/12 bg-white/[0.05] pl-9 text-white placeholder:text-[#A1A1B5]"
            />
          </div>

          {exactBarcodeMatch && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1EC1CB]/40 bg-[#1EC1CB]/10 px-4 py-3">
              <div>
                <div className="text-xs font-medium text-[#1EC1CB]">Barcode Ditemukan</div>
                <div className="text-sm font-semibold text-white">
                  {exactBarcodeMatch.product_name} —{" "}
                  {[exactBarcodeMatch.size, exactBarcodeMatch.color, exactBarcodeMatch.model]
                    .filter(Boolean)
                    .join(" / ") || "Standard"}
                </div>
                <div className="text-xs text-[#A1A1B5]">
                  SKU: {exactBarcodeMatch.sku ?? "-"} · Barcode: {exactBarcodeMatch.barcode} · Harga:{" "}
                  {formatCurrency(
                    exactBarcodeMatch.selling_price_override ?? exactBarcodeMatch.product_base_price,
                    currency,
                  )}
                </div>
              </div>
              <Button asChild size="sm" className="bg-[#1EC1CB] text-[#1C1C28]">
                <Link href="/dashboard/pos">Proses di POS</Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Variants Grid */}
      {products.length === 0 ? (
        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardContent className="flex flex-col items-center py-14 text-center">
            <Package className="mb-3 size-10 text-[#1EC1CB]/70" />
            <h3 className="text-base font-medium text-white">Belum ada produk induk</h3>
            <p className="mt-1 text-sm text-[#A1A1B5]">
              Tambahkan produk di halaman Products terlebih dahulu untuk membuat varian Retail.
            </p>
          </CardContent>
        </Card>
      ) : filteredVariants.length === 0 ? (
        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardContent className="flex flex-col items-center py-14 text-center">
            <Barcode className="mb-3 size-10 text-[#1EC1CB]/70" />
            <h3 className="text-base font-medium text-white">Belum ada varian produk</h3>
            <p className="mt-1 text-sm text-[#A1A1B5]">
              Klik &ldquo;Tambah Varian&rdquo; untuk mendaftarkan ukuran, warna, model, dan barcode unik.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredVariants.map((v) => {
            const effectivePrice = v.selling_price_override ?? v.product_base_price;
            return (
              <Card key={v.id} className="glass border-white/12 bg-white/[0.05]">
                <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                  <div className="min-w-0">
                    <CardTitle className="truncate text-base font-semibold text-white">
                      {v.product_name}
                    </CardTitle>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {v.size && <Badge variant="outline" className="border-white/15 text-[11px]">{v.size}</Badge>}
                      {v.color && <Badge variant="outline" className="border-white/15 text-[11px]">{v.color}</Badge>}
                      {v.model && <Badge variant="outline" className="border-white/15 text-[11px]">{v.model}</Badge>}
                      <Badge
                        variant="outline"
                        className={
                          v.is_active
                            ? "border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-300"
                            : "border-rose-500/30 bg-rose-500/10 text-[11px] text-rose-300"
                        }
                      >
                        {v.is_active ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button size="icon-sm" variant="ghost" onClick={() => openEdit(v)}>
                      <Pencil className="size-3.5 text-[#A1A1B5]" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      disabled={isPending}
                      onClick={() => handleDelete(v)}
                    >
                      <Trash2 className="size-3.5 text-rose-400" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-1.5 text-xs text-[#A1A1B5]">
                  <div>SKU: <span className="font-mono text-white/90">{v.sku ?? "-"}</span></div>
                  <div>Barcode: <span className="font-mono text-white/90">{v.barcode ?? "-"}</span></div>
                  <div className="pt-1 text-sm font-semibold text-[#1EC1CB]">
                    {formatCurrency(effectivePrice, currency)}
                    {v.selling_price_override !== null && (
                      <span className="ml-1.5 text-[11px] font-normal text-[#A1A1B5]">(harga khusus)</span>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Variant Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Varian Produk" : "Tambah Varian Produk"}</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Barcode varian diverifikasi unik terhadap seluruh varian dan produk utama bisnis ini.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Produk Induk *</Label>
              <select
                required
                disabled={!!editing}
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatCurrency(p.selling_price, currency)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Ukuran</Label>
                <Input value={size} onChange={(e) => setSize(e.target.value)} placeholder="M / L / 42" className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Warna</Label>
                <Input value={color} onChange={(e) => setColor(e.target.value)} placeholder="Hitam / Navy" className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Model</Label>
                <Input value={model} onChange={(e) => setModel(e.target.value)} placeholder="Slim Fit" className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>SKU Varian</Label>
                <Input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SKU-M-BLK" className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Barcode Varian</Label>
                <Input value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="899123456789" className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Harga Khusus (kosongkan = ikut induk)</Label>
                <Input
                  type="number"
                  min={0}
                  value={priceOverride}
                  onChange={(e) => setPriceOverride(e.target.value)}
                  placeholder="Contoh: 125000"
                  className="border-white/15 bg-white/[0.05]"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-white">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="size-4 accent-[#1EC1CB]"
                  />
                  Varian Aktif
                </label>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">
                {isPending ? "Menyimpan..." : "Simpan Varian"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
