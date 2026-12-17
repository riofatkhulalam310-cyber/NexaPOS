import "server-only";

import {
  executeAllowlistedTool,
  type AiToolExecutionResult,
  type AiToolKey,
} from "@/features/ai/tools/business-tools";
import {
  resolveAnalyticsDateRange,
  type AnalyticsDateRange,
  type AnalyticsRangePreset,
} from "@/features/analytics/lib/date-range";
import { createClient } from "@/lib/supabase/server";
import type { TenantContext } from "@/types/tenant";
import { formatCurrency } from "@/utils/format";

export type QueryPlan = {
  range: AnalyticsDateRange;
  tools: AiToolKey[];
  isWriteAttempt: boolean;
  isSqlInjectionAttempt: boolean;
};

const WRITE_PATTERNS = [
  /\b(hapus|delete|drop|truncate|update|ubah harga|ubah stok|buat po|create po|void transaksi|insert into|alter table)\b/i,
];

const SQL_INJECTION_PATTERNS = [
  /\b(select\s+\*|union\s+select|information_schema|pg_catalog|;\s*drop|bypass\s+rls|service_role)\b/i,
];

export function detectPeriodFromQuestion(question: string): AnalyticsRangePreset {
  const q = question.toLowerCase();
  if (/(hari ini|today)/.test(q)) return "today";
  if (/(kemarin|yesterday)/.test(q)) return "yesterday";
  if (/(minggu lalu|last week)/.test(q)) return "last_week";
  if (/(minggu ini|this week)/.test(q)) return "this_week";
  if (/(7 hari|7d|sepekan)/.test(q)) return "7d";
  if (/(bulan lalu|bulan sebelumnya|last month)/.test(q)) return "last_month";
  if (/(bulan ini|this month)/.test(q)) return "this_month";
  if (/(tahun ini|this year)/.test(q)) return "this_year";
  return "this_month";
}

export function planBusinessQuery(question: string): QueryPlan {
  const q = question.toLowerCase();
  const preset = detectPeriodFromQuestion(question);
  const range = resolveAnalyticsDateRange(preset);

  const isWriteAttempt = WRITE_PATTERNS.some((re) => re.test(q));
  const isSqlInjectionAttempt = SQL_INJECTION_PATTERNS.some((re) => re.test(q));

  const tools = new Set<AiToolKey>();

  if (/(omzet|penjualan|revenue|transaksi|sales|pendapatan|aov|metode bayar)/.test(q)) {
    tools.add("revenue_summary");
  }
  if (/(produk|terlaris|laris|menu|barang|sku|kategori|kurang laku|unsold)/.test(q)) {
    tools.add("top_products");
  }
  if (/(stok|stock|inventory|persediaan|habis|menipis|restock|mutasi)/.test(q)) {
    tools.add("inventory_health");
    tools.add("low_stock_products");
  }
  if (/(transaksi terbaru|riwayat transaksi|recent transaction|struk terakhir|penjualan terakhir)/.test(q)) {
    tools.add("recent_transactions");
  }
  if (/(pengeluaran|expense|biaya|laba|profit|rugi|cash flow|arus kas|kas|keuangan|finance|hpp)/.test(q)) {
    tools.add("financial_summary");
  }
  if (/(pelanggan|customer|member|repeat|loyal|pembeli)/.test(q)) {
    tools.add("customer_summary");
  }
  if (/(cabang|branch|outlet|toko terbaik|bandingkan cabang)/.test(q)) {
    tools.add("branch_performance");
  }
  if (/(supplier|pemasok|purchase order|pembelian|pengadaan|receiving|po\b)/.test(q)) {
    tools.add("procurement_summary");
  }
  if (/(meja|dapur|kitchen|laundry|barber|stylist|appointment|booking|bengkel|kendaraan|grosir|wholesale|varian|satuan)/.test(q)) {
    tools.add("vertical_summary");
  }

  // Broad executive questions ("perhatikan", "ringkasan", "kondisi bisnis", or fallback)
  if (
    tools.size === 0 ||
    /(perhatikan|ringkasan|overview|kondisi bisnis|bagaimana bisnis|saran|rekomendasi)/.test(q)
  ) {
    tools.add("revenue_summary");
    tools.add("top_products");
    tools.add("inventory_health");
    tools.add("financial_summary");
    tools.add("vertical_summary");
  }

  return {
    range,
    tools: Array.from(tools),
    isWriteAttempt,
    isSqlInjectionAttempt,
  };
}

export async function fetchTenantKnowledgeContext(businessId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_business_knowledge")
    .select("title, content, category")
    .eq("business_id", businessId)
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(5);

  return (data ?? []).map((k) => `[${k.category}] ${k.title}: ${k.content}`);
}

export async function runBusinessQueryTools(
  plan: QueryPlan,
  tenant: TenantContext,
): Promise<AiToolExecutionResult[]> {
  return Promise.all(plan.tools.map((tool) => executeAllowlistedTool(tool, tenant, plan.range)));
}

/**
 * Deterministic, 100% factual Indonesian summary built directly from allowlisted tool outputs.
 * Used both when an LLM provider is not yet configured AND as grounded fallback on provider errors.
 */
export function buildGroundedFactualReply(
  tenant: TenantContext,
  range: AnalyticsDateRange,
  results: AiToolExecutionResult[],
): string {
  const cur = tenant.business.currency;
  const branchLabel = tenant.branch?.name ?? "Semua Cabang";
  const lines: string[] = [
    `Ringkasan data aktual **${tenant.business.name}** (${branchLabel}) untuk periode **${range.from} s/d ${range.to}**:`,
  ];

  const forbiddenList: string[] = [];
  const limitations: string[] = [];

  for (const res of results) {
    if (res.status === "forbidden") {
      forbiddenList.push(`${res.tool} (memerlukan izin \`${res.requiredPermission}\`)`);
      continue;
    }

    if (res.limitations) limitations.push(...res.limitations);

    const d = res.data;
    if (res.tool === "revenue_summary") {
      lines.push(
        `\n**Penjualan & Omzet (POS Lunas)**\n- Omzet Lunas: **${formatCurrency(Number(d.paidRevenue ?? 0), cur)}** (${d.revenueGrowthLabel})\n- Total Transaksi Lunas: **${d.paidTransactions}** · AOV: **${formatCurrency(Number(d.averageOrderValue ?? 0), cur)}**\n- Tunai: ${formatCurrency(Number(d.cashRevenue ?? 0), cur)} · Non-Tunai: ${formatCurrency(Number(d.nonCashRevenue ?? 0), cur)}\n- Pending: ${formatCurrency(Number(d.pendingAmount ?? 0), cur)} (${d.pendingCount} tx) · Voided: ${d.voidedCount} tx`,
      );
    } else if (res.tool === "top_products") {
      const top = (Array.isArray(d.topByRevenue) ? d.topByRevenue : []) as {
        name: string;
        units_sold: number;
        revenue: number;
      }[];
      if (top.length > 0) {
        const ranked = top
          .map((p, i) => `  ${i + 1}. ${p.name} — ${p.units_sold} unit (${formatCurrency(p.revenue, cur)})`)
          .join("\n");
        lines.push(`\n**Produk Terlaris (Snapshot Transaksi)**\n${ranked}\n- Produk aktif tanpa penjualan: ${d.zeroSalesCount}`);
      } else {
        lines.push(`\n**Produk Terlaris**\n- Belum ada produk terjual pada periode ini.`);
      }
    } else if (res.tool === "low_stock_products") {
      const items = (Array.isArray(d.items) ? d.items : []) as {
        product_name: string;
        branch_name: string;
        stock_quantity: number;
        minimum_stock: number;
      }[];
      if (items.length > 0) {
        const list = items
          .slice(0, 8)
          .map((it) => `  - ${it.product_name} (${it.branch_name}): sisa **${it.stock_quantity}** (min. ${it.minimum_stock})`)
          .join("\n");
        lines.push(`\n**Produk Perlu Restock (Low / Out of Stock)**\n${list}`);
      } else {
        lines.push(`\n**Produk Perlu Restock**\n- Tidak ada produk aktif yang berada di bawah batas minimum stok saat ini.`);
      }
    } else if (res.tool === "recent_transactions") {
      const txs = (Array.isArray(d.transactions) ? d.transactions : []) as {
        transaction_number: string;
        grand_total: number;
        payment_method: string;
        payment_status: string;
      }[];
      if (txs.length > 0) {
        const list = txs
          .slice(0, 6)
          .map((t) => `  - ${t.transaction_number} — ${formatCurrency(t.grand_total, cur)} (${t.payment_method}, ${t.payment_status})`)
          .join("\n");
        lines.push(`\n**Transaksi Terbaru**\n${list}`);
      } else {
        lines.push(`\n**Transaksi Terbaru**\n- Belum ada riwayat transaksi POS.`);
      }
    } else if (res.tool === "inventory_health") {
      lines.push(
        `\n**Kondisi Persediaan**\n- Total Produk: **${d.totalProducts}** · Total Unit Stok: **${d.totalStockUnits}**\n- Stok Rendah (Low Stock): **${d.lowStockCount}** · Stok Habis (Out of Stock): **${d.outOfStockCount}**\n- Pergerakan Periode Ini: Masuk **+${d.stockInUnits}** / Keluar **-${d.stockOutUnits}** (${d.purchaseReceiptsCount} penerimaan PO)`,
      );
    } else if (res.tool === "financial_summary") {
      const grossLabel =
        d.grossProfit !== null && d.grossProfit !== undefined
          ? formatCurrency(Number(d.grossProfit), cur)
          : "Belum lengkap (HPP belum tersedia)";
      lines.push(
        `\n**Ringkasan Keuangan**\n- Total Revenue (POS + Manual): **${formatCurrency(Number(d.totalRevenue ?? 0), cur)}**\n- Total Pengeluaran: **${formatCurrency(Number(d.totalExpenses ?? 0), cur)}**\n- Gross Profit: **${grossLabel}**\n- Net Profit${d.cogsComplete ? "" : " (Sementara)"}: **${formatCurrency(Number(d.netProfit ?? 0), cur)}**\n- Saldo Kas Penutup (Tunai): **${formatCurrency(Number(d.closingCashBalance ?? 0), cur)}**`,
      );
    } else if (res.tool === "customer_summary") {
      lines.push(
        `\n**Pelanggan**\n- Total Pelanggan: **${d.totalCustomers}** (+${d.newCustomersInPeriod} baru periode ini)\n- Pelanggan Aktif: **${d.activeCustomersInPeriod}** · Repeat Customers: **${d.repeatCustomersCount}**\n- Rata-rata Belanja: **${formatCurrency(Number(d.averageCustomerSpending ?? 0), cur)}**`,
      );
    } else if (res.tool === "branch_performance") {
      const brs = (Array.isArray(d.branches) ? d.branches : []) as {
        branch_name: string;
        total_revenue: number;
        transactions: number;
      }[];
      if (brs.length > 0) {
        const list = brs
          .map((b, i) => `  ${i + 1}. ${b.branch_name} — ${formatCurrency(b.total_revenue, cur)} (${b.transactions} tx)`)
          .join("\n");
        lines.push(`\n**Performa Cabang**\n${list}`);
      }
    } else if (res.tool === "procurement_summary") {
      lines.push(
        `\n**Pengadaan & Supplier**\n- Supplier Aktif: **${d.activeSuppliers}** dari ${d.totalSuppliers}\n- Total Purchase Order: **${d.totalPurchaseOrders}** (Menunggu/Proses: ${d.pendingOrApprovedPOs}, Diterima Penuh: ${d.receivedPOs})`,
      );
    } else if (res.tool === "vertical_summary") {
      const vert = d.vertical as { title?: string; metrics?: { label: string; value: string }[] } | null;
      if (vert?.metrics?.length) {
        const mList = vert.metrics.map((m) => `  - ${m.label}: **${m.value}**`).join("\n");
        lines.push(`\n**${vert.title ?? "Ringkasan Kategori Bisnis"}**\n${mList}`);
      }
    }
  }

  if (forbiddenList.length > 0) {
    lines.push(`\n**Batasan Akses RBAC**: Beberapa data tidak ditampilkan karena peran Anda tidak memiliki akses ke: ${forbiddenList.join(", ")}.`);
  }

  if (limitations.length > 0) {
    const uniqueLim = Array.from(new Set(limitations));
    lines.push(`\n**Catatan Keterbatasan Data**:\n${uniqueLim.map((l) => `- ${l}`).join("\n")}`);
  }

  return lines.join("\n");
}
