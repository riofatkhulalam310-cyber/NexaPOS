import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  buildMidtransEventKey,
  verifyMidtransSignature,
} from "@/features/subscription/providers/midtrans";
import { createCorrelationId, logServerEvent } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";

const midtransWebhookSchema = z.object({
  order_id: z.string().min(1),
  status_code: z.string().min(1),
  gross_amount: z.union([z.string(), z.number()]).transform((v) => String(v)),
  signature_key: z.string().min(1),
  transaction_status: z.string().min(1),
  fraud_status: z.string().optional().nullable(),
  payment_type: z.string().optional().nullable(),
  transaction_id: z.string().optional().nullable(),
});

/**
 * Midtrans Payment Notification Webhook.
 * Security invariants:
 * - Verifies SHA-512 signature using server-only MIDTRANS_SERVER_KEY (constant-time).
 * - Never trusts browser redirect or unverified payload.
 * - Enforces idempotency, replay protection, amount verification, and out-of-order
 *   state protection atomically inside PostgreSQL `process_midtrans_webhook_event`.
 */
export async function POST(request: NextRequest) {
  const correlationId = createCorrelationId(request.headers.get("x-correlation-id"));
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    logServerEvent("warn", "webhook.midtrans.invalid_json", { correlationId });
    return NextResponse.json({ error: "Invalid JSON payload", correlationId }, { status: 400 });
  }

  const parsed = midtransWebhookSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Missing required Midtrans fields" }, { status: 400 });
  }

  const payload = parsed.data;
  const numericAmount = Number(payload.gross_amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return NextResponse.json({ error: "Invalid gross_amount" }, { status: 400 });
  }

  const signatureValid = verifyMidtransSignature({
    orderId: payload.order_id,
    statusCode: payload.status_code,
    grossAmount: payload.gross_amount,
    signatureKey: payload.signature_key,
  });

  const eventKey = buildMidtransEventKey({
    orderId: payload.order_id,
    transactionStatus: payload.transaction_status,
    statusCode: payload.status_code,
    grossAmount: payload.gross_amount,
    transactionId: payload.transaction_id ?? "",
  });

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("process_midtrans_webhook_event", {
    p_event_key: eventKey,
    p_order_id: payload.order_id,
    p_transaction_status: payload.transaction_status,
    p_fraud_status: payload.fraud_status ?? null,
    p_gross_amount: numericAmount,
    p_payment_type: payload.payment_type ?? null,
    p_gateway_tx_id: payload.transaction_id ?? null,
    p_status_code: payload.status_code,
    p_signature_valid: signatureValid,
    p_payload: rawBody as Json,
  });

  if (error) {
    logServerEvent("error", "webhook.midtrans.rpc_error", {
      correlationId,
      orderId: payload.order_id,
      code: error.code,
    });
    return NextResponse.json({ error: "Webhook processing error", correlationId }, { status: 500 });
  }

  const result = (data && typeof data === "object" && !Array.isArray(data)
    ? data
    : {}) as Record<string, unknown>;

  logServerEvent(
    result.status === "invalid_signature" || result.status === "amount_mismatch" ? "warn" : "info",
    "webhook.midtrans.processed",
    {
      correlationId,
      orderId: payload.order_id,
      transactionStatus: payload.transaction_status,
      outcome: result.status,
    },
  );

  if (result.status === "invalid_signature") {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }
  if (result.status === "amount_mismatch") {
    return NextResponse.json({ error: "Amount mismatch" }, { status: 400 });
  }
  if (result.status === "order_not_found") {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, result });
}
