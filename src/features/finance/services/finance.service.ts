import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { PaymentMethod, Tables } from "@/types/database";

export type FinanceCategoryRow = Tables<"finance_categories">;

export type DateRangeKey = "today" | "7d" | "month" | "prev_month" | "custom";

export type ResolvedDateRange = {
  preset: DateRangeKey;
  from: string; // YYYY-MM-DD
  to: string;   // YYYY-MM-DD
};

export function resolveDateRange(
  presetParam?: string | null,
  fromParam?: string | null,
  toParam?: string | null,
): ResolvedDateRange {
  const now = new Date();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const todayStr = fmt(now);

  const preset = (["today", "7d", "month", "prev_month", "custom"].includes(presetParam ?? "")
    ? presetParam
    : "month") as DateRangeKey;

  if (preset === "today") {
    return { preset, from: todayStr, to: todayStr };
  }
  if (preset === "7d") {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    return { preset, from: fmt(start), to: todayStr };
  }
  if (preset === "prev_month") {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
    return { preset, from: fmt(start), to: fmt(end) };
  }
  if (preset === "custom" && fromParam && toParam && /^\d{4}-\d{2}-\d{2}$/.test(fromParam) && /^\d{4}-\d{2}-\d{2}$/.test(toParam)) {
    return fromParam <= toParam
      ? { preset, from: fromParam, to: toParam }
      : { preset, from: toParam, to: fromParam };
  }

  // Default: current month
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  return { preset: "month", from: fmt(monthStart), to: todayStr };
}

export type UnifiedIncomeRow = {
  id: string;
  source: "pos_transaction" | "manual";
  reference_number: string;
  tx_date: string;
  amount: number;
  payment_method: PaymentMethod;
  category_name: string;
  notes: string | null;
};

export type ExpenseRowView = {
  id: string;
  tx_date: string;
  amount: number;
  payment_method: PaymentMethod;
  category_id: string | null;
  category_name: string;
  category_color: string;
  supplier_name: string | null;
  notes: string | null;
  attachment_url: string | null;
  is_voided: boolean;
  created_at: string;
};

export type DailyCashPoint = {
  date: string;
  cashIn: number;
  nonCashIn: number;
  cashOut: number;
  nonCashOut: number;
  netCash: number;
};

export type FinanceAnalyticsPayload = {
  range: ResolvedDateRange;
  summary: {
    posRevenue: number;
    manualIncome: number;
    totalRevenue: number;
    totalExpenses: number;
    estimatedCogs: number | null;
    cogsComplete: boolean;
    grossProfit: number | null;
    netProfit: number;
    cashIn: number;
    nonCashIn: number;
    cashOut: number;
    nonCashOut: number;
    openingCashBalance: number;
    closingCashBalance: number;
    outstandingPayments: number;
  };
  dailySeries: DailyCashPoint[];
  expensesByCategory: { name: string; color: string; total: number }[];
  incomeRows: UnifiedIncomeRow[];
  expenseRows: ExpenseRowView[];
  categories: FinanceCategoryRow[];
  suppliers: { id: string; company_name: string }[];
};

export async function getFinanceAnalytics(
  businessId: string,
  branchId: string | null,
  range: ResolvedDateRange,
): Promise<FinanceAnalyticsPayload> {
  const supabase = await createClient();
  const fromIso = `${range.from}T00:00:00.000Z`;
  const toIso = `${range.to}T23:59:59.999Z`;

  let posRangeQ = supabase
    .from("transactions")
    .select("id, transaction_number, grand_total, payment_method, payment_status, created_at")
    .eq("business_id", businessId)
    .gte("created_at", fromIso)
    .lte("created_at", toIso)
    .order("created_at", { ascending: false });

  let posBeforeQ = supabase
    .from("transactions")
    .select("grand_total, payment_method")
    .eq("business_id", businessId)
    .eq("payment_status", "paid")
    .lt("created_at", fromIso);

  let finRangeQ = supabase
    .from("financial_transactions")
    .select("*")
    .eq("business_id", businessId)
    .gte("tx_date", range.from)
    .lte("tx_date", range.to)
    .order("tx_date", { ascending: false })
    .order("created_at", { ascending: false });

  let finBeforeQ = supabase
    .from("financial_transactions")
    .select("tx_type, amount, payment_method, reference_type")
    .eq("business_id", businessId)
    .eq("is_voided", false)
    .lt("tx_date", range.from);

  if (branchId) {
    posRangeQ = posRangeQ.eq("branch_id", branchId);
    posBeforeQ = posBeforeQ.eq("branch_id", branchId);
    finRangeQ = finRangeQ.eq("branch_id", branchId);
    finBeforeQ = finBeforeQ.eq("branch_id", branchId);
  }

  const [posRangeRes, posBeforeRes, finRangeRes, finBeforeRes, catRes, supRes, costRes] =
    await Promise.all([
      posRangeQ,
      posBeforeQ,
      finRangeQ,
      finBeforeQ,
      supabase
        .from("finance_categories")
        .select("*")
        .eq("business_id", businessId)
        .order("type", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("suppliers")
        .select("id, company_name")
        .eq("business_id", businessId)
        .eq("is_active", true)
        .order("company_name", { ascending: true }),
      supabase
        .from("product_cost_history")
        .select("product_id, unit_cost, quantity")
        .eq("business_id", businessId),
    ]);

  const categories = catRes.data ?? [];
  const suppliers = supRes.data ?? [];
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const supMap = new Map(suppliers.map((s) => [s.id, s.company_name]));

  // Opening cash balance strictly from `cash` transactions BEFORE range.from (no double count)
  let openingCashBalance = 0;
  for (const t of posBeforeRes.data ?? []) {
    if (t.payment_method === "cash") openingCashBalance += Number(t.grand_total);
  }
  for (const f of finBeforeRes.data ?? []) {
    if (f.payment_method !== "cash") continue;
    if (f.tx_type === "income" && f.reference_type === "manual") {
      openingCashBalance += Number(f.amount);
    } else if (f.tx_type === "expense") {
      openingCashBalance -= Number(f.amount);
    }
  }

  const posRows = posRangeRes.data ?? [];
  const finRows = finRangeRes.data ?? [];

  let posRevenue = 0;
  let outstandingPayments = 0;
  let cashIn = 0;
  let nonCashIn = 0;
  let cashOut = 0;
  let nonCashOut = 0;

  const dailyMap = new Map<string, DailyCashPoint>();
  const touchDay = (date: string): DailyCashPoint => {
    const existing = dailyMap.get(date);
    if (existing) return existing;
    const fresh: DailyCashPoint = { date, cashIn: 0, nonCashIn: 0, cashOut: 0, nonCashOut: 0, netCash: 0 };
    dailyMap.set(date, fresh);
    return fresh;
  };

  const incomeRows: UnifiedIncomeRow[] = [];
  const paidPosIds: string[] = [];

  for (const t of posRows) {
    const amt = Number(t.grand_total);
    if (t.payment_status === "pending") {
      outstandingPayments += amt;
      continue;
    }
    if (t.payment_status !== "paid") continue;

    paidPosIds.push(t.id);
    posRevenue += amt;
    const day = t.created_at.slice(0, 10);
    const pt = touchDay(day);
    if (t.payment_method === "cash") {
      cashIn += amt;
      pt.cashIn += amt;
      pt.netCash += amt;
    } else {
      nonCashIn += amt;
      pt.nonCashIn += amt;
    }

    incomeRows.push({
      id: t.id,
      source: "pos_transaction",
      reference_number: t.transaction_number,
      tx_date: day,
      amount: amt,
      payment_method: t.payment_method,
      category_name: "POS Sales",
      notes: "Transaksi Point of Sale",
    });
  }

  let manualIncome = 0;
  let totalExpenses = 0;
  const expenseCatTotals = new Map<string, { name: string; color: string; total: number }>();
  const expenseRows: ExpenseRowView[] = [];

  for (const f of finRows) {
    const amt = Number(f.amount);
    const cat = f.category_id ? catMap.get(f.category_id) : null;

    if (f.tx_type === "expense") {
      expenseRows.push({
        id: f.id,
        tx_date: f.tx_date,
        amount: amt,
        payment_method: f.payment_method,
        category_id: f.category_id,
        category_name: cat?.name ?? "Operasional",
        category_color: cat?.color ?? "#94A3B8",
        supplier_name: f.supplier_id ? supMap.get(f.supplier_id) ?? null : null,
        notes: f.notes,
        attachment_url: f.attachment_url,
        is_voided: f.is_voided,
        created_at: f.created_at,
      });

      if (!f.is_voided) {
        totalExpenses += amt;
        const pt = touchDay(f.tx_date);
        if (f.payment_method === "cash") {
          cashOut += amt;
          pt.cashOut += amt;
          pt.netCash -= amt;
        } else {
          nonCashOut += amt;
          pt.nonCashOut += amt;
        }

        const cKey = cat?.id ?? "uncategorized";
        const curr = expenseCatTotals.get(cKey) ?? {
          name: cat?.name ?? "Lainnya",
          color: cat?.color ?? "#94A3B8",
          total: 0,
        };
        curr.total += amt;
        expenseCatTotals.set(cKey, curr);
      }
    } else if (f.tx_type === "income" && !f.is_voided && f.reference_type === "manual") {
      // Strictly manual income only -> never double-counts POS transactions!
      manualIncome += amt;
      const pt = touchDay(f.tx_date);
      if (f.payment_method === "cash") {
        cashIn += amt;
        pt.cashIn += amt;
        pt.netCash += amt;
      } else {
        nonCashIn += amt;
        pt.nonCashIn += amt;
      }

      incomeRows.push({
        id: f.id,
        source: "manual",
        reference_number: `INC-${f.id.slice(0, 6).toUpperCase()}`,
        tx_date: f.tx_date,
        amount: amt,
        payment_method: f.payment_method,
        category_name: cat?.name ?? "Pemasukan Manual",
        notes: f.notes,
      });
    }
  }

  // Honest COGS calculation from product_cost_history (never fabricates cost!)
  const avgCostMap = new Map<string, number>();
  const costAgg = new Map<string, { totalCost: number; totalQty: number }>();
  for (const c of costRes.data ?? []) {
    const curr = costAgg.get(c.product_id) ?? { totalCost: 0, totalQty: 0 };
    curr.totalCost += Number(c.unit_cost) * c.quantity;
    curr.totalQty += c.quantity;
    costAgg.set(c.product_id, curr);
  }
  for (const [pid, v] of costAgg.entries()) {
    if (v.totalQty > 0) avgCostMap.set(pid, v.totalCost / v.totalQty);
  }

  let estimatedCogs: number | null = null;
  let cogsComplete = false;
  if (paidPosIds.length > 0) {
    const { data: soldItems } = await supabase
      .from("transaction_items")
      .select("product_id, quantity")
      .eq("business_id", businessId)
      .in("transaction_id", paidPosIds);

    const items = soldItems ?? [];
    if (items.length > 0) {
      let cogsSum = 0;
      let missingAny = false;
      let matchedAny = false;
      for (const it of items) {
        const unitCost = it.product_id ? avgCostMap.get(it.product_id) : undefined;
        if (unitCost === undefined) {
          missingAny = true;
        } else {
          matchedAny = true;
          cogsSum += unitCost * it.quantity;
        }
      }
      if (matchedAny) {
        estimatedCogs = Math.round(cogsSum);
        cogsComplete = !missingAny;
      }
    }
  }

  const totalRevenue = posRevenue + manualIncome;
  const grossProfit = estimatedCogs !== null ? totalRevenue - estimatedCogs : null;
  const netProfit = (grossProfit ?? totalRevenue) - totalExpenses;
  const closingCashBalance = openingCashBalance + cashIn - cashOut;

  incomeRows.sort((a, b) => b.tx_date.localeCompare(a.tx_date));

  const dailySeries = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  const expensesByCategory = Array.from(expenseCatTotals.values()).sort((a, b) => b.total - a.total);

  return {
    range,
    summary: {
      posRevenue,
      manualIncome,
      totalRevenue,
      totalExpenses,
      estimatedCogs,
      cogsComplete,
      grossProfit,
      netProfit,
      cashIn,
      nonCashIn,
      cashOut,
      nonCashOut,
      openingCashBalance,
      closingCashBalance,
      outstandingPayments,
    },
    dailySeries,
    expensesByCategory,
    incomeRows,
    expenseRows,
    categories,
    suppliers,
  };
}
