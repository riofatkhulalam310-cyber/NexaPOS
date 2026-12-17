import "server-only";

import crypto from "node:crypto";

export type MidtransConfigStatus = {
  configured: boolean;
  isProduction: boolean;
  environment: "sandbox" | "production";
  snapBaseUrl: string;
  apiBaseUrl: string;
};

export function getMidtransConfig(): MidtransConfigStatus {
  const isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true";
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim() ?? "";
  const clientKey = process.env.MIDTRANS_CLIENT_KEY?.trim() ?? "";
  return {
    configured: Boolean(serverKey && clientKey),
    isProduction,
    environment: isProduction ? "production" : "sandbox",
    snapBaseUrl: isProduction
      ? "https://app.midtrans.com"
      : "https://app.sandbox.midtrans.com",
    apiBaseUrl: isProduction
      ? "https://api.midtrans.com"
      : "https://api.sandbox.midtrans.com",
  };
}

/**
 * Verifies Midtrans webhook SHA-512 signature:
 *   SHA512(order_id + status_code + gross_amount + ServerKey)
 * Uses constant-time comparison to prevent timing side-channels.
 */
export function verifyMidtransSignature(params: {
  orderId: string;
  statusCode: string;
  grossAmount: string;
  signatureKey: string;
}): boolean {
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
  if (!serverKey || !params.signatureKey) return false;

  const expected = crypto
    .createHash("sha512")
    .update(`${params.orderId}${params.statusCode}${params.grossAmount}${serverKey}`)
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(params.signatureKey.trim().toLowerCase(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Deterministic idempotency key for Midtrans webhook events.
 * Prevents duplicate and replay processing even if Midtrans retries delivery.
 */
export function buildMidtransEventKey(params: {
  orderId: string;
  transactionStatus: string;
  statusCode: string;
  grossAmount: string;
  transactionId: string;
}): string {
  return crypto
    .createHash("sha256")
    .update(
      [
        params.orderId,
        params.transactionStatus.toLowerCase(),
        params.statusCode,
        params.grossAmount,
        params.transactionId,
      ].join("|"),
    )
    .digest("hex");
}

export type SnapSessionResult =
  | {
      ok: true;
      token: string;
      redirectUrl: string;
    }
  | {
      ok: false;
      error: string;
      unconfigured?: boolean;
    };

export async function createMidtransSnapSession(params: {
  orderId: string;
  grossAmount: number;
  planName: string;
  billingCycle: "monthly" | "yearly";
  customerName: string;
  customerEmail: string;
  finishUrl: string;
}): Promise<SnapSessionResult> {
  const cfg = getMidtransConfig();
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
  if (!cfg.configured || !serverKey) {
    return {
      ok: false,
      unconfigured: true,
      error:
        "Midtrans Sandbox belum dikonfigurasi (`MIDTRANS_SERVER_KEY` & `MIDTRANS_CLIENT_KEY` belum diisi di server).",
    };
  }

  const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(`${cfg.snapBaseUrl}/snap/v1/transactions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: authHeader,
      },
      body: JSON.stringify({
        transaction_details: {
          order_id: params.orderId,
          gross_amount: Math.round(params.grossAmount),
        },
        item_details: [
          {
            id: `nexapos-${params.planName.toLowerCase()}-${params.billingCycle}`,
            price: Math.round(params.grossAmount),
            quantity: 1,
            name: `NexaPOS ${params.planName} (${params.billingCycle === "yearly" ? "Tahunan" : "Bulanan"})`.slice(
              0,
              50,
            ),
          },
        ],
        customer_details: {
          first_name: params.customerName.slice(0, 60),
          email: params.customerEmail,
        },
        callbacks: {
          finish: params.finishUrl,
        },
      }),
    });

    const data = (await res.json()) as {
      token?: string;
      redirect_url?: string;
      error_messages?: string[];
    };

    if (!res.ok || !data.token || !data.redirect_url) {
      return {
        ok: false,
        error: data.error_messages?.[0] ?? `Midtrans Snap gagal (HTTP ${res.status}).`,
      };
    }

    return {
      ok: true,
      token: data.token,
      redirectUrl: data.redirect_url,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      error: isTimeout
        ? "Timeout saat menghubungi Midtrans Sandbox."
        : "Gagal terhubung ke Midtrans Sandbox.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export type MidtransStatusResponse = {
  order_id: string;
  transaction_status: string;
  fraud_status?: string;
  gross_amount: string;
  payment_type?: string;
  transaction_id?: string;
  status_code: string;
  signature_key?: string;
};

export async function fetchMidtransTransactionStatus(
  orderId: string,
): Promise<{ ok: true; data: MidtransStatusResponse } | { ok: false; error: string }> {
  const cfg = getMidtransConfig();
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
  if (!cfg.configured || !serverKey) {
    return { ok: false, error: "Midtrans Sandbox belum dikonfigurasi di server." };
  }

  const authHeader = `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(
      `${cfg.apiBaseUrl}/v2/${encodeURIComponent(orderId)}/status`,
      {
        method: "GET",
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          Authorization: authHeader,
        },
      },
    );

    const data = (await res.json()) as MidtransStatusResponse & { status_message?: string };
    if (!res.ok || !data.order_id || !data.transaction_status) {
      return {
        ok: false,
        error: data.status_message ?? `Status transaksi tidak ditemukan di Midtrans (HTTP ${res.status}).`,
      };
    }

    return { ok: true, data };
  } catch {
    return { ok: false, error: "Gagal memeriksa status transaksi ke Midtrans." };
  } finally {
    clearTimeout(timer);
  }
}
