"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Boxes,
  CheckCircle2,
  LayoutDashboard,
  Minus,
  Plus,
  ShoppingCart,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import * as React from "react";

import { DecodeMarker } from "@/components/marketing/animations/decode-marker";
import { SplitReveal } from "@/components/marketing/animations/split-reveal";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/format";

const OVERVIEW_BARS = [
  { day: "Sen", pct: 58, amount: "Rp6,2 jt" },
  { day: "Sel", pct: 66, amount: "Rp7,1 jt" },
  { day: "Rab", pct: 62, amount: "Rp6,7 jt" },
  { day: "Kam", pct: 78, amount: "Rp8,4 jt" },
  { day: "Jum", pct: 88, amount: "Rp9,6 jt" },
  { day: "Sab", pct: 100, amount: "Rp11,2 jt" },
  { day: "Min", pct: 91, amount: "Rp10,1 jt" },
] as const;

const INVENTORY_ROWS = [
  { sku: "INV-0101", name: "Arabica House Blend 1Kg", category: "Bahan Baku", stock: 34, min: 15, status: "Optimal" },
  { sku: "INV-0108", name: "Fresh Milk Full Cream 1L", category: "Dairy", stock: 9, min: 12, status: "Low Stock" },
  { sku: "INV-0204", name: "Paper Cup 12oz + Lid (50pcs)", category: "Packaging", stock: 48, min: 20, status: "Optimal" },
  { sku: "INV-0311", name: "Caramel Syrup Bottle 750ml", category: "Flavour", stock: 6, min: 8, status: "Low Stock" },
] as const;

const POS_CATALOG = [
  { id: "p1", name: "Cappuccino Hot", price: 28_000, tag: "Coffee" },
  { id: "p2", name: "Matcha Oatmilk", price: 34_000, tag: "Signature" },
  { id: "p3", name: "Chicken Truffle Toast", price: 42_000, tag: "Food" },
  { id: "p4", name: "Lemon Earl Grey", price: 26_000, tag: "Tea" },
] as const;

function DashboardOverviewPanel() {
  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="grid gap-3 sm:grid-cols-3 lg:col-span-12">
        <div className="rounded-2xl border border-glass-border bg-[#1C1C28]/75 p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Pendapatan Minggu Ini</span>
            <Wallet className="size-4 text-primary" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-foreground">Rp59.300.000</p>
          <p className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-300">
            <ArrowUpRight className="size-3.5" /> +14.8% dibanding minggu lalu
          </p>
        </div>

        <div className="rounded-2xl border border-glass-border bg-[#1C1C28]/75 p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total Transaksi Selesai</span>
            <ShoppingCart className="size-4 text-primary" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-foreground">1.284 Order</p>
          <p className="mt-1 text-xs text-muted-foreground">Nilai rata-rata struk Rp46.180</p>
        </div>

        <div className="rounded-2xl border border-glass-border bg-[#1C1C28]/75 p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Pelanggan Terdaftar</span>
            <Users className="size-4 text-primary" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-foreground">412 Member</p>
          <p className="mt-1 text-xs text-primary">38% repeat order aktif</p>
        </div>
      </div>

      {/* Weekly Bar Chart rendered with clean React/CSS */}
      <div className="rounded-2xl border border-glass-border bg-[#1C1C28]/75 p-5 lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-foreground">Tren Penjualan 7 Hari Terakhir</p>
            <p className="text-xs text-muted-foreground">Agregasi lintas cabang (Ilustrasi UI)</p>
          </div>
          <Badge variant="outline" className="border-primary/30 bg-primary/10 text-primary">
            Live Preview Component
          </Badge>
        </div>

        <div className="mt-6 grid h-44 grid-cols-7 items-end gap-2.5 sm:gap-4">
          {OVERVIEW_BARS.map((bar) => (
            <div key={bar.day} className="group flex h-full flex-col items-center justify-end gap-2">
              <span className="font-mono text-[10px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
                {bar.amount}
              </span>
              <div className="flex h-32 w-full items-end rounded-xl bg-white/[0.04] p-1">
                <div
                  style={{ height: `${bar.pct}%` }}
                  className="w-full rounded-lg bg-gradient-to-t from-primary/50 via-primary to-[#7fe6ec] transition-all duration-300 group-hover:brightness-110"
                />
              </div>
              <span className="text-xs font-medium text-muted-foreground">{bar.day}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Branch Status Summary */}
      <div className="flex flex-col justify-between rounded-2xl border border-glass-border bg-[#1C1C28]/75 p-5 lg:col-span-4">
        <div>
          <p className="text-sm font-semibold text-foreground">Performa Cabang</p>
          <p className="text-xs text-muted-foreground">Kontribusi omzet per lokasi</p>
          <ul className="mt-4 space-y-3.5">
            {[
              { branch: "Cabang Senopati", share: 48, amount: "Rp28,4 jt" },
              { branch: "Cabang Kemang", share: 33, amount: "Rp19,6 jt" },
              { branch: "Cabang BSD", share: 19, amount: "Rp11,3 jt" },
            ].map((b) => (
              <li key={b.branch} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-foreground">{b.branch}</span>
                  <span className="font-mono text-muted-foreground">{b.amount}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${b.share}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-4 rounded-xl border border-glass-border bg-white/[0.03] px-3 py-2 text-[11px] text-muted-foreground">
          Seluruh cabang terisolasi per bisnis dengan kontrol akses staf masing-masing.
        </p>
      </div>
    </div>
  );
}

function PosInterfacePanel() {
  const [quantities, setQuantities] = React.useState<Record<string, number>>({
    p1: 1,
    p2: 2,
    p3: 1,
  });

  const adjust = (id: string, delta: number) => {
    setQuantities((prev) => {
      const next = Math.max(0, (prev[id] ?? 0) + delta);
      return { ...prev, [id]: next };
    });
  };

  const total = POS_CATALOG.reduce((sum, item) => sum + item.price * (quantities[item.id] ?? 0), 0);

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
        {POS_CATALOG.map((item) => {
          const qty = quantities[item.id] ?? 0;
          return (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-glass-border bg-[#1C1C28]/75 p-4"
            >
              <div>
                <Badge variant="outline" className="border-glass-border text-[10px] text-primary">
                  {item.tag}
                </Badge>
                <p className="mt-2 text-sm font-semibold text-foreground">{item.name}</p>
                <p className="mt-0.5 font-mono text-xs text-muted-foreground">{formatCurrency(item.price)}</p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-glass-border pt-3">
                <span className="text-xs text-muted-foreground">Kuantitas</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => adjust(item.id, -1)}
                    aria-label={`Kurangi ${item.name}`}
                    className="grid size-7 place-items-center rounded-lg border border-glass-border bg-white/[0.04] text-foreground transition-colors hover:border-primary/50"
                  >
                    <Minus className="size-3.5" />
                  </button>
                  <span className="w-5 text-center font-mono text-xs font-semibold">{qty}</span>
                  <button
                    type="button"
                    onClick={() => adjust(item.id, 1)}
                    aria-label={`Tambah ${item.name}`}
                    className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground"
                  >
                    <Plus className="size-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col justify-between rounded-2xl border border-glass-border bg-[#1C1C28]/85 p-5 lg:col-span-5">
        <div>
          <div className="flex items-center justify-between border-b border-glass-border pb-3">
            <p className="text-sm font-semibold text-foreground">Ringkasan Kasir Cepat</p>
            <span className="font-mono text-xs text-primary">QRIS / Tunai</span>
          </div>
          <ul className="mt-3 space-y-2.5 text-xs">
            {POS_CATALOG.filter((i) => (quantities[i.id] ?? 0) > 0).map((i) => (
              <li key={i.id} className="flex items-center justify-between">
                <span className="text-foreground/90">
                  {quantities[i.id]}x {i.name}
                </span>
                <span className="font-mono text-foreground">{formatCurrency(i.price * (quantities[i.id] ?? 0))}</span>
              </li>
            ))}
            {total === 0 && (
              <li className="py-6 text-center text-muted-foreground">
                Tambahkan item di sebelah kiri untuk melihat kalkulasi instan.
              </li>
            )}
          </ul>
        </div>

        <div className="mt-5 space-y-3 border-t border-glass-border pt-4">
          <div className="flex items-center justify-between text-sm font-semibold">
            <span>Total Pembayaran</span>
            <span className="font-mono text-lg text-primary">{formatCurrency(total)}</span>
          </div>
          <div className="flex items-center justify-center gap-2 rounded-xl bg-primary/15 py-2.5 text-xs font-medium text-primary">
            <CheckCircle2 className="size-4" />
            Kalkulasi Real-Time Tanpa Reload
          </div>
        </div>
      </div>
    </div>
  );
}

function InventoryPanel() {
  const [filter, setFilter] = React.useState<"all" | "low">("all");
  const rows = filter === "low" ? INVENTORY_ROWS.filter((r) => r.status === "Low Stock") : INVENTORY_ROWS;

  return (
    <div className="rounded-2xl border border-glass-border bg-[#1C1C28]/75 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
        <div>
          <p className="text-sm font-semibold text-foreground">Kontrol Persediaan &amp; Peringatan Minimum</p>
          <p className="text-xs text-muted-foreground">Deteksi dini bahan baku atau produk yang mendekati batas aman</p>
        </div>
        <div className="flex items-center gap-1.5 rounded-xl border border-glass-border bg-[#252535] p-1">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={cn(
              "rounded-lg px-3 py-1 text-xs font-medium transition-colors",
              filter === "all" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            Semua ({INVENTORY_ROWS.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("low")}
            className={cn(
              "rounded-lg px-3 py-1 text-xs font-medium transition-colors",
              filter === "low" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            Stok Menipis (2)
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[540px] text-left text-xs">
          <thead>
            <tr className="border-y border-glass-border text-[11px] text-muted-foreground uppercase">
              <th className="py-2.5 pr-4 font-medium">SKU</th>
              <th className="py-2.5 pr-4 font-medium">Nama Item</th>
              <th className="py-2.5 pr-4 font-medium">Kategori</th>
              <th className="py-2.5 pr-4 font-medium">Stok Saat Ini</th>
              <th className="py-2.5 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-glass-border">
            {rows.map((row) => {
              const isLow = row.status === "Low Stock";
              return (
                <tr key={row.sku} className="transition-colors hover:bg-white/[0.02]">
                  <td className="py-3 pr-4 font-mono text-muted-foreground">{row.sku}</td>
                  <td className="py-3 pr-4 font-medium text-foreground">{row.name}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{row.category}</td>
                  <td className="py-3 pr-4 font-mono">
                    <span className={cn("font-semibold", isLow ? "text-amber-300" : "text-foreground")}>
                      {row.stock}
                    </span>{" "}
                    <span className="text-muted-foreground">/ min {row.min}</span>
                  </td>
                  <td className="py-3">
                    {isLow ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] text-amber-300">
                        <AlertTriangle className="size-3" /> Perlu Restock
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-[11px] text-emerald-300">
                        <CheckCircle2 className="size-3" /> Optimal
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FinancialAnalyticsPanel() {
  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="space-y-4 rounded-2xl border border-glass-border bg-[#1C1C28]/75 p-5 lg:col-span-7">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-foreground">Ringkasan Laba Rugi Operasional</p>
            <p className="text-xs text-muted-foreground">Rekonsiliasi pemasukan, HPP, dan beban operasional</p>
          </div>
          <TrendingUp className="size-5 text-primary" />
        </div>

        <div className="space-y-3 pt-2">
          {[
            { label: "Pendapatan Kotor (Gross Sales)", amount: "Rp84.500.000", pct: 100, color: "bg-primary" },
            { label: "Harga Pokok Penjualan (COGS)", amount: "Rp33.800.000", pct: 40, color: "bg-indigo-400" },
            { label: "Biaya Operasional Cabang", amount: "Rp18.200.000", pct: 22, color: "bg-amber-400" },
            { label: "Estimasi Laba Bersih (Net Profit)", amount: "Rp32.500.000", pct: 38, color: "bg-emerald-400" },
          ].map((item) => (
            <div key={item.label} className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">{item.label}</span>
                <span className="font-mono font-semibold text-foreground">{item.amount}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                <div className={cn("h-full rounded-full", item.color)} style={{ width: `${item.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col justify-between rounded-2xl border border-glass-border bg-[#1C1C28]/75 p-5 lg:col-span-5">
        <div>
          <p className="text-sm font-semibold text-foreground">Distribusi Metode Pembayaran</p>
          <p className="text-xs text-muted-foreground">Proporsi kanal transaksi non-tunai &amp; tunai</p>

          <div className="mt-5 space-y-3">
            {[
              { channel: "QRIS Dinamis", share: "54%", amount: "Rp45,6 jt" },
              { channel: "Kartu Debit / Kredit", share: "27%", amount: "Rp22,8 jt" },
              { channel: "Tunai (Cash Drawer)", share: "19%", amount: "Rp16,1 jt" },
            ].map((c) => (
              <div
                key={c.channel}
                className="flex items-center justify-between rounded-xl border border-glass-border bg-[#252535]/70 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-medium text-foreground">{c.channel}</p>
                  <p className="text-[11px] text-muted-foreground">{c.amount}</p>
                </div>
                <span className="rounded-lg bg-primary/15 px-2.5 py-1 font-mono font-semibold text-primary">
                  {c.share}
                </span>
              </div>
            ))}
          </div>
        </div>

        <p className="mt-4 text-[11px] text-muted-foreground">
          * Angka pada showcase merupakan simulasi komponen UI interaktif untuk mendemonstrasikan tata letak NexaPOS.
        </p>
      </div>
    </div>
  );
}

const SHOWCASE_TABS = [
  { id: "overview", label: "Dashboard Overview", icon: LayoutDashboard },
  { id: "pos", label: "POS Interface", icon: ShoppingCart },
  { id: "inventory", label: "Inventory Management", icon: Boxes },
  { id: "analytics", label: "Financial Analytics", icon: BarChart3 },
] as const;

export function ProductShowcaseSection() {
  const [activeTab, setActiveTab] = React.useState<string>("overview");

  return (
    <section id="showcase" className="relative scroll-mt-24 py-20 sm:py-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <DecodeMarker text="INTERACTIVE PRODUCT SHOWCASE" />
          <SplitReveal
            as="h2"
            className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl"
          >
            Rasakan pengalaman ruang kerja NexaPOS secara langsung
          </SplitReveal>
          <p className="mt-4 text-base text-muted-foreground sm:text-lg">
            Jelajahi empat tampilan inti platform. Seluruh panel dibangun menggunakan komponen antarmuka responsif
            NexaPOS.
          </p>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-12">
          <div className="flex justify-center">
            <TabsList className="flex w-full max-w-3xl flex-wrap justify-center bg-[#252535]/80">
              {SHOWCASE_TABS.map((tab) => {
                const Icon = tab.icon;
                return (
                  <TabsTrigger key={tab.id} value={tab.id} className="flex-1 sm:flex-initial">
                    <Icon className="size-4" />
                    <span>{tab.label}</span>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </div>

          <div className="glass-strong mt-6 overflow-hidden rounded-3xl border border-glass-border bg-[#252535]/65 p-4 sm:p-7">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: "easeOut" }}
              >
                <TabsContent value="overview" forceMount={activeTab === "overview" ? true : undefined}>
                  {activeTab === "overview" && <DashboardOverviewPanel />}
                </TabsContent>
                <TabsContent value="pos" forceMount={activeTab === "pos" ? true : undefined}>
                  {activeTab === "pos" && <PosInterfacePanel />}
                </TabsContent>
                <TabsContent value="inventory" forceMount={activeTab === "inventory" ? true : undefined}>
                  {activeTab === "inventory" && <InventoryPanel />}
                </TabsContent>
                <TabsContent value="analytics" forceMount={activeTab === "analytics" ? true : undefined}>
                  {activeTab === "analytics" && <FinancialAnalyticsPanel />}
                </TabsContent>
              </motion.div>
            </AnimatePresence>
          </div>
        </Tabs>
      </div>
    </section>
  );
}
