import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { PlatformAdminBillingConsole } from "@/features/subscription/components/platform-admin-billing";
import {
  getPlatformAdminBillingOverview,
  requirePlatformAdmin,
} from "@/features/subscription/services/subscription.service";

export const dynamic = "force-dynamic";

export default async function PlatformAdminSubscriptionsPage() {
  await requirePlatformAdmin();
  const data = await getPlatformAdminBillingOverview();

  return (
    <main className="min-h-screen bg-[#1C1C28] px-4 py-8 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 text-xs text-[#A1A1B5] hover:text-white"
        >
          <ArrowLeft className="size-4" /> Kembali ke Dashboard
        </Link>
        <PlatformAdminBillingConsole
          plans={data.plans}
          subscriptions={data.subscriptions}
          payments={data.payments}
          webhooks={data.webhooks}
          stats={data.stats}
        />
      </div>
    </main>
  );
}
