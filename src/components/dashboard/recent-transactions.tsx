import { Receipt } from "lucide-react";

import { EmptyState } from "@/components/dashboard/empty-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { RecentTransactionItem } from "@/services/dashboard.service";
import { formatCurrency } from "@/utils/format";

type RecentTransactionsProps = {
  transactions: readonly RecentTransactionItem[];
  currency: string;
  orderTerm?: string;
};

export function RecentTransactions({
  transactions,
  currency,
  orderTerm = "Transaksi",
}: RecentTransactionsProps) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-base">Recent Transactions</CardTitle>
          <CardDescription>Daftar {orderTerm.toLowerCase()} terbaru pada bisnis aktif Anda.</CardDescription>
        </div>
        <Badge variant="outline" className="border-glass-border bg-white/[0.03] font-mono text-[10px] text-muted-foreground">
          {transactions.length} item
        </Badge>
      </CardHeader>

      <CardContent className="flex-1">
        {transactions.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title={`Belum ada ${orderTerm.toLowerCase()} tercatat`}
            description={`Riwayat ${orderTerm.toLowerCase()}, metode pembayaran, dan status struk akan ditampilkan di sini begitu modul POS mulai digunakan.`}
            className="min-h-[220px]"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-xs">
              <thead>
                <tr className="border-y border-glass-border text-[11px] text-muted-foreground uppercase">
                  <th className="py-2.5 pr-3 font-medium">Kode</th>
                  <th className="py-2.5 pr-3 font-medium">Pelanggan</th>
                  <th className="py-2.5 pr-3 font-medium">Metode</th>
                  <th className="py-2.5 pr-3 font-medium">Total</th>
                  <th className="py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-glass-border">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="transition-colors hover:bg-white/[0.02]">
                    <td className="py-3 pr-3 font-mono text-foreground">{tx.code}</td>
                    <td className="py-3 pr-3 text-foreground/90">{tx.customerName}</td>
                    <td className="py-3 pr-3 text-muted-foreground">{tx.paymentMethod}</td>
                    <td className="py-3 pr-3 font-mono font-semibold text-primary">
                      {formatCurrency(tx.totalAmount, currency)}
                    </td>
                    <td className="py-3">
                      <Badge variant="outline" className="border-glass-border text-[10px] capitalize">
                        {tx.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
