import {
  AlertTriangle,
  Boxes,
  Building2,
  Globe,
  MapPin,
  Package,
  PackageX,
  Plus,
  Receipt,
  ShieldCheck,
  Store,
  Users,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ProfileCard } from "@/components/dashboard/profile-card";
import { RecentTransactions } from "@/components/dashboard/recent-transactions";
import { RevenueChart } from "@/components/dashboard/revenue-chart";
import { SalesOverview } from "@/components/dashboard/sales-overview";
import { StatCard } from "@/components/dashboard/stat-card";
import { TopProducts } from "@/components/dashboard/top-products";
import { FadeIn } from "@/components/layout/fade-in";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCategoryProfile } from "@/config/business-categories";
import { getDashboardOverviewData } from "@/services/dashboard.service";
import { requireBusinessContext } from "@/services/tenant.service";
import { formatCurrency } from "@/utils/format";

export const metadata: Metadata = { title: "Overview" };

export default async function DashboardPage() {
  // Authoritative server-side verification & tenant-scoped data loading.
  const { user, tenant } = await requireBusinessContext();
  const overview = await getDashboardOverviewData(tenant);
  const category = getCategoryProfile(tenant.business.business_type);

  const { metrics, inventory, verticalSummary, salesOverview, workspace } = overview;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <FadeIn>
        <PageHeader
          title={user.fullName ? `Welcome, ${user.fullName.split(" ")[0]}` : "Business Overview"}
          description={`${tenant.business.name}${tenant.branch ? ` · ${tenant.branch.name}` : ""} — ${category.headline}`}
          actions={
            <Button asChild variant="outline" size="sm" className="rounded-xl">
              <Link href="/onboarding?new=1">
                <Plus className="size-4" />
                Tambah Bisnis
              </Link>
            </Button>
          }
        />
      </FadeIn>

      {/* Active Business Identity Bar */}
      <FadeIn delay={0.03}>
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/25">
                <Building2 className="size-5" />
              </span>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-foreground sm:text-lg">{tenant.business.name}</h2>
                  <Badge variant="outline" className="border-primary/40 bg-primary/12 text-primary">
                    {category.label}
                  </Badge>
                  <Badge variant="outline" className="border-glass-border text-muted-foreground">
                    <ShieldCheck className="mr-1 size-3 text-emerald-300" />
                    {tenant.role.name}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Globe className="size-3.5 text-primary" />
                    {tenant.business.currency} · {tenant.business.timezone}
                  </span>
                  {tenant.branch && (
                    <span className="inline-flex items-center gap-1">
                      <Store className="size-3.5 text-primary" />
                      {tenant.branch.name}
                    </span>
                  )}
                  {tenant.business.address && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5 text-primary" />
                      {tenant.business.address}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <span className="rounded-xl border border-glass-border bg-white/[0.03] px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
              slug: {tenant.business.slug}
            </span>
          </div>
        </Card>
      </FadeIn>

      {/* 4 Primary KPI StatCards (never populated with fake numbers) */}
      <FadeIn delay={0.06} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Revenue"
          value={metrics.totalRevenue !== null ? formatCurrency(metrics.totalRevenue, tenant.business.currency) : null}
          icon={Wallet}
          hint="Menunggu transaksi penjualan pertama"
        />
        <StatCard
          label="Total Transactions"
          value={metrics.totalTransactions !== null ? metrics.totalTransactions.toLocaleString("id-ID") : null}
          icon={Receipt}
          hint={`Belum ada ${category.orderTerm.toLowerCase()} tercatat`}
        />
        <StatCard
          label="Total Products"
          value={metrics.totalProducts !== null ? metrics.totalProducts.toLocaleString("id-ID") : null}
          icon={Package}
          hint={`Katalog ${category.catalogTerm.toLowerCase()} belum dibuat`}
        />
        <StatCard
          label="Total Customers"
          value={metrics.totalCustomers !== null ? metrics.totalCustomers.toLocaleString("id-ID") : null}
          icon={Users}
          hint={`Belum ada data ${category.customerTerm.toLowerCase()}`}
        />
      </FadeIn>

      {/* Live Branch Inventory Health Strip (Phase 7) */}
      <FadeIn delay={0.08} className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Total Stock Items"
          value={inventory.configuredProducts > 0 ? inventory.totalStockItems.toLocaleString("id-ID") : null}
          icon={Boxes}
          hint={
            inventory.configuredProducts > 0
              ? `${inventory.configuredProducts} produk terkonfigurasi di cabang aktif`
              : "Atur stok awal di menu Inventory"
          }
        />
        <StatCard
          label="Low Stock Products"
          value={inventory.configuredProducts > 0 ? inventory.lowStockProducts.toLocaleString("id-ID") : null}
          icon={AlertTriangle}
          hint={inventory.lowStockProducts > 0 ? "Perlu segera restock" : "Tidak ada produk stok menipis"}
        />
        <StatCard
          label="Out of Stock Products"
          value={inventory.configuredProducts > 0 ? inventory.outOfStockProducts.toLocaleString("id-ID") : null}
          icon={PackageX}
          hint={inventory.outOfStockProducts > 0 ? "Produk habis di cabang aktif" : "Tidak ada produk habis"}
        />
      </FadeIn>

      {/* Vertical-Aware Live Metrics (Phase 8) */}
      {verticalSummary && verticalSummary.items.length > 0 && (
        <FadeIn delay={0.085}>
          <Card className="p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">{verticalSummary.title}</h3>
              <Badge variant="outline" className="border-primary/35 bg-primary/10 text-[11px] text-primary">
                Vertical Live Data
              </Badge>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {verticalSummary.items.map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-glass-border bg-white/[0.03] px-4 py-3"
                >
                  <div className="text-xs text-muted-foreground">{item.label}</div>
                  <div className="mt-1 text-2xl font-bold text-foreground">
                    {item.value.toLocaleString("id-ID")}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">{item.hint}</div>
                </div>
              ))}
            </div>
          </Card>
        </FadeIn>
      )}

      {/* Revenue Chart + Sales Overview */}
      <FadeIn delay={0.09} className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <RevenueChart
            data={overview.revenueSeries}
            currency={tenant.business.currency}
            branchName={tenant.branch?.name}
          />
        </div>
        <div className="lg:col-span-4">
          <SalesOverview
            businessType={tenant.business.business_type}
            currency={tenant.business.currency}
            averageOrderValue={salesOverview.averageOrderValue}
            completedOrders={salesOverview.completedOrders}
            grossMarginPercent={salesOverview.grossMarginPercent}
            activeBranchesCount={workspace.activeBranchesCount}
            activeMembersCount={workspace.activeMembersCount}
          />
        </div>
      </FadeIn>

      {/* Recent Transactions + Top Selling Products */}
      <FadeIn delay={0.12} className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <RecentTransactions
            transactions={overview.recentTransactions}
            currency={tenant.business.currency}
            orderTerm={category.orderTerm}
          />
        </div>
        <div className="lg:col-span-5">
          <TopProducts
            products={overview.topProducts}
            currency={tenant.business.currency}
            catalogTerm={category.catalogTerm}
          />
        </div>
      </FadeIn>

      {/* Role Permissions Summary + User Profile Management */}
      <FadeIn delay={0.15} className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-base">Hak Akses &amp; Keamanan Multi-Tenant</CardTitle>
            <CardDescription>
              Navigasi dan query dashboard difilter otomatis berdasarkan peran <strong>{tenant.role.name}</strong> dan
              divalidasi oleh PostgreSQL Row-Level Security (RLS).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {tenant.permissions.map((perm) => (
                <Badge
                  key={perm}
                  variant="outline"
                  className="border-glass-border bg-white/[0.03] font-mono text-[11px]"
                >
                  {perm}
                </Badge>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Total peran terdaftar di bisnis ini: <strong className="text-foreground">{workspace.activeRolesCount}</strong> ·
              Cabang aktif: <strong className="text-foreground">{workspace.activeBranchesCount}</strong>
            </p>
          </CardContent>
        </Card>

        <div id="profile-settings" className="scroll-mt-24 lg:col-span-5">
          <ProfileCard
            email={user.email}
            initialFullName={user.fullName}
            initialPhone={user.phone}
          />
        </div>
      </FadeIn>
    </div>
  );
}
