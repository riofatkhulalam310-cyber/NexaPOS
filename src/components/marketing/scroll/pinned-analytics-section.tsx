"use client";

import { ArrowUpRight, BarChart3, Layers, ShieldCheck, TrendingUp } from "lucide-react";
import { useRef } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { gsap, GSAP_MM, useGSAP } from "@/lib/gsap";

const DEMO_ANALYTICS_DATA = [
  { month: "Jan", revenue: 32, expense: 19 },
  { month: "Feb", revenue: 41, expense: 22 },
  { month: "Mar", revenue: 39, expense: 21 },
  { month: "Apr", revenue: 54, expense: 25 },
  { month: "Mei", revenue: 63, expense: 27 },
  { month: "Jun", revenue: 78, expense: 31 },
];

const INSIGHT_CARDS = [
  {
    label: "Sales Comparison",
    value: "Period vs Period",
    hint: "Bandingkan hari, minggu, bulan, atau rentang kustom",
    icon: TrendingUp,
  },
  {
    label: "Product Ranking",
    value: "Snapshot Accurate",
    hint: "Histori terjaga walau harga atau nama produk berubah",
    icon: BarChart3,
  },
  {
    label: "Branch BI",
    value: "Cross-Branch",
    hint: "Ranking cabang tervalidasi RBAC & akses cabang",
    icon: Layers,
  },
  {
    label: "CSV Export",
    value: "Tenant Scoped",
    hint: "Export laporan penjualan, produk, stok & keuangan",
    icon: ShieldCheck,
  },
];

export function PinnedAnalyticsSection() {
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
            end: "+=165%",
            pin: true,
            scrub: 1.4,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });

        tl.to(".anl-bg-tint", { opacity: 1, duration: 0.6 }, 0)
          .from(".anl-headline", { opacity: 0, y: 26, duration: 0.3 }, 0.05)
          .from(".anl-chart-card", { opacity: 0, y: 50, scale: 0.94, duration: 0.5 }, 0.2)
          .from(".anl-kpi", { opacity: 0, x: 36, stagger: 0.12, duration: 0.4 }, 0.35);
      });

      mm.add(GSAP_MM.tablet, () => {
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: "+=90%",
            pin: true,
            scrub: 1,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });

        tl.to(".anl-bg-tint", { opacity: 1, duration: 0.5 }, 0)
          .from(".anl-chart-card", { opacity: 0, y: 30, duration: 0.4 }, 0.1)
          .from(".anl-kpi", { opacity: 0, y: 20, stagger: 0.08, duration: 0.35 }, 0.25);
      });

      mm.add(GSAP_MM.mobile, () => {
        gsap.from(".anl-kpi", {
          opacity: 0,
          y: 20,
          stagger: 0.08,
          duration: 0.45,
          scrollTrigger: { trigger: sectionRef.current, start: "top 80%", once: true },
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
      {/* Navy-to-dark-cyan background transition */}
      <div
        aria-hidden="true"
        className="anl-bg-tint pointer-events-none absolute inset-0 -z-10 opacity-0"
        style={{
          background:
            "linear-gradient(160deg, rgba(28,28,40,0.9) 0%, rgba(15,44,54,0.82) 55%, rgba(28,28,40,0.95) 100%)",
        }}
      />

      <div className="mx-auto w-full max-w-7xl px-5 sm:px-6">
        <div className="anl-headline mx-auto max-w-3xl text-center">
          <span className="inline-block rounded-full border border-[#1EC1CB]/35 bg-[#1EC1CB]/10 px-3.5 py-1 text-[11px] font-semibold tracking-widest text-[#7FE6EC] uppercase">
            Business Intelligence
          </span>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl">
            Understand Your Business.{" "}
            <span className="text-gradient-animated">Make Better Decisions.</span>
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-[#A1A1B5] sm:text-base">
            Analitik real-time berbasis PostgreSQL — dari tren penjualan hingga profitabilitas cabang.
          </p>
        </div>

        <div className="mt-10 grid items-center gap-6 lg:grid-cols-12">
          {/* Recharts Analytics Preview */}
          <div className="anl-chart-card glass-strong rounded-3xl border border-white/15 bg-[#1C1C28]/85 p-6 lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-white">Revenue vs Expenses</h3>
                <p className="text-xs text-[#A1A1B5]">Simulasi visualisasi Recharts (Demo Preview Data)</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                <ArrowUpRight className="size-3.5" /> Demo Preview
              </span>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={DEMO_ANALYTICS_DATA}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="month" stroke="#A1A1B5" fontSize={11} />
                  <YAxis stroke="#A1A1B5" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#1C1C28",
                      border: "1px solid rgba(255,255,255,0.15)",
                      borderRadius: "12px",
                      color: "#fff",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="revenue" name="Revenue (Demo)" fill="#1EC1CB" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="expense" name="Expenses (Demo)" fill="#7C8CFF" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 4 Insight Cards */}
          <div className="grid gap-3.5 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
            {INSIGHT_CARDS.map(({ label, value, hint, icon: Icon }) => (
              <div
                key={label}
                className="anl-kpi glass flex items-start gap-3.5 rounded-2xl border border-white/12 bg-white/[0.05] p-4"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#1EC1CB]/30 bg-[#1EC1CB]/12 text-[#1EC1CB]">
                  <Icon className="size-5" />
                </span>
                <div>
                  <div className="text-[11px] font-medium text-[#1EC1CB] uppercase">{label}</div>
                  <div className="text-base font-semibold text-white">{value}</div>
                  <div className="mt-0.5 text-xs text-[#A1A1B5]">{hint}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
