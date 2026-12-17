import { Package } from "lucide-react";

import { EmptyState } from "@/components/dashboard/empty-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { TopProductItem } from "@/services/dashboard.service";
import { formatCurrency } from "@/utils/format";

type TopProductsProps = {
  products: readonly TopProductItem[];
  currency: string;
  catalogTerm?: string;
};

export function TopProducts({
  products,
  currency,
  catalogTerm = "Produk",
}: TopProductsProps) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-base">Top Selling Products</CardTitle>
          <CardDescription>Peringkat {catalogTerm.toLowerCase()} terlaris berdasarkan penjualan.</CardDescription>
        </div>
        <Badge variant="outline" className="border-glass-border bg-white/[0.03] font-mono text-[10px] text-muted-foreground">
          Top 5
        </Badge>
      </CardHeader>

      <CardContent className="flex-1">
        {products.length === 0 ? (
          <EmptyState
            icon={Package}
            title={`Belum ada data ${catalogTerm.toLowerCase()}`}
            description={`Daftar ${catalogTerm.toLowerCase()} paling diminati akan terisi otomatis setelah katalog produk dan transaksi aktif.`}
            className="min-h-[220px]"
          />
        ) : (
          <ul className="space-y-3">
            {products.map((product, index) => (
              <li
                key={product.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-glass-border bg-[#1C1C28]/70 px-3.5 py-2.5 text-xs"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-primary/15 font-mono text-[11px] font-semibold text-primary">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{product.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {product.category} · {product.unitsSold} terjual
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-mono font-semibold text-foreground">
                  {formatCurrency(product.revenue, currency)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
