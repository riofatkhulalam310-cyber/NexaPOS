import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import { createCorrelationId, logServerEvent } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

function isAuthorizedCron(request: NextRequest): boolean {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected || expected.length < 16) return false;

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return false;

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(token, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Scheduled Subscription Reconciliation Endpoint.
 * Invoked by Vercel Cron, GitHub Actions, or Supabase pg_cron HTTP trigger.
 * Protected by server-only `CRON_SECRET` using constant-time comparison.
 */
export async function POST(request: NextRequest) {
  const correlationId = createCorrelationId(request.headers.get("x-correlation-id"));

  if (!isAuthorizedCron(request)) {
    logServerEvent("warn", "cron.reconcile_subscriptions.unauthorized", { correlationId });
    return NextResponse.json(
      { error: "Unauthorized", correlationId },
      { status: 401, headers: { "x-correlation-id": correlationId } },
    );
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("reconcile_all_subscriptions", {
      p_triggered_by: "scheduled_cron",
      p_correlation_id: correlationId,
    });

    if (error) {
      logServerEvent("error", "cron.reconcile_subscriptions.rpc_failed", {
        correlationId,
        code: error.code,
        message: error.message,
      });
      return NextResponse.json(
        { error: "Reconciliation failed", correlationId },
        { status: 500, headers: { "x-correlation-id": correlationId } },
      );
    }

    logServerEvent("info", "cron.reconcile_subscriptions.completed", {
      correlationId,
      summary: data,
    });

    return NextResponse.json(
      { ok: true, correlationId, result: data },
      { headers: { "x-correlation-id": correlationId } },
    );
  } catch (err) {
    logServerEvent("error", "cron.reconcile_subscriptions.exception", {
      correlationId,
      message: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json(
      { error: "Internal reconciliation error", correlationId },
      { status: 500, headers: { "x-correlation-id": correlationId } },
    );
  }
}
