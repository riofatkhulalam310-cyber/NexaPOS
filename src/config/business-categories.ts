import type { BusinessType } from "@/types/database";

export type CategoryDashboardProfile = {
  value: BusinessType;
  label: string;
  headline: string;
  /** Operational focus tailored specifically to this business vertical. */
  operationalFocus: readonly string[];
  /** Unit terminology used in KPI hints & empty states. */
  catalogTerm: string;
  orderTerm: string;
  customerTerm: string;
  accentHex: string;
};

/**
 * Modular per-category dashboard configuration.
 * Ensures each business vertical sees terminology and upcoming module highlights
 * tailored strictly to its own operations — never cluttered with unrelated verticals.
 */
export const BUSINESS_CATEGORY_PROFILES: Record<BusinessType, CategoryDashboardProfile> = {
  food_beverage: {
    value: "food_beverage",
    label: "Food & Beverage",
    headline: "Kontrol kasir, menu harian, dan alur pesanan kuliner.",
    operationalFocus: ["Dine-in & Takeaway Orders", "Menu Variants & Modifiers", "Daily Ingredient Stock"],
    catalogTerm: "Menu & Item",
    orderTerm: "Pesanan",
    customerTerm: "Pelanggan",
    accentHex: "#1EC1CB",
  },
  retail: {
    value: "retail",
    label: "Retail",
    headline: "Kelola katalog SKU, stok rak, dan transaksi toko ritel.",
    operationalFocus: ["Fast SKU Checkout", "Low-Stock Alerts", "Promo & Tiered Discounts"],
    catalogTerm: "Produk SKU",
    orderTerm: "Transaksi",
    customerTerm: "Pelanggan",
    accentHex: "#34D399",
  },
  grocery: {
    value: "grocery",
    label: "Grocery",
    headline: "Pantau perputaran barang harian dan stok kebutuhan pokok.",
    operationalFocus: ["High-Volume Checkout", "Stock Movement & Restock", "Unit & Pack Pricing"],
    catalogTerm: "Barang Dagangan",
    orderTerm: "Struk Belanja",
    customerTerm: "Pelanggan",
    accentHex: "#2DD4BF",
  },
  laundry: {
    value: "laundry",
    label: "Laundry",
    headline: "Lacak order kiloan, satuan, dan status pengerjaan cucian.",
    operationalFocus: ["Per-Kg & Per-Piece Orders", "Wash / Ready Status Tracking", "Pickup Reminders"],
    catalogTerm: "Layanan Cuci",
    orderTerm: "Nota Cucian",
    customerTerm: "Pelanggan",
    accentHex: "#60A5FA",
  },
  barbershop: {
    value: "barbershop",
    label: "Barbershop",
    headline: "Satukan layanan potong rambut, komisi kapster, dan produk grooming.",
    operationalFocus: ["Service Menu & Barber Assignment", "Grooming Product Add-ons", "Repeat Visit History"],
    catalogTerm: "Layanan & Produk",
    orderTerm: "Kunjungan",
    customerTerm: "Klien",
    accentHex: "#A78BFA",
  },
  salon: {
    value: "salon",
    label: "Salon",
    headline: "Kelola treatment kecantikan, jadwal stylist, dan penjualan produk perawatan.",
    operationalFocus: ["Treatment Packages & Stylist", "Retail Beauty Products", "Client Preferences"],
    catalogTerm: "Treatment & Produk",
    orderTerm: "Sesi Layanan",
    customerTerm: "Klien",
    accentHex: "#F472B6",
  },
  automotive: {
    value: "automotive",
    label: "Automotive",
    headline: "Integrasikan work order jasa servis, suku cadang, dan histori kendaraan.",
    operationalFocus: ["Service & Sparepart Work Orders", "Vehicle Plate History", "Parts Inventory"],
    catalogTerm: "Jasa & Sparepart",
    orderTerm: "Work Order",
    customerTerm: "Pemilik Kendaraan",
    accentHex: "#FBBF24",
  },
  wholesale: {
    value: "wholesale",
    label: "Wholesale",
    headline: "Kendalikan pesanan volume besar, harga bertingkat, dan stok lintas cabang.",
    operationalFocus: ["Tiered Bulk Pricing", "B2B Reseller Accounts", "Warehouse Stock Control"],
    catalogTerm: "SKU Grosir",
    orderTerm: "Faktur Grosir",
    customerTerm: "Reseller / B2B",
    accentHex: "#38BDF8",
  },
  other: {
    value: "other",
    label: "Other Businesses",
    headline: "Kelola katalog produk/jasa, pelanggan, dan transaksi bisnis secara fleksibel.",
    operationalFocus: ["Universal POS Checkout", "Flexible Catalog", "Multi-Branch Operations"],
    catalogTerm: "Produk / Jasa",
    orderTerm: "Transaksi",
    customerTerm: "Pelanggan",
    accentHex: "#1EC1CB",
  },
};

export function getCategoryProfile(type: BusinessType): CategoryDashboardProfile {
  return BUSINESS_CATEGORY_PROFILES[type] ?? BUSINESS_CATEGORY_PROFILES.other;
}
