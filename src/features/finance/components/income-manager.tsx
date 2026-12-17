"use client";

import { useState, useTransition } from "react";
import { ArrowDownLeft, Download, Plus, Trash2 } from "lucide-react";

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
import { PAYMENT_METHOD_LABELS } from "@/config/pos";
import {
  createFinancialTxAction,
  voidFinancialTxAction,
} from "@/features/finance/actions/finance.actions";
import { FinanceSubNav } from "@/features/finance/components/finance-sub-nav";
import type {
  FinanceCategoryRow,
  UnifiedIncomeRow,
} from "@/features/finance/services/finance.service";
import type { PaymentMethod } from "@/types/database";
import { formatCurrency } from "@/utils/format";

type IncomeManagerProps = {
  incomeRows: UnifiedIncomeRow[];
  incomeCategories: FinanceCategoryRow[];
  posRevenue: number;
  manualIncome: number;
  currency: string;
  rangeFrom: string;
  rangeTo: string;
  canManage: boolean;
  canExport: boolean;
};

export function IncomeManager({
  incomeRows,
  incomeCategories,
  posRevenue,
  manualIncome,
  currency,
  rangeFrom,
  rangeTo,
  canManage,
  canExport,
}: IncomeManagerProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [categoryId, setCategoryId] = useState(incomeCategories[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const idempotencyKey = `inc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    startTransition(async () => {
      const res = await createFinancialTxAction({
        txType: "income",
        amount: Number(amount),
        txDate,
        paymentMethod,
        categoryId: categoryId || null,
        notes,
        idempotencyKey,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setModalOpen(false);
      setAmount("");
      setNotes("");
      setFeedback({ type: "success", text: "Pemasukan manual berhasil dicatat." });
    });
  }

  function handleVoid(row: UnifiedIncomeRow) {
    const reason = window.prompt(`Alasan membatalkan pemasukan ${row.reference_number}?`);
    if (reason === null) return;
    startTransition(async () => {
      const res = await voidFinancialTxAction(row.id, "income", reason);
      if (!res.ok) setFeedback({ type: "error", text: res.error });
      else setFeedback({ type: "success", text: "Pemasukan dibatalkan (tercatat di audit log)." });
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Income Management</h1>
          <p className="text-sm text-[#A1A1B5]">
            Ringkasan pemasukan dari POS &amp; pemasukan manual tanpa perhitungan ganda ({rangeFrom} s/d {rangeTo}).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canExport && (
            <Button asChild variant="outline" className="border-white/15 bg-white/[0.04] text-white">
              <a href={`/api/finance/export?type=income&from=${rangeFrom}&to=${rangeTo}`}>
                <Download className="mr-2 size-4 text-[#1EC1CB]" />
                Export CSV
              </a>
            </Button>
          )}
          {canManage && (
            <Button onClick={() => setModalOpen(true)} className="bg-[#1EC1CB] text-[#1C1C28]">
              <Plus className="mr-2 size-4" />
              Tambah Pemasukan Manual
            </Button>
          )}
        </div>
      </div>

      <FinanceSubNav />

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

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Total Pemasukan</div>
            <div className="mt-1 text-2xl font-bold text-[#1EC1CB]">
              {formatCurrency(posRevenue + manualIncome, currency)}
            </div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Dari POS (Lunas)</div>
            <div className="mt-1 text-2xl font-bold text-white">
              {formatCurrency(posRevenue, currency)}
            </div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Pemasukan Manual</div>
            <div className="mt-1 text-2xl font-bold text-emerald-300">
              {formatCurrency(manualIncome, currency)}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader>
          <CardTitle className="text-base text-white">Daftar Pemasukan ({incomeRows.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {incomeRows.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <ArrowDownLeft className="mb-3 size-9 text-[#1EC1CB]/70" />
              <p className="text-sm text-[#A1A1B5]">Belum ada pemasukan pada periode ini.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#A1A1B5]">
                  <tr>
                    <th className="py-2.5 pr-3">Tanggal</th>
                    <th className="py-2.5 pr-3">Referensi</th>
                    <th className="py-2.5 pr-3">Sumber / Kategori</th>
                    <th className="py-2.5 pr-3">Metode</th>
                    <th className="py-2.5 pr-3 text-right">Nominal</th>
                    <th className="py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-white">
                  {incomeRows.map((row) => (
                    <tr key={`${row.source}-${row.id}`}>
                      <td className="py-3 pr-3 font-mono text-[#A1A1B5]">{row.tx_date}</td>
                      <td className="py-3 pr-3 font-mono">{row.reference_number}</td>
                      <td className="py-3 pr-3">
                        <Badge
                          variant="outline"
                          className={
                            row.source === "pos_transaction"
                              ? "border-[#1EC1CB]/40 bg-[#1EC1CB]/10 text-[10px] text-[#1EC1CB]"
                              : "border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-300"
                          }
                        >
                          {row.category_name}
                        </Badge>
                        {row.notes && <div className="mt-0.5 text-[11px] text-[#A1A1B5]">{row.notes}</div>}
                      </td>
                      <td className="py-3 pr-3 text-[#A1A1B5]">{PAYMENT_METHOD_LABELS[row.payment_method]}</td>
                      <td className="py-3 pr-3 text-right font-semibold text-emerald-300">
                        +{formatCurrency(row.amount, currency)}
                      </td>
                      <td className="py-3 text-right">
                        {row.source === "manual" && canManage && (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            disabled={isPending}
                            onClick={() => handleVoid(row)}
                            title="Batalkan (Void)"
                          >
                            <Trash2 className="size-3.5 text-rose-400" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Pemasukan Manual</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Gunakan untuk pemasukan di luar POS agar tidak terjadi pencatatan ganda.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nominal *</Label>
                <Input type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="500000" className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Tanggal *</Label>
                <Input type="date" required value={txDate} onChange={(e) => setTxDate(e.target.value)} className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Kategori</Label>
                <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                  <option value="">-- Umum --</option>
                  {incomeCategories.filter((c) => c.is_active).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Metode Pembayaran</Label>
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                  <option value="cash">Tunai (Cash)</option>
                  <option value="manual_transfer">Transfer Bank</option>
                  <option value="qris_manual">QRIS</option>
                  <option value="card_manual">Kartu</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Catatan</Label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Pendapatan sewa / komisi" className="border-white/15 bg-white/[0.05]" />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">Simpan</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
