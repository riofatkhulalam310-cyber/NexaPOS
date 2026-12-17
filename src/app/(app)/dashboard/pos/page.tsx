import { Lock } from "lucide-react";
import type { Metadata } from "next";

import { EmptyState } from "@/components/dashboard/empty-state";
import { FadeIn } from "@/components/layout/fade-in";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { getCategoryProfile } from "@/config/business-categories";
import { PERMISSIONS } from "@/config/permissions";
import { PosTerminal } from "@/features/pos/components/pos-terminal";
import { listBusinessProducts } from "@/services/pos.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const metadata: Metadata = { title: "Point of Sale" };

export default async function PosPage() {
  const { tenant } = await requireBusinessContext();
  const canUsePos = tenant.permissions.includes(PERMISSIONS.POS_ACCESS);

  if (!canUsePos) {
    return (
      <Card className="p-2">
        <EmptyState
          icon={Lock}
          title="Akses Point of Sale Dibatasi"
          description="Peran akun Anda tidak memiliki izin pos.access untuk memproses transaksi kasir."
        />
      </Card>
    );
  }

  const products = await listBusinessProducts(tenant.business.id, { activeOnly: true });
  const category = getCategoryProfile(tenant.business.business_type);

  return (
    <div className="space-y-6">
      <FadeIn>
        <PageHeader
          title="Point of Sale"
          description={`Kasir cepat untuk ${tenant.business.name}${tenant.branch ? ` · ${tenant.branch.name}` : ""}.`}
        />
      </FadeIn>

      <FadeIn delay={0.04}>
        <PosTerminal
          businessName={tenant.business.name}
          businessAddress={tenant.business.address}
          branchName={tenant.branch?.name ?? "Main Branch"}
          currency={tenant.business.currency}
          catalogTerm={category.catalogTerm}
          products={products}
        />
      </FadeIn>
    </div>
  );
}
