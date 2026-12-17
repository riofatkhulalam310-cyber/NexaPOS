"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, ClipboardList, Download, PackageCheck, Plus, XCircle } from "lucide-react";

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
  approvePurchaseOrderAction,
  cancelPurchaseOrderAction,
  createPurchaseOrderAction,
  receivePurchaseOrderAction,
} from "@/features/procurement/actions/procurement.actions";
import type { PurchaseOrderView } from "@/features/procurement/services/procurement.service";
import { formatCurrency } from "@/utils/format";

type PurchaseOrderWorkspaceProps = {
  suppliers: { id: string; company_name: string }[];
  products: { id: string; name: string; sku: string | null }[];
  purchaseOrders: PurchaseOrderView[];
  currency: string;
  branchName: string;
  canManage: boolean;
  canApprove: boolean;
  canReceive: boolean;
};

type DraftLine = { product_id: string; quantity: number; unit_cost: number };

export function PurchaseOrderWorkspace({
  suppliers,
  products,
  purchaseOrders,
  currency,
  branchName,
  canManage,
  canApprove,
  canReceive,
}: PurchaseOrderWorkspaceProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [receivePo, setReceivePo] = useState<PurchaseOrderView | null>(null);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Create PO form
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? "");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [additionalCost, setAdditionalCost] = useState("0");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>(() =>
    products[0] ? [{ product_id: products[0].id, quantity: 10, unit_cost: 0 }] : [],
  );

  // Receive PO form state: item_id -> { received, damaged }
  const [recvMap, setRecvMap] = useState<Record<string, { received: number; damaged: number }>>({});
  const [recvNotes, setRecvNotes] = useState("");

  function openReceiveModal(po: PurchaseOrderView) {
    const initial: Record<string, { received: number; damaged: number }> = {};
    for (const it of po.items) {
      const remaining = Math.max(0, it.quantity_ordered - it.quantity_received);
      initial[it.id] = { received: remaining, damaged: 0 };
    }
    setRecvMap(initial);
    setRecvNotes("");
    setReceivePo(po);
  }

  function addLine() {
    if (!products[0]) return;
    setLines((prev) => [...prev, { product_id: products[0]!.id, quantity: 1, unit_cost: 0 }]);
  }

  function updateLine(idx: number, patch: Partial<DraftLine>) {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  function removeLine(idx: number) {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleCreatePo(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const idempotencyKey = `po-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    startTransition(async () => {
      const res = await createPurchaseOrderAction({
        supplierId,
        discountAmount: Number(discountAmount || 0),
        additionalCost: Number(additionalCost || 0),
        status: "pending",
        notes,
        idempotencyKey,
        items: lines,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setCreateOpen(false);
      setNotes("");
      setFeedback({ type: "success", text: "Purchase Order berhasil dibuat." });
    });
  }

  function handleApprove(poId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await approvePurchaseOrderAction(poId);
      if (!res.ok) setFeedback({ type: "error", text: res.error });
      else setFeedback({ type: "success", text: "Purchase Order disetujui (Approved). Siap untuk Goods Receiving." });
    });
  }

  function handleCancel(poId: string) {
    if (!window.confirm("Batalkan Purchase Order ini?")) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await cancelPurchaseOrderAction(poId);
      if (!res.ok) setFeedback({ type: "error", text: res.error });
      else setFeedback({ type: "success", text: "Purchase Order dibatalkan." });
    });
  }

  function handleReceiveSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!receivePo) return;
    const items = Object.entries(recvMap)
      .filter(([, v]) => v.received > 0 || v.damaged > 0)
      .map(([purchase_order_item_id, v]) => ({
        purchase_order_item_id,
        quantity_received: v.received,
        quantity_damaged: v.damaged,
      }));
    if (items.length === 0) {
      setFeedback({ type: "error", text: "Masukkan kuantitas diterima minimal 1 item." });
      return;
    }

    const idempotencyKey = `rcv-${receivePo.id.slice(0, 8)}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setFeedback(null);
    startTransition(async () => {
      const res = await receivePurchaseOrderAction({
        purchaseOrderId: receivePo.id,
        idempotencyKey,
        notes: recvNotes,
        items,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setReceivePo(null);
      setFeedback({
        type: "success",
        text: "Goods Receiving berhasil! Stok cabang, stock movement, dan riwayat biaya perolehan diperbarui atomik.",
      });
    });
  }

  const draftSubtotal = lines.reduce((sum, l) => sum + l.quantity * l.unit_cost, 0);
  const draftGrandTotal = Math.max(
    0,
    draftSubtotal - Number(discountAmount || 0) + Number(additionalCost || 0),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-white">
            <ClipboardList className="size-6 text-[#1EC1CB]" />
            Purchase Orders &amp; Goods Receiving
          </h1>
          <p className="text-sm text-[#A1A1B5]">
            Cabang {branchName} • Pengadaan barang dari supplier, approval, dan penerimaan stok atomik ke Inventory.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="border-white/15 bg-white/[0.04] text-white">
            <a href="/api/finance/export?type=purchases">
              <Download className="mr-2 size-4 text-[#1EC1CB]" />
              Export CSV
            </a>
          </Button>
          {canManage && (
            <Button
              onClick={() => setCreateOpen(true)}
              disabled={suppliers.length === 0 || products.length === 0}
              className="bg-[#1EC1CB] text-[#1C1C28]"
            >
              <Plus className="mr-2 size-4" />
              Buat Purchase Order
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

      {purchaseOrders.length === 0 ? (
        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardContent className="flex flex-col items-center py-14 text-center">
            <ClipboardList className="mb-3 size-10 text-[#1EC1CB]/70" />
            <h3 className="text-base font-medium text-white">Belum ada Purchase Order</h3>
            <p className="mt-1 text-sm text-[#A1A1B5]">
              Pastikan sudah ada Supplier dan Produk, lalu buat Purchase Order pertama Anda.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {purchaseOrders.map((po) => (
            <Card key={po.id} className="glass border-white/12 bg-white/[0.05]">
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="font-mono text-base text-white">{po.po_number}</CardTitle>
                    <Badge
                      variant="outline"
                      className="border-[#1EC1CB]/40 bg-[#1EC1CB]/10 uppercase text-[10px] text-[#1EC1CB]"
                    >
                      {po.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-[#A1A1B5]">
                    Supplier: <strong className="text-white">{po.supplier_name}</strong> ·{" "}
                    {new Date(po.created_at).toLocaleDateString("id-ID")}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold text-[#1EC1CB]">
                    {formatCurrency(po.grand_total, currency)}
                  </div>
                  <div className="text-[11px] text-[#A1A1B5]">
                    Subtotal {formatCurrency(po.subtotal, currency)}
                    {po.discount_amount > 0 ? ` · Diskon -${formatCurrency(po.discount_amount, currency)}` : ""}
                    {po.additional_cost > 0 ? ` · Biaya +${formatCurrency(po.additional_cost, currency)}` : ""}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1.5 rounded-xl border border-white/8 bg-white/[0.03] p-3 text-xs">
                  {po.items.map((it) => (
                    <div key={it.id} className="flex flex-wrap items-center justify-between gap-2 text-white/90">
                      <span>
                        {it.product_name_snapshot}{" "}
                        <span className="text-[#A1A1B5]">
                          ({it.quantity_received}/{it.quantity_ordered} diterima · @{formatCurrency(it.unit_cost, currency)})
                        </span>
                      </span>
                      <span className="font-mono text-[#A1A1B5]">{formatCurrency(it.subtotal, currency)}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  {canApprove && (po.status === "draft" || po.status === "pending") && (
                    <Button size="sm" disabled={isPending} onClick={() => handleApprove(po.id)} className="bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30">
                      <CheckCircle2 className="mr-1.5 size-4" />
                      Approve PO
                    </Button>
                  )}
                  {canReceive &&
                    (po.status === "approved" || po.status === "ordered" || po.status === "partially_received") && (
                      <Button size="sm" disabled={isPending} onClick={() => openReceiveModal(po)} className="bg-[#1EC1CB] text-[#1C1C28]">
                        <PackageCheck className="mr-1.5 size-4" />
                        Terima Barang (Receiving)
                      </Button>
                    )}
                  {(canManage || canApprove) &&
                    (po.status === "draft" || po.status === "pending" || po.status === "approved") && (
                      <Button size="sm" variant="ghost" disabled={isPending} onClick={() => handleCancel(po.id)} className="text-rose-400 hover:bg-rose-500/10">
                        <XCircle className="mr-1.5 size-4" />
                        Batalkan
                      </Button>
                    )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create PO Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Buat Purchase Order Baru</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Snapshot nama, SKU, dan harga beli disimpan permanen tanpa mengubah harga jual produk.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePo} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Supplier *</Label>
              <select required value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.company_name}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Daftar Produk</Label>
                <Button type="button" size="xs" variant="outline" onClick={addLine} className="border-[#1EC1CB]/40 text-[#1EC1CB]">
                  + Tambah Baris
                </Button>
              </div>
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {lines.map((line, idx) => (
                  <div key={idx} className="grid gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 sm:grid-cols-12">
                    <select
                      value={line.product_id}
                      onChange={(e) => updateLine(idx, { product_id: e.target.value })}
                      className="h-9 rounded-md border border-white/15 bg-[#252535] px-2 text-xs text-white sm:col-span-5"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                    <Input
                      type="number"
                      min={1}
                      value={line.quantity}
                      onChange={(e) => updateLine(idx, { quantity: Number(e.target.value) })}
                      placeholder="Qty"
                      className="h-9 border-white/15 bg-white/[0.05] text-xs sm:col-span-2"
                    />
                    <Input
                      type="number"
                      min={0}
                      value={line.unit_cost}
                      onChange={(e) => updateLine(idx, { unit_cost: Number(e.target.value) })}
                      placeholder="Harga Beli"
                      className="h-9 border-white/15 bg-white/[0.05] text-xs sm:col-span-4"
                    />
                    <Button type="button" size="icon-sm" variant="ghost" disabled={lines.length <= 1} onClick={() => removeLine(idx)} className="text-rose-400 sm:col-span-1">
                      ×
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">Diskon</Label>
                <Input type="number" min={0} value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Biaya Tambahan (Ongkir)</Label>
                <Input type="number" min={0} value={additionalCost} onChange={(e) => setAdditionalCost(e.target.value)} className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Catatan</Label>
                <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Catatan PO" className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>

            <DialogFooter className="flex items-center justify-between sm:justify-between">
              <div className="text-sm font-bold text-[#1EC1CB]">
                Grand Total: {formatCurrency(draftGrandTotal, currency)}
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>Batal</Button>
                <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">Simpan PO</Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Goods Receiving Dialog */}
      <Dialog open={!!receivePo} onOpenChange={(o) => !o && setReceivePo(null)}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-xl">
          {receivePo && (
            <>
              <DialogHeader>
                <DialogTitle>Goods Receiving — {receivePo.po_number}</DialogTitle>
                <DialogDescription className="text-[#A1A1B5]">
                  Hanya kuantitas barang baik (Diterima) yang ditambahkan atomik ke stok cabang &amp; stock movement.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleReceiveSubmit} className="space-y-4">
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {receivePo.items.map((it) => {
                    const remaining = Math.max(0, it.quantity_ordered - it.quantity_received);
                    const curr = recvMap[it.id] ?? { received: 0, damaged: 0 };
                    return (
                      <div key={it.id} className="grid items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs sm:grid-cols-12">
                        <div className="sm:col-span-6">
                          <div className="font-medium text-white">{it.product_name_snapshot}</div>
                          <div className="text-[#A1A1B5]">Sisa belum diterima: {remaining}</div>
                        </div>
                        <div className="sm:col-span-3">
                          <Label className="text-[10px] text-[#A1A1B5]">Baik</Label>
                          <Input
                            type="number"
                            min={0}
                            max={remaining}
                            value={curr.received}
                            onChange={(e) =>
                              setRecvMap((m) => ({
                                ...m,
                                [it.id]: { ...curr, received: Number(e.target.value) },
                              }))
                            }
                            className="h-8 border-white/15 bg-white/[0.05]"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <Label className="text-[10px] text-rose-300">Rusak</Label>
                          <Input
                            type="number"
                            min={0}
                            value={curr.damaged}
                            onChange={(e) =>
                              setRecvMap((m) => ({
                                ...m,
                                [it.id]: { ...curr, damaged: Number(e.target.value) },
                              }))
                            }
                            className="h-8 border-white/15 bg-white/[0.05]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Catatan Penerimaan</Label>
                  <Input value={recvNotes} onChange={(e) => setRecvNotes(e.target.value)} placeholder="Kondisi barang / nomor surat jalan" className="border-white/15 bg-white/[0.05]" />
                </div>
                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => setReceivePo(null)}>Batal</Button>
                  <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">
                    {isPending ? "Memproses..." : "Konfirmasi Penerimaan"}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
