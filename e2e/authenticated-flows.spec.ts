import { expect, test } from "@playwright/test";

const TEST_EMAIL = process.env.E2E_TEST_EMAIL?.trim();
const TEST_PASSWORD = process.env.E2E_TEST_PASSWORD?.trim();

/**
 * Authenticated operational E2E suite.
 * Uses dedicated non-production test credentials via E2E_TEST_EMAIL & E2E_TEST_PASSWORD.
 * Never logs passwords and never uses production customer accounts.
 */
test.describe("Authenticated Operational Flows (Phases 4–12)", () => {
  test.skip(
    !TEST_EMAIL || !TEST_PASSWORD,
    "Set E2E_TEST_EMAIL and E2E_TEST_PASSWORD in .env.local to run authenticated browser flows.",
  );

  test("Owner logs in and verifies Dashboard, Business Context, Products, POS, Inventory, Finance, Analytics, AI & Subscription", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel(/Email/i).fill(TEST_EMAIL!);
    await page.getByLabel(/Password/i).fill(TEST_PASSWORD!);
    await page.getByRole("button", { name: /Sign In|Masuk|Login/i }).click();

    await page.waitForURL(/\/dashboard|\/onboarding/, { timeout: 25_000 });
    await expect(page).toHaveURL(/\/dashboard/);

    // Verify business context is loaded and isolated to the test tenant
    await expect(page.locator("body")).not.toContainText("Application error");
    await expect(page.locator("body")).not.toContainText("Kopi E2E Satu");

    const modules: { path: string; expectedText: RegExp }[] = [
      { path: "/dashboard", expectedText: /Overview|Dashboard|Revenue/i },
      { path: "/dashboard/products", expectedText: /Product|Produk/i },
      { path: "/dashboard/pos", expectedText: /Point of Sale|POS|Keranjang|Cart/i },
      { path: "/dashboard/inventory", expectedText: /Inventory|Stok/i },
      { path: "/dashboard/finance", expectedText: /Finance|Keuangan|Revenue/i },
      { path: "/dashboard/analytics", expectedText: /Analytics|Business Intelligence/i },
      { path: "/dashboard/ai-assistant", expectedText: /AI Business Assistant/i },
      { path: "/dashboard/subscription", expectedText: /Subscription|Billing|Paket Aktif/i },
    ];

    for (const mod of modules) {
      await page.goto(mod.path);
      await expect(page).toHaveURL(new RegExp(mod.path.replace(/\//g, "\\/")));
      await expect(page.locator("body")).toContainText(mod.expectedText);
      await expect(page.locator("body")).not.toContainText("Application error");
    }

    // Verify non-platform-admin tenant owner is blocked from /platform-admin/subscriptions
    await page.goto("/platform-admin/subscriptions");
    await expect(page).toHaveURL(/\/dashboard/);
  });
});
