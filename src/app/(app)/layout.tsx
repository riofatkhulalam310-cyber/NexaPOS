import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { requireBusinessContext } from "@/services/tenant.service";

// Session & tenant-dependent: always render per request with server-side authz.
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Authoritative server-side authorization:
  //   - Unauthenticated -> /login
  //   - No business membership -> /onboarding
  //   - Active member -> verified TenantContext + allowed branches via PostgreSQL RLS
  const { user, tenant, memberships } = await requireBusinessContext();

  const switcherBusinesses = memberships.map((m) => ({
    id: m.business.id,
    name: m.business.name,
    slug: m.business.slug,
    roleName: m.role.name,
  }));

  return (
    <DashboardShell
      user={{ email: user.email, fullName: user.fullName }}
      roleName={tenant.role.name}
      permissions={tenant.permissions}
      activeBusinessId={tenant.business.id}
      activeBusinessName={tenant.business.name}
      activeBusinessType={tenant.business.business_type}
      businesses={switcherBusinesses}
      activeBranchId={tenant.branch?.id ?? null}
      activeBranchName={tenant.branch?.name}
      branches={tenant.branches}
    >
      {children}
    </DashboardShell>
  );
}
