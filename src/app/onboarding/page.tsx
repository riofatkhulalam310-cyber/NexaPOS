import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AppBackground } from "@/components/layout/app-background";
import { Logo } from "@/components/layout/logo";
import { LogoutButton } from "@/components/auth/logout-button";
import { OnboardingWizard } from "@/features/onboarding/components/onboarding-wizard";
import { requireAuth } from "@/services/auth.service";
import { resolveActiveTenant } from "@/services/tenant.service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Business Onboarding",
  description: "Siapkan profil dan ruang kerja bisnis NexaPOS Anda.",
};

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  // Authoritative server-side auth check.
  const user = await requireAuth("/onboarding");
  const params = await searchParams;
  const allowAdditionalBusiness = params.new === "1";

  // If the user already has a business and didn't explicitly request creating another one,
  // send them straight to their dashboard.
  if (!allowAdditionalBusiness) {
    const existing = await resolveActiveTenant(user.id);
    if (existing) {
      redirect("/dashboard");
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip">
      <AppBackground />

      <header className="mx-auto flex h-20 w-full max-w-6xl items-center justify-between px-5 sm:px-6">
        <Logo href="/" />
        <LogoutButton variant="outline" size="sm" />
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-5 pt-4 pb-16 sm:px-6">
        <OnboardingWizard
          userId={user.id}
          userEmail={user.email}
          initialFullName={user.fullName}
        />
      </main>
    </div>
  );
}
