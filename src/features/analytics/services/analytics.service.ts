import "server-only";

import {
  computeGrowth,
  type AnalyticsDateRange,
  type GrowthMetric,
} from "@/features/analytics/lib/date-range";
import { createClient } from "@/lib/supabase/server";
import type { BusinessType, PaymentMethod } from "@/types/database";

export type SalesSummaryPayload = {
  paidRevenue: number;
  paidCount: number;
  averageOrderValue: number;
  pendingAmount: number;
  pendingCount: number;
  voidedCount: number;
  cashRevenue: number;
  nonCashRevenue: number;
  byPaymentMethod: { payment_method: PaymentMethod; revenue: number; transactions: number }[];
  daily: { date: string; revenue: number; transactions: number }[];
  weekly: { label: string; revenue: number; transactions: number }[];
  monthly: { label: string; revenue: number; transactions: number }[];
  yearly: { label: string; revenue: number; transactions: number }[];
  hourly: { hour: number; label: string; revenue: number; transactions: number }[];
};

export type SalesAnalyticsResult = {
  current: SalesSummaryPayload;
  previous: SalesSummaryPayload;
  revenueGrowth: GrowthMetric;
  txGrowth: GrowthMetric;
  aovGrowth: GrowthMetric;
};

function parseSalesRpc(raw: unknown): SalesSummaryPayload {
  const obj = (raw && typeof raw === "object" && !Array.isArray(raw)
    ? raw
    : {}) as Record<string, unknown>;

  const daily = (Array.isArray(obj.daily) ? obj.daily : []).map((d) => {
    const r = d as Record<string, unknown>;
    return {
      date: String(r.date ?? ""),
      revenue: Number(r.revenue ?? 0),
      transactions: Number(r.transactions ?? 0),
    };
  });

  // Aggregate weekly, monthly & yearly rollups deterministically from real daily rows
  const weeklyMap = new Map<string, { revenue: number; transactions: number }>();
  const monthlyMap = new Map<string, { revenue: number; transactions: number }>();
  const yearlyMap = new Map<string, { revenue: number; transactions: number }>();
  for (const d of daily) {
    const dt = new Date(`${d.date}T00:00:00Z`);
    const dayOfYear = Math.floor((dt.getTime() - Date.UTC(dt.getUTCFullYear(), 0, 1)) / 86_400_000);
    const weekNum = Math.ceil((dayOfYear + 1) / 7);
    const wKey = `${dt.getUTCFullYear()}-W${String(weekNum).padStart(2, "0")}`;
    const wCurr = weeklyMap.get(wKey) ?? { revenue: 0, transactions: 0 };
    wCurr.revenue += d.revenue;
    wCurr.transactions += d.transactions;
    weeklyMap.set(wKey, wCurr);

    const mKey = d.date.slice(0, 7);
    const mCurr = monthlyMap.get(mKey) ?? { revenue: 0, transactions: 0 };
    mCurr.revenue += d.revenue;
    mCurr.transactions += d.transactions;
    monthlyMap.set(mKey, mCurr);

    const yKey = d.date.slice(0, 4);
    const yCurr = yearlyMap.get(yKey) ?? { revenue: 0, transactions: 0 };
    yCurr.revenue += d.revenue;
    yCurr.transactions += d.transactions;
    yearlyMap.set(yKey, yCurr);
  }

  const hourly = (Array.isArray(obj.hourly) ? obj.hourly : []).map((h) => {
    const r = h as Record<string, unknown>;
    const hr = Number(r.hour ?? 0);
    return {
      hour: hr,
      label: `${String(hr).padStart(2, "0")}:00`,
      revenue: Number(r.revenue ?? 0),
      transactions: Number(r.transactions ?? 0),
    };
  });

  const byPaymentMethod = (Array.isArray(obj.by_payment_method) ? obj.by_payment_method : []).map((m) => {
    const r = m as Record<string, unknown>;
    return {
      payment_method: String(r.payment_method ?? "cash") as PaymentMethod,
      revenue: Number(r.revenue ?? 0),
      transactions: Number(r.transactions ?? 0),
    };
  });

  return {
    paidRevenue: Number(obj.paid_revenue ?? 0),
    paidCount: Number(obj.paid_count ?? 0),
    averageOrderValue: Number(obj.average_order_value ?? 0),
    pendingAmount: Number(obj.pending_amount ?? 0),
    pendingCount: Number(obj.pending_count ?? 0),
    voidedCount: Number(obj.voided_count ?? 0),
    cashRevenue: Number(obj.cash_revenue ?? 0),
    nonCashRevenue: Number(obj.non_cash_revenue ?? 0),
    byPaymentMethod,
    daily,
    weekly: Array.from(weeklyMap.entries()).map(([label, v]) => ({ label, ...v })),
    monthly: Array.from(monthlyMap.entries()).map(([label, v]) => ({ label, ...v })),
    yearly: Array.from(yearlyMap.entries()).map(([label, v]) => ({ label, ...v })),
    hourly,
  };
}

export async function getSalesAnalytics(
  businessId: string,
  branchId: string | null,
  range: AnalyticsDateRange,
  paymentMethod?: PaymentMethod | null,
): Promise<SalesAnalyticsResult> {
  const supabase = await createClient();
  const [currRes, prevRes] = await Promise.all([
    supabase.rpc("get_analytics_sales_summary", {
      p_business_id: businessId,
      p_branch_id: branchId,
      p_from: range.from,
      p_to: range.to,
      p_payment_method: paymentMethod ?? null,
    }),
    supabase.rpc("get_analytics_sales_summary", {
      p_business_id: businessId,
      p_branch_id: branchId,
      p_from: range.prevFrom,
      p_to: range.prevTo,
      p_payment_method: paymentMethod ?? null,
    }),
  ]);

  const current = parseSalesRpc(currRes.data);
  const previous = parseSalesRpc(prevRes.data);

  return {
    current,
    previous,
    revenueGrowth: computeGrowth(current.paidRevenue, previous.paidRevenue),
    txGrowth: computeGrowth(current.paidCount, previous.paidCount),
    aovGrowth: computeGrowth(current.averageOrderValue, previous.averageOrderValue),
  };
}

export type ProductPerfRow = {
  product_id: string | null;
  name: string;
  category: string;
  is_active: boolean;
  units_sold: number;
  revenue: number;
  contributionPct: number;
};

export type ZeroSalesProductRow = {
  product_id: string;
  name: string;
  sku: string | null;
  category: string;
  selling_price: number;
};

export type ProductAnalyticsResult = {
  soldProducts: ProductPerfRow[];
  topSellingByUnits: ProductPerfRow[];
  topByRevenue: ProductPerfRow[];
  leastSelling: ProductPerfRow[];
  zeroSalesProducts: ZeroSalesProductRow[];
  byCategory: { category: string; units_sold: number; revenue: number }[];
  totalProductRevenue: number;
};

export async function getProductAnalytics(
  businessId: string,
  branchId: string | null,
  range: AnalyticsDateRange,
): Promise<ProductAnalyticsResult> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_analytics_product_performance", {
    p_business_id: businessId,
    p_branch_id: branchId,
    p_from: range.from,
    p_to: range.to,
  });

  const obj = (data && typeof data === "object" && !Array.isArray(data)
    ? data
    : {}) as Record<string, unknown>;

  const rawSold = (Array.isArray(obj.sold_products) ? obj.sold_products : []).map((s) => {
    const r = s as Record<string, unknown>;
    return {
      product_id: typeof r.product_id === "string" ? r.product_id : null,
      name: String(r.name ?? ""),
      category: String(r.category ?? "General"),
      is_active: Boolean(r.is_active),
      units_sold: Number(r.units_sold ?? 0),
      revenue: Number(r.revenue ?? 0),
    };
  });

  const totalProductRevenue = rawSold.reduce((sum, r) => sum + r.revenue, 0);
  const soldProducts: ProductPerfRow[] = rawSold.map((r) => ({
    ...r,
    contributionPct:
      totalProductRevenue > 0 ? Number(((r.revenue / totalProductRevenue) * 100).toFixed(1)) : 0,
  }));

  const topByRevenue = [...soldProducts].sort((a, b) => b.revenue - a.revenue);
  const topSellingByUnits = [...soldProducts].sort((a, b) => b.units_sold - a.units_sold);
  const leastSelling = [...soldProducts].sort((a, b) => a.units_sold - b.units_sold);

  const zeroSalesProducts: ZeroSalesProductRow[] = (
    Array.isArray(obj.zero_sales_products) ? obj.zero_sales_products : []
  ).map((u) => {
    const r = u as Record<string, unknown>;
    return {
      product_id: String(r.product_id ?? ""),
      name: String(r.name ?? ""),
      sku: typeof r.sku === "string" ? r.sku : null,
      category: String(r.category ?? "General"),
      selling_price: Number(r.selling_price ?? 0),
    };
  });

  const byCategory = (Array.isArray(obj.by_category) ? obj.by_category : []).map((c) => {
    const r = c as Record<string, unknown>;
    return {
      category: String(r.category ?? "General"),
      units_sold: Number(r.units_sold ?? 0),
      revenue: Number(r.revenue ?? 0),
    };
  });

  return {
    soldProducts,
    topSellingByUnits,
    topByRevenue,
    leastSelling,
    zeroSalesProducts,
    byCategory,
    totalProductRevenue,
  };
}

export type InventoryAnalyticsResult = {
  totalProducts: number;
  configuredStockRows: number;
  totalStockUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
  stockInUnits: number;
  stockOutUnits: number;
  adjustmentsCount: number;
  transfersCompleted: number;
  purchaseReceiptsCount: number;
  estimatedStockValue: number | null;
  valuationComplete: boolean;
  topMovingProducts: { product_id: string; name: string; totalMoved: number; inQty: number; outQty: number }[];
  stockByBranch: { branch_id: string; branch_name: string; totalStock: number; lowStock: number; outOfStock: number }[];
  recentMovements: {
    id: string;
    product_name: string;
    branch_name: string;
    movement_type: string;
    quantity: number;
    stock_before: number;
    stock_after: number;
    notes: string | null;
    created_at: string;
  }[];
};

export async function getInventoryAnalytics(
  businessId: string,
  branchId: string | null,
  range: AnalyticsDateRange,
): Promise<InventoryAnalyticsResult> {
  const supabase = await createClient();
  const fromIso = `${range.from}T00:00:00.000Z`;
  const toIso = `${range.to}T23:59:59.999Z`;

  let invQ = supabase
    .from("product_inventory")
    .select("branch_id, product_id, stock_quantity, minimum_stock")
    .eq("business_id", businessId);
  let movQ = supabase
    .from("stock_movements")
    .select("id, branch_id, product_id, movement_type, quantity, stock_before, stock_after, notes, created_at")
    .eq("business_id", businessId)
    .gte("created_at", fromIso)
    .lte("created_at", toIso)
    .order("created_at", { ascending: false });
  let rcvQ = supabase
    .from("purchase_receipts")
    .select("id", { count: "exact", head: true })
    .eq("business_id", businessId)
    .gte("received_at", fromIso)
    .lte("received_at", toIso);

  if (branchId) {
    invQ = invQ.eq("branch_id", branchId);
    movQ = movQ.eq("branch_id", branchId);
    rcvQ = rcvQ.eq("branch_id", branchId);
  }

  const [prodRes, invRes, movRes, trfRes, rcvRes, costRes, brRes] = await Promise.all([
    supabase.from("products").select("id, name").eq("business_id", businessId),
    invQ,
    movQ,
    supabase
      .from("stock_transfers")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId)
      .eq("status", "completed")
      .gte("created_at", fromIso)
      .lte("created_at", toIso),
    rcvQ,
    supabase.from("product_cost_history").select("product_id, unit_cost, quantity").eq("business_id", businessId),
    supabase.from("branches").select("id, name").eq("business_id", businessId),
  ]);

  const prodMap = new Map((prodRes.data ?? []).map((p) => [p.id, p.name]));
  const brMap = new Map((brRes.data ?? []).map((b) => [b.id, b.name]));
  const invRows = invRes.data ?? [];

  // Average historical cost per product (never fabricated)
  const costMap = new Map<string, number>();
  const costAgg = new Map<string, { sum: number; qty: number }>();
  for (const c of costRes.data ?? []) {
    const curr = costAgg.get(c.product_id) ?? { sum: 0, qty: 0 };
    curr.sum += Number(c.unit_cost) * c.quantity;
    curr.qty += c.quantity;
    costAgg.set(c.product_id, curr);
  }
  for (const [pid, v] of costAgg.entries()) {
    if (v.qty > 0) costMap.set(pid, v.sum / v.qty);
  }

  let totalStockUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let valSum = 0;
  let matchedAnyCost = false;
  let missingAnyCost = false;

  const branchAgg = new Map<string, { branch_id: string; branch_name: string; totalStock: number; lowStock: number; outOfStock: number }>();

  for (const row of invRows) {
    const qty = Math.max(0, row.stock_quantity);
    totalStockUnits += qty;
    const isOut = row.stock_quantity <= 0;
    const isLow = !isOut && row.stock_quantity <= row.minimum_stock;
    if (isOut) outOfStockCount += 1;
    else if (isLow) lowStockCount += 1;

    const bCurr = branchAgg.get(row.branch_id) ?? {
      branch_id: row.branch_id,
      branch_name: brMap.get(row.branch_id) ?? "Branch",
      totalStock: 0,
      lowStock: 0,
      outOfStock: 0,
    };
    bCurr.totalStock += qty;
    if (isOut) bCurr.outOfStock += 1;
    else if (isLow) bCurr.lowStock += 1;
    branchAgg.set(row.branch_id, bCurr);

    if (qty > 0) {
      const unitCost = costMap.get(row.product_id);
      if (unitCost === undefined) missingAnyCost = true;
      else {
        matchedAnyCost = true;
        valSum += unitCost * qty;
      }
    }
  }

  let stockInUnits = 0;
  let stockOutUnits = 0;
  let adjustmentsCount = 0;
  const movByProd = new Map<string, { product_id: string; name: string; totalMoved: number; inQty: number; outQty: number }>();

  const IN_TYPES = new Set(["opening", "purchase", "adjustment_in", "transfer_in", "return_in"]);
  for (const m of movRes.data ?? []) {
    const isIn = IN_TYPES.has(m.movement_type);
    if (isIn) stockInUnits += m.quantity;
    else stockOutUnits += m.quantity;
    if (m.movement_type === "adjustment_in" || m.movement_type === "adjustment_out") {
      adjustmentsCount += 1;
    }

    const curr = movByProd.get(m.product_id) ?? {
      product_id: m.product_id,
      name: prodMap.get(m.product_id) ?? "Produk",
      totalMoved: 0,
      inQty: 0,
      outQty: 0,
    };
    curr.totalMoved += m.quantity;
    if (isIn) curr.inQty += m.quantity;
    else curr.outQty += m.quantity;
    movByProd.set(m.product_id, curr);
  }

  return {
    totalProducts: (prodRes.data ?? []).length,
    configuredStockRows: invRows.length,
    totalStockUnits,
    lowStockCount,
    outOfStockCount,
    stockInUnits,
    stockOutUnits,
    adjustmentsCount,
    transfersCompleted: trfRes.count ?? 0,
    purchaseReceiptsCount: rcvRes.count ?? 0,
    estimatedStockValue: matchedAnyCost ? Math.round(valSum) : null,
    valuationComplete: matchedAnyCost && !missingAnyCost,
    topMovingProducts: Array.from(movByProd.values())
      .sort((a, b) => b.totalMoved - a.totalMoved)
      .slice(0, 10),
    stockByBranch: Array.from(branchAgg.values()).sort((a, b) => b.totalStock - a.totalStock),
    recentMovements: (movRes.data ?? []).slice(0, 20).map((m) => ({
      id: m.id,
      product_name: prodMap.get(m.product_id) ?? "Produk",
      branch_name: brMap.get(m.branch_id) ?? "Branch",
      movement_type: m.movement_type,
      quantity: m.quantity,
      stock_before: m.stock_before,
      stock_after: m.stock_after,
      notes: m.notes,
      created_at: m.created_at,
    })),
  };
}

export type CustomerAnalyticsResult = {
  totalCustomers: number;
  newCustomersInPeriod: number;
  activeCustomersInPeriod: number;
  repeatCustomersCount: number;
  averageCustomerSpending: number;
  topCustomers: {
    id: string;
    name: string;
    phone: string | null;
    customer_type: string;
    orderCount: number;
    totalSpent: number;
  }[];
};

export async function getCustomerAnalytics(
  businessId: string,
  branchId: string | null,
  range: AnalyticsDateRange,
): Promise<CustomerAnalyticsResult> {
  const supabase = await createClient();
  const fromIso = `${range.from}T00:00:00.000Z`;
  const toIso = `${range.to}T23:59:59.999Z`;

  let ordQ = supabase
    .from("business_orders")
    .select("customer_id, grand_total, status")
    .eq("business_id", businessId)
    .not("customer_id", "is", null)
    .neq("status", "cancelled")
    .gte("created_at", fromIso)
    .lte("created_at", toIso);

  if (branchId) ordQ = ordQ.eq("branch_id", branchId);

  const [custRes, ordRes] = await Promise.all([
    supabase.from("customers").select("id, name, phone, customer_type, created_at").eq("business_id", businessId),
    ordQ,
  ]);

  const customers = custRes.data ?? [];
  const newCustomersInPeriod = customers.filter(
    (c) => c.created_at >= fromIso && c.created_at <= toIso,
  ).length;

  const custMap = new Map(customers.map((c) => [c.id, c]));
  const spendMap = new Map<string, { orderCount: number; totalSpent: number }>();

  for (const o of ordRes.data ?? []) {
    if (!o.customer_id) continue;
    const curr = spendMap.get(o.customer_id) ?? { orderCount: 0, totalSpent: 0 };
    curr.orderCount += 1;
    curr.totalSpent += Number(o.grand_total);
    spendMap.set(o.customer_id, curr);
  }

  const activeCustomersInPeriod = spendMap.size;
  let repeatCustomersCount = 0;
  let totalSpentAll = 0;

  const topCustomers = Array.from(spendMap.entries())
    .map(([cid, stats]) => {
      if (stats.orderCount >= 2) repeatCustomersCount += 1;
      totalSpentAll += stats.totalSpent;
      const c = custMap.get(cid);
      return {
        id: cid,
        name: c?.name ?? "Pelanggan",
        phone: c?.phone ?? null,
        customer_type: c?.customer_type ?? "regular",
        orderCount: stats.orderCount,
        totalSpent: stats.totalSpent,
      };
    })
    .sort((a, b) => b.totalSpent - a.totalSpent)
    .slice(0, 15);

  return {
    totalCustomers: customers.length,
    newCustomersInPeriod,
    activeCustomersInPeriod,
    repeatCustomersCount,
    averageCustomerSpending:
      activeCustomersInPeriod > 0 ? Math.round(totalSpentAll / activeCustomersInPeriod) : 0,
    topCustomers,
  };
}

export type BranchComparisonRow = {
  branch_id: string;
  branch_name: string;
  branch_code: string | null;
  is_main: boolean;
  pos_revenue: number;
  transactions: number;
  average_order_value: number;
  manual_income: number;
  expenses: number;
  total_revenue: number;
  net_operating: number;
  growth: GrowthMetric;
};

export async function getBranchAnalytics(
  businessId: string,
  range: AnalyticsDateRange,
): Promise<BranchComparisonRow[]> {
  const supabase = await createClient();
  const [currRes, prevRes] = await Promise.all([
    supabase.rpc("get_analytics_branch_comparison", {
      p_business_id: businessId,
      p_from: range.from,
      p_to: range.to,
    }),
    supabase.rpc("get_analytics_branch_comparison", {
      p_business_id: businessId,
      p_from: range.prevFrom,
      p_to: range.prevTo,
    }),
  ]);

  const prevList = Array.isArray(prevRes.data) ? prevRes.data : [];
  const prevMap = new Map<string, number>();
  for (const row of prevList) {
    const r = row as Record<string, unknown>;
    prevMap.set(String(r.branch_id ?? ""), Number(r.total_revenue ?? 0));
  }

  const currList = Array.isArray(currRes.data) ? currRes.data : [];
  return currList.map((row) => {
    const r = row as Record<string, unknown>;
    const bid = String(r.branch_id ?? "");
    const totalRev = Number(r.total_revenue ?? 0);
    return {
      branch_id: bid,
      branch_name: String(r.branch_name ?? "Branch"),
      branch_code: typeof r.branch_code === "string" ? r.branch_code : null,
      is_main: Boolean(r.is_main),
      pos_revenue: Number(r.pos_revenue ?? 0),
      transactions: Number(r.transactions ?? 0),
      average_order_value: Number(r.average_order_value ?? 0),
      manual_income: Number(r.manual_income ?? 0),
      expenses: Number(r.expenses ?? 0),
      total_revenue: totalRev,
      net_operating: Number(r.net_operating ?? 0),
      growth: computeGrowth(totalRev, prevMap.get(bid) ?? 0),
    };
  });
}

export type VerticalInsightPayload = {
  title: string;
  subtitle: string;
  metrics: { label: string; value: string; hint: string }[];
};

export async function getVerticalAnalytics(
  businessId: string,
  branchId: string | null,
  businessType: BusinessType,
  range: AnalyticsDateRange,
): Promise<VerticalInsightPayload | null> {
  const supabase = await createClient();
  const fromIso = `${range.from}T00:00:00.000Z`;
  const toIso = `${range.to}T23:59:59.999Z`;

  if (businessType === "food_beverage") {
    let oQ = supabase
      .from("business_orders")
      .select("order_type, status, grand_total")
      .eq("business_id", businessId)
      .in("order_type", ["fnb_dine_in", "fnb_qr", "fnb_takeaway"])
      .gte("created_at", fromIso)
      .lte("created_at", toIso);
    if (branchId) oQ = oQ.eq("branch_id", branchId);
    const { data } = await oQ;
    const rows = data ?? [];
    const dineIn = rows.filter((r) => r.order_type === "fnb_dine_in" || r.order_type === "fnb_qr").length;
    const takeaway = rows.filter((r) => r.order_type === "fnb_takeaway").length;
    const qrCount = rows.filter((r) => r.order_type === "fnb_qr").length;
    return {
      title: "Food & Beverage Insights",
      subtitle: "Distribusi pesanan Dine-In, QR Ordering, dan Takeaway pada periode terpilih.",
      metrics: [
        { label: "Dine-In & QR Orders", value: String(dineIn), hint: `${qrCount} melalui QR meja` },
        { label: "Takeaway Orders", value: String(takeaway), hint: "Pesanan bungkus" },
        { label: "Total F&B Orders", value: String(rows.length), hint: "Semua saluran F&B" },
      ],
    };
  }

  if (businessType === "laundry") {
    let oQ = supabase
      .from("business_orders")
      .select("status, grand_total")
      .eq("business_id", businessId)
      .eq("order_type", "laundry")
      .gte("created_at", fromIso)
      .lte("created_at", toIso);
    if (branchId) oQ = oQ.eq("branch_id", branchId);
    const { data } = await oQ;
    const rows = data ?? [];
    const completed = rows.filter((r) => r.status === "completed" || r.status === "ready").length;
    const inProgress = rows.filter((r) => ["received", "washing", "drying", "ironing"].includes(r.status)).length;
    return {
      title: "Laundry Operations Insights",
      subtitle: "Status dan volume order laundry selama periode terpilih.",
      metrics: [
        { label: "Total Order Laundry", value: String(rows.length), hint: "Order tercatat" },
        { label: "Sedang Dikerjakan", value: String(inProgress), hint: "Cuci / kering / setrika" },
        { label: "Siap / Selesai", value: String(completed), hint: "Order rampung" },
      ],
    };
  }

  if (businessType === "barbershop" || businessType === "salon") {
    let aQ = supabase
      .from("appointments")
      .select("status")
      .eq("business_id", businessId)
      .gte("appointment_date", range.from)
      .lte("appointment_date", range.to);
    if (branchId) aQ = aQ.eq("branch_id", branchId);
    const { data } = await aQ;
    const rows = data ?? [];
    const completed = rows.filter((r) => r.status === "completed").length;
    const cancelled = rows.filter((r) => r.status === "cancelled" || r.status === "no_show").length;
    return {
      title: businessType === "barbershop" ? "Barbershop Booking Insights" : "Salon Booking Insights",
      subtitle: "Ringkasan jadwal appointment pada periode terpilih.",
      metrics: [
        { label: "Total Appointments", value: String(rows.length), hint: "Semua jadwal" },
        { label: "Completed", value: String(completed), hint: "Layanan selesai" },
        { label: "Cancelled / No-Show", value: String(cancelled), hint: "Jadwal batal" },
      ],
    };
  }

  if (businessType === "automotive") {
    let oQ = supabase
      .from("business_orders")
      .select("status")
      .eq("business_id", businessId)
      .eq("order_type", "automotive")
      .gte("created_at", fromIso)
      .lte("created_at", toIso);
    if (branchId) oQ = oQ.eq("branch_id", branchId);
    const [oRes, vRes] = await Promise.all([
      oQ,
      supabase.from("customer_vehicles").select("id", { count: "exact", head: true }).eq("business_id", businessId),
    ]);
    const rows = oRes.data ?? [];
    const done = rows.filter((r) => r.status === "completed" || r.status === "delivered").length;
    return {
      title: "Automotive Workshop Insights",
      subtitle: "Aktivitas service order bengkel dan kendaraan terdaftar.",
      metrics: [
        { label: "Service Orders", value: String(rows.length), hint: "Order periode ini" },
        { label: "Selesai / Diserahkan", value: String(done), hint: "Kendaraan selesai servis" },
        { label: "Total Kendaraan", value: String(vRes.count ?? 0), hint: "Database pelanggan" },
      ],
    };
  }

  if (businessType === "retail") {
    const { count } = await supabase
      .from("product_variants")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId)
      .eq("is_active", true);
    return {
      title: "Retail Variant Insights",
      subtitle: "Ringkasan varian SKU & barcode aktif.",
      metrics: [
        { label: "Varian Produk Aktif", value: String(count ?? 0), hint: "Ukuran, warna & model" },
      ],
    };
  }

  if (businessType === "grocery") {
    const { count } = await supabase
      .from("product_units")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId);
    return {
      title: "Grocery Multi-Unit Insights",
      subtitle: "Konfigurasi konversi satuan aktif.",
      metrics: [
        { label: "Konversi Satuan", value: String(count ?? 0), hint: "pcs / kg / dus / pack" },
      ],
    };
  }

  if (businessType === "wholesale") {
    const { count } = await supabase
      .from("wholesale_price_tiers")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId);
    return {
      title: "Wholesale Tier Insights",
      subtitle: "Aturan harga bertingkat grosir aktif.",
      metrics: [
        { label: "Active Price Tiers", value: String(count ?? 0), hint: "Tingkatan min. pembelian" },
      ],
    };
  }

  return null;
}
