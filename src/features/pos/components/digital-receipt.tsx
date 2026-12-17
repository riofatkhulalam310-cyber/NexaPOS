"use client";

import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from "@/config/pos";
import type { TransactionDetailRecord } from "@/services/pos.service";
import { formatCurrency } from "@/utils/format";

type DigitalReceiptProps = {
  businessName: string;
  businessAddress: string | null;
  currency: string;
  transaction: TransactionDetailRecord;
};

/**
 * Clean digital receipt with thermal-friendly printable styling.
 */
export function DigitalReceipt({
  businessName,
  businessAddress,
  currency,
  transaction,
}: DigitalReceiptProps) {
  const formattedDate = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(transaction.createdAt));

  return (
    <div className="space-y-4">
      <div
        id="nexapos-printable-receipt"
        className="rounded-2xl border border-glass-border bg-[#1C1C28] p-5 font-mono text-xs text-foreground print:border-0 print:bg-white print:p-2 print:text-black"
      >
        {/* Header */}
        <div className="border-b border-dashed border-glass-border pb-3 text-center print:border-black/30">
          <p className="text-base font-bold tracking-tight">{businessName}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground print:text-neutral-600">
            {transaction.branchName}
          </p>
          {businessAddress && (
            <p className="mt-0.5 text-[11px] text-muted-foreground print:text-neutral-600">
              {businessAddress}
            </p>
          )}
        </div>

        {/* Metadata */}
        <div className="space-y-1 border-b border-dashed border-glass-border py-3 text-[11px] print:border-black/30">
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground print:text-neutral-600">No. Struk</span>
            <span className="font-semibold">{transaction.transactionNumber}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground print:text-neutral-600">Tanggal</span>
            <span>{formattedDate}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground print:text-neutral-600">Kasir</span>
            <span>{transaction.cashierName}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground print:text-neutral-600">Pembayaran</span>
            <span>{PAYMENT_METHOD_LABELS[transaction.paymentMethod]}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground print:text-neutral-600">Status</span>
            <span>{PAYMENT_STATUS_LABELS[transaction.paymentStatus]}</span>
          </div>
        </div>

        {/* Line Items */}
        <div className="space-y-2 border-b border-dashed border-glass-border py-3 print:border-black/30">
          {transaction.items.map((item) => (
            <div key={item.id} className="space-y-0.5">
              <div className="flex justify-between gap-2 font-medium">
                <span className="truncate">{item.productName}</span>
                <span className="shrink-0">{formatCurrency(item.subtotal, currency)}</span>
              </div>
              <p className="text-[10px] text-muted-foreground print:text-neutral-600">
                {item.quantity} &times; {formatCurrency(item.unitPrice, currency)}
              </p>
            </div>
          ))}
        </div>

        {/* Totals */}
        <div className="space-y-1.5 pt-3 text-[11px]">
          <div className="flex justify-between">
            <span className="text-muted-foreground print:text-neutral-600">Subtotal</span>
            <span>{formatCurrency(transaction.subtotal, currency)}</span>
          </div>
          {transaction.discountAmount > 0 && (
            <div className="flex justify-between text-emerald-300 print:text-black">
              <span>Diskon</span>
              <span>-{formatCurrency(transaction.discountAmount, currency)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-glass-border pt-2 text-sm font-bold print:border-black/30">
            <span>GRAND TOTAL</span>
            <span className="text-primary print:text-black">
              {formatCurrency(transaction.grandTotal, currency)}
            </span>
          </div>
          {transaction.paymentMethod === "cash" && transaction.amountTendered !== null && (
            <>
              <div className="flex justify-between pt-1">
                <span className="text-muted-foreground print:text-neutral-600">Tunai Diterima</span>
                <span>{formatCurrency(transaction.amountTendered, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground print:text-neutral-600">Kembalian</span>
                <span>{formatCurrency(transaction.changeAmount ?? 0, currency)}</span>
              </div>
            </>
          )}
        </div>

        {transaction.notes && (
          <p className="mt-3 border-t border-dashed border-glass-border pt-2 text-[10px] text-muted-foreground print:border-black/30">
            Catatan: {transaction.notes}
          </p>
        )}

        <p className="mt-4 text-center text-[10px] text-muted-foreground print:text-neutral-600">
          Terima kasih telah berbelanja · Powered by NexaPOS
        </p>
      </div>

      <Button
        type="button"
        variant="outline"
        className="w-full rounded-xl print:hidden"
        onClick={() => window.print()}
      >
        <Printer className="size-4 text-primary" />
        Cetak Struk
      </Button>
    </div>
  );
}
