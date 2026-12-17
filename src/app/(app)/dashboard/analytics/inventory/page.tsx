import { AlertTriangle } from "lucide-react";
import { redirect } from "next/navigation";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PERMISSIONS } from "@/config/permissions";
import { AnalyticsHeader } from "@/features/analytics/components/analytics-header";
import { resolveAnalyticsDateRange } from "@/features/analytics/lib/date-range";
import { getInventoryAnalytics } from "@/features/analytics/services/analytics.service";
import { requireBusinessContext } from "@/services/tenant.service";
import { formatCurrency } from "@/utils/format";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
};

export default async function InventoryAnalyticsPage({ searchParams }: Props) {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.ANALYTICS_INVENTORY_VIEW)) {
    redirect("/dashboard/analytics?notice=insufficient_permission");
  }

  const sp = await searchParams;
  const range = resolveAnalyticsDateRange(sp.range, sp.from, sp.to);
  const inv = await getInventoryAnalytics(tenant.business.id, tenant.branch?.id ?? null, range);
  const currency = tenant.business.currency;

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        title="Inventory Analytics"
        subtitle="Berdasarkan product_inventory, immutable stock_movements, stock_transfers, dan purchase_receipts"
        range={range}
        permissions={tenant.permissions}
        exportType="inventory"
      />

      {!inv.valuationComplete && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" />
          <div>
            <strong>Nilai Persediaan Belum Lengkap:</strong> Sebagian produk belum memiliki riwayat biaya perolehan (`product_cost_history`). NexaPOS tidak mengarang valuasi stok.
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Total Stock Units</div>
            <div className="mt-1 text-2xl font-bold text-white">{inv.totalStockUnits.toLocaleString("id-ID")}</div>
            <div className="text-[11px] text-[#A1A1B5]">dari {inv.totalProducts} produk terdaftar</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Low / Out of Stock</div>
            <div className="mt-1 text-2xl font-bold text-amber-300">
              {inv.lowStockCount} / <span className="text-rose-300">{inv.outOfStockCount}</span>
            </div>
            <div className="text-[11px] text-[#A1A1B5]">Stok menipis / habis</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Stock In / Out (Periode)</div>
            <div className="mt-1 text-2xl font-bold text-emerald-300">
              +{inv.stockInUnits} <span className="text-rose-300">-{inv.stockOutUnits}</span>
            </div>
            <div className="text-[11px] text-[#A1A1B5]">
              {inv.adjustmentsCount} adjustment · {inv.transfersCompleted} transfer · {inv.purchaseReceiptsCount} PO received
            </div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Valuasi Stok (Biaya Riil)</div>
            <div className="mt-1 text-xl font-bold text-[#1EC1CB]">
              {inv.estimatedStockValue !== null ? formatCurrency(inv.estimatedStockValue, currency) : "Belum Tersedia"}
            </div>
            <div className="text-[11px] text-[#A1A1B5]">
              {inv.valuationComplete ? "Berdasarkan rata-rata biaya PO" : "Data biaya beli parsial"}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardHeader><CardTitle className="text-base text-white">Produk dengan Pergerakan Tertinggi</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {inv.topMovingProducts.length === 0 ? (
              <p className="text-[#A1A1B5]">Belum ada pergerakan stok pada periode ini.</p>
            ) : (
              inv.topMovingProducts.map((p) => (
                <div key={p.product_id} className="flex justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                  <span className="text-white">{p.name}</span>
                  <span className="font-mono text-[#A1A1B5]">
                    <span className="text-emerald-300">+{p.inQty}</span> / <span className="text-rose-300">-{p.outQty}</span> (Total {p.totalMoved})
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardHeader><CardTitle className="text-base text-white">Distribusi Stok per Cabang</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {inv.stockByBranch.length === 0 ? (
              <p className="text-[#A1A1B5]">Belum ada inventory terkonfigurasi.</p>
            ) : (
              inv.stockByBranch.map((b) => (
                <div key={b.branch_id} className="flex justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                  <span className="text-white">{b.branch_name}</span>
                  <span className="text-[#A1A1B5]">
                    <strong className="text-[#1EC1CB]">{b.totalStock}</strong> unit · Low {b.lowStock} · Habis {b.outOfStock}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Stock Movement History (Immutable Ledger) */}
      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader>
          <CardTitle className="text-base text-white">Stock Movement History (20 Terbaru)</CardTitle>
        </CardHeader>
        <CardContent>
          {inv.recentMovements.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#A1A1B5]">Belum ada riwayat pergerakan stok pada periode ini.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#A1A1B5]">
                  <tr>
                    <th className="py-2 pr-3">Waktu</th>
                    <th className="py-2 pr-3">Produk</th>
                    <th className="py-2 pr-3">Cabang</th>
                    <th className="py-2 pr-3">Tipe</th>
                    <th className="py-2 pr-3 text-right">Qty</th>
                    <th className="py-2 pr-3 text-right">Sebelum → Sesudah</th>
                    <th className="py-2">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-white">
                  {inv.recentMovements.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2 pr-3 font-mono text-[11px] text-[#A1A1B5]">
                        {new Date(m.created_at).toLocaleString("id-ID")}
                      </td>
                      <td className="py-2 pr-3 font-medium">{m.product_name}</td>
                      <td className="py-2 pr-3 text-[#A1A1B5]">{m.branch_name}</td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-[#1EC1CB]">{m.movement_type}</td>
                      <td className="py-2 pr-3 text-right font-mono">{m.quantity}</td>
                      <td className="py-2 pr-3 text-right font-mono text-[#A1A1B5]">
                        {m.stock_before} → {m.stock_after}
                      </td>
                      <td className="py-2 text-[#A1A1B5]">{m.notes ?? "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
