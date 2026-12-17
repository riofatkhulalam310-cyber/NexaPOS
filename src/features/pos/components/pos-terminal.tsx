"use client";

import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Package,
  Plus,
  QrCode,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
  Wallet,
} from "lucide-react";
import Link from "next/link";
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
import { PAYMENT_METHOD_LABELS, PAYMENT_METHOD_OPTIONS } from "@/config/pos";
import { createPosTransactionAction } from "@/features/pos/actions";
import { DigitalReceipt } from "@/features/pos/components/digital-receipt";
import { cn } from "@/lib/utils";
import type { ProductRecord, TransactionDetailRecord } from "@/services/pos.service";
import type { PaymentMethod, PaymentStatus } from "@/types/database";
import { formatCurrency } from "@/utils/format";

type PosTerminalProps = {
  businessName: string;
  businessAddress: string | null;
  branchName: string;
  currency: string;
  catalogTerm: string;
  products: readonly ProductRecord[];
};

type CartEntry = {
  product: ProductRecord;
  quantity: number;
};

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function PosTerminal({
  businessName,
  businessAddress,
  branchName,
  currency,
  catalogTerm,
  products,
}: PosTerminalProps) {
  const router = useRouter();

  const [search, setSearch] = React.useState("");
  const [selectedCategory, setSelectedCategory] = React.useState("all");
  const [cart, setCart] = React.useState<CartEntry[]>([]);
  const [discountInput, setDiscountInput] = React.useState("");
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>("cash");
  const [paymentStatus, setPaymentStatus] = React.useState<Exclude<PaymentStatus, "voided">>("paid");
  const [cashTenderedInput, setCashTenderedInput] = React.useState("");
  const [notes, setNotes] = React.useState("");

  // Unique idempotency key per cart session to prevent duplicate transactions on double-click / retry.
  const [idempotencyKey, setIdempotencyKey] = React.useState<string>(() => generateIdempotencyKey());
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [processing, setProcessing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [receiptTx, setReceiptTx] = React.useState<TransactionDetailRecord | null>(null);

  const categories = React.useMemo(() => {
    const set = new Set(products.map((p) => p.category));
    return ["all", ...Array.from(set).sort()];
  }, [products]);

  const filteredProducts = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== "all" && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku ?? "").toLowerCase().includes(q) ||
        (p.barcode ?? "").toLowerCase().includes(q)
      );
    });
  }, [products, search, selectedCategory]);

  const addToCart = (product: ProductRecord) => {
    setError(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        return prev.map((c) => (c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setError(null);
    setCart((prev) =>
      prev
        .map((c) => (c.product.id === productId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((c) => c.product.id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setDiscountInput("");
    setCashTenderedInput("");
    setNotes("");
    setError(null);
    setIdempotencyKey(generateIdempotencyKey());
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exactMatch = products.find(
      (p) => (p.barcode ?? "").toLowerCase() === q || (p.sku ?? "").toLowerCase() === q,
    );
    if (exactMatch) {
      e.preventDefault();
      addToCart(exactMatch);
      setSearch("");
    }
  };

  const subtotal = cart.reduce((sum, entry) => sum + entry.product.selling_price * entry.quantity, 0);
  const parsedDiscount = Math.max(0, Number(discountInput) || 0);
  const discount = Math.min(parsedDiscount, subtotal);
  const grandTotal = Math.max(0, subtotal - discount);
  const cashTendered = cashTenderedInput.trim() === "" ? grandTotal : Number(cashTenderedInput) || 0;
  const changeAmount = paymentMethod === "cash" && paymentStatus === "paid" ? Math.max(0, cashTendered - grandTotal) : 0;

  const openConfirm = () => {
    setError(null);
    if (cart.length === 0) {
      setError("Tambahkan minimal satu produk ke keranjang terlebih dahulu.");
      return;
    }
    if (parsedDiscount > subtotal) {
      setError("Diskon tidak boleh melebihi subtotal.");
      return;
    }
    if (paymentMethod === "cash" && paymentStatus === "paid" && cashTendered < grandTotal) {
      setError("Uang tunai yang diterima kurang dari total tagihan.");
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmPayment = async () => {
    if (processing) return;
    setProcessing(true);
    setError(null);

    try {
      const res = await createPosTransactionAction({
        items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
        discountAmount: discount,
        paymentMethod,
        paymentStatus,
        amountTendered: paymentMethod === "cash" && paymentStatus === "paid" ? cashTendered : null,
        idempotencyKey,
        notes,
      });

      if (!res.ok || !res.data?.transaction) {
        setError(res.ok ? "Gagal memuat detail transaksi." : res.error);
        setConfirmOpen(false);
        return;
      }

      setConfirmOpen(false);
      setReceiptTx(res.data.transaction);
      clearCart();
      router.refresh();
    } catch {
      setError("Gagal memproses transaksi. Silakan coba kembali.");
      setConfirmOpen(false);
    } finally {
      setProcessing(false);
    }
  };

  const cartQtyMap = React.useMemo(
    () => new Map(cart.map((c) => [c.product.id, c.quantity])),
    [cart],
  );

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* LEFT COLUMN: Product Search, Filter & Grid */}
      <div className="space-y-4 lg:col-span-7 xl:col-span-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={`Cari ${catalogTerm.toLowerCase()}, SKU, atau scan barcode (Enter)...`}
              className="h-11 pl-10"
            />
          </div>
          <Badge variant="outline" className="h-11 shrink-0 rounded-xl border-glass-border bg-white/[0.03] px-3.5 font-mono text-xs text-primary">
            Cabang: {branchName}
          </Badge>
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

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <Card className="p-2">
            <EmptyState
              icon={Package}
              title={products.length === 0 ? `Belum ada ${catalogTerm.toLowerCase()} aktif` : "Produk tidak ditemukan"}
              description={
                products.length === 0
                  ? "Tambahkan produk di halaman Product Catalog terlebih dahulu untuk mulai melayani transaksi."
                  : "Coba ubah kata kunci pencarian atau kategori filter."
              }
              action={
                products.length === 0 ? (
                  <Button asChild size="sm" className="rounded-xl">
                    <Link href="/dashboard/products">Buka Product Catalog</Link>
                  </Button>
                ) : undefined
              }
            />
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {filteredProducts.map((product) => {
              const inCartQty = cartQtyMap.get(product.id) ?? 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => addToCart(product)}
                  className={cn(
                    "glass group relative flex flex-col justify-between rounded-2xl border p-3.5 text-left transition-all outline-none hover:-translate-y-0.5 hover:border-primary/45 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]",
                    inCartQty > 0 ? "border-primary/60 bg-primary/[0.08]" : "border-glass-border bg-[#252535]/60",
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="truncate rounded-lg bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {product.category}
                      </span>
                      {inCartQty > 0 ? (
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary font-mono text-[11px] font-bold text-primary-foreground shadow-glow">
                          {inCartQty}
                        </span>
                      ) : (
                        <span className="grid size-6 shrink-0 place-items-center rounded-full border border-glass-border text-muted-foreground transition-colors group-hover:border-primary group-hover:text-primary">
                          <Plus className="size-3.5" />
                        </span>
                      )}
                    </div>
                    <p className="mt-3 line-clamp-2 text-xs font-semibold text-foreground sm:text-sm">
                      {product.name}
                    </p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-glass-border/60">
                    <p className="font-mono text-sm font-semibold text-primary">
                      {formatCurrency(product.selling_price, currency)}
                    </p>
                    {product.sku && (
                      <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">{product.sku}</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* RIGHT COLUMN: Shopping Cart & Payment */}
      <div className="lg:col-span-5 xl:col-span-4">
        <Card className="sticky top-20 flex flex-col gap-4 p-4 sm:p-5">
          <div className="flex items-center justify-between border-b border-glass-border pb-3">
            <div className="flex items-center gap-2">
              <ShoppingCart className="size-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">
                Keranjang ({cart.reduce((a, b) => a + b.quantity, 0)})
              </h2>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="text-xs text-muted-foreground transition-colors hover:text-rose-300"
              >
                Kosongkan
              </button>
            )}
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/15 p-3 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
              <span>{error}</span>
            </div>
          )}

          {/* Cart Items */}
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-glass-border py-10 text-center">
              <ShoppingCart className="size-6 text-muted-foreground/50" />
              <p className="text-xs text-muted-foreground">Klik produk di sebelah kiri untuk memulai transaksi</p>
            </div>
          ) : (
            <ul className="max-h-60 space-y-2 overflow-y-auto pr-1 scrollbar-thin">
              {cart.map((entry) => (
                <li
                  key={entry.product.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-glass-border bg-[#1C1C28]/70 px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-foreground">{entry.product.name}</p>
                    <p className="font-mono text-[11px] text-primary">
                      {formatCurrency(entry.product.selling_price * entry.quantity, currency)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateQty(entry.product.id, -1)}
                      aria-label={`Kurangi ${entry.product.name}`}
                      className="grid size-7 place-items-center rounded-lg border border-glass-border bg-white/[0.04] hover:border-primary/50"
                    >
                      <Minus className="size-3" />
                    </button>
                    <span className="w-6 text-center font-mono text-xs font-semibold">{entry.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(entry.product.id, 1)}
                      aria-label={`Tambah ${entry.product.name}`}
                      className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground"
                    >
                      <Plus className="size-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromCart(entry.product.id)}
                      aria-label={`Hapus ${entry.product.name}`}
                      className="ml-1 grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/15 hover:text-rose-300"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* Discount & Payment Controls */}
          <div className="space-y-3 border-t border-glass-border pt-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label htmlFor="pos-discount" className="text-[11px] text-muted-foreground">
                  Diskon ({currency})
                </Label>
                <Input
                  id="pos-discount"
                  type="number"
                  min="0"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder="0"
                  className="h-9 font-mono text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="pos-status" className="text-[11px] text-muted-foreground">
                  Status Bayar
                </Label>
                <select
                  id="pos-status"
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as "paid" | "pending")}
                  className="flex h-9 w-full rounded-xl border border-glass-border bg-[#1C1C28]/90 px-2.5 text-xs text-foreground outline-none focus-visible:border-primary/60"
                >
                  <option value="paid" className="bg-[#1C1C28]">Lunas (Paid)</option>
                  <option value="pending" className="bg-[#1C1C28]">Pending</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] text-muted-foreground">Metode Pembayaran (Cash / Manual)</Label>
              <div className="grid grid-cols-2 gap-1.5">
                {PAYMENT_METHOD_OPTIONS.map((opt) => {
                  const active = paymentMethod === opt.value;
                  const Icon = opt.value === "cash" ? Wallet : opt.value === "qris_manual" ? QrCode : CreditCard;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPaymentMethod(opt.value)}
                      className={cn(
                        "flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] font-medium transition-all",
                        active
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-glass-border bg-white/[0.03] text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Icon className="size-3.5 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {paymentMethod === "cash" && paymentStatus === "paid" && (
              <div className="space-y-1.5">
                <Label htmlFor="pos-cash" className="text-[11px] text-muted-foreground">
                  Tunai Diterima (Kosongkan = Uang Pas)
                </Label>
                <Input
                  id="pos-cash"
                  type="number"
                  min="0"
                  value={cashTenderedInput}
                  onChange={(e) => setCashTenderedInput(e.target.value)}
                  placeholder={String(grandTotal)}
                  className="h-9 font-mono text-xs"
                />
              </div>
            )}

            <div className="space-y-1">
              <Label htmlFor="pos-notes" className="text-[11px] text-muted-foreground">
                Catatan (Opsional)
              </Label>
              <Input
                id="pos-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="No. meja, nama pelanggan, plat kendaraan..."
                className="h-9 text-xs"
              />
            </div>
          </div>

          {/* Totals Summary */}
          <div className="space-y-1.5 border-t border-glass-border pt-3 text-xs">
            <div className="flex justify-between text-muted-foreground">
              <span>Subtotal</span>
              <span className="font-mono">{formatCurrency(subtotal, currency)}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Diskon</span>
              <span className="font-mono text-emerald-300">-{formatCurrency(discount, currency)}</span>
            </div>
            <div className="flex justify-between pt-1 text-base font-semibold text-foreground">
              <span>Grand Total</span>
              <span className="font-mono text-primary">{formatCurrency(grandTotal, currency)}</span>
            </div>
            {paymentMethod === "cash" && paymentStatus === "paid" && cashTendered > grandTotal && (
              <div className="flex justify-between text-xs text-emerald-300">
                <span>Kembalian</span>
                <span className="font-mono font-semibold">{formatCurrency(changeAmount, currency)}</span>
              </div>
            )}
          </div>

          <Button
            type="button"
            size="lg"
            className="w-full rounded-xl font-semibold"
            disabled={cart.length === 0 || processing}
            onClick={openConfirm}
          >
            <Receipt className="size-4" />
            Proses Pembayaran
          </Button>
        </Card>
      </div>

      {/* Payment Confirmation Dialog (explicit confirmation before charging) */}
      <Dialog open={confirmOpen} onOpenChange={(next) => !processing && setConfirmOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Konfirmasi Transaksi Penjualan</DialogTitle>
            <DialogDescription>
              Pastikan metode pembayaran dan nominal sudah diterima sebelum menyimpan transaksi. Harga akhir dihitung
              ulang di server.
            </DialogDescription>
          </DialogHeader>

          <dl className="space-y-2 rounded-xl border border-glass-border bg-[#1C1C28]/80 p-4 text-xs">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Jumlah Item</dt>
              <dd className="font-mono font-semibold">{cart.reduce((a, b) => a + b.quantity, 0)} item</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Metode Pembayaran</dt>
              <dd className="font-medium">{PAYMENT_METHOD_LABELS[paymentMethod]}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Grand Total</dt>
              <dd className="font-mono text-sm font-bold text-primary">{formatCurrency(grandTotal, currency)}</dd>
            </div>
            {paymentMethod === "cash" && paymentStatus === "paid" && (
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Kembalian</dt>
                <dd className="font-mono text-emerald-300">{formatCurrency(changeAmount, currency)}</dd>
              </div>
            )}
          </dl>

          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => setConfirmOpen(false)} disabled={processing}>
              Batal
            </Button>
            <Button type="button" className="rounded-xl" onClick={handleConfirmPayment} disabled={processing}>
              {processing ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-4" />
                  Konfirmasi &amp; Simpan
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Printable Digital Receipt Dialog */}
      <Dialog open={Boolean(receiptTx)} onOpenChange={(next) => !next && setReceiptTx(null)}>
        {receiptTx && (
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CheckCircle2 className="size-5 text-emerald-300" />
                Transaksi Berhasil
              </DialogTitle>
              <DialogDescription>Struk digital resmi untuk transaksi {receiptTx.transactionNumber}.</DialogDescription>
            </DialogHeader>

            <DigitalReceipt
              businessName={businessName}
              businessAddress={businessAddress}
              currency={currency}
              transaction={receiptTx}
            />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
