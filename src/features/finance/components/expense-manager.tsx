"use client";

import { useState, useTransition } from "react";
import { ArrowUpRight, Download, Plus, Tag, Trash2 } from "lucide-react";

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
  createFinanceCategoryAction,
  createFinancialTxAction,
  toggleFinanceCategoryAction,
  voidFinancialTxAction,
} from "@/features/finance/actions/finance.actions";
import { FinanceSubNav } from "@/features/finance/components/finance-sub-nav";
import type {
  ExpenseRowView,
  FinanceCategoryRow,
} from "@/features/finance/services/finance.service";
import type { PaymentMethod } from "@/types/database";
import { formatCurrency } from "@/utils/format";

type ExpenseManagerProps = {
  expenses: ExpenseRowView[];
  categories: FinanceCategoryRow[];
  suppliers: { id: string; company_name: string }[];
  currency: string;
  rangeFrom: string;
  rangeTo: string;
  canManage: boolean;
  canExport: boolean;
};

export function ExpenseManager({
  expenses,
  categories,
  suppliers,
  currency,
  rangeFrom,
  rangeTo,
  canManage,
  canExport,
}: ExpenseManagerProps) {
  const expenseCategories = categories.filter((c) => c.type === "expense");
  const [catFilter, setCatFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Expense form
  const [amount, setAmount] = useState("");
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [categoryId, setCategoryId] = useState(expenseCategories.find((c) => c.is_active)?.id ?? "");
  const [supplierId, setSupplierId] = useState("");
  const [notes, setNotes] = useState("");

  // Category form
  const [newCatName, setNewCatName] = useState("");
  const [newCatColor, setNewCatColor] = useState("#F59E0B");

  const visibleExpenses =
    catFilter === "all" ? expenses : expenses.filter((e) => e.category_id === catFilter);

  const totalActiveExpenses = visibleExpenses
    .filter((e) => !e.is_voided)
    .reduce((sum, e) => sum + e.amount, 0);

  function handleCreateExpense(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const idempotencyKey = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    startTransition(async () => {
      const res = await createFinancialTxAction({
        txType: "expense",
        amount: Number(amount),
        txDate,
        paymentMethod,
        categoryId: categoryId || null,
        supplierId: supplierId || null,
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
      setFeedback({ type: "success", text: "Pengeluaran berhasil dicatat & diaudit." });
    });
  }

  function handleVoid(row: ExpenseRowView) {
    const reason = window.prompt("Masukkan alasan pembatalan (void) pengeluaran ini:");
    if (reason === null) return;
    startTransition(async () => {
      const res = await voidFinancialTxAction(row.id, "expense", reason);
      if (!res.ok) setFeedback({ type: "error", text: res.error });
      else setFeedback({ type: "success", text: "Pengeluaran dibatalkan dan tercatat di audit log." });
    });
  }

  function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createFinanceCategoryAction({
        name: newCatName,
        type: "expense",
        color: newCatColor,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setNewCatName("");
      setFeedback({ type: "success", text: "Kategori pengeluaran ditambahkan." });
    });
  }

  function handleToggleCategory(cat: FinanceCategoryRow) {
    startTransition(async () => {
      const res = await toggleFinanceCategoryAction(cat.id, !cat.is_active);
      if (!res.ok) setFeedback({ type: "error", text: res.error });
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Expense Management</h1>
          <p className="text-sm text-[#A1A1B5]">
            Catat biaya operasional, kelola kategori (soft deactivation), dan simpan audit trail ({rangeFrom} s/d {rangeTo}).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canExport && (
            <Button asChild variant="outline" className="border-white/15 bg-white/[0.04] text-white">
              <a href={`/api/finance/export?type=expenses&from=${rangeFrom}&to=${rangeTo}`}>
                <Download className="mr-2 size-4 text-[#1EC1CB]" />
                Export CSV
              </a>
            </Button>
          )}
          {canManage && (
            <>
              <Button variant="outline" onClick={() => setCatModalOpen(true)} className="border-white/15 bg-white/[0.04] text-white">
                <Tag className="mr-2 size-4 text-[#1EC1CB]" />
                Kategori
              </Button>
              <Button onClick={() => setModalOpen(true)} className="bg-[#1EC1CB] text-[#1C1C28]">
                <Plus className="mr-2 size-4" />
                Catat Pengeluaran
              </Button>
            </>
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

      {/* Filter & Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.04] p-4">
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant={catFilter === "all" ? "default" : "ghost"}
            onClick={() => setCatFilter("all")}
            className={catFilter === "all" ? "bg-[#1EC1CB] text-[#1C1C28]" : "text-[#A1A1B5]"}
          >
            Semua
          </Button>
          {expenseCategories.map((c) => (
            <Button
              key={c.id}
              size="sm"
              variant={catFilter === c.id ? "default" : "ghost"}
              onClick={() => setCatFilter(c.id)}
              className={catFilter === c.id ? "bg-[#1EC1CB] text-[#1C1C28]" : "text-[#A1A1B5]"}
            >
              {c.name}
            </Button>
          ))}
        </div>
        <div className="text-right">
          <div className="text-[11px] text-[#A1A1B5]">Total Pengeluaran Aktif</div>
          <div className="text-lg font-bold text-rose-300">{formatCurrency(totalActiveExpenses, currency)}</div>
        </div>
      </div>

      {/* Expense Table */}
      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader>
          <CardTitle className="text-base text-white">Daftar Pengeluaran ({visibleExpenses.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {visibleExpenses.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <ArrowUpRight className="mb-3 size-9 text-rose-400/70" />
              <p className="text-sm text-[#A1A1B5]">Belum ada pengeluaran tercatat pada periode ini.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#A1A1B5]">
                  <tr>
                    <th className="py-2.5 pr-3">Tanggal</th>
                    <th className="py-2.5 pr-3">Kategori</th>
                    <th className="py-2.5 pr-3">Supplier / Catatan</th>
                    <th className="py-2.5 pr-3">Metode</th>
                    <th className="py-2.5 pr-3 text-right">Nominal</th>
                    <th className="py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-white">
                  {visibleExpenses.map((row) => (
                    <tr key={row.id} className={row.is_voided ? "opacity-50 line-through" : ""}>
                      <td className="py-3 pr-3 font-mono text-[#A1A1B5]">{row.tx_date}</td>
                      <td className="py-3 pr-3">
                        <Badge variant="outline" className="border-white/15 text-[10px]">
                          {row.category_name}
                        </Badge>
                      </td>
                      <td className="py-3 pr-3">
                        {row.supplier_name && <div className="font-medium text-white">{row.supplier_name}</div>}
                        <div className="text-[11px] text-[#A1A1B5]">{row.notes ?? "-"}</div>
                      </td>
                      <td className="py-3 pr-3 text-[#A1A1B5]">{PAYMENT_METHOD_LABELS[row.payment_method]}</td>
                      <td className="py-3 pr-3 text-right font-semibold text-rose-300">
                        -{formatCurrency(row.amount, currency)}
                      </td>
                      <td className="py-3 text-right">
                        {!row.is_voided && canManage && (
                          <Button size="icon-sm" variant="ghost" disabled={isPending} onClick={() => handleVoid(row)} title="Batalkan (Void)">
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

      {/* Add Expense Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Catat Pengeluaran Baru</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Setiap pengeluaran tersimpan dengan identitas pembuat dan audit log permanen.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateExpense} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nominal *</Label>
                <Input type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="250000" className="border-white/15 bg-white/[0.05]" />
              </div>
              <div className="space-y-1.5">
                <Label>Tanggal *</Label>
                <Input type="date" required value={txDate} onChange={(e) => setTxDate(e.target.value)} className="border-white/15 bg-white/[0.05]" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Kategori *</Label>
                <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                  {expenseCategories.filter((c) => c.is_active).map((c) => (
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
              <Label>Supplier Terkait (opsional)</Label>
              <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="flex h-10 w-full rounded-md border border-white/15 bg-[#252535] px-3 text-sm text-white">
                <option value="">-- Tidak terkait supplier --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.company_name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Catatan</Label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Tagihan listrik bulan ini" className="border-white/15 bg-white/[0.05]" />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>Batal</Button>
              <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">Simpan Pengeluaran</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Manage Categories Dialog (Soft Deactivation) */}
      <Dialog open={catModalOpen} onOpenChange={setCatModalOpen}>
        <DialogContent className="border-white/15 bg-[#1C1C28] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Kategori Pengeluaran</DialogTitle>
            <DialogDescription className="text-[#A1A1B5]">
              Kategori tidak dihapus permanen agar riwayat transaksi tetap konsisten. Gunakan nonaktifkan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateCategory} className="flex gap-2">
            <Input
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Nama kategori baru"
              className="border-white/15 bg-white/[0.05]"
            />
            <Input
              type="color"
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
              className="w-12 border-white/15 bg-white/[0.05] p-1"
            />
            <Button type="submit" disabled={isPending} className="bg-[#1EC1CB] text-[#1C1C28]">Tambah</Button>
          </form>
          <div className="max-h-60 space-y-2 overflow-y-auto pt-2">
            {expenseCategories.map((cat) => (
              <div key={cat.id} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: cat.color }} />
                  <span className={cat.is_active ? "text-white" : "text-[#A1A1B5] line-through"}>{cat.name}</span>
                </div>
                <Button
                  size="xs"
                  variant="ghost"
                  disabled={isPending}
                  onClick={() => handleToggleCategory(cat)}
                  className="h-6 text-[11px] text-[#1EC1CB]"
                >
                  {cat.is_active ? "Nonaktifkan" : "Aktifkan"}
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
