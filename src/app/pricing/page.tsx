import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { PublicPricingGrid } from "@/features/subscription/components/public-pricing-grid";
import { listPublicSubscriptionPlans } from "@/features/subscription/services/subscription.service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pricing — NexaPOS",
  description: "Paket langganan transparan NexaPOS untuk berbagai skala UMKM Indonesia.",
};

export default async function PricingPage() {
  const plans = await listPublicSubscriptionPlans();

  return (
    <main className="min-h-screen bg-[#1C1C28] px-4 py-14 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-10">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs text-[#A1A1B5] transition hover:text-white"
          >
            <ArrowLeft className="size-4" /> Kembali ke Beranda
          </Link>
          <Link
            href="/dashboard/subscription"
            className="rounded-xl border border-[#1EC1CB]/40 bg-[#1EC1CB]/10 px-4 py-1.5 text-xs font-medium text-[#1EC1CB] hover:bg-[#1EC1CB]/20"
          >
            Kelola Langganan
          </Link>
        </div>

        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#1EC1CB]">
            NexaPOS SaaS Pricing
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            Satu Platform untuk Setiap Skala Bisnis
          </h1>
          <p className="mt-3 text-sm text-[#A1A1B5]">
            Mulai dengan Free Trial 14 hari tanpa risiko. Upgrade, downgrade, atau batalkan kapan saja tanpa kehilangan data bisnis Anda.
          </p>
        </div>

        <PublicPricingGrid plans={plans} />
      </div>
    </main>
  );
}
