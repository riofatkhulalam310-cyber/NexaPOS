import { NextRequest, NextResponse } from "next/server";

import { isSupabaseConfigured } from "@/lib/env";
import { createCorrelationId } from "@/lib/logger";

export const dynamic = "force-dynamic";

/**
 * Production health & readiness endpoint.
 * Intentionally exposes NO secrets, keys, or internal stack traces.
 */
export async function GET(request: NextRequest) {
  const correlationId = createCorrelationId(request.headers.get("x-correlation-id"));
  return NextResponse.json(
    {
      status: "ok",
      service: "nexapos",
      supabaseConfigured: isSupabaseConfigured(),
      timestamp: new Date().toISOString(),
      correlationId,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "x-correlation-id": correlationId,
      },
    },
  );
}
