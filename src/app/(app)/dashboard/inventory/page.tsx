import { Lock } from "lucide-react";
import type { Metadata } from "next";

import { EmptyState } from "@/components/dashboard/empty-state";
import { FadeIn } from "@/components/layout/fade-in";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { PERMISSIONS } from "@/config/permissions";
import { InventoryManager } from "@/features/inventory/components/inventory-manager";
import { listBranchInventory, listStockMovements } from "@/services/inventory.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const metadata: Metadata = { title: "Inventory Management" };

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string }>;
}) {
  const { tenant } = await requireBusinessContext();
  const canView =
    tenant.permissions.includes(PERMISSIONS.INVENTORY_VIEW) ||
    tenant.permissions.includes(PERMISSIONS.INVENTORY_MANAGE);

  if (!canView) {
    return (
      <Card className="p-2">
        <EmptyState
          icon={Lock}
          title="Akses Inventory Dibatasi"
          description="Peran akun Anda tidak memiliki izin untuk melihat data inventori."
        />
      </Card>
    );
  }

  const params = await searchParams;
  // Strictly validate query ?branch= against the user's permitted branches for this business.
  const selectedBranch =
    tenant.branches.find((b) => b.id === params.branch) ?? tenant.branch ?? tenant.branches[0];

  if (!selectedBranch) {
    return (
      <Card className="p-2">
        <EmptyState
          icon={Lock}
          title="Tidak Ada Cabang Aktif"
          description="Aktifkan minimal satu cabang untuk mengelola inventori."
        />
      </Card>
    );
  }

  const [items, movements] = await Promise.all([
    listBranchInventory(tenant.business.id, selectedBranch.id),
    listStockMovements(tenant.business.id, selectedBranch.id, { limit: 120 }),
  ]);

  const canAdjust =
    tenant.permissions.includes(PERMISSIONS.INVENTORY_ADJUST) ||
    tenant.permissions.includes(PERMISSIONS.INVENTORY_MANAGE);
  const canTransfer =
    tenant.permissions.includes(PERMISSIONS.INVENTORY_TRANSFER) ||
    tenant.permissions.includes(PERMISSIONS.INVENTORY_MANAGE);

  return (
    <div className="space-y-6">
      <FadeIn>
        <PageHeader
          title="Inventory Management"
          description={`Kontrol stok per cabang, batas minimum, dan ledger mutasi untuk ${tenant.business.name}.`}
        />
      </FadeIn>

      <FadeIn delay={0.05}>
        <InventoryManager
          items={items}
          movements={movements}
          branches={tenant.branches}
          selectedBranchId={selectedBranch.id}
          canAdjust={canAdjust}
          canTransfer={canTransfer}
        />
      </FadeIn>
    </div>
  );
}
