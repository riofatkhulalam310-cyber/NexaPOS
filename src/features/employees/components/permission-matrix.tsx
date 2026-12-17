import { Check, Minus, ShieldCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PermissionCatalogItem, RoleWithPermissions } from "@/services/business-management.service";

type PermissionMatrixProps = {
  roles: readonly RoleWithPermissions[];
  permissions: readonly PermissionCatalogItem[];
};

const ROLE_ORDER = ["owner", "admin", "manager", "cashier"];

export function PermissionMatrix({ roles, permissions }: PermissionMatrixProps) {
  const sortedRoles = [...roles].sort((a, b) => {
    const ai = ROLE_ORDER.indexOf(a.key);
    const bi = ROLE_ORDER.indexOf(b.key);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });

  return (
    <div className="space-y-5">
      {/* Role Overview Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {sortedRoles.map((role) => (
          <Card key={role.id} className="p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-primary" />
                <h3 className="text-sm font-semibold text-foreground">{role.name}</h3>
              </div>
              <Badge variant="outline" className="border-glass-border font-mono text-[10px] text-primary">
                {role.permissions.length} izin
              </Badge>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {role.description ?? "Peran operasional bisnis."}
            </p>
          </Card>
        ))}
      </div>

      {/* Full Permission Matrix Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Permission Matrix (Role-Based Access Control)</CardTitle>
          <CardDescription>
            Seluruh izin di bawah ini ditegakkan secara berlapis pada Server Actions dan PostgreSQL Row-Level Security
            (RLS).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-y border-glass-border text-[11px] text-muted-foreground uppercase">
                  <th className="py-3 pr-4 font-medium">Permission</th>
                  <th className="py-3 pr-4 font-medium">Module</th>
                  {sortedRoles.map((role) => (
                    <th key={role.id} className="px-3 py-3 text-center font-semibold text-foreground">
                      {role.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-glass-border">
                {permissions.map((perm) => (
                  <tr key={perm.key} className="transition-colors hover:bg-white/[0.02]">
                    <td className="py-3 pr-4">
                      <p className="font-mono text-xs font-medium text-foreground">{perm.key}</p>
                      {perm.description && (
                        <p className="text-[11px] text-muted-foreground">{perm.description}</p>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant="outline" className="border-glass-border bg-white/[0.03] text-[10px] capitalize">
                        {perm.module}
                      </Badge>
                    </td>
                    {sortedRoles.map((role) => {
                      const granted = role.permissions.includes(perm.key);
                      return (
                        <td key={role.id} className="px-3 py-3 text-center">
                          {granted ? (
                            <span className="mx-auto inline-grid size-6 place-items-center rounded-lg bg-primary/15 text-primary">
                              <Check className="size-3.5 stroke-[2.5]" />
                            </span>
                          ) : (
                            <span className="mx-auto inline-grid size-6 place-items-center text-muted-foreground/40">
                              <Minus className="size-3.5" />
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
