import Link from "next/link";
import { redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PERMISSIONS } from "@/config/permissions";
import { AnalyticsHeader } from "@/features/analytics/components/analytics-header";
import { resolveAnalyticsDateRange } from "@/features/analytics/lib/date-range";
import { getProductAnalytics } from "@/features/analytics/services/analytics.service";
import { requireBusinessContext } from "@/services/tenant.service";
import { formatCurrency } from "@/utils/format";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ range?: string; from?: string; to?: string; page?: string }>;
};

const PAGE_SIZE = 20;

export default async function ProductAnalyticsPage({ searchParams }: Props) {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.ANALYTICS_PRODUCTS_VIEW)) {
    redirect("/dashboard/analytics?notice=insufficient_permission");
  }

  const sp = await searchParams;
  const range = resolveAnalyticsDateRange(sp.range, sp.from, sp.to);
  const prod = await getProductAnalytics(tenant.business.id, tenant.branch?.id ?? null, range);
  const currency = tenant.business.currency;

  const totalPages = Math.max(1, Math.ceil(prod.topByRevenue.length / PAGE_SIZE));
  const rawPage = Number(sp.page ?? "1");
  const currentPage = Number.isFinite(rawPage) ? Math.min(Math.max(1, Math.floor(rawPage)), totalPages) : 1;
  const paginatedProducts = prod.topByRevenue.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const pageHref = (targetPage: number) => {
    const qs =
      range.preset === "custom"
        ? `range=custom&from=${range.from}&to=${range.to}&page=${targetPage}`
        : `range=${range.preset}&page=${targetPage}`;
    return `/dashboard/analytics/products?${qs}`;
  };

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        title="Product Analytics"
        subtitle="Menggunakan snapshot transaksi historis (termasuk produk yang kini nonaktif)"
        range={range}
        permissions={tenant.permissions}
        exportType="products"
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Produk Terjual</div>
            <div className="mt-1 text-2xl font-bold text-white">{prod.soldProducts.length}</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Produk Tanpa Penjualan (Aktif)</div>
            <div className="mt-1 text-2xl font-bold text-amber-300">{prod.zeroSalesProducts.length}</div>
          </CardContent>
        </Card>
        <Card className="glass border-white/12 bg-white/[0.05]">
          <CardContent className="p-4">
            <div className="text-xs text-[#A1A1B5]">Total Product Revenue (Snapshot)</div>
            <div className="mt-1 text-2xl font-bold text-[#1EC1CB]">
              {formatCurrency(prod.totalProductRevenue, currency)}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Product Performance Ranking Table */}
      <Card className="glass border-white/12 bg-white/[0.04]">
        <CardHeader>
          <CardTitle className="text-base text-white">Peringkat Performa Produk</CardTitle>
        </CardHeader>
        <CardContent>
          {prod.topByRevenue.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#A1A1B5]">Belum ada penjualan produk pada periode ini.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[#A1A1B5]">
                  <tr>
                    <th className="py-2 pr-3">Produk (Snapshot)</th>
                    <th className="py-2 pr-3">Kategori</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3 text-right">Unit Terjual</th>
                    <th className="py-2 pr-3 text-right">Revenue</th>
                    <th className="py-2 text-right">Kontribusi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-white">
                  {paginatedProducts.map((p) => (
                    <tr key={`${p.product_id}-${p.name}`}>
                      <td className="py-2.5 pr-3 font-medium">{p.name}</td>
                      <td className="py-2.5 pr-3 text-[#A1A1B5]">{p.category}</td>
                      <td className="py-2.5 pr-3">
                        <Badge
                          variant="outline"
                          className={
                            p.is_active
                              ? "border-emerald-500/35 text-[10px] text-emerald-300"
                              : "border-white/15 text-[10px] text-[#A1A1B5]"
                          }
                        >
                          {p.is_active ? "Aktif" : "Nonaktif / Arsip"}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-right">{p.units_sold.toLocaleString("id-ID")}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-[#1EC1CB]">
                        {formatCurrency(p.revenue, currency)}
                      </td>
                      <td className="py-2.5 text-right text-[#A1A1B5]">{p.contributionPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-[#A1A1B5]">
                  <span>
                    Halaman {currentPage} dari {totalPages} ({prod.topByRevenue.length} produk)
                  </span>
                  <div className="flex gap-2">
                    {currentPage > 1 ? (
                      <Link
                        href={pageHref(currentPage - 1)}
                        className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-white hover:bg-white/[0.08]"
                      >
                        Sebelumnya
                      </Link>
                    ) : (
                      <span className="rounded-lg border border-white/8 px-3 py-1.5 opacity-40">Sebelumnya</span>
                    )}
                    {currentPage < totalPages ? (
                      <Link
                        href={pageHref(currentPage + 1)}
                        className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-white hover:bg-white/[0.08]"
                      >
                        Berikutnya
                      </Link>
                    ) : (
                      <span className="rounded-lg border border-white/8 px-3 py-1.5 opacity-40">Berikutnya</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Category Performance + Zero Sales Products */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardHeader><CardTitle className="text-base text-white">Performa Kategori</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {prod.byCategory.length === 0 ? (
              <p className="text-[#A1A1B5]">Belum ada data kategori.</p>
            ) : (
              prod.byCategory.map((c) => (
                <div key={c.category} className="flex justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                  <span className="text-white">{c.category} ({c.units_sold} unit)</span>
                  <span className="font-semibold text-[#1EC1CB]">{formatCurrency(c.revenue, currency)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="glass border-white/12 bg-white/[0.04]">
          <CardHeader><CardTitle className="text-base text-white">Produk Tanpa Penjualan Periode Ini</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {prod.zeroSalesProducts.length === 0 ? (
              <p className="text-emerald-300">Seluruh produk aktif mencatatkan penjualan pada periode ini.</p>
            ) : (
              prod.zeroSalesProducts.slice(0, 12).map((u) => (
                <div key={u.product_id} className="flex justify-between rounded-lg bg-white/[0.03] px-3 py-2">
                  <span className="text-white">{u.name} {u.sku ? `(${u.sku})` : ""}</span>
                  <span className="text-[#A1A1B5]">{formatCurrency(u.selling_price, currency)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
