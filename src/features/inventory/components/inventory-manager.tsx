"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  CheckCircle2,
  History,
  Loader2,
  Minus,
  PackageX,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";

import { EmptyState } from "@/components/dashboard/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { adjustProductStockAction } from "@/features/inventory/actions";
import { cn } from "@/lib/utils";
import type {
  BranchInventoryItem,
  StockMovementRecord,
  StockStatus,
} from "@/services/inventory.service";
import type { BranchSummary } from "@/types/tenant";

type AdjustMode = "opening" | "purchase" | "adjustment_in" | "adjustment_out" | "return_in" | "set_stock";

type InventoryManagerProps = {
  items: readonly BranchInventoryItem[];
  movements: readonly StockMovementRecord[];
  branches: readonly BranchSummary[];
  selectedBranchId: string;
  canAdjust: boolean;
  canTransfer: boolean;
};

const STATUS_BADGE: Record<StockStatus, { label: string; className: string }> = {
  in_stock: {
    label: "In Stock",
    className: "border-emerald-400/35 bg-emerald-400/10 text-emerald-300",
  },
  low_stock: {
    label: "Low Stock",
    className: "border-amber-400/35 bg-amber-400/10 text-amber-300",
  },
  out_of_stock: {
    label: "Out of Stock",
    className: "border-destructive/40 bg-destructive/15 text-rose-300",
  },
  unconfigured: {
    label: "Belum Diatur",
    className: "border-glass-border bg-white/[0.04] text-muted-foreground",
  },
};

function newIdemKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `adj-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function InventoryManager({
  items,
  movements,
  branches,
  selectedBranchId,
  canAdjust,
  canTransfer,
}: InventoryManagerProps) {
  const router = useRouter();

  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState<StockStatus | "all">("all");

  // Adjustment dialog state
  const [adjustTarget, setAdjustTarget] = React.useState<BranchInventoryItem | null>(null);
  const [mode, setMode] = React.useState<AdjustMode>("adjustment_in");
  const [quantity, setQuantity] = React.useState("1");
  const [minimumStock, setMinimumStock] = React.useState("5");
  const [allowNegative, setAllowNegative] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [idemKey, setIdemKey] = React.useState(() => newIdemKey());
  const [saving, setSaving] = React.useState(false);

  // History dialog state
  const [historyProduct, setHistoryProduct] = React.useState<BranchInventoryItem | null>(null);

  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const categories = React.useMemo(() => {
    const set = new Set(items.map((i) => i.category));
    return ["all", ...Array.from(set).sort()];
  }, [items]);

  const summary = React.useMemo(() => {
    let totalUnits = 0;
    let lowStock = 0;
    let outOfStock = 0;
    let inStock = 0;
    for (const item of items) {
      if (item.stockQuantity !== null) totalUnits += Math.max(0, item.stockQuantity);
      if (item.status === "in_stock") inStock++;
      if (item.status === "low_stock") lowStock++;
      if (item.status === "out_of_stock") outOfStock++;
    }
    return { totalUnits, inStock, lowStock, outOfStock, restockNeeded: lowStock + outOfStock };
  }, [items]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.productName.toLowerCase().includes(q) ||
        (item.sku ?? "").toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [items, search, categoryFilter, statusFilter]);

  const openAdjust = (item: BranchInventoryItem, initialMode: AdjustMode) => {
    setAdjustTarget(item);
    setMode(item.stockQuantity === null && initialMode === "adjustment_in" ? "opening" : initialMode);
    setQuantity(initialMode === "set_stock" ? String(item.stockQuantity ?? 0) : "1");
    setMinimumStock(String(item.minimumStock));
    setAllowNegative(item.allowNegativeStock);
    setNotes("");
    setIdemKey(newIdemKey());
    setError(null);
  };

  const handleAdjustSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!adjustTarget || saving) return;
    setError(null);
    setSuccess(null);

    if (notes.trim().length < 2) {
      setError("Alasan atau catatan penyesuaian stok wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      const res = await adjustProductStockAction({
        branchId: selectedBranchId,
        productId: adjustTarget.productId,
        mode,
        quantity: Number(quantity),
        notes,
        idempotencyKey: idemKey,
        minimumStock: Number(minimumStock),
        allowNegativeStock: allowNegative,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setAdjustTarget(null);
      setSuccess(res.message ?? "Stok berhasil diperbarui.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const productMovements = React.useMemo(() => {
    if (!historyProduct) return [];
    return movements.filter((m) => m.productId === historyProduct.productId);
  }, [historyProduct, movements]);

  return (
    <div className="space-y-5">
      {/* Real Low Stock Visual Alert Banner (only shown when actual low/out-of-stock items exist) */}
      {summary.restockNeeded > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-amber-400/10 p-4 text-xs"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" />
            <div>
              <p className="font-semibold text-amber-200">
                Peringatan Stok: {summary.restockNeeded} produk memerlukan perhatian restock
              </p>
              <p className="mt-0.5 text-muted-foreground">
                {summary.lowStock} produk berstatus Low Stock dan {summary.outOfStock} produk berstatus Out of Stock
                pada cabang ini.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="rounded-lg border-amber-400/40 text-amber-200"
            onClick={() => setStatusFilter(summary.outOfStock > 0 ? "out_of_stock" : "low_stock")}
          >
            Tampilkan Produk Restock
          </Button>
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/15 p-3.5 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div role="status" className="flex items-start gap-2.5 rounded-xl border border-emerald-400/35 bg-emerald-400/12 p-3.5 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" />
          <span>{success}</span>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Total Stock Units</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-foreground">{summary.totalUnits.toLocaleString("id-ID")}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">In Stock</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-emerald-300">{summary.inStock}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Low Stock</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-amber-300">{summary.lowStock}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Out of Stock</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-rose-300">{summary.outOfStock}</p>
        </Card>
      </div>

      {/* Filters & Transfer CTA */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari produk atau SKU..."
              className="h-10 pl-10"
            />
          </div>

          <select
            value={selectedBranchId}
            onChange={(e) => router.push(`/dashboard/inventory?branch=${e.target.value}`)}
            aria-label="Filter cabang inventori"
            className="h-10 rounded-xl border border-glass-border bg-[#1C1C28]/90 px-3 text-xs text-foreground outline-none focus-visible:border-primary/60"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id} className="bg-[#1C1C28]">
                {b.name} {b.is_main ? "(MAIN)" : ""}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter kategori"
            className="h-10 rounded-xl border border-glass-border bg-[#1C1C28]/90 px-3 text-xs text-foreground outline-none focus-visible:border-primary/60"
          >
            {categories.map((c) => (
              <option key={c} value={c} className="bg-[#1C1C28]">
                {c === "all" ? "Semua Kategori" : c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StockStatus | "all")}
            aria-label="Filter status stok"
            className="h-10 rounded-xl border border-glass-border bg-[#1C1C28]/90 px-3 text-xs text-foreground outline-none focus-visible:border-primary/60"
          >
            <option value="all" className="bg-[#1C1C28]">Semua Status</option>
            <option value="in_stock" className="bg-[#1C1C28]">In Stock</option>
            <option value="low_stock" className="bg-[#1C1C28]">Low Stock</option>
            <option value="out_of_stock" className="bg-[#1C1C28]">Out of Stock</option>
            <option value="unconfigured" className="bg-[#1C1C28]">Belum Diatur</option>
          </select>

          {canTransfer && (
            <Button asChild size="sm" className="h-10 rounded-xl">
              <Link href="/dashboard/inventory/transfers">
                <ArrowLeftRight className="size-4" />
                Transfer Cabang
              </Link>
            </Button>
          )}
        </div>
      </Card>

      {/* Inventory Table */}
      {filtered.length === 0 ? (
        <Card className="p-2">
          <EmptyState
            icon={items.length === 0 ? Boxes : PackageX}
            title={items.length === 0 ? "Belum ada produk pada katalog" : "Tidak ada item inventori yang cocok"}
            description={
              items.length === 0
                ? "Tambahkan produk di Product Catalog terlebih dahulu untuk mulai mengelola stok per cabang."
                : "Ubah kata kunci pencarian atau filter status stok."
            }
            action={
              items.length === 0 ? (
                <Button asChild size="sm" className="rounded-xl">
                  <Link href="/dashboard/products">Buka Product Catalog</Link>
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-glass-border bg-white/[0.02] text-[11px] text-muted-foreground uppercase">
                  <th className="px-4 py-3.5 font-medium">Produk</th>
                  <th className="px-4 py-3.5 font-medium">Kategori</th>
                  <th className="px-4 py-3.5 font-medium">Stok Saat Ini</th>
                  <th className="px-4 py-3.5 font-medium">Min. Stok</th>
                  <th className="px-4 py-3.5 font-medium">Status</th>
                  <th className="px-4 py-3.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-glass-border">
                {filtered.map((item) => {
                  const badge = STATUS_BADGE[item.status];
                  return (
                    <tr key={item.productId} className="transition-colors hover:bg-white/[0.03]">
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-foreground">{item.productName}</p>
                        {item.sku && <p className="font-mono text-[10px] text-muted-foreground">SKU: {item.sku}</p>}
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">{item.category}</td>
                      <td className="px-4 py-3.5 font-mono text-sm font-semibold text-foreground">
                        {item.stockQuantity !== null ? item.stockQuantity.toLocaleString("id-ID") : "—"}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-muted-foreground">{item.minimumStock}</td>
                      <td className="px-4 py-3.5">
                        <Badge variant="outline" className={cn("text-[10px]", badge.className)}>
                          {badge.label}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          {canAdjust && (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                className="rounded-lg"
                                onClick={() => openAdjust(item, "adjustment_in")}
                              >
                                <Plus className="size-3 text-emerald-300" />
                                Tambah
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                className="rounded-lg"
                                disabled={item.stockQuantity === null}
                                onClick={() => openAdjust(item, "adjustment_out")}
                              >
                                <Minus className="size-3 text-amber-300" />
                                Kurangi
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={`Penyesuaian ${item.productName}`}
                                onClick={() => openAdjust(item, "set_stock")}
                              >
                                <SlidersHorizontal className="size-3.5" />
                              </Button>
                            </>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={`Riwayat stok ${item.productName}`}
                            onClick={() => setHistoryProduct(item)}
                          >
                            <History className="size-3.5 text-primary" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Stock Adjustment Dialog */}
      <Dialog open={Boolean(adjustTarget)} onOpenChange={(next) => !saving && !next && setAdjustTarget(null)}>
        {adjustTarget && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Penyesuaian Stok · {adjustTarget.productName}</DialogTitle>
              <DialogDescription>
                Stok saat ini:{" "}
                <strong className="font-mono text-foreground">
                  {adjustTarget.stockQuantity !== null ? adjustTarget.stockQuantity : "Belum diatur"}
                </strong>
                . Setiap perubahan tercatat permanen pada ledger mutasi stok.
              </DialogDescription>
            </DialogHeader>

            <form id="stock-adjust-form" onSubmit={handleAdjustSubmit} className="space-y-4 py-1" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="adj-mode">Jenis Mutasi</Label>
                  <select
                    id="adj-mode"
                    value={mode}
                    onChange={(e) => setMode(e.target.value as AdjustMode)}
                    disabled={saving}
                    className="flex h-11 w-full rounded-xl border border-glass-border bg-[#1C1C28]/90 px-3 text-xs text-foreground outline-none"
                  >
                    <option value="opening" className="bg-[#1C1C28]">Stok Awal (Opening)</option>
                    <option value="purchase" className="bg-[#1C1C28]">Pembelian Masuk (Purchase)</option>
                    <option value="adjustment_in" className="bg-[#1C1C28]">Tambah Stok (Adjustment In)</option>
                    <option value="adjustment_out" className="bg-[#1C1C28]">Kurangi Stok (Adjustment Out)</option>
                    <option value="return_in" className="bg-[#1C1C28]">Retur Masuk (Return In)</option>
                    <option value="set_stock" className="bg-[#1C1C28]">Stock Opname (Set Fisik)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="adj-qty">{mode === "set_stock" ? "Jumlah Stok Fisik *" : "Kuantitas *"}</Label>
                  <Input
                    id="adj-qty"
                    type="number"
                    min={mode === "set_stock" ? "0" : "1"}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    disabled={saving}
                    required
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="adj-min">Minimum Stock Alert</Label>
                  <Input
                    id="adj-min"
                    type="number"
                    min="0"
                    value={minimumStock}
                    onChange={(e) => setMinimumStock(e.target.value)}
                    disabled={saving}
                  />
                </div>

                <div className="flex items-end pb-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                    <Checkbox
                      checked={allowNegative}
                      onCheckedChange={(checked) => setAllowNegative(checked === true)}
                      disabled={saving}
                    />
                    <span>Izinkan stok negatif</span>
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="adj-notes">Alasan / Catatan *</Label>
                <Input
                  id="adj-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Restock supplier mingguan / hasil stock opname"
                  disabled={saving}
                  required
                />
              </div>
            </form>

            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setAdjustTarget(null)} disabled={saving}>
                Batal
              </Button>
              <Button type="submit" form="stock-adjust-form" className="rounded-xl" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Memproses...
                  </>
                ) : (
                  "Simpan Mutasi Stok"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Immutable Stock Movement History Dialog */}
      <Dialog open={Boolean(historyProduct)} onOpenChange={(next) => !next && setHistoryProduct(null)}>
        {historyProduct && (
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Riwayat Mutasi · {historyProduct.productName}</DialogTitle>
              <DialogDescription>
                Catatan audit stok yang tidak dapat diubah maupun dihapus.
              </DialogDescription>
            </DialogHeader>

            {productMovements.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                Belum ada riwayat mutasi stok untuk produk ini pada cabang terpilih.
              </p>
            ) : (
              <ul className="max-h-80 space-y-2 overflow-y-auto pr-1 scrollbar-thin">
                {productMovements.map((m) => (
                  <li
                    key={m.id}
                    className="rounded-xl border border-glass-border bg-[#1C1C28]/75 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="border-primary/35 bg-primary/10 font-mono text-[10px] text-primary">
                        {m.movementType}
                      </Badge>
                      <span className="font-mono text-[11px] text-foreground">
                        {m.stockBefore} &rarr; <strong>{m.stockAfter}</strong> ({m.stockAfter >= m.stockBefore ? "+" : "-"}
                        {m.quantity})
                      </span>
                    </div>
                    {m.notes && <p className="mt-1.5 text-foreground/90">{m.notes}</p>}
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      Oleh {m.performedByName} ·{" "}
                      {new Intl.DateTimeFormat("id-ID", { dateStyle: "short", timeStyle: "short" }).format(
                        new Date(m.createdAt),
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
