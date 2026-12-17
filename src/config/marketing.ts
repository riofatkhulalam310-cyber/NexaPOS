import {
  BarChart3,
  Boxes,
  Bot,
  Building2,
  Car,
  Layers,
  Lock,
  Receipt,
  Scissors,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Sparkles,
  Store,
  UserCog,
  Users,
  UtensilsCrossed,
  Wallet,
  Warehouse,
  type LucideIcon,
} from "lucide-react";

export type MarketingNavItem = {
  id: string;
  label: string;
  href: string;
};

export const MARKETING_NAV: readonly MarketingNavItem[] = [
  { id: "home", label: "Home", href: "#home" },
  { id: "features", label: "Features", href: "#features" },
  { id: "solutions", label: "Solutions", href: "#solutions" },
  { id: "pricing", label: "Pricing", href: "#pricing" },
  { id: "about", label: "About", href: "#about" },
] as const;

export type FeatureItem = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  accentTag: string;
  /** Span two columns on large screens for bento rhythm. */
  featured?: boolean;
};

export const CORE_FEATURES: readonly FeatureItem[] = [
  {
    id: "smart-pos",
    title: "Smart POS",
    description: "Kelola transaksi penjualan dengan cepat dan praktis.",
    icon: Receipt,
    accentTag: "Fast Checkout",
    featured: true,
  },
  {
    id: "inventory",
    title: "Inventory Management",
    description: "Pantau stok produk dan pergerakan persediaan.",
    icon: Boxes,
    accentTag: "Real-Time Stock",
  },
  {
    id: "customers",
    title: "Customer Management",
    description: "Kelola pelanggan, riwayat transaksi, dan loyalitas.",
    icon: Users,
    accentTag: "CRM & Loyalty",
  },
  {
    id: "employees",
    title: "Employee Management",
    description: "Kelola karyawan, akses, dan aktivitas operasional.",
    icon: UserCog,
    accentTag: "Role-Based Access",
  },
  {
    id: "financial",
    title: "Financial Reports",
    description: "Pantau pendapatan, pengeluaran, dan keuntungan.",
    icon: Wallet,
    accentTag: "Cashflow Clarity",
  },
  {
    id: "analytics",
    title: "Business Analytics",
    description: "Pahami performa bisnis melalui data dan grafik.",
    icon: BarChart3,
    accentTag: "Visual Metrics",
  },
  {
    id: "multi-branch",
    title: "Multi-Branch Management",
    description: "Kelola beberapa cabang dalam satu platform.",
    icon: Building2,
    accentTag: "Unified Outlets",
  },
  {
    id: "ai-assistant",
    title: "AI Business Assistant",
    description: "Dapatkan insight bisnis berdasarkan data operasional.",
    icon: Bot,
    accentTag: "Intelligent Insights",
    featured: true,
  },
] as const;

export type SolutionVisualId =
  | "food_beverage"
  | "retail_grocery"
  | "laundry"
  | "barbershop_salon"
  | "automotive"
  | "wholesale";

export type BusinessSolution = {
  id: SolutionVisualId;
  category: string;
  targets: string;
  description: string;
  features: readonly string[];
  workflowNote: string;
  icon: LucideIcon;
  accentFrom: string;
  accentTo: string;
};

export const BUSINESS_SOLUTIONS: readonly BusinessSolution[] = [
  {
    id: "food_beverage",
    category: "Food & Beverage",
    targets: "Restaurant · Cafe · Cloud Kitchen · Bakery",
    description:
      "Percepat layanan meja, takeaway, dan pesanan harian dengan alur kasir dan dapur yang tersinkronisasi.",
    features: [
      "Manajemen meja, dine-in, & takeaway",
      "Varian menu, modifier, & paket bundling",
      "Pemantauan bahan baku & stok harian",
      "Ringkasan shift kasir & metode pembayaran",
    ],
    workflowNote: "Cocok untuk restoran, kedai kopi, bistro, dan usaha kuliner multi-gerai.",
    icon: UtensilsCrossed,
    accentFrom: "#1EC1CB",
    accentTo: "#38BDF8",
  },
  {
    id: "retail_grocery",
    category: "Retail & Grocery",
    targets: "Retail Store · Minimarket · Grocery · Boutique",
    description:
      "Kelola ribuan SKU, pencarian produk instan, dan perputaran barang dagangan dengan presisi tinggi.",
    features: [
      "Katalog multi-kategori & pencarian SKU cepat",
      "Peringatan stok menipis & histori restock",
      "Harga satuan, promo, & diskon bertingkat",
      "Profil pelanggan tetap & riwayat belanja",
    ],
    workflowNote: "Dirancang untuk toko ritel modern, kelontong, minimarket, dan specialty store.",
    icon: ShoppingBag,
    accentFrom: "#34D399",
    accentTo: "#1EC1CB",
  },
  {
    id: "laundry",
    category: "Laundry",
    targets: "Laundry Kiloan · Dry Clean · Shoe & Bag Care",
    description:
      "Lacak setiap cucian dari penerimaan, proses pencucian, hingga siap diambil pelanggan tanpa tertukar.",
    features: [
      "Pencatatan order per kilogram atau per potong",
      "Status pengerjaan: Diterima, Proses, Siap Ambil",
      "Estimasi selesai & catatan khusus pakaian",
      "Riwayat langganan & paket cuci berkala",
    ],
    workflowNote: "Ideal untuk laundry kiloan, dry cleaning premium, hingga perawatan sepatu.",
    icon: Shirt,
    accentFrom: "#60A5FA",
    accentTo: "#818CF8",
  },
  {
    id: "barbershop_salon",
    category: "Barbershop & Salon",
    targets: "Barbershop · Hair & Beauty Salon · Nail Studio",
    description:
      "Padukan layanan treatment, penugasan stylist/kapster, dan penjualan produk perawatan dalam satu layar.",
    features: [
      "Katalog jasa layanan & durasi treatment",
      "Pencatatan stylist/kapster per transaksi",
      "Penjualan produk retail perawatan (pomade, serum)",
      "Preferensi pelanggan & histori kunjungan",
    ],
    workflowNote: "Dibangun untuk barbershop modern, salon kecantikan, spa, dan studio estetika.",
    icon: Scissors,
    accentFrom: "#C084FC",
    accentTo: "#F472B6",
  },
  {
    id: "automotive",
    category: "Automotive",
    targets: "Bengkel · Car Wash · Detailing · Tire & Parts Shop",
    description:
      "Satukan biaya jasa servis, pemakaian suku cadang, dan histori perawatan kendaraan pelanggan.",
    features: [
      " Work order gabungan jasa servis & sparepart",
      "Catatan nomor polisi & riwayat servis kendaraan",
      "Kontrol stok oli, ban, & komponen habis pakai",
      "Laporan performa teknisi & margin suku cadang",
    ],
    workflowNote: "Mendukung bengkel motor/mobil, auto detailing, car wash, dan toko onderdil.",
    icon: Car,
    accentFrom: "#FBBF24",
    accentTo: "#F97316",
  },
  {
    id: "wholesale",
    category: "Wholesale",
    targets: "Grosir · Distributor · Supplier UMKM · B2B",
    description:
      "Tangani pesanan volume besar, tingkatan harga grosir, dan ketersediaan stok lintas gudang/cabang.",
    features: [
      "Struktur harga bertingkat berdasarkan kuantitas",
      "Manajemen pelanggan bisnis / reseller tetap",
      "Pemantauan stok gudang & mutasi antar cabang",
      "Rekapitulasi faktur & analitik margin volume",
    ],
    workflowNote: "Optimal untuk pedagang grosir, agen distribusi, dan pemasok B2B.",
    icon: Warehouse,
    accentFrom: "#2DD4BF",
    accentTo: "#7C8CFF",
  },
] as const;

export type TrustPillar = {
  id: string;
  title: string;
  description: string;
  detail: string;
  icon: LucideIcon;
};

export const TRUST_PILLARS: readonly TrustPillar[] = [
  {
    id: "tenant-isolation",
    title: "Isolasi Data Multi-Tenant Ketat",
    description:
      "Setiap bisnis memiliki ruang kerja terpisah dengan perlindungan otorisasi langsung di level database.",
    detail: "Row-Level Security Architecture",
    icon: ShieldCheck,
  },
  {
    id: "rbac-security",
    title: "Kontrol Akses Berbasis Peran",
    description:
      "Atur hak akses terperinci mulai dari Owner, Admin, Manager, hingga Cashier sesuai tanggung jawab tim.",
    detail: "Granular Role Permissions",
    icon: Lock,
  },
  {
    id: "intuitive-ux",
    title: "Antarmuka Cepat & Mudah Dipelajari",
    description:
      "Dirancang agar staf kasir maupun pemilik usaha dapat langsung beroperasi tanpa pelatihan teknis rumit.",
    detail: "Zero-Clutter Modern UI",
    icon: Sparkles,
  },
  {
    id: "multi-vertical",
    title: "Adaptif untuk Berbagai Kategori Usaha",
    description:
      "Mendukung transaksi produk fisik, jasa layanan, maupun kombinasi keduanya dalam satu ekosistem terpadu.",
    detail: "9+ Business Verticals",
    icon: Layers,
  },
] as const;

export const TARGET_BUSINESS_BADGES: readonly { label: string; icon: LucideIcon }[] = [
  { label: "Restaurant", icon: UtensilsCrossed },
  { label: "Cafe", icon: Store },
  { label: "Retail Store", icon: ShoppingBag },
  { label: "Grocery", icon: Boxes },
  { label: "Laundry", icon: Shirt },
  { label: "Barbershop", icon: Scissors },
  { label: "Salon", icon: Sparkles },
  { label: "Automotive", icon: Car },
  { label: "Wholesale", icon: Warehouse },
  { label: "Other Businesses", icon: Building2 },
] as const;
