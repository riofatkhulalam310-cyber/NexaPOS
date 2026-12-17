import "server-only";

import { PERMISSIONS } from "@/config/permissions";
import {
  executeAllowlistedTool,
  type AiToolKey,
} from "@/features/ai/tools/business-tools";
import { resolveAnalyticsDateRange } from "@/features/analytics/lib/date-range";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";
import type { TenantContext } from "@/types/tenant";
import { formatCurrency } from "@/utils/format";

export type AiConversationRow = Tables<"ai_conversations">;
export type AiMessageRow = Tables<"ai_messages">;

export type BusinessInsightCard = {
  id: string;
  domain: "Sales" | "Inventory" | "Financial" | "Customer" | "Vertical";
  title: string;
  summary: string;
  period: string;
  source: string;
  limitation: string | null;
  severity: "info" | "warning" | "positive";
};

export async function listUserConversations(
  businessId: string,
  userId: string,
): Promise<AiConversationRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_conversations")
    .select("*")
    .eq("business_id", businessId)
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(30);

  return data ?? [];
}

export async function listConversationMessages(
  businessId: string,
  conversationId: string,
): Promise<AiMessageRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_messages")
    .select("*")
    .eq("business_id", businessId)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(100);

  return data ?? [];
}

export async function getAutomatedBusinessInsights(
  tenant: TenantContext,
  preset?: string | null,
): Promise<{
  periodLabel: string;
  insights: BusinessInsightCard[];
  recentUsageCount: number;
}> {
  const range = resolveAnalyticsDateRange(preset || "this_month");
  const periodLabel = `${range.from} s/d ${range.to}`;
  const cur = tenant.business.currency;
  const perms = tenant.permissions;

  const candidateTools: AiToolKey[] = [];
  if (perms.includes(PERMISSIONS.ANALYTICS_SALES_VIEW) || perms.includes(PERMISSIONS.ANALYTICS_VIEW)) {
    candidateTools.push("revenue_summary");
  }
  if (perms.includes(PERMISSIONS.ANALYTICS_INVENTORY_VIEW) || perms.includes(PERMISSIONS.INVENTORY_VIEW)) {
    candidateTools.push("inventory_health");
  }
  if (perms.includes(PERMISSIONS.ANALYTICS_FINANCIAL_VIEW) || perms.includes(PERMISSIONS.FINANCE_VIEW)) {
    candidateTools.push("financial_summary");
  }
  if (perms.includes(PERMISSIONS.ANALYTICS_CUSTOMERS_VIEW) || perms.includes(PERMISSIONS.CUSTOMERS_VIEW)) {
    candidateTools.push("customer_summary");
  }
  candidateTools.push("vertical_summary");

  const supabase = await createClient();
  const [results, usageRes] = await Promise.all([
    Promise.all(candidateTools.map((t) => executeAllowlistedTool(t, tenant, range))),
    supabase
      .from("ai_usage_logs")
      .select("id", { count: "exact", head: true })
      .eq("business_id", tenant.business.id),
  ]);

  const insights: BusinessInsightCard[] = [];

  for (const res of results) {
    if (res.status !== "ok") continue;
    const d = res.data;

    if (res.tool === "revenue_summary") {
      const rev = Number(d.paidRevenue ?? 0);
      const tx = Number(d.paidTransactions ?? 0);
      insights.push({
        id: "sales-insight",
        domain: "Sales",
        title: tx > 0 ? "Performa Penjualan Periode Berjalan" : "Belum Ada Penjualan Lunas",
        summary:
          tx > 0
            ? `Total omzet POS lunas mencapai ${formatCurrency(rev, cur)} dari ${tx} transaksi (${d.revenueGrowthLabel}).`
            : `Belum tercatat transaksi POS berstatus lunas pada periode ${periodLabel}.`,
        period: periodLabel,
        source: res.source,
        limitation: res.limitations?.[0] ?? null,
        severity: tx > 0 ? "positive" : "info",
      });
    } else if (res.tool === "inventory_health") {
      const low = Number(d.lowStockCount ?? 0);
      const out = Number(d.outOfStockCount ?? 0);
      insights.push({
        id: "inventory-insight",
        domain: "Inventory",
        title: low + out > 0 ? "Perhatian: Stok Menipis / Habis" : "Kondisi Persediaan Stabil",
        summary:
          low + out > 0
            ? `Terdapat ${low} produk mendekati batas minimum dan ${out} produk habis di cabang aktif dari total ${d.totalStockUnits} unit stok.`
            : `Total ${d.totalStockUnits} unit stok aktif tersedia tanpa peringatan stok rendah atau habis.`,
        period: periodLabel,
        source: res.source,
        limitation: res.limitations?.[0] ?? null,
        severity: low + out > 0 ? "warning" : "positive",
      });
    } else if (res.tool === "financial_summary") {
      const exp = Number(d.totalExpenses ?? 0);
      const topCats = (Array.isArray(d.topExpenseCategories) ? d.topExpenseCategories : []) as {
        name: string;
        total: number;
      }[];
      const topCat = topCats[0];
      insights.push({
        id: "financial-insight",
        domain: "Financial",
        title: topCat ? `Pengeluaran Terbesar: ${topCat.name}` : "Ringkasan Keuangan & Arus Kas",
        summary: topCat
          ? `Total pengeluaran tercatat ${formatCurrency(exp, cur)}, dengan porsi terbesar pada kategori ${topCat.name} (${formatCurrency(topCat.total, cur)}). Saldo kas penutup: ${formatCurrency(Number(d.closingCashBalance ?? 0), cur)}.`
          : `Total pengeluaran tercatat ${formatCurrency(exp, cur)} dan saldo kas tunai penutup ${formatCurrency(Number(d.closingCashBalance ?? 0), cur)}.`,
        period: periodLabel,
        source: res.source,
        limitation: res.limitations?.[0] ?? null,
        severity: exp > Number(d.totalRevenue ?? 0) ? "warning" : "info",
      });
    } else if (res.tool === "customer_summary") {
      const total = Number(d.totalCustomers ?? 0);
      const rep = Number(d.repeatCustomersCount ?? 0);
      insights.push({
        id: "customer-insight",
        domain: "Customer",
        title: "Aktivitas & Retensi Pelanggan",
        summary: `Terdapat ${total} pelanggan terdaftar (+${d.newCustomersInPeriod} baru periode ini), ${d.activeCustomersInPeriod} pelanggan aktif, dan ${rep} repeat customers.`,
        period: periodLabel,
        source: res.source,
        limitation: res.limitations?.[0] ?? null,
        severity: rep > 0 ? "positive" : "info",
      });
    } else if (res.tool === "vertical_summary") {
      const vert = d.vertical as { title?: string; metrics?: { label: string; value: string }[] } | null;
      if (vert?.metrics?.length) {
        insights.push({
          id: "vertical-insight",
          domain: "Vertical",
          title: vert.title ?? `Ringkasan ${tenant.business.business_type}`,
          summary: vert.metrics.map((m) => `${m.label}: ${m.value}`).join(" · "),
          period: periodLabel,
          source: res.source,
          limitation: null,
          severity: "info",
        });
      }
    }
  }

  return {
    periodLabel,
    insights,
    recentUsageCount: usageRes.count ?? 0,
  };
}
