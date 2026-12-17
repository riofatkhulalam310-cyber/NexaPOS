import { NextRequest, NextResponse } from "next/server";

import { PERMISSIONS } from "@/config/permissions";
import {
  getFinanceAnalytics,
  resolveDateRange,
} from "@/features/finance/services/finance.service";
import { createClient } from "@/lib/supabase/server";
import { requireBusinessContext } from "@/services/tenant.service";

function escapeCsv(val: unknown): string {
  const s = String(val ?? "");
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(request: NextRequest) {
  const { tenant } = await requireBusinessContext();
  const url = request.nextUrl;
  const exportType = url.searchParams.get("type") ?? "transactions";

  if (exportType === "purchases") {
    if (!tenant.permissions.includes(PERMISSIONS.PURCHASES_VIEW)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const supabase = await createClient();
    let poQ = supabase
      .from("purchase_orders")
      .select("po_number, status, subtotal, discount_amount, additional_cost, grand_total, created_at")
      .eq("business_id", tenant.business.id)
      .order("created_at", { ascending: false })
      .limit(500);
    if (tenant.branch?.id) poQ = poQ.eq("branch_id", tenant.branch.id);
    const { data } = await poQ;

    const lines = [
      ["PO Number", "Status", "Subtotal", "Discount", "Additional Cost", "Grand Total", "Created At"].join(","),
      ...(data ?? []).map((r) =>
        [
          escapeCsv(r.po_number),
          escapeCsv(r.status),
          r.subtotal,
          r.discount_amount,
          r.additional_cost,
          r.grand_total,
          escapeCsv(r.created_at),
        ].join(","),
      ),
    ];

    return new NextResponse(lines.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="nexapos-purchases-${tenant.business.slug}.csv"`,
      },
    });
  }

  if (!tenant.permissions.includes(PERMISSIONS.FINANCE_REPORTS_VIEW)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const range = resolveDateRange(
    url.searchParams.get("range") ?? "custom",
    url.searchParams.get("from"),
    url.searchParams.get("to"),
  );
  const analytics = await getFinanceAnalytics(tenant.business.id, tenant.branch?.id ?? null, range);

  let lines: string[] = [];
  if (exportType === "income") {
    lines = [
      ["Date", "Reference", "Source", "Category", "Payment Method", "Amount", "Notes"].join(","),
      ...analytics.incomeRows.map((r) =>
        [
          escapeCsv(r.tx_date),
          escapeCsv(r.reference_number),
          escapeCsv(r.source),
          escapeCsv(r.category_name),
          escapeCsv(r.payment_method),
          r.amount,
          escapeCsv(r.notes ?? ""),
        ].join(","),
      ),
    ];
  } else if (exportType === "expenses") {
    lines = [
      ["Date", "Category", "Supplier", "Payment Method", "Amount", "Voided", "Notes"].join(","),
      ...analytics.expenseRows.map((r) =>
        [
          escapeCsv(r.tx_date),
          escapeCsv(r.category_name),
          escapeCsv(r.supplier_name ?? ""),
          escapeCsv(r.payment_method),
          r.amount,
          r.is_voided ? "YES" : "NO",
          escapeCsv(r.notes ?? ""),
        ].join(","),
      ),
    ];
  } else {
    lines = [
      ["Date", "Type", "Reference/Category", "Payment Method", "Amount", "Notes"].join(","),
      ...analytics.incomeRows.map((r) =>
        [
          escapeCsv(r.tx_date),
          "INCOME",
          escapeCsv(`${r.reference_number} (${r.category_name})`),
          escapeCsv(r.payment_method),
          r.amount,
          escapeCsv(r.notes ?? ""),
        ].join(","),
      ),
      ...analytics.expenseRows
        .filter((e) => !e.is_voided)
        .map((r) =>
          [
            escapeCsv(r.tx_date),
            "EXPENSE",
            escapeCsv(r.category_name),
            escapeCsv(r.payment_method),
            -r.amount,
            escapeCsv(r.notes ?? ""),
          ].join(","),
        ),
    ];
  }

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nexapos-${exportType}-${range.from}-to-${range.to}.csv"`,
    },
  });
}
