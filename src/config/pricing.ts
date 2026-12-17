/**
 * Centralized subscription pricing configuration for NexaPOS.
 *
 * NOTE:
 * - No real payment gateway is wired in Phase 2.
 * - Plan feature allocations are organized as configurable capability tiers
 *   so product owners can adjust limits/quotas in one place before launch.
 */

export type BillingCycle = "monthly" | "yearly";

export type PricingPlan = {
  id: "basic" | "starter" | "business" | "pro";
  name: string;
  tagline: string;
  /** Base monthly price in IDR. */
  monthlyPriceIdr: number;
  /** Discounted effective monthly price when billed annually (IDR/month). */
  yearlyMonthlyEquivalentIdr: number;
  highlighted?: boolean;
  badge?: string;
  /** Configurable list of capabilities included in this tier. */
  capabilities: readonly string[];
  ctaLabel: string;
};

export const YEARLY_SAVINGS_LABEL = "Hemat ~15%";

export const PRICING_PLANS: readonly PricingPlan[] = [
  {
    id: "basic",
    name: "BASIC",
    tagline: "Fondasi kasir digital praktis untuk usaha rintisan dan gerai tunggal.",
    monthlyPriceIdr: 20_000,
    yearlyMonthlyEquivalentIdr: 17_000,
    capabilities: [
      "Akses Smart POS & pencatatan transaksi harian",
      "Katalog produk & layanan dasar",
      "Ringkasan penjualan harian",
      "Pengaturan profil bisnis tunggal",
    ],
    ctaLabel: "Choose Plan",
  },
  {
    id: "starter",
    name: "STARTER",
    tagline: "Operasional lebih rapi dengan pemantauan stok dan data pelanggan.",
    monthlyPriceIdr: 35_000,
    yearlyMonthlyEquivalentIdr: 29_750,
    capabilities: [
      "Seluruh kapabilitas paket Basic",
      "Inventory Management & pemantauan stok",
      "Customer Management & riwayat transaksi",
      "Laporan keuangan operasional",
    ],
    ctaLabel: "Choose Plan",
  },
  {
    id: "business",
    name: "BUSINESS",
    tagline: "Solusi lengkap untuk bisnis bertumbuh dengan tim dan analitik mendalam.",
    monthlyPriceIdr: 69_000,
    yearlyMonthlyEquivalentIdr: 58_650,
    highlighted: true,
    badge: "Most Popular",
    capabilities: [
      "Seluruh kapabilitas paket Starter",
      "Employee Management & kontrol akses berbasis peran",
      "Business Analytics & visualisasi performa",
      "Dukungan pengelolaan multi-cabang",
    ],
    ctaLabel: "Choose Plan",
  },
  {
    id: "pro",
    name: "PRO",
    tagline: "Skala penuh untuk jaringan usaha multi-cabang dan insight berbasis data.",
    monthlyPriceIdr: 129_000,
    yearlyMonthlyEquivalentIdr: 109_650,
    capabilities: [
      "Seluruh kapabilitas paket Business",
      "Multi-Branch Management terpusat",
      "AI Business Assistant untuk insight operasional",
      "Prioritas pendampingan konfigurasi workspace",
    ],
    ctaLabel: "Choose Plan",
  },
] as const;
