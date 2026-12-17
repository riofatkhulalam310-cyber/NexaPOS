import { NextRequest, NextResponse } from "next/server";

import { PERMISSIONS } from "@/config/permissions";
import { resolveAnalyticsDateRange } from "@/features/analytics/lib/date-range";
import {
  getBranchAnalytics,
  getCustomerAnalytics,
  getInventoryAnalytics,
  getProductAnalytics,
  getSalesAnalytics,
} from "@/features/analytics/services/analytics.service";
import { getFinanceAnalytics } from "@/features/finance/services/finance.service";
import { checkBusinessEntitlement } from "@/features/subscription/services/subscription.service";
import { requireBusinessContext } from "@/services/tenant.service";

function csvCell(val: unknown): string {
  const s = String(val ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: NextRequest) {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.ANALYTICS_EXPORT)) {
    return NextResponse.json({ error: "Forbidden: analytics.export required" }, { status: 403 });
  }

  const exportCheck = await checkBusinessEntitlement(tenant.business.id, "report_export");
  if (!exportCheck.allowed) {
    return NextResponse.json({ error: exportCheck.reason }, { status: 402 });
  }

  const sp = request.nextUrl.searchParams;
  const type = sp.get("type") ?? "sales";
  const range = resolveAnalyticsDateRange(sp.get("range"), sp.get("from"), sp.get("to"));
  const businessId = tenant.business.id;
  const branchId = tenant.branch?.id ?? null;

  let lines: string[] = [];

  if (type === "sales") {
    if (!tenant.permissions.includes(PERMISSIONS.ANALYTICS_SALES_VIEW)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const sales = await getSalesAnalytics(businessId, branchId, range);
    lines = [
      ["Date", "Paid Revenue", "Paid Transactions"].join(","),
      ...sales.current.daily.map((d) => [csvCell(d.date), d.revenue, d.transactions].join(",")),
    ];
  } else if (type === "products") {
    if (!tenant.permissions.includes(PERMISSIONS.ANALYTICS_PRODUCTS_VIEW)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const prod = await getProductAnalytics(businessId, branchId, range);
    lines = [
      ["Product Name", "Category", "Active", "Units Sold", "Revenue", "Contribution %"].join(","),
      ...prod.topByRevenue.map((p) =>
        [csvCell(p.name), csvCell(p.category), p.is_active ? "YES" : "NO", p.units_sold, p.revenue, p.contributionPct].join(","),
      ),
    ];
  } else if (type === "inventory") {
    if (!tenant.permissions.includes(PERMISSIONS.ANALYTICS_INVENTORY_VIEW)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const inv = await getInventoryAnalytics(businessId, branchId, range);
    lines = [
      ["Branch", "Total Stock Units", "Low Stock Products", "Out of Stock Products"].join(","),
      ...inv.stockByBranch.map((b) => [csvCell(b.branch_name), b.totalStock, b.lowStock, b.outOfStock].join(",")),
    ];
  } else if (type === "financial") {
    if (!tenant.permissions.includes(PERMISSIONS.ANALYTICS_FINANCIAL_VIEW)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const fin = await getFinanceAnalytics(businessId, branchId, {
      preset: "custom",
      from: range.from,
      to: range.to,
    });
    lines = [
      ["Date", "Cash In", "Non-Cash In", "Cash Out", "Non-Cash Out", "Net Cash"].join(","),
      ...fin.dailySeries.map((d) => [csvCell(d.date), d.cashIn, d.nonCashIn, d.cashOut, d.nonCashOut, d.netCash].join(",")),
    ];
  } else if (type === "customers") {
    if (!tenant.permissions.includes(PERMISSIONS.ANALYTICS_CUSTOMERS_VIEW)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const cust = await getCustomerAnalytics(businessId, branchId, range);
    lines = [
      ["Customer Name", "Phone", "Type", "Orders", "Total Spent"].join(","),
      ...cust.topCustomers.map((c) =>
        [csvCell(c.name), csvCell(c.phone ?? ""), csvCell(c.customer_type), c.orderCount, c.totalSpent].join(","),
      ),
    ];
  } else if (type === "branches") {
    if (!tenant.permissions.includes(PERMISSIONS.ANALYTICS_BRANCHES_VIEW)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const branches = await getBranchAnalytics(businessId, range);
    lines = [
      ["Branch", "POS Revenue", "Transactions", "AOV", "Manual Income", "Expenses", "Total Revenue", "Net Operating"].join(","),
      ...branches.map((b) =>
        [
          csvCell(b.branch_name),
          b.pos_revenue,
          b.transactions,
          b.average_order_value,
          b.manual_income,
          b.expenses,
          b.total_revenue,
          b.net_operating,
        ].join(","),
      ),
    ];
  } else {
    return NextResponse.json({ error: "Invalid export type" }, { status: 400 });
  }

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nexapos-analytics-${type}-${range.from}-to-${range.to}.csv"`,
    },
  });
}
