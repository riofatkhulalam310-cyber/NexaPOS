"use client";

import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Eye,
  Loader2,
  Plus,
  Trash2,
  XCircle,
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
  cancelStockTransferAction,
  completeStockTransferAction,
  createStockTransferAction,
} from "@/features/inventory/actions";
import type { StockTransferRecord } from "@/services/inventory.service";
import type { ProductRecord } from "@/services/pos.service";
import type { BranchSummary } from "@/types/tenant";

type StockTransferManagerProps = {
  transfers: readonly StockTransferRecord[];
  branches: readonly BranchSummary[];
  products: readonly ProductRecord[];
  canTransfer: boolean;
};

type DraftLine = {
  productId: string;
  quantity: string;
};

export function StockTransferManager({
  transfers,
  branches,
  products,
  canTransfer,
}: StockTransferManagerProps) {
  const router = useRouter();

  const [createOpen, setCreateOpen] = React.useState(false);
  const [sourceBranchId, setSourceBranchId] = React.useState(branches[0]?.id ?? "");
  const [destBranchId, setDestBranchId] = React.useState(branches[1]?.id ?? "");
  const [notes, setNotes] = React.useState("");
  const [lines, setLines] = React.useState<DraftLine[]>([
    { productId: products[0]?.id ?? "", quantity: "1" },
  ]);

  const [detailTarget, setDetailTarget] = React.useState<StockTransferRecord | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const canCreateNew = canTransfer && branches.length >= 2 && products.length > 0;

  const addLine = () => {
    setLines((prev) => [...prev, { productId: products[0]?.id ?? "", quantity: "1" }]);
  };

  const removeLine = (index: number) => {
    setLines((prev) => prev.filter((_, i) => i !== index));
  };

  const updateLine = (index: number, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!sourceBranchId || !destBranchId || sourceBranchId === destBranchId) {
      setError("Pilih cabang asal dan cabang tujuan yang berbeda.");
      return;
    }

    const validItems = lines
      .filter((l) => l.productId && Number(l.quantity) > 0)
      .map((l) => ({ productId: l.productId, quantity: Number(l.quantity) }));

    if (validItems.length === 0) {
      setError("Tambahkan minimal satu produk dengan kuantitas valid.");
      return;
    }

    // Check duplicate product lines
    const uniqueIds = new Set(validItems.map((i) => i.productId));
    if (uniqueIds.size !== validItems.length) {
      setError("Setiap produk hanya boleh muncul satu kali dalam satu transfer.");
      return;
    }

    setSaving(true);
    try {
      const res = await createStockTransferAction({
        sourceBranchId,
        destinationBranchId: destBranchId,
        notes,
        items: validItems,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCreateOpen(false);
      setNotes("");
      setLines([{ productId: products[0]?.id ?? "", quantity: "1" }]);
      setSuccess(res.message ?? "Transfer dibuat.");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async (transferId: string) => {
    setError(null);
    setSuccess(null);
    setBusyId(transferId);
    try {
      const res = await completeStockTransferAction(transferId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSuccess(res.message ?? "Transfer diselesaikan.");
      setDetailTarget(null);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (transferId: string) => {
    setError(null);
    setSuccess(null);
    setBusyId(transferId);
    try {
      const res = await cancelStockTransferAction(transferId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSuccess(res.message ?? "Transfer dibatalkan.");
      setDetailTarget(null);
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {branches.length < 2
            ? "Minimal diperlukan 2 cabang aktif untuk melakukan transfer stok antarcabang."
            : `Total ${transfers.length} catatan transfer stok antarcabang.`}
        </p>

        {canTransfer && (
          <Button
            type="button"
            size="sm"
            className="rounded-xl"
            disabled={!canCreateNew}
            onClick={() => {
              setError(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="size-4" />
            Buat Transfer Stok
          </Button>
        )}
      </div>

      {transfers.length === 0 ? (
        <Card className="p-2">
          <EmptyState
            icon={ArrowLeftRight}
            title="Belum ada transfer stok antarcabang"
            description="Buat transfer stok untuk memindahkan persediaan antar outlet secara atomik dengan audit ledger lengkap."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead>
                <tr className="border-b border-glass-border bg-white/[0.02] text-[11px] text-muted-foreground uppercase">
                  <th className="px-4 py-3.5 font-medium">No. Transfer</th>
                  <th className="px-4 py-3.5 font-medium">Rute Cabang</th>
                  <th className="px-4 py-3.5 font-medium">Item</th>
                  <th className="px-4 py-3.5 font-medium">Status</th>
                  <th className="px-4 py-3.5 font-medium">Tanggal</th>
                  <th className="px-4 py-3.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-glass-border">
                {transfers.map((trf) => {
                  const isBusy = busyId === trf.id;
                  const statusClass =
                    trf.status === "completed"
                      ? "border-emerald-400/35 bg-emerald-400/10 text-emerald-300"
                      : trf.status === "cancelled"
                        ? "border-glass-border bg-white/[0.04] text-muted-foreground"
                        : "border-amber-400/35 bg-amber-400/10 text-amber-300";

                  return (
                    <tr key={trf.id} className="transition-colors hover:bg-white/[0.03]">
                      <td className="px-4 py-3.5 font-mono font-semibold text-foreground">{trf.transferNumber}</td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1.5 text-foreground">
                          <span>{trf.sourceBranchName}</span>
                          <ArrowRight className="size-3.5 text-primary" />
                          <span>{trf.destinationBranchName}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">{trf.items.length} produk</td>
                      <td className="px-4 py-3.5">
                        <Badge variant="outline" className={`text-[10px] capitalize ${statusClass}`}>
                          {trf.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">
                        {new Intl.DateTimeFormat("id-ID", { dateStyle: "short", timeStyle: "short" }).format(
                          new Date(trf.createdAt),
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            className="rounded-lg"
                            onClick={() => setDetailTarget(trf)}
                          >
                            <Eye className="size-3.5 text-primary" />
                            Detail
                          </Button>
                          {canTransfer && trf.status === "pending" && (
                            <>
                              <Button
                                type="button"
                                size="xs"
                                className="rounded-lg"
                                disabled={isBusy}
                                onClick={() => handleComplete(trf.id)}
                              >
                                {isBusy ? <Loader2 className="size-3 animate-spin" /> : "Konfirmasi"}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                className="text-rose-300 hover:bg-destructive/15"
                                aria-label={`Batalkan ${trf.transferNumber}`}
                                disabled={isBusy}
                                onClick={() => handleCancel(trf.id)}
                              >
                                <XCircle className="size-3.5" />
                              </Button>
                            </>
                          )}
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

      {/* Create Stock Transfer Dialog */}
      <Dialog open={createOpen} onOpenChange={(next) => !saving && setCreateOpen(next)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Buat Transfer Stok Antarcabang</DialogTitle>
            <DialogDescription>
              Transfer dibuat dalam status <strong>Pending</strong>. Stok berpindah secara atomik saat transfer
              dikonfirmasi.
            </DialogDescription>
          </DialogHeader>

          <form id="create-transfer-form" onSubmit={handleCreate} className="space-y-4 py-1" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="trf-src">Cabang Asal *</Label>
                <select
                  id="trf-src"
                  value={sourceBranchId}
                  onChange={(e) => setSourceBranchId(e.target.value)}
                  disabled={saving}
                  className="flex h-10 w-full rounded-xl border border-glass-border bg-[#1C1C28]/90 px-3 text-xs text-foreground"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id} className="bg-[#1C1C28]">{b.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="trf-dst">Cabang Tujuan *</Label>
                <select
                  id="trf-dst"
                  value={destBranchId}
                  onChange={(e) => setDestBranchId(e.target.value)}
                  disabled={saving}
                  className="flex h-10 w-full rounded-xl border border-glass-border bg-[#1C1C28]/90 px-3 text-xs text-foreground"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id} className="bg-[#1C1C28]">{b.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Daftar Produk *</Label>
                <Button type="button" variant="outline" size="xs" className="rounded-lg" onClick={addLine} disabled={saving}>
                  <Plus className="size-3" /> Tambah Baris
                </Button>
              </div>
              <div className="max-h-48 space-y-2 overflow-y-auto pr-1 scrollbar-thin">
                {lines.map((line, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={line.productId}
                      onChange={(e) => updateLine(idx, { productId: e.target.value })}
                      disabled={saving}
                      className="flex h-9 flex-1 rounded-xl border border-glass-border bg-[#1C1C28]/90 px-2.5 text-xs text-foreground"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id} className="bg-[#1C1C28]">{p.name}</option>
                      ))}
                    </select>
                    <Input
                      type="number"
                      min="1"
                      value={line.quantity}
                      onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                      className="h-9 w-20 font-mono text-xs"
                      disabled={saving}
                    />
                    {lines.length > 1 && (
                      <Button type="button" variant="ghost" size="icon-xs" onClick={() => removeLine(idx)} disabled={saving}>
                        <Trash2 className="size-3.5 text-rose-300" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="trf-notes">Catatan (Opsional)</Label>
              <Input
                id="trf-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: Tambahan stok akhir pekan"
                disabled={saving}
              />
            </div>
          </form>

          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => setCreateOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" form="create-transfer-form" className="rounded-xl" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Simpan Draft Transfer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Transfer Detail Dialog */}
      <Dialog open={Boolean(detailTarget)} onOpenChange={(next) => !next && setDetailTarget(null)}>
        {detailTarget && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Detail Transfer · {detailTarget.transferNumber}</DialogTitle>
              <DialogDescription>
                {detailTarget.sourceBranchName} &rarr; {detailTarget.destinationBranchName} ({detailTarget.status})
              </DialogDescription>
            </DialogHeader>

            <ul className="space-y-2 py-2 text-xs">
              {detailTarget.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-glass-border bg-[#1C1C28]/75 px-3.5 py-2.5"
                >
                  <span className="font-medium text-foreground">{item.productName}</span>
                  <span className="font-mono font-semibold text-primary">{item.quantity} unit</span>
                </li>
              ))}
            </ul>

            {detailTarget.notes && (
              <p className="text-xs text-muted-foreground">Catatan: {detailTarget.notes}</p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setDetailTarget(null)}>
                Tutup
              </Button>
              {canTransfer && detailTarget.status === "pending" && (
                <>
                  <Button
                    type="button"
                    variant="destructive"
                    className="rounded-xl"
                    disabled={busyId === detailTarget.id}
                    onClick={() => handleCancel(detailTarget.id)}
                  >
                    Batalkan
                  </Button>
                  <Button
                    type="button"
                    className="rounded-xl"
                    disabled={busyId === detailTarget.id}
                    onClick={() => handleComplete(detailTarget.id)}
                  >
                    {busyId === detailTarget.id ? <Loader2 className="size-4 animate-spin" /> : "Konfirmasi & Selesaikan"}
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
