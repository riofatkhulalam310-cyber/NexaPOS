import { ArrowLeft, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/dashboard/empty-state";
import { FadeIn } from "@/components/layout/fade-in";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PERMISSIONS } from "@/config/permissions";
import { StockTransferManager } from "@/features/inventory/components/stock-transfer-manager";
import { listStockTransfers } from "@/services/inventory.service";
import { listBusinessProducts } from "@/services/pos.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const metadata: Metadata = { title: "Stock Transfers" };

export default async function StockTransfersPage() {
  const { tenant } = await requireBusinessContext();
  const canView =
    tenant.permissions.includes(PERMISSIONS.INVENTORY_VIEW) ||
    tenant.permissions.includes(PERMISSIONS.INVENTORY_TRANSFER) ||
    tenant.permissions.includes(PERMISSIONS.INVENTORY_MANAGE);

  if (!canView) {
    return (
      <Card className="p-2">
        <EmptyState
          icon={Lock}
          title="Akses Transfer Stok Dibatasi"
          description="Peran akun Anda tidak memiliki izin untuk mengakses transfer stok antarcabang."
        />
      </Card>
    );
  }

  const [transfers, products] = await Promise.all([
    listStockTransfers(tenant.business.id),
    listBusinessProducts(tenant.business.id, { activeOnly: true }),
  ]);

  const canTransfer =
    tenant.permissions.includes(PERMISSIONS.INVENTORY_TRANSFER) ||
    tenant.permissions.includes(PERMISSIONS.INVENTORY_MANAGE);

  return (
    <div className="space-y-6">
      <FadeIn>
        <PageHeader
          title="Stock Transfers"
          description={`Pindahkan stok antar cabang secara atomik untuk ${tenant.business.name}.`}
          actions={
            <Button asChild variant="outline" size="sm" className="rounded-xl">
              <Link href="/dashboard/inventory">
                <ArrowLeft className="size-4" />
                Kembali ke Inventory
              </Link>
            </Button>
          }
        />
      </FadeIn>

      <FadeIn delay={0.05}>
        <StockTransferManager
          transfers={transfers}
          branches={tenant.branches}
          products={products}
          canTransfer={canTransfer}
        />
      </FadeIn>
    </div>
  );
}
