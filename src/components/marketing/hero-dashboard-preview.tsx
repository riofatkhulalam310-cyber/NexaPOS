"use client";

import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  CreditCard,
  Plus,
  QrCode,
  Receipt,
  Search,
  Sparkles,
  Store,
  TrendingUp,
  Wallet,
} from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/utils/format";

type DemoMenuItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  accent: string;
};

const DEMO_ITEMS: readonly DemoMenuItem[] = [
  { id: "esp", name: "Signature Iced Latte", category: "Beverage", price: 28_000, stock: 42, accent: "from-cyan-400/25 to-teal-500/10" },
  { id: "crs", name: "Butter Almond Croissant", category: "Pastry", price: 24_000, stock: 18, accent: "from-amber-400/25 to-orange-500/10" },
  { id: "mch", name: "Uji Matcha Cream", category: "Beverage", price: 32_000, stock: 29, accent: "from-emerald-400/25 to-teal-500/10" },
  { id: "snd", name: "Smoked Beef Panini", category: "Kitchen", price: 45_000, stock: 14, accent: "from-indigo-400/25 to-purple-500/10" },
  { id: "cbl", name: "Cold Brew Tonic", category: "Beverage", price: 30_000, stock: 31, accent: "from-sky-400/25 to-cyan-500/10" },
  { id: "brw", name: "Dark Fudge Brownie", category: "Pastry", price: 22_000, stock: 25, accent: "from-pink-400/25 to-rose-500/10" },
];

const PAYMENT_METHODS = [
  { id: "qris", label: "QRIS", icon: QrCode },
  { id: "card", label: "Card", icon: CreditCard },
  { id: "cash", label: "Cash", icon: Wallet },
] as const;

/**
 * Interactive POS & Operations cockpit preview rendered strictly with React components.
 * Clicking any product adds it to the live demo receipt so visitors feel the speed of NexaPOS.
 */
export function HeroDashboardPreview() {
  const reducedMotion = useReducedMotion();
  const [cart, setCart] = React.useState<Record<string, number>>({
    esp: 2,
    crs: 1,
    mch: 1,
  });
  const [payment, setPayment] = React.useState<(typeof PAYMENT_METHODS)[number]["id"]>("qris");

  const addItem = (id: string) => {
    setCart((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
  };

  const cartRows = DEMO_ITEMS.filter((item) => (cart[item.id] ?? 0) > 0).map((item) => ({
    ...item,
    qty: cart[item.id] ?? 0,
  }));

  const subtotal = cartRows.reduce((acc, item) => acc + item.price * item.qty, 0);
  const tax = Math.round(subtotal * 0.11);
  const total = subtotal + tax;

  return (
    <div className="relative mx-auto mt-14 max-w-6xl">
      {/* Ambient radial lighting behind frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-6 -top-10 -bottom-10 -z-10 rounded-[36px] bg-gradient-to-b from-primary/20 via-[#7c8cff]/10 to-transparent blur-3xl"
      />

      {/* Main application window */}
      <div className="glass-strong relative overflow-hidden rounded-[26px] border border-glass-border bg-[#202030]/85 shadow-[0_32px_90px_-20px_rgba(0,0,0,0.85)]">
        {/* Window top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-glass-border bg-[#1C1C28]/70 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="size-2.5 rounded-full bg-rose-400/75" />
              <span className="size-2.5 rounded-full bg-amber-400/75" />
              <span className="size-2.5 rounded-full bg-emerald-400/75" />
            </div>
            <div className="hidden h-4 w-px bg-glass-border sm:block" />
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Store className="size-3.5 text-primary" />
              <span className="font-medium text-foreground">Kopi Ruang Teduh — Cabang Senopati</span>
              <Badge variant="outline" className="hidden border-primary/30 bg-primary/10 text-[10px] text-primary sm:inline-flex">
                Interactive Preview
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-0.5 text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              Shift Kasir #02
            </span>
            <span className="hidden font-mono sm:inline">POS · v1.0 UI</span>
          </div>
        </div>

        {/* Workspace body */}
        <div className="grid gap-4 p-4 sm:p-6 lg:grid-cols-12">
          {/* Left: Product Grid + Mini KPI Strip */}
          <div className="space-y-4 lg:col-span-7">
            {/* Mini KPI row */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-glass-border bg-[#252535]/75 p-3">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>Omzet Shift</span>
                  <TrendingUp className="size-3.5 text-primary" />
                </div>
                <p className="mt-1 font-mono text-sm font-semibold text-foreground sm:text-base">Rp4.820.000</p>
                <p className="text-[10px] text-emerald-300">+18.4% vs kemarin</p>
              </div>
              <div className="rounded-xl border border-glass-border bg-[#252535]/75 p-3">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>Order Aktif</span>
                  <Receipt className="size-3.5 text-primary" />
                </div>
                <p className="mt-1 font-mono text-sm font-semibold text-foreground sm:text-base">64 Struk</p>
                <p className="text-[10px] text-muted-foreground">Rata-rata 42 dtk/order</p>
              </div>
              <div className="rounded-xl border border-glass-border bg-[#252535]/75 p-3">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>Stok Aman</span>
                  <Boxes className="size-3.5 text-primary" />
                </div>
                <p className="mt-1 font-mono text-sm font-semibold text-foreground sm:text-base">98.2%</p>
                <p className="text-[10px] text-amber-300">2 item perlu restock</p>
              </div>
            </div>

            {/* Search bar hint */}
            <div className="flex items-center justify-between rounded-xl border border-glass-border bg-[#1C1C28]/65 px-3.5 py-2.5 text-xs text-muted-foreground">
              <span className="flex items-center gap-2">
                <Search className="size-3.5 text-primary" />
                Klik item di bawah untuk simulasi tambah ke keranjang kasir
              </span>
              <span className="hidden rounded-md border border-glass-border bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                6 SKU
              </span>
            </div>

            {/* Interactive catalog cards */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {DEMO_ITEMS.map((item) => {
                const count = cart[item.id] ?? 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addItem(item.id)}
                    className="group relative flex flex-col justify-between rounded-xl border border-glass-border bg-[#252535]/70 p-3 text-left transition-all hover:-translate-y-0.5 hover:border-primary/45 hover:bg-[#252535] focus-visible:ring-2 focus-visible:ring-ring outline-none"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={cn(
                          "inline-flex rounded-lg bg-gradient-to-br px-2 py-0.5 text-[10px] font-medium text-foreground/90",
                          item.accent,
                        )}
                      >
                        {item.category}
                      </span>
                      {count > 0 ? (
                        <span className="grid size-5 place-items-center rounded-full bg-primary font-mono text-[10px] font-bold text-primary-foreground">
                          {count}
                        </span>
                      ) : (
                        <span className="grid size-5 place-items-center rounded-full border border-glass-border text-muted-foreground transition-colors group-hover:border-primary group-hover:text-primary">
                          <Plus className="size-3" />
                        </span>
                      )}
                    </div>
                    <div className="mt-3">
                      <p className="line-clamp-1 text-xs font-medium text-foreground">{item.name}</p>
                      <div className="mt-1 flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-primary">
                          {formatCurrency(item.price)}
                        </span>
                        <span className="text-[10px] text-muted-foreground">Stok {item.stock}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Live Order Ticket */}
          <div className="flex flex-col justify-between rounded-2xl border border-glass-border bg-[#1C1C28]/80 p-4 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between border-b border-glass-border pb-3">
                <div>
                  <p className="text-xs font-semibold text-foreground">Current Ticket · #NXP-204</p>
                  <p className="text-[11px] text-muted-foreground">Dine-in · Meja 07 · Pelanggan Member</p>
                </div>
                <button
                  type="button"
                  onClick={() => setCart({ esp: 1, crs: 1 })}
                  className="rounded-lg border border-glass-border px-2 py-1 text-[10px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                >
                  Reset
                </button>
              </div>

              <ul className="mt-3 max-h-44 space-y-2 overflow-y-auto pr-1 scrollbar-thin">
                {cartRows.map((row) => (
                  <li
                    key={row.id}
                    className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{row.name}</p>
                      <p className="font-mono text-[10px] text-muted-foreground">
                        {row.qty} &times; {formatCurrency(row.price)}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-foreground">
                      {formatCurrency(row.price * row.qty)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-4 space-y-3 border-t border-glass-border pt-3">
              {/* Payment Method Selector */}
              <div className="grid grid-cols-3 gap-1.5">
                {PAYMENT_METHODS.map((m) => {
                  const Icon = m.icon;
                  const active = payment === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPayment(m.id)}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-medium transition-all",
                        active
                          ? "border-primary/50 bg-primary/15 text-primary"
                          : "border-glass-border bg-white/[0.02] text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Icon className="size-3.5" />
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>PPN (11%)</span>
                  <span className="font-mono">{formatCurrency(tax)}</span>
                </div>
                <div className="flex justify-between pt-1 text-sm font-semibold text-foreground">
                  <span>Total Tagihan</span>
                  <span className="font-mono text-primary">{formatCurrency(total)}</span>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-primary px-3.5 py-2.5 text-xs font-semibold text-primary-foreground shadow-glow">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-4" />
                  Siap Bayar ({payment.toUpperCase()})
                </span>
                <span className="font-mono">{formatCurrency(total)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Glass Card — Top Left */}
      <motion.div
        animate={reducedMotion ? undefined : { y: [0, -6, 0] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
        className="glass-strong pointer-events-none -top-6 -left-5 hidden items-center gap-3 rounded-2xl border border-glass-border bg-[#252535]/90 px-4 py-3 xl:absolute xl:flex"
      >
        <span className="grid size-9 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
          <ArrowUpRight className="size-4" />
        </span>
        <div>
          <p className="text-[11px] text-muted-foreground">Multi-Branch Sync</p>
          <p className="text-xs font-semibold text-foreground">3 Cabang Terhubung Real-Time</p>
        </div>
      </motion.div>

      {/* Floating Glass Card — Bottom Right */}
      <motion.div
        animate={reducedMotion ? undefined : { y: [0, 6, 0] }}
        transition={{ duration: 6.2, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
        className="glass-strong pointer-events-none -right-5 -bottom-6 hidden items-center gap-3 rounded-2xl border border-glass-border bg-[#252535]/90 px-4 py-3 xl:absolute xl:flex"
      >
        <span className="grid size-9 place-items-center rounded-xl bg-primary/15 text-primary">
          <Sparkles className="size-4" />
        </span>
        <div>
          <p className="text-[11px] text-muted-foreground">AI Business Insight</p>
          <p className="text-xs font-semibold text-foreground">Peak hour pukul 18:30 – 20:30</p>
        </div>
      </motion.div>
    </div>
  );
}
