import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import {
  createMidtransSnapSession,
  getMidtransConfig,
} from "@/features/subscription/providers/midtrans";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireBusinessContext } from "@/services/tenant.service";

const checkoutSchema = z.object({
  planKey: z.enum(["basic", "starter", "business", "pro"]),
  billingCycle: z.enum(["monthly", "yearly"]),
  idempotencyKey: z.string().trim().min(8).max(120),
});

export async function POST(request: NextRequest) {
  const { user, tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.SUBSCRIPTION_MANAGE)) {
    return NextResponse.json(
      { error: "Hanya Owner bisnis yang memiliki izin (subscription.manage) untuk melakukan checkout." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Pilihan paket atau idempotency key tidak valid." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: txRaw, error: rpcError } = await supabase.rpc("create_subscription_payment_tx", {
    p_business_id: tenant.business.id,
    p_plan_key: parsed.data.planKey,
    p_billing_cycle: parsed.data.billingCycle,
    p_idempotency_key: parsed.data.idempotencyKey,
  });

  if (rpcError || !txRaw || typeof txRaw !== "object" || Array.isArray(txRaw)) {
    return NextResponse.json(
      { error: rpcError?.message ?? "Gagal membuat transaksi pembayaran." },
      { status: 400 },
    );
  }

  const tx = txRaw as {
    id: string;
    order_id: string;
    amount_idr: number;
    plan_name?: string;
    billing_cycle: "monthly" | "yearly";
    snap_token?: string | null;
    snap_redirect_url?: string | null;
    idempotent_replay?: boolean;
  };

  // Return existing Snap session on idempotent replay
  if (tx.idempotent_replay && tx.snap_token && tx.snap_redirect_url) {
    return NextResponse.json({
      orderId: tx.order_id,
      amountIdr: Number(tx.amount_idr),
      snapToken: tx.snap_token,
      redirectUrl: tx.snap_redirect_url,
      environment: getMidtransConfig().environment,
    });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
  const snap = await createMidtransSnapSession({
    orderId: tx.order_id,
    grossAmount: Number(tx.amount_idr),
    planName: tx.plan_name ?? parsed.data.planKey.toUpperCase(),
    billingCycle: parsed.data.billingCycle,
    customerName: tenant.business.name,
    customerEmail: tenant.business.email || user.email || "billing@nexapos.local",
    finishUrl: `${appUrl}/dashboard/subscription?checkout=returned&order_id=${encodeURIComponent(tx.order_id)}`,
  });

  if (!snap.ok) {
    return NextResponse.json(
      {
        error: snap.error,
        unconfigured: Boolean(snap.unconfigured),
        orderId: tx.order_id,
        amountIdr: Number(tx.amount_idr),
      },
      { status: snap.unconfigured ? 503 : 502 },
    );
  }

  // Persist Snap token & redirect URL securely on the server
  const admin = createAdminClient();
  await admin
    .from("payment_transactions")
    .update({
      snap_token: snap.token,
      snap_redirect_url: snap.redirectUrl,
    })
    .eq("id", tx.id)
    .eq("business_id", tenant.business.id);

  return NextResponse.json({
    orderId: tx.order_id,
    amountIdr: Number(tx.amount_idr),
    snapToken: snap.token,
    redirectUrl: snap.redirectUrl,
    environment: getMidtransConfig().environment,
  });
}
