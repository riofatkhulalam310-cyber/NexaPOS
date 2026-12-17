import { expect, test } from "@playwright/test";

test.describe("Security Headers, API Auth & Webhook Hardening", () => {
  test("GET /api/health returns 200 with security headers and correlation ID", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    expect(res.headers()["x-frame-options"]).toBe("DENY");
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
    expect(res.headers()["strict-transport-security"]).toContain("max-age=");
    expect(res.headers()["x-correlation-id"]).toBeTruthy();

    const body = (await res.json()) as { status: string; service: string };
    expect(body.status).toBe("ok");
    expect(body.service).toBe("nexapos");
  });

  test("POST /api/cron/reconcile-subscriptions rejects invalid CRON_SECRET with 401", async ({ request }) => {
    const res = await request.post("/api/cron/reconcile-subscriptions", {
      headers: { Authorization: "Bearer invalid-test-token" },
    });
    expect(res.status()).toBe(401);
  });

  test("POST /api/webhooks/midtrans rejects malformed payload with 400", async ({ request }) => {
    const res = await request.post("/api/webhooks/midtrans", {
      data: { order_id: "NXP-INVALID" },
    });
    expect(res.status()).toBe(400);
  });

  test("Protected API routes reject unauthenticated requests", async ({ request }) => {
    const checkout = await request.post("/api/subscription/checkout", {
      data: { planKey: "business", billingCycle: "monthly", idempotencyKey: "e2e-unauth-1234" },
      maxRedirects: 0,
    });
    expect([307, 401, 403]).toContain(checkout.status());

    const aiChat = await request.post("/api/ai/chat", {
      data: { message: "Berapa omzet bulan ini?" },
      maxRedirects: 0,
    });
    expect([307, 401, 403]).toContain(aiChat.status());

    const exportCsv = await request.get("/api/analytics/export?type=sales", {
      maxRedirects: 0,
    });
    expect([307, 401, 403]).toContain(exportCsv.status());
  });

  test("GET /auth/callback blocks external open-redirect attempts", async ({ request }) => {
    const res = await request.get("/auth/callback?next=//evil.example.com", {
      maxRedirects: 0,
    });
    expect(res.status()).toBe(307);
    const loc = res.headers()["location"] ?? "";
    expect(loc).not.toContain("evil.example.com");
    expect(loc).toContain("/login");
  });
});
