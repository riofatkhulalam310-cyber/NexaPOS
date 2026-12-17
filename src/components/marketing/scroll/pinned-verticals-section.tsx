"use client";

import {
  Briefcase,
  Car,
  Coffee,
  Layers,
  Scissors,
  Shirt,
  ShoppingBag,
  Sparkles,
  Store,
  UtensilsCrossed,
} from "lucide-react";
import { useRef, useState } from "react";

import { gsap, GSAP_MM, useGSAP } from "@/lib/gsap";

const BUSINESS_VERTICALS = [
  {
    name: "Restaurant",
    icon: UtensilsCrossed,
    tagline: "Table Management, QR Ordering & Kitchen Display",
    highlights: ["Manajemen meja & status real-time", "QR menu digital per meja", "Kitchen Display System 3 kolom"],
  },
  {
    name: "Cafe",
    icon: Coffee,
    tagline: "Fast Barista Checkout & Menu Modifiers",
    highlights: ["Order dine-in & takeaway cepat", "Catatan khusus ke dapur/bar", "Sinkronisasi stok bahan otomatis"],
  },
  {
    name: "Retail Store",
    icon: ShoppingBag,
    tagline: "Product Variants, SKU & Barcode Scanner",
    highlights: ["Varian ukuran, warna & model", "Deteksi barcode unik antarkatalog", "Harga khusus per varian"],
  },
  {
    name: "Grocery",
    icon: Store,
    tagline: "Multi-Unit Conversion & Weighable Products",
    highlights: ["Konversi pcs, kg, liter, dus & pack", "Kuantitas desimal produk timbang", "Validasi konversi di server"],
  },
  {
    name: "Laundry",
    icon: Shirt,
    tagline: "Weight-Based Orders & Wash-Iron Tracking",
    highlights: ["Order kiloan & satuan", "Status cuci, kering, setrika & siap", "Audit log setiap perubahan status"],
  },
  {
    name: "Barbershop",
    icon: Scissors,
    tagline: "Barber Scheduling & Conflict-Free Booking",
    highlights: ["Jadwal barber per cabang", "Proteksi anti double-booking di DB", "Integrasi layanan ke POS"],
  },
  {
    name: "Salon",
    icon: Sparkles,
    tagline: "Stylist Appointments & Treatment Packages",
    highlights: ["Katalog treatment & durasi", "Manajemen jadwal stylist", "Riwayat kunjungan pelanggan"],
  },
  {
    name: "Automotive",
    icon: Car,
    tagline: "Vehicle Registry, Spare Parts & Service Orders",
    highlights: ["Database nomor polisi kendaraan", "Gabungan jasa servis & spare parts", "Snapshot harga permanen"],
  },
  {
    name: "Wholesale",
    icon: Layers,
    tagline: "Tiered Minimum-Quantity Pricing Engine",
    highlights: ["Tingkatan harga berdasarkan qty", "Harga khusus pelanggan grosir/VIP", "Resolusi harga otomatis di server"],
  },
  {
    name: "Other Businesses",
    icon: Briefcase,
    tagline: "Flexible Custom Modules & Services",
    highlights: ["Konfigurasi modul sesuai kebutuhan", "Katalog layanan kustom", "Fondasi multi-cabang & finance penuh"],
  },
];

export function PinnedVerticalsSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(GSAP_MM.desktop, () => {
        const tl = gsap.timeline({
          defaults: { force3D: true },
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: "+=200%",
            pin: true,
            scrub: 1.3,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              const idx = Math.min(
                BUSINESS_VERTICALS.length - 1,
                Math.floor(self.progress * BUSINESS_VERTICALS.length),
              );
              setActiveIndex((prev) => (prev === idx ? prev : idx));
            },
          },
        });

        tl.from(".vert-headline", { opacity: 0, y: 24, duration: 0.2 }, 0)
          .from(".vert-pill", { opacity: 0, y: 18, stagger: 0.04, duration: 0.25 }, 0.08)
          .to(".vert-ambient", { x: 60, opacity: 0.9, duration: 0.8 }, 0.15);
      });

      mm.add(GSAP_MM.tablet, () => {
        gsap.from(".vert-pill", {
          opacity: 0,
          y: 16,
          stagger: 0.04,
          duration: 0.4,
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 75%",
            once: true,
          },
        });
      });

      mm.add(GSAP_MM.mobile, () => {
        gsap.from(".vert-pill", {
          opacity: 0,
          y: 14,
          stagger: 0.03,
          duration: 0.35,
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 82%",
            once: true,
          },
        });
      });
    },
    { scope: sectionRef },
  );

  const active = BUSINESS_VERTICALS[activeIndex] ?? BUSINESS_VERTICALS[0]!;
  const ActiveIcon = active.icon;

  return (
    <section
      ref={sectionRef}
      id="solutions"
      className="relative flex min-h-dvh scroll-mt-20 flex-col justify-center overflow-hidden py-20 lg:py-24"
    >
      <div
        aria-hidden="true"
        className="vert-ambient pointer-events-none absolute top-1/2 left-1/3 -z-10 h-[480px] w-[720px] -translate-y-1/2 rounded-full opacity-55"
        style={{
          background:
            "radial-gradient(circle, rgba(30,193,203,0.18) 0%, rgba(28,28,40,0) 70%)",
        }}
      />

      <div className="mx-auto w-full max-w-7xl px-5 sm:px-6">
        <div className="vert-headline mx-auto max-w-3xl text-center">
          <span className="inline-block rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1 text-[11px] font-semibold tracking-widest text-[#1EC1CB] uppercase">
            Universal Vertical Engine
          </span>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl">
            Built for <span className="text-gradient-animated">Every Business.</span>
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-[#A1A1B5] sm:text-base">
            Satu platform yang beradaptasi otomatis mengikuti workflow kategori bisnis Anda. Scroll atau klik kategori di bawah.
          </p>
        </div>

        {/* 10 Vertical Category Pills */}
        <div className="mt-10 flex flex-wrap justify-center gap-2.5">
          {BUSINESS_VERTICALS.map((cat, idx) => {
            const Icon = cat.icon;
            const isActive = idx === activeIndex;
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`vert-pill group inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-medium transition-all duration-300 sm:text-sm ${
                  isActive
                    ? "scale-[1.03] border-[#1EC1CB] bg-[#1EC1CB]/15 text-white shadow-[0_0_24px_-6px_rgba(30,193,203,0.65)]"
                    : "border-white/12 bg-white/[0.04] text-[#A1A1B5] hover:border-white/25 hover:text-white"
                }`}
              >
                <Icon
                  className={`size-4 transition-transform duration-300 group-hover:scale-110 ${
                    isActive ? "text-[#1EC1CB]" : "text-[#A1A1B5]"
                  }`}
                />
                {cat.name}
              </button>
            );
          })}
        </div>

        {/* Active Vertical Spotlight Card */}
        <div className="glass-strong mx-auto mt-8 max-w-3xl rounded-3xl border border-[#1EC1CB]/30 bg-white/[0.06] p-6 transition-all duration-300 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-[#1EC1CB]/35 bg-[#1EC1CB]/15 text-[#1EC1CB]">
                <ActiveIcon className="size-6" />
              </span>
              <div>
                <div className="text-xs font-semibold tracking-wider text-[#1EC1CB] uppercase">
                  Active Category · {String(activeIndex + 1).padStart(2, "0")} / 10
                </div>
                <h3 className="mt-1 text-2xl font-semibold text-white">{active.name}</h3>
                <p className="mt-1 text-sm text-[#A1A1B5]">{active.tagline}</p>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {active.highlights.map((item) => (
              <div
                key={item}
                className="rounded-xl border border-white/10 bg-[#1C1C28]/70 px-3.5 py-3 text-xs text-white/90"
              >
                <span className="mr-2 inline-block size-1.5 rounded-full bg-[#1EC1CB]" />
                {item}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
