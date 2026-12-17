"use client";

import { useMemo, useState, useTransition } from "react";
import { CheckCircle2, ShoppingBag, UtensilsCrossed } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { submitQrOrderAction } from "@/modules/food-beverage/actions/fnb.actions";
import type { PublicQrMenuPayload } from "@/modules/food-beverage/services/fnb.service";
import { formatCurrency } from "@/utils/format";

type QrOrderClientProps = {
  qrToken: string;
  menu: PublicQrMenuPayload;
};

export function QrOrderClient({ qrToken, menu }: QrOrderClientProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState("");
  const [notes, setNotes] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<{
    orderNumber: string;
    grandTotal: number;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const categories = useMemo(() => {
    return Array.from(new Set(menu.products.map((p) => p.category)));
  }, [menu.products]);

  const visibleProducts = useMemo(() => {
    if (selectedCategory === "all") return menu.products;
    return menu.products.filter((p) => p.category === selectedCategory);
  }, [menu.products, selectedCategory]);

  const totalItems = Object.values(cart).reduce((a, b) => a + b, 0);
  const estimatedTotal = Object.entries(cart).reduce((sum, [pid, qty]) => {
    const prod = menu.products.find((p) => p.id === pid);
    return sum + (prod ? prod.selling_price * qty : 0);
  }, 0);

  function updateQty(productId: string, delta: number) {
    setCart((prev) => {
      const next = (prev[productId] ?? 0) + delta;
      if (next <= 0) {
        const clone = { ...prev };
        delete clone[productId];
        return clone;
      }
      return { ...prev, [productId]: next };
    });
  }

  function handleSubmitOrder(e: React.FormEvent) {
    e.preventDefault();
    const items = Object.entries(cart).map(([product_id, quantity]) => ({ product_id, quantity }));
    if (items.length === 0) return;

    setErrorMsg(null);
    const idempotencyKey = `qr-${qrToken.slice(0, 8)}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    startTransition(async () => {
      const res = await submitQrOrderAction({
        qrToken,
        customerName: customerName || undefined,
        notes: notes || undefined,
        idempotencyKey,
        items,
      });

      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }

      setSubmittedOrder({
        orderNumber: String(res.data?.order_number ?? ""),
        grandTotal: Number(res.data?.grand_total ?? estimatedTotal),
      });
      setCart({});
    });
  }

  if (submittedOrder) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center p-6 text-center">
        <div className="glass w-full rounded-3xl border border-white/15 bg-white/[0.06] p-8">
          <CheckCircle2 className="mx-auto mb-4 size-14 text-emerald-400" />
          <h1 className="text-xl font-bold text-white">Pesanan Diterima!</h1>
          <p className="mt-2 text-sm text-[#A1A1B5]">
            Pesanan Anda untuk <strong className="text-white">Meja {menu.table_number}</strong> sudah diteruskan ke dapur{" "}
            {menu.business_name}.
          </p>
          <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.04] p-4 text-sm">
            <div className="text-xs text-[#A1A1B5]">Nomor Pesanan</div>
            <div className="mt-1 font-mono text-lg font-bold text-[#1EC1CB]">
              {submittedOrder.orderNumber}
            </div>
            <div className="mt-2 text-xs text-[#A1A1B5]">
              Total (divalidasi server):{" "}
              <span className="font-semibold text-white">
                {formatCurrency(submittedOrder.grandTotal, menu.currency)}
              </span>
            </div>
          </div>
          <Button
            onClick={() => setSubmittedOrder(null)}
            className="mt-6 w-full bg-[#1EC1CB] text-[#1C1C28] hover:bg-[#1EC1CB]/90"
          >
            Pesan Menu Lagi
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-4 py-6 pb-28">
      {/* Header */}
      <div className="glass mb-6 rounded-2xl border border-white/12 bg-white/[0.06] p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#1EC1CB]">
              NexaPOS Digital Menu
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">{menu.business_name}</h1>
            <p className="text-xs text-[#A1A1B5]">
              {menu.branch_name} • {menu.area}
            </p>
          </div>
          <Badge className="bg-[#1EC1CB] text-[#1C1C28] hover:bg-[#1EC1CB]">
            Meja {menu.table_number}
          </Badge>
        </div>
      </div>

      {/* Category Filter */}
      <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
        <Button
          size="sm"
          variant={selectedCategory === "all" ? "default" : "ghost"}
          onClick={() => setSelectedCategory("all")}
          className={
            selectedCategory === "all"
              ? "bg-[#1EC1CB] text-[#1C1C28]"
              : "border border-white/10 text-[#A1A1B5]"
          }
        >
          Semua Menu
        </Button>
        {categories.map((cat) => (
          <Button
            key={cat}
            size="sm"
            variant={selectedCategory === cat ? "default" : "ghost"}
            onClick={() => setSelectedCategory(cat)}
            className={
              selectedCategory === cat
                ? "bg-[#1EC1CB] text-[#1C1C28]"
                : "border border-white/10 text-[#A1A1B5]"
            }
          >
            {cat}
          </Button>
        ))}
      </div>

      {errorMsg && (
        <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Menu List */}
      {visibleProducts.length === 0 ? (
        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardContent className="flex flex-col items-center py-12 text-center">
            <UtensilsCrossed className="mb-3 size-9 text-[#1EC1CB]/70" />
            <p className="text-sm text-[#A1A1B5]">Menu belum tersedia saat ini.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {visibleProducts.map((p) => {
            const qty = cart[p.id] ?? 0;
            return (
              <Card key={p.id} className="glass border-white/12 bg-white/[0.05]">
                <CardContent className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <div className="text-xs text-[#1EC1CB]">{p.category}</div>
                    <div className="truncate font-semibold text-white">{p.name}</div>
                    <div className="mt-0.5 text-sm font-medium text-[#A1A1B5]">
                      {formatCurrency(p.selling_price, menu.currency)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {qty > 0 && (
                      <>
                        <Button
                          size="icon-sm"
                          variant="outline"
                          onClick={() => updateQty(p.id, -1)}
                          className="h-8 w-8 border-white/15 bg-white/[0.05] text-white"
                        >
                          -
                        </Button>
                        <span className="w-6 text-center text-sm font-bold text-white">{qty}</span>
                      </>
                    )}
                    <Button
                      size="icon-sm"
                      onClick={() => updateQty(p.id, 1)}
                      className="h-8 w-8 bg-[#1EC1CB] text-[#1C1C28] hover:bg-[#1EC1CB]/90"
                    >
                      +
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Checkout Bar */}
      {totalItems > 0 && (
        <form
          onSubmit={handleSubmitOrder}
          className="glass-strong mt-6 space-y-3 rounded-2xl border border-[#1EC1CB]/30 bg-[#252535]/95 p-5"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="qr-name" className="text-xs text-[#A1A1B5]">
                Nama Anda (opsional)
              </Label>
              <Input
                id="qr-name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Contoh: Andi"
                className="border-white/15 bg-white/[0.06] text-white"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="qr-notes" className="text-xs text-[#A1A1B5]">
                Catatan Pesanan
              </Label>
              <Input
                id="qr-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Tanpa es, tidak pedas"
                className="border-white/15 bg-white/[0.06] text-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <div>
              <div className="text-xs text-[#A1A1B5]">{totalItems} item dipilih</div>
              <div className="text-lg font-bold text-[#1EC1CB]">
                {formatCurrency(estimatedTotal, menu.currency)}
              </div>
            </div>
            <Button
              type="submit"
              disabled={isPending}
              className="bg-[#1EC1CB] px-6 text-[#1C1C28] hover:bg-[#1EC1CB]/90"
            >
              <ShoppingBag className="mr-2 size-4" />
              {isPending ? "Mengirim..." : "Kirim Pesanan"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
