"use client";

import { Calendar, Eye, Receipt, Search, X } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { EmptyState } from "@/components/dashboard/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHOD_OPTIONS, PAYMENT_STATUS_LABELS } from "@/config/pos";
import { DigitalReceipt } from "@/features/pos/components/digital-receipt";
import type { TransactionDetailRecord } from "@/services/pos.service";
import type { PaymentMethod } from "@/types/database";
import { formatCurrency } from "@/utils/format";

type TransactionHistoryProps = {
  transactions: readonly TransactionDetailRecord[];
  businessName: string;
  businessAddress: string | null;
  currency: string;
};

export function TransactionHistory({
  transactions,
  businessName,
  businessAddress,
  currency,
}: TransactionHistoryProps) {
  const [search, setSearch] = React.useState("");
  const [method, setMethod] = React.useState<PaymentMethod | "all">("all");
  const [dateFilter, setDateFilter] = React.useState("");
  const [selectedTx, setSelectedTx] = React.useState<TransactionDetailRecord | null>(null);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (method !== "all" && tx.paymentMethod !== method) return false;
      if (dateFilter && !tx.createdAt.startsWith(dateFilter)) return false;
      if (!q) return true;
      return (
        tx.transactionNumber.toLowerCase().includes(q) ||
        tx.cashierName.toLowerCase().includes(q) ||
        tx.branchName.toLowerCase().includes(q)
      );
    });
  }, [transactions, search, method, dateFilter]);

  const hasFilters = Boolean(search || method !== "all" || dateFilter);

  return (
    <div className="space-y-5">
      {/* Filters Bar */}
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor transaksi, kasir, atau cabang..."
              className="h-10 pl-10"
            />
          </div>

          <div className="relative">
            <Calendar className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter tanggal transaksi"
              className="h-10 pl-10"
            />
          </div>

          <div className="flex gap-2">
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod | "all")}
              aria-label="Filter metode pembayaran"
              className="flex h-10 flex-1 rounded-xl border border-glass-border bg-[#1C1C28]/90 px-3 text-xs text-foreground outline-none focus-visible:border-primary/60"
            >
              <option value="all" className="bg-[#1C1C28]">Semua Metode</option>
              {PAYMENT_METHOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#1C1C28]">
                  {opt.label}
                </option>
              ))}
            </select>

            {hasFilters && (
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                className="h-10 w-10 shrink-0 rounded-xl"
                aria-label="Reset filter"
                onClick={() => {
                  setSearch("");
                  setMethod("all");
                  setDateFilter("");
                }}
              >
                <X className="size-4" />
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Table or Empty State */}
      {filtered.length === 0 ? (
        <Card className="p-2">
          <EmptyState
            icon={Receipt}
            title={transactions.length === 0 ? "Belum ada transaksi penjualan" : "Tidak ada transaksi yang cocok"}
            description={
              transactions.length === 0
                ? "Riwayat transaksi penjualan dari Point of Sale akan tercatat secara otomatis di halaman ini."
                : "Ubah kata kunci pencarian, tanggal, atau metode pembayaran."
            }
            action={
              transactions.length === 0 ? (
                <Button asChild size="sm" className="rounded-xl">
                  <Link href="/dashboard/pos">Buka Point of Sale</Link>
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] text-left text-xs">
              <thead>
                <tr className="border-b border-glass-border bg-white/[0.02] text-[11px] text-muted-foreground uppercase">
                  <th className="px-4 py-3.5 font-medium">No. Transaksi</th>
                  <th className="px-4 py-3.5 font-medium">Tanggal</th>
                  <th className="px-4 py-3.5 font-medium">Cabang &amp; Kasir</th>
                  <th className="px-4 py-3.5 font-medium">Metode</th>
                  <th className="px-4 py-3.5 font-medium">Total</th>
                  <th className="px-4 py-3.5 font-medium">Status</th>
                  <th className="px-4 py-3.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-glass-border">
                {filtered.map((tx) => {
                  const formatted = new Intl.DateTimeFormat("id-ID", {
                    dateStyle: "short",
                    timeStyle: "short",
                  }).format(new Date(tx.createdAt));

                  return (
                    <tr key={tx.id} className="transition-colors hover:bg-white/[0.03]">
                      <td className="px-4 py-3.5">
                        <p className="font-mono font-semibold text-foreground">{tx.transactionNumber}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {tx.items.reduce((sum, i) => sum + i.quantity, 0)} item
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">{formatted}</td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-foreground">{tx.branchName}</p>
                        <p className="text-[11px] text-muted-foreground">{tx.cashierName}</p>
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">
                        {PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-mono font-semibold text-primary">
                          {formatCurrency(tx.grandTotal, currency)}
                        </p>
                        {tx.discountAmount > 0 && (
                          <p className="font-mono text-[10px] text-emerald-300">
                            Disc -{formatCurrency(tx.discountAmount, currency)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge
                          variant="outline"
                          className={
                            tx.paymentStatus === "paid"
                              ? "border-emerald-400/35 bg-emerald-400/10 text-[10px] text-emerald-300"
                              : "border-amber-400/35 bg-amber-400/10 text-[10px] text-amber-300"
                          }
                        >
                          {PAYMENT_STATUS_LABELS[tx.paymentStatus]}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          className="rounded-lg"
                          onClick={() => setSelectedTx(tx)}
                        >
                          <Eye className="size-3.5 text-primary" />
                          Detail &amp; Struk
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Transaction Detail + Printable Receipt Modal */}
      <Dialog open={Boolean(selectedTx)} onOpenChange={(next) => !next && setSelectedTx(null)}>
        {selectedTx && (
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Detail Transaksi · {selectedTx.transactionNumber}</DialogTitle>
              <DialogDescription>
                Tampilan struk digital resmi (snapshot harga &amp; produk saat transaksi).
              </DialogDescription>
            </DialogHeader>

            <DigitalReceipt
              businessName={businessName}
              businessAddress={businessAddress}
              currency={currency}
              transaction={selectedTx}
            />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
