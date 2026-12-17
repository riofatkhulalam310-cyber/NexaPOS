"use client";

import {
  BarChart3,
  Boxes,
  GitBranch,
  ShoppingCart,
  Users,
  Wallet,
} from "lucide-react";
import { useRef } from "react";

import { gsap, GSAP_MM, useGSAP } from "@/lib/gsap";

const PLATFORM_FEATURES = [
  {
    title: "Smart POS",
    description: "Transaksi kasir cepat, validasi harga di server, struk digital, dan proteksi anti-duplikasi.",
    icon: ShoppingCart,
    tag: "Core Checkout",
  },
  {
    title: "Inventory Management",
    description: "Stok terpisah per cabang, mutasi otomatis saat penjualan, low-stock alert, dan transfer antarcabang.",
    icon: Boxes,
    tag: "Stock Engine",
  },
  {
    title: "Finance Management",
    description: "Pemasukan, pengeluaran teraudit, arus kas tunai vs non-tunai, laporan laba rugi, dan pengadaan PO.",
    icon: Wallet,
    tag: "Accounting",
  },
  {
    title: "Customer Management",
    description: "Direktori pelanggan lintas kategori, tipe harga khusus, catatan preferensi, dan riwayat order.",
    icon: Users,
    tag: "CRM Ready",
  },
  {
    title: "Business Analytics",
    description: "Grafik penjualan harian hingga bulanan, ranking produk, performa cabang, dan export CSV.",
    icon: BarChart3,
    tag: "BI Insights",
  },
  {
    title: "Multi-Branch Management",
    description: "Kelola banyak bisnis dan cabang dalam satu akun dengan isolasi Row-Level Security penuh.",
    icon: GitBranch,
    tag: "Multi-Tenant",
  },
];

export function PinnedPlatformSection() {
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
            end: "+=180%",
            pin: true,
            scrub: 1.4,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });

        tl.from(".plat-bg-shift", { opacity: 0, scale: 0.9, duration: 0.4 }, 0)
          .from(".plat-headline-word", { opacity: 0, y: 28, stagger: 0.08, duration: 0.35 }, 0.05)
          .from(".plat-subtitle", { opacity: 0, y: 18, duration: 0.3 }, 0.25)
          .from(
            ".plat-card",
            {
              opacity: 0,
              y: 44,
              scale: 0.94,
              stagger: 0.14,
              duration: 0.45,
              ease: "power2.out",
            },
            0.35,
          )
          .to(".plat-bg-shift", { x: 40, opacity: 0.95, duration: 0.5 }, 0.6);
      });

      mm.add(GSAP_MM.tablet, () => {
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: "+=100%",
            pin: true,
            scrub: 1,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });

        tl.from(".plat-headline-word", { opacity: 0, y: 20, stagger: 0.06, duration: 0.3 }, 0)
          .from(".plat-card", { opacity: 0, y: 28, scale: 0.96, stagger: 0.1, duration: 0.4 }, 0.2);
      });

      mm.add(GSAP_MM.mobile, () => {
        gsap.from(".plat-card", {
          opacity: 0,
          y: 24,
          stagger: 0.08,
          duration: 0.5,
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
      id="features"
      className="relative flex min-h-dvh scroll-mt-20 flex-col justify-center overflow-hidden py-20 lg:py-24"
    >
      {/* Shifting background glow */}
      <div
        aria-hidden="true"
        className="plat-bg-shift pointer-events-none absolute top-1/2 left-1/2 -z-10 h-[520px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-70"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(30,193,203,0.16) 0%, rgba(37,37,53,0.35) 52%, rgba(28,28,40,0) 78%)",
        }}
      />

      <div className="mx-auto w-full max-w-7xl px-5 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-block rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1 text-[11px] font-semibold tracking-widest text-[#1EC1CB] uppercase">
            Unified Operating System
          </span>

          <h2 className="mt-5 text-3xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
            <span className="plat-headline-word mr-[0.25em] inline-block text-white">Everything</span>
            <span className="plat-headline-word mr-[0.25em] inline-block text-white">Your</span>
            <span className="plat-headline-word text-gradient-animated mr-[0.25em] inline-block">
              Business
            </span>
            <span className="plat-headline-word text-gradient-animated inline-block">Needs.</span>
          </h2>

          <p className="plat-subtitle mx-auto mt-4 max-w-2xl text-sm text-[#A1A1B5] sm:text-base">
            Enam modul inti yang saling terhubung secara real-time di atas arsitektur PostgreSQL multi-tenant.
          </p>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PLATFORM_FEATURES.map(({ title, description, icon: Icon, tag }) => (
            <div
              key={title}
              className="plat-card glass group rounded-2xl border border-white/12 bg-white/[0.05] p-6 transition-colors hover:border-[#1EC1CB]/40 will-change-transform"
            >
              <div className="flex items-center justify-between">
                <span className="grid size-11 place-items-center rounded-xl border border-[#1EC1CB]/30 bg-[#1EC1CB]/12 text-[#1EC1CB] transition-transform duration-300 group-hover:scale-105">
                  <Icon className="size-5" />
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-medium text-[#A1A1B5]">
                  {tag}
                </span>
              </div>
              <h3 className="mt-5 text-lg font-semibold text-white">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#A1A1B5]">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
