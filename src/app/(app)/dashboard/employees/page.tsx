import { ShieldCheck, Users } from "lucide-react";
import type { Metadata } from "next";

import { FadeIn } from "@/components/layout/fade-in";
import { PageHeader } from "@/components/layout/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PERMISSIONS } from "@/config/permissions";
import { EmployeeManager } from "@/features/employees/components/employee-manager";
import { PermissionMatrix } from "@/features/employees/components/permission-matrix";
import {
  getRolePermissionMatrix,
  listBusinessBranches,
  listBusinessEmployees,
} from "@/services/business-management.service";
import { requireBusinessContext } from "@/services/tenant.service";

export const metadata: Metadata = { title: "Employees & Permissions" };

export default async function EmployeesPage() {
  const { user, tenant } = await requireBusinessContext();
  const businessId = tenant.business.id;

  const [employees, matrix, branches] = await Promise.all([
    listBusinessEmployees(businessId, tenant.business.owner_id),
    getRolePermissionMatrix(businessId),
    listBusinessBranches(businessId),
  ]);

  const canManageMembers = tenant.permissions.includes(PERMISSIONS.MEMBERS_MANAGE);

  return (
    <div className="space-y-6">
      <FadeIn>
        <PageHeader
          title="Employees & Permissions"
          description={`Kelola tim, peran, cakupan cabang, dan matriks izin untuk ${tenant.business.name}.`}
        />
      </FadeIn>

      <FadeIn delay={0.05}>
        <Tabs defaultValue="members">
          <TabsList className="w-fit bg-[#252535]/80">
            <TabsTrigger value="members">
              <Users className="size-4" />
              <span>Team Members ({employees.length})</span>
            </TabsTrigger>
            <TabsTrigger value="permissions">
              <ShieldCheck className="size-4" />
              <span>Role &amp; Permission Matrix</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="members" className="mt-4">
            <EmployeeManager
              employees={employees}
              roles={matrix.roles}
              branches={branches}
              currentUserId={user.id}
              canManage={canManageMembers}
            />
          </TabsContent>

          <TabsContent value="permissions" className="mt-4">
            <PermissionMatrix roles={matrix.roles} permissions={matrix.permissions} />
          </TabsContent>
        </Tabs>
      </FadeIn>
    </div>
  );
}
