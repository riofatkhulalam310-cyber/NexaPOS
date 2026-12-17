import "server-only";

import { PERMISSIONS } from "@/config/permissions";
import type { AnalyticsDateRange } from "@/features/analytics/lib/date-range";
import {
  getBranchAnalytics,
  getCustomerAnalytics,
  getInventoryAnalytics,
  getProductAnalytics,
  getSalesAnalytics,
  getVerticalAnalytics,
} from "@/features/analytics/services/analytics.service";
import { getFinanceAnalytics } from "@/features/finance/services/finance.service";
import {
  getPurchaseOrdersWorkspaceData,
  listSuppliersWithStats,
} from "@/features/procurement/services/procurement.service";
import { createClient } from "@/lib/supabase/server";
import type { TenantContext } from "@/types/tenant";

export type AiToolKey =
  | "revenue_summary"
  | "top_products"
  | "low_stock_products"
  | "inventory_health"
  | "financial_summary"
  | "customer_summary"
  | "branch_performance"
  | "recent_transactions"
  | "procurement_summary"
  | "vertical_summary";

export type AiToolExecutionResult =
  | {
      tool: AiToolKey;
      status: "ok";
      source: string;
      data: Record<string, unknown>;
      limitations?: string[];
    }
  | {
      tool: AiToolKey;
      status: "forbidden";
      requiredPermission: string;
    };

/**
 * Strictly allowlisted, read-only business data tools.
 * NEVER accepts raw SQL or client-supplied business_id.
 * Every execution validates server-side RBAC permissions and branch scope.
 */
export async function executeAllowlistedTool(
  tool: AiToolKey,
  tenant: TenantContext,
  range: AnalyticsDateRange,
): Promise<AiToolExecutionResult> {
  const businessId = tenant.business.id;
  const branchId = tenant.branch?.id ?? null;
  const perms = tenant.permissions;

  if (tool === "revenue_summary") {
    if (!perms.includes(PERMISSIONS.ANALYTICS_SALES_VIEW) && !perms.includes(PERMISSIONS.ANALYTICS_VIEW)) {
      return { tool, status: "forbidden", requiredPermission: PERMISSIONS.ANALYTICS_SALES_VIEW };
    }
    const sales = await getSalesAnalytics(businessId, branchId, range);
    return {
      tool,
      status: "ok",
      source: "RPC get_analytics_sales_summary (public.transactions)",
      data: {
        paidRevenue: sales.current.paidRevenue,
        paidTransactions: sales.current.paidCount,
        averageOrderValue: sales.current.averageOrderValue,
        cashRevenue: sales.current.cashRevenue,
        nonCashRevenue: sales.current.nonCashRevenue,
        pendingAmount: sales.current.pendingAmount,
        pendingCount: sales.current.pendingCount,
        voidedCount: sales.current.voidedCount,
        revenueGrowthLabel: sales.revenueGrowth.label,
        previousRevenue: sales.previous.paidRevenue,
        byPaymentMethod: sales.current.byPaymentMethod,
      },
      limitations:
        sales.current.paidCount === 0
          ? ["Belum ada transaksi POS lunas pada periode ini."]
          : undefined,
    };
  }

  if (tool === "top_products") {
    if (!perms.includes(PERMISSIONS.ANALYTICS_PRODUCTS_VIEW) && !perms.includes(PERMISSIONS.ANALYTICS_VIEW)) {
      return { tool, status: "forbidden", requiredPermission: PERMISSIONS.ANALYTICS_PRODUCTS_VIEW };
    }
    const prod = await getProductAnalytics(businessId, branchId, range);
    return {
      tool,
      status: "ok",
      source: "RPC get_analytics_product_performance (public.transaction_items snapshot)",
      data: {
        topByRevenue: prod.topByRevenue.slice(0, 5),
        topByUnits: prod.topSellingByUnits.slice(0, 5),
        leastSelling: prod.leastSelling.slice(0, 5),
        zeroSalesCount: prod.zeroSalesProducts.length,
        byCategory: prod.byCategory.slice(0, 6),
        totalProductRevenue: prod.totalProductRevenue,
      },
      limitations:
        prod.soldProducts.length === 0
          ? ["Belum ada produk yang terjual pada periode ini."]
          : undefined,
    };
  }

  if (tool === "low_stock_products") {
    if (!perms.includes(PERMISSIONS.ANALYTICS_INVENTORY_VIEW) && !perms.includes(PERMISSIONS.INVENTORY_VIEW)) {
      return { tool, status: "forbidden", requiredPermission: PERMISSIONS.INVENTORY_VIEW };
    }
    const supabase = await createClient();
    let q = supabase
      .from("product_inventory")
      .select("product_id, branch_id, stock_quantity, minimum_stock")
      .eq("business_id", businessId);
    if (branchId) q = q.eq("branch_id", branchId);

    const [invRes, prodRes, brRes] = await Promise.all([
      q,
      supabase.from("products").select("id, name, sku").eq("business_id", businessId).eq("is_active", true),
      supabase.from("branches").select("id, name").eq("business_id", businessId),
    ]);

    const prodMap = new Map((prodRes.data ?? []).map((p) => [p.id, p]));
    const brMap = new Map((brRes.data ?? []).map((b) => [b.id, b.name]));

    const items = (invRes.data ?? [])
      .filter((r) => r.stock_quantity <= r.minimum_stock && prodMap.has(r.product_id))
      .sort((a, b) => a.stock_quantity - b.stock_quantity)
      .slice(0, 15)
      .map((r) => ({
        product_name: prodMap.get(r.product_id)?.name ?? "Produk",
        sku: prodMap.get(r.product_id)?.sku ?? null,
        branch_name: brMap.get(r.branch_id) ?? "Cabang",
        stock_quantity: r.stock_quantity,
        minimum_stock: r.minimum_stock,
        status: r.stock_quantity <= 0 ? "out_of_stock" : "low_stock",
      }));

    return {
      tool,
      status: "ok",
      source: "public.product_inventory + public.products",
      data: {
        count: items.length,
        items,
      },
      limitations:
        items.length === 0
          ? ["Tidak ada produk aktif yang berada di bawah batas minimum stok saat ini."]
          : undefined,
    };
  }

  if (tool === "recent_transactions") {
    if (!perms.includes(PERMISSIONS.POS_ACCESS) && !perms.includes(PERMISSIONS.ANALYTICS_SALES_VIEW)) {
      return { tool, status: "forbidden", requiredPermission: PERMISSIONS.ANALYTICS_SALES_VIEW };
    }
    const supabase = await createClient();
    let q = supabase
      .from("transactions")
      .select("transaction_number, grand_total, payment_method, payment_status, created_at")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(10);
    if (branchId) q = q.eq("branch_id", branchId);
    const { data } = await q;
    const rows = data ?? [];
    return {
      tool,
      status: "ok",
      source: "public.transactions (10 terbaru)",
      data: {
        count: rows.length,
        transactions: rows.map((t) => ({
          transaction_number: t.transaction_number,
          grand_total: Number(t.grand_total),
          payment_method: t.payment_method,
          payment_status: t.payment_status,
          created_at: t.created_at,
        })),
      },
      limitations: rows.length === 0 ? ["Belum ada riwayat transaksi POS yang tercatat."] : undefined,
    };
  }

  if (tool === "inventory_health") {
    if (!perms.includes(PERMISSIONS.ANALYTICS_INVENTORY_VIEW) && !perms.includes(PERMISSIONS.INVENTORY_VIEW)) {
      return { tool, status: "forbidden", requiredPermission: PERMISSIONS.INVENTORY_VIEW };
    }
    const inv = await getInventoryAnalytics(businessId, branchId, range);
    const limitations: string[] = [];
    if (!inv.valuationComplete) {
      limitations.push("Valuasi persediaan belum lengkap karena sebagian produk belum memiliki riwayat biaya beli (product_cost_history).");
    }
    if (inv.configuredStockRows === 0) {
      limitations.push("Belum ada produk yang dikonfigurasi stoknya di cabang aktif.");
    }
    return {
      tool,
      status: "ok",
      source: "public.product_inventory, stock_movements, stock_transfers, purchase_receipts",
      data: {
        totalProducts: inv.totalProducts,
        totalStockUnits: inv.totalStockUnits,
        lowStockCount: inv.lowStockCount,
        outOfStockCount: inv.outOfStockCount,
        stockInUnits: inv.stockInUnits,
        stockOutUnits: inv.stockOutUnits,
        adjustmentsCount: inv.adjustmentsCount,
        transfersCompleted: inv.transfersCompleted,
        purchaseReceiptsCount: inv.purchaseReceiptsCount,
        estimatedStockValue: inv.estimatedStockValue,
        valuationComplete: inv.valuationComplete,
        topMovingProducts: inv.topMovingProducts.slice(0, 5),
      },
      limitations: limitations.length > 0 ? limitations : undefined,
    };
  }

  if (tool === "financial_summary") {
    if (!perms.includes(PERMISSIONS.ANALYTICS_FINANCIAL_VIEW) && !perms.includes(PERMISSIONS.FINANCE_VIEW)) {
      return { tool, status: "forbidden", requiredPermission: PERMISSIONS.FINANCE_VIEW };
    }
    const fin = await getFinanceAnalytics(businessId, branchId, {
      preset: "custom",
      from: range.from,
      to: range.to,
    });
    const limitations: string[] = [];
    if (!fin.summary.cogsComplete) {
      limitations.push("Data HPP (Cost of Goods Sold) belum lengkap; Gross Profit & Net Profit bersifat sementara.");
    }
    return {
      tool,
      status: "ok",
      source: "public.transactions (paid) + public.financial_transactions + product_cost_history",
      data: {
        posRevenue: fin.summary.posRevenue,
        manualIncome: fin.summary.manualIncome,
        totalRevenue: fin.summary.totalRevenue,
        totalExpenses: fin.summary.totalExpenses,
        estimatedCogs: fin.summary.estimatedCogs,
        cogsComplete: fin.summary.cogsComplete,
        grossProfit: fin.summary.grossProfit,
        netProfit: fin.summary.netProfit,
        cashIn: fin.summary.cashIn,
        nonCashIn: fin.summary.nonCashIn,
        cashOut: fin.summary.cashOut,
        nonCashOut: fin.summary.nonCashOut,
        openingCashBalance: fin.summary.openingCashBalance,
        closingCashBalance: fin.summary.closingCashBalance,
        outstandingPayments: fin.summary.outstandingPayments,
        topExpenseCategories: fin.expensesByCategory.slice(0, 5),
      },
      limitations: limitations.length > 0 ? limitations : undefined,
    };
  }

  if (tool === "customer_summary") {
    if (!perms.includes(PERMISSIONS.ANALYTICS_CUSTOMERS_VIEW) && !perms.includes(PERMISSIONS.CUSTOMERS_VIEW)) {
      return { tool, status: "forbidden", requiredPermission: PERMISSIONS.CUSTOMERS_VIEW };
    }
    const cust = await getCustomerAnalytics(businessId, branchId, range);
    return {
      tool,
      status: "ok",
      source: "public.customers & public.business_orders",
      data: {
        totalCustomers: cust.totalCustomers,
        newCustomersInPeriod: cust.newCustomersInPeriod,
        activeCustomersInPeriod: cust.activeCustomersInPeriod,
        repeatCustomersCount: cust.repeatCustomersCount,
        averageCustomerSpending: cust.averageCustomerSpending,
        topCustomers: cust.topCustomers.slice(0, 5),
      },
      limitations:
        cust.activeCustomersInPeriod === 0
          ? ["Belum ada order yang terhubung ke pelanggan pada periode ini."]
          : undefined,
    };
  }

  if (tool === "branch_performance") {
    if (!perms.includes(PERMISSIONS.ANALYTICS_BRANCHES_VIEW)) {
      return { tool, status: "forbidden", requiredPermission: PERMISSIONS.ANALYTICS_BRANCHES_VIEW };
    }
    const branches = await getBranchAnalytics(businessId, range);
    return {
      tool,
      status: "ok",
      source: "RPC get_analytics_branch_comparison (public.branches + transactions + financial_transactions)",
      data: {
        branches: branches.slice(0, 10).map((b) => ({
          branch_name: b.branch_name,
          transactions: b.transactions,
          total_revenue: b.total_revenue,
          expenses: b.expenses,
          net_operating: b.net_operating,
          growth: b.growth.label,
        })),
      },
    };
  }

  if (tool === "procurement_summary") {
    if (!perms.includes(PERMISSIONS.PURCHASES_VIEW) && !perms.includes(PERMISSIONS.SUPPLIERS_VIEW)) {
      return { tool, status: "forbidden", requiredPermission: PERMISSIONS.PURCHASES_VIEW };
    }
    const [suppliers, poData] = await Promise.all([
      listSuppliersWithStats(businessId),
      getPurchaseOrdersWorkspaceData(businessId, branchId),
    ]);
    const activeSuppliers = suppliers.filter((s) => s.is_active).length;
    const totalPoValue = poData.purchaseOrders
      .filter((p) => p.status !== "cancelled")
      .reduce((s, p) => s + p.grand_total, 0);
    return {
      tool,
      status: "ok",
      source: "public.suppliers, purchase_orders, purchase_receipts",
      data: {
        totalSuppliers: suppliers.length,
        activeSuppliers,
        totalPurchaseOrders: poData.purchaseOrders.length,
        pendingOrApprovedPOs: poData.purchaseOrders.filter((p) =>
          ["draft", "pending", "approved", "ordered", "partially_received"].includes(p.status),
        ).length,
        receivedPOs: poData.purchaseOrders.filter((p) => p.status === "received").length,
        totalPoValue,
      },
    };
  }

  // vertical_summary
  const vertical = await getVerticalAnalytics(businessId, branchId, tenant.business.business_type, range);
  return {
    tool: "vertical_summary",
    status: "ok",
    source: `Vertical BI (${tenant.business.business_type})`,
    data: {
      businessType: tenant.business.business_type,
      vertical,
    },
  };
}
