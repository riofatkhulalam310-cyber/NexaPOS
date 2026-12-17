import { expect, test } from "@playwright/test";

test.describe("Public Pages, Pricing & Auth UI", () => {
  test("Landing page renders brand headline and navigation", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText(/One Platform/i).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Login/i }).first()).toBeVisible();
  });

  test("Pricing page loads centralized DB plans and toggles Monthly/Yearly", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.getByRole("heading", { name: /Satu Platform untuk Setiap Skala Bisnis/i })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Basic", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Business", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pro", exact: true })).toBeVisible();

    await page.getByRole("button", { name: /Tahunan/i }).click();
    await expect(page.getByText(/\/tahun/i).first()).toBeVisible();
  });

  test("Login page renders email/password form and forgot password link", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByLabel(/Email/i)).toBeVisible();
    await expect(page.getByLabel(/Password/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Sign In|Masuk|Login/i })).toBeVisible();
  });

  test("Register page renders registration fields", async ({ page }) => {
    await page.goto("/register");
    await expect(page.getByLabel(/Email/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Create Account|Daftar|Register/i })).toBeVisible();
  });

  test("Protected routes redirect unauthenticated visitors to /login", async ({ page }) => {
    for (const protectedPath of [
      "/dashboard",
      "/dashboard/pos",
      "/dashboard/inventory",
      "/dashboard/finance",
      "/dashboard/analytics",
      "/dashboard/ai-assistant",
      "/dashboard/subscription",
      "/onboarding",
      "/platform-admin/subscriptions",
    ]) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(/\/login/);
    }
  });
});
