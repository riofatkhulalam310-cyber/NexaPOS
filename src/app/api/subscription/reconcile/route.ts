import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { PERMISSIONS } from "@/config/permissions";
import {
  buildMidtransEventKey,
  fetchMidtransTransactionStatus,
} from "@/features/subscription/providers/midtrans";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireBusinessContext } from "@/services/tenant.service";
import type { Json } from "@/types/database";

const reconcileSchema = z.object({
  orderId: z.string().trim().min(5).max(80),
});

/**
 * Authoritative server-side payment status reconciliation against Midtrans Status API.
 * Used when a user returns from Midtrans Snap redirect — NEVER trusts browser query params!
 */
export async function POST(request: NextRequest) {
  const { tenant } = await requireBusinessContext();
  if (!tenant.permissions.includes(PERMISSIONS.SUBSCRIPTION_VIEW)) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = reconcileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Order ID tidak valid." }, { status: 400 });
  }

  // Confirm order belongs to current authenticated business (tenant isolation!)
  const supabase = await createClient();
  const { data: tx } = await supabase
    .from("payment_transactions")
    .select("id, order_id, status")
    .eq("business_id", tenant.business.id)
    .eq("order_id", parsed.data.orderId)
    .maybeSingle();

  if (!tx) {
    return NextResponse.json({ error: "Transaksi tidak ditemukan untuk bisnis ini." }, { status: 404 });
  }

  const statusRes = await fetchMidtransTransactionStatus(tx.order_id);
  if (!statusRes.ok) {
    return NextResponse.json({ error: statusRes.error }, { status: 502 });
  }

  const s = statusRes.data;
  const eventKey = buildMidtransEventKey({
    orderId: s.order_id,
    transactionStatus: s.transaction_status,
    statusCode: s.status_code,
    grossAmount: s.gross_amount,
    transactionId: s.transaction_id ?? `reconcile-${s.status_code}`,
  });

  // Authoritative response came directly over HTTPS from Midtrans Status API using Server Key
  const admin = createAdminClient();
  const { data: result, error: rpcError } = await admin.rpc("process_midtrans_webhook_event", {
    p_event_key: eventKey,
    p_order_id: s.order_id,
    p_transaction_status: s.transaction_status,
    p_fraud_status: s.fraud_status ?? null,
    p_gross_amount: Number(s.gross_amount),
    p_payment_type: s.payment_type ?? null,
    p_gateway_tx_id: s.transaction_id ?? null,
    p_status_code: s.status_code,
    p_signature_valid: true,
    p_payload: s as unknown as Json,
  });

  if (rpcError) {
    return NextResponse.json({ error: "Gagal merekonsiliasi status pembayaran." }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    transactionStatus: s.transaction_status,
    result,
  });
}
