"use client";

import {
  BarChart3,
  Boxes,
  LayoutDashboard,
  Receipt,
  ShieldCheck,
  ShoppingCart,
  Store,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useRef } from "react";
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  XAxis,
} from "recharts";

import { gsap, GSAP_MM, useGSAP } from "@/lib/gsap";

const DEMO_SERIES = [
  { day: "Sen", val: 38 },
  { day: "Sel", val: 52 },
  { day: "Rab", val: 49 },
  { day: "Kam", val: 68 },
  { day: "Jum", val: 84 },
  { day: "Sab", val: 96 },
  { day: "Min", val: 89 },
];

const SIDEBAR_ITEMS = [
  { label: "Overview", icon: LayoutDashboard, active: true },
  { label: "Point of Sale", icon: ShoppingCart, active: false },
  { label: "Inventory", icon: Boxes, active: false },
  { label: "Finance", icon: Wallet, active: false },
  { label: "Analytics", icon: BarChart3, active: false },
  { label: "Branches", icon: Store, active: false },
];

export function PinnedDashboardSection() {
  const sectionRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(GSAP_MM.desktop, () => {
        const tl = gsap.timeline({
          defaults: { force3D: true },
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: "+=175%",
            pin: true,
            scrub: 1.4,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });

        tl.from(".dash-headline", { opacity: 0, y: 28, duration: 0.3 }, 0)
          .from(".dash-frame", { opacity: 0, y: 90, scale: 0.88, duration: 0.6, ease: "power2.out" }, 0.15)
          .from(".dash-sidebar-item", { opacity: 0, x: -16, stagger: 0.05, duration: 0.25 }, 0.45)
          .from(".dash-chart-reveal", { opacity: 0, scaleY: 0.65, transformOrigin: "bottom", duration: 0.45 }, 0.55)
          .from(".dash-float-left", { opacity: 0, x: -48, y: 20, duration: 0.4 }, 0.65)
          .from(".dash-float-right", { opacity: 0, x: 48, y: -20, duration: 0.4 }, 0.72)
          .to(".dash-frame", { y: -14, duration: 0.4 }, 0.8);
      });

      mm.add(GSAP_MM.tablet, () => {
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: "+=95%",
            pin: true,
            scrub: 1,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });

        tl.from(".dash-headline", { opacity: 0, y: 20, duration: 0.3 }, 0)
          .from(".dash-frame", { opacity: 0, y: 50, scale: 0.94, duration: 0.5 }, 0.15);
      });

      mm.add(GSAP_MM.mobile, () => {
        gsap.from(".dash-frame", {
          opacity: 0,
          y: 28,
          duration: 0.6,
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 80%",
            once: true,
          },
        });
      });
    },
    { scope: sectionRef },
  );

  return (
    <section
      ref={sectionRef}
      className="relative flex min-h-dvh flex-col justify-center overflow-hidden py-20 lg:py-24"
    >
      <div className="mx-auto w-full max-w-7xl px-5 sm:px-6">
        <div className="dash-headline mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1EC1CB]/30 bg-[#1EC1CB]/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#7FE6EC] uppercase">
            Interactive Demo Preview
          </span>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl">
            Your Entire Business.{" "}
            <span className="text-gradient-animated">One Dashboard.</span>
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-[#A1A1B5] sm:text-base">
            Pantau kasir, stok cabang, arus kas, dan laporan performa dalam satu ruang kerja modern yang responsif.
          </p>
        </div>

        {/* Centerpiece Dashboard Showcase */}
        <div className="relative mx-auto mt-10 max-w-5xl">
          {/* Floating KPI Left */}
          <div className="dash-float-left glass-strong absolute top-10 -left-6 z-20 hidden w-56 rounded-2xl border border-[#1EC1CB]/30 bg-[#1C1C28]/90 p-4 shadow-2xl xl:block">
            <div className="flex items-center justify-between text-xs text-[#A1A1B5]">
              <span>Demo Metric · POS Sync</span>
              <Receipt className="size-4 text-[#1EC1CB]" />
            </div>
            <div className="mt-2 text-lg font-bold text-white">Atomic RPC</div>
            <div className="mt-1 text-[11px] text-emerald-300">Stok &amp; transaksi tersinkron otomatis</div>
          </div>

          {/* Floating KPI Right */}
          <div className="dash-float-right glass-strong absolute -right-6 bottom-10 z-20 hidden w-56 rounded-2xl border border-white/15 bg-[#1C1C28]/90 p-4 shadow-2xl xl:block">
            <div className="flex items-center justify-between text-xs text-[#A1A1B5]">
              <span>Multi-Tenant Guard</span>
              <ShieldCheck className="size-4 text-emerald-400" />
            </div>
            <div className="mt-2 text-lg font-bold text-[#1EC1CB]">RLS Active</div>
            <div className="mt-1 text-[11px] text-[#A1A1B5]">Isolasi data per bisnis &amp; cabang</div>
          </div>

          {/* Main Dashboard Shell */}
          <div className="dash-frame glass-strong overflow-hidden rounded-3xl border border-white/15 bg-[#1C1C28]/90 shadow-[0_32px_90px_-24px_rgba(0,0,0,0.85)] will-change-transform">
            {/* Window Top Bar */}
            <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-5 py-3">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-rose-400/80" />
                <span className="size-2.5 rounded-full bg-amber-400/80" />
                <span className="size-2.5 rounded-full bg-emerald-400/80" />
                <span className="ml-3 font-mono text-xs text-[#A1A1B5]">
                  nexapos.app / dashboard
                </span>
              </div>
              <span className="rounded-full border border-[#1EC1CB]/30 bg-[#1EC1CB]/10 px-2.5 py-0.5 text-[10px] font-medium text-[#7FE6EC]">
                Demo Preview Data
              </span>
            </div>

            <div className="grid md:grid-cols-12">
              {/* Mocked NexaPOS Sidebar */}
              <div className="hidden border-r border-white/10 bg-white/[0.02] p-4 md:col-span-3 md:block">
                <div className="mb-4 text-xs font-semibold tracking-wider text-white">NexaPOS</div>
                <div className="space-y-1">
                  {SIDEBAR_ITEMS.map(({ label, icon: Icon, active }) => (
                    <div
                      key={label}
                      className={`dash-sidebar-item flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs ${
                        active
                          ? "border border-[#1EC1CB]/30 bg-[#1EC1CB]/15 font-medium text-white"
                          : "text-[#A1A1B5]"
                      }`}
                    >
                      <Icon className={`size-3.5 ${active ? "text-[#1EC1CB]" : "text-[#A1A1B5]"}`} />
                      {label}
                    </div>
                  ))}
                </div>
              </div>

              {/* Main Content Preview */}
              <div className="space-y-4 p-5 md:col-span-9">
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                    <div className="text-[11px] text-[#A1A1B5]">Revenue (Demo)</div>
                    <div className="mt-1 text-base font-bold text-white sm:text-lg">Rp48,2 Jt</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                    <div className="text-[11px] text-[#A1A1B5]">Orders (Demo)</div>
                    <div className="mt-1 text-base font-bold text-[#1EC1CB] sm:text-lg">642</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                    <div className="text-[11px] text-[#A1A1B5]">Branches</div>
                    <div className="mt-1 flex items-center gap-1 text-base font-bold text-emerald-300 sm:text-lg">
                      3 Aktif <TrendingUp className="size-3.5" />
                    </div>
                  </div>
                </div>

                {/* Recharts Demo Preview Chart */}
                <div className="dash-chart-reveal rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-white">Tren Penjualan Mingguan (Demo Preview)</span>
                    <span className="text-[#1EC1CB]">Recharts Live Component</span>
                  </div>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={DEMO_SERIES}>
                        <XAxis dataKey="day" stroke="#A1A1B5" fontSize={11} />
                        <Area
                          type="monotone"
                          dataKey="val"
                          stroke="#1EC1CB"
                          strokeWidth={2}
                          fill="#1EC1CB"
                          fillOpacity={0.22}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
