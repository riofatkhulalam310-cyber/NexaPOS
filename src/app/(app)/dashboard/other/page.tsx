import { PERMISSIONS } from "@/config/permissions";
import { OtherWorkspace } from "@/modules/other/components/other-workspace";
import { getOtherWorkspaceData } from "@/modules/other/services/other.service";
import { requireVerticalPageAccess } from "@/modules/shared/guards";

export const dynamic = "force-dynamic";

export default async function OtherModulePage() {
  const { tenant } = await requireVerticalPageAccess(
    ["other"],
    [PERMISSIONS.SETTINGS_MANAGE, PERMISSIONS.PRODUCTS_VIEW],
  );

  const { moduleSettings, services } = await getOtherWorkspaceData(tenant.business.id);

  return (
    <OtherWorkspace
      moduleSettings={moduleSettings}
      services={services}
      currency={tenant.business.currency}
    />
  );
}
