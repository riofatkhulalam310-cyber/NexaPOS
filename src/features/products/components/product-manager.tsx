"use client";

import {
  AlertCircle,
  Barcode,
  CheckCircle2,
  Edit3,
  Loader2,
  Package,
  Plus,
  Power,
  Search,
  Tag,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import { EmptyState } from "@/components/dashboard/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
  createProductAction,
  deleteProductAction,
  toggleProductStatusAction,
  updateProductAction,
} from "@/features/products/actions";
import { cn } from "@/lib/utils";
import type { ProductRecord } from "@/services/pos.service";
import { formatCurrency } from "@/utils/format";

type ProductManagerProps = {
  products: readonly ProductRecord[];
  currency: string;
  catalogTerm: string;
  canManage: boolean;
};

export function ProductManager({ products, currency, catalogTerm, canManage }: ProductManagerProps) {
  const router = useRouter();

  const [search, setSearch] = React.useState("");
  const [selectedCategory, setSelectedCategory] = React.useState<string>("all");

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ProductRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<ProductRecord | null>(null);

  const [name, setName] = React.useState("");
  const [sku, setSku] = React.useState("");
  const [barcode, setBarcode] = React.useState("");
  const [category, setCategory] = React.useState("General");
  const [sellingPrice, setSellingPrice] = React.useState("");
  const [imageUrl, setImageUrl] = React.useState("");

  const [saving, setSaving] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const categories = React.useMemo(() => {
    const set = new Set(products.map((p) => p.category));
    return ["all", ...Array.from(set).sort()];
  }, [products]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== "all" && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku ?? "").toLowerCase().includes(q) ||
        (p.barcode ?? "").toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search, selectedCategory]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setSku("");
    setBarcode("");
    setCategory("General");
    setSellingPrice("");
    setImageUrl("");
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (p: ProductRecord) => {
    setEditing(p);
    setName(p.name);
    setSku(p.sku ?? "");
    setBarcode(p.barcode ?? "");
    setCategory(p.category);
    setSellingPrice(String(p.selling_price));
    setImageUrl(p.image_url ?? "");
    setError(null);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const numericPrice = Number(sellingPrice);
    if (!name.trim()) {
      setError("Nama produk wajib diisi.");
      return;
    }
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      setError("Harga jual harus berupa angka 0 atau lebih.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name,
        sku,
        barcode,
        category: category.trim() || "General",
        sellingPrice: numericPrice,
        imageUrl,
        isActive: editing ? editing.is_active : true,
      };
      const res = editing ? await updateProductAction(editing.id, payload) : await createProductAction(payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setFormOpen(false);
      setSuccess(res.message ?? "Produk disimpan.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (p: ProductRecord) => {
    setError(null);
    setSuccess(null);
    setBusyId(p.id);
    try {
      const res = await toggleProductStatusAction(p.id, !p.is_active);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSuccess(res.message ?? "Status produk diperbarui.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setError(null);
    setSuccess(null);
    setBusyId(deleteTarget.id);
    try {
      const res = await deleteProductAction(deleteTarget.id);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDeleteTarget(null);
      setSuccess(res.message ?? "Produk dihapus.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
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

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Cari ${catalogTerm.toLowerCase()}, SKU, atau barcode...`}
            className="h-10 pl-10"
          />
        </div>

        {canManage && (
          <Button type="button" size="sm" className="h-10 rounded-xl px-4" onClick={openCreate}>
            <Plus className="size-4" />
            Tambah {catalogTerm}
          </Button>
        )}
      </div>

      {/* Category Filter Pills */}
      {categories.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={cn(
                "rounded-xl border px-3 py-1.5 text-xs font-medium transition-all",
                selectedCategory === cat
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-glass-border bg-white/[0.03] text-muted-foreground hover:text-foreground",
              )}
            >
              {cat === "all" ? `Semua (${products.length})` : cat}
            </button>
          ))}
        </div>
      )}

      {/* Product Grid or Empty State */}
      {filtered.length === 0 ? (
        <Card className="p-2">
          <EmptyState
            icon={Package}
            title={products.length === 0 ? `Belum ada ${catalogTerm.toLowerCase()}` : "Tidak ada hasil yang cocok"}
            description={
              products.length === 0
                ? `Tambahkan ${catalogTerm.toLowerCase()} pertama Anda agar langsung tersedia di layar kasir Point of Sale.`
                : "Coba ubah kata kunci pencarian atau kategori filter."
            }
            action={
              products.length === 0 && canManage ? (
                <Button type="button" size="sm" className="rounded-xl" onClick={openCreate}>
                  <Plus className="size-4" />
                  Tambah {catalogTerm} Pertama
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((product) => {
            const isBusy = busyId === product.id;
            return (
              <Card
                key={product.id}
                className={cn(
                  "flex flex-col justify-between gap-4 overflow-hidden p-4 transition-all",
                  !product.is_active && "opacity-65",
                )}
              >
                <div className="space-y-3">
                  <div className="relative flex h-28 items-center justify-center overflow-hidden rounded-xl border border-glass-border bg-[#1C1C28]/80">
                    {product.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={product.image_url} alt={product.name} className="size-full object-cover" />
                    ) : (
                      <Package className="size-8 text-primary/45" />
                    )}
                    <Badge
                      variant="outline"
                      className={cn(
                        "absolute top-2 right-2 text-[10px]",
                        product.is_active
                          ? "border-emerald-400/40 bg-[#1C1C28]/85 text-emerald-300"
                          : "border-glass-border bg-[#1C1C28]/85 text-muted-foreground",
                      )}
                    >
                      {product.is_active ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </div>

                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] text-primary">
                      <Tag className="size-3" />
                      <span className="truncate">{product.category}</span>
                    </div>
                    <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-foreground">{product.name}</h3>
                    <p className="mt-1.5 font-mono text-base font-semibold text-primary">
                      {formatCurrency(product.selling_price, currency)}
                    </p>
                  </div>

                  {(product.sku || product.barcode) && (
                    <div className="flex flex-wrap gap-2 text-[10px] text-muted-foreground">
                      {product.sku && <span className="rounded-md bg-white/[0.04] px-1.5 py-0.5 font-mono">SKU: {product.sku}</span>}
                      {product.barcode && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.04] px-1.5 py-0.5 font-mono">
                          <Barcode className="size-3" /> {product.barcode}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {canManage && (
                  <div className="flex items-center justify-end gap-1.5 border-t border-glass-border pt-3">
                    <Button type="button" variant="ghost" size="icon-xs" aria-label={`Edit ${product.name}`} onClick={() => openEdit(product)} disabled={isBusy}>
                      <Edit3 className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={product.is_active ? `Nonaktifkan ${product.name}` : `Aktifkan ${product.name}`}
                      onClick={() => handleToggle(product)}
                      disabled={isBusy}
                    >
                      {isBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Power className="size-3.5" />}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      className="text-rose-300 hover:bg-destructive/15 hover:text-rose-200"
                      aria-label={`Hapus ${product.name}`}
                      onClick={() => setDeleteTarget(product)}
                      disabled={isBusy}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={(next) => !saving && setFormOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${catalogTerm}` : `Tambah ${catalogTerm}`}</DialogTitle>
            <DialogDescription>
              Produk yang aktif langsung tersedia di kasir Point of Sale untuk bisnis ini.
            </DialogDescription>
          </DialogHeader>

          <form id="product-form" onSubmit={handleSave} className="space-y-4 py-1" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="prod-name">Nama *</Label>
              <Input id="prod-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Signature Iced Latte" disabled={saving} required />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prod-category">Kategori *</Label>
                <Input id="prod-category" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Beverage, Food, Service..." disabled={saving} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prod-price">Harga Jual ({currency}) *</Label>
                <Input id="prod-price" type="number" min="0" step="100" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} placeholder="25000" disabled={saving} required />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prod-sku">SKU (Opsional)</Label>
                <Input id="prod-sku" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="BEV-001" disabled={saving} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prod-barcode">Barcode (Opsional)</Label>
                <Input id="prod-barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="8991234567890" disabled={saving} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prod-image">URL Gambar Produk (Opsional)</Label>
              <Input id="prod-image" type="url" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://example.com/product.jpg" disabled={saving} />
            </div>
          </form>

          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => setFormOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" form="product-form" className="rounded-xl" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Menyimpan...
                </>
              ) : editing ? (
                "Simpan Perubahan"
              ) : (
                "Tambah Produk"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(next) => !next && setDeleteTarget(null)}>
        {deleteTarget && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Hapus &ldquo;{deleteTarget.name}&rdquo;?</DialogTitle>
              <DialogDescription>
                Riwayat transaksi lama tetap aman karena menyimpan snapshot nama dan harga produk.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setDeleteTarget(null)}>
                Batal
              </Button>
              <Button type="button" variant="destructive" className="rounded-xl" onClick={handleDelete} disabled={busyId === deleteTarget.id}>
                {busyId === deleteTarget.id ? <Loader2 className="size-4 animate-spin" /> : "Ya, Hapus"}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
