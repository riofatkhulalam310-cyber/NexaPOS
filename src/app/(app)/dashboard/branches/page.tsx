import type { Metadata } from "next";

import { FadeIn } from "@/components/layout/fade-in";
import { PageHeader } from "@/components/layout/page-header";
import { PERMISSIONS } from "@/config/permissions";
import { BranchManager } from "@/features/branches/components/branch-manager";
import { listBusinessBranches } from "@/services/business-management.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const metadata: Metadata = { title: "Branches" };

export default async function BranchesPage() {
  const { tenant } = await requireBusinessContext();
  const branches = await listBusinessBranches(tenant.business.id);
  const canManage = tenant.permissions.includes(PERMISSIONS.BRANCHES_MANAGE);

  return (
    <div className="space-y-6">
      <FadeIn>
        <PageHeader
          title="Branch Management"
          description={`Kelola lokasi outlet dan cabang aktif untuk ${tenant.business.name}.`}
        />
      </FadeIn>

      <FadeIn delay={0.05}>
        <BranchManager
          branches={branches}
          activeBranchId={tenant.branch?.id ?? null}
          canManage={canManage}
        />
      </FadeIn>
    </div>
  );
}
