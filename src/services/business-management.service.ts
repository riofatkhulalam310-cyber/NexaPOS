import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { MemberStatus, Tables } from "@/types/database";

export type ManagedBranch = Tables<"branches">;

export type EmployeeRecord = {
  memberId: string;
  userId: string;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  roleId: string;
  roleKey: string;
  roleName: string;
  status: MemberStatus;
  isOwner: boolean;
  assignedBranchIds: string[];
  createdAt: string;
};

export type RoleWithPermissions = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
};

export type PermissionCatalogItem = {
  key: string;
  module: string;
  description: string | null;
};

/** Lists all branches (active & inactive) for the active business, main branch first. */
export async function listBusinessBranches(businessId: string): Promise<ManagedBranch[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("branches")
    .select("*")
    .eq("business_id", businessId)
    .order("is_main", { ascending: false })
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`Failed to load branches: ${error.message}`);
  }
  return data ?? [];
}

/** Lists all members of the active business along with profile info, role, and branch assignments. */
export async function listBusinessEmployees(
  businessId: string,
  ownerId: string,
): Promise<EmployeeRecord[]> {
  const supabase = await createClient();

  const [membersRes, memberBranchesRes] = await Promise.all([
    supabase
      .from("business_members")
      .select("id, user_id, role_id, role, status, created_at, role_info:roles!inner(id, key, name)")
      .eq("business_id", businessId)
      .order("created_at", { ascending: true }),
    supabase
      .from("member_branches")
      .select("member_id, branch_id")
      .eq("business_id", businessId),
  ]);

  if (membersRes.error) {
    throw new Error(`Failed to load business members: ${membersRes.error.message}`);
  }

  const members = membersRes.data ?? [];
  const userIds = members.map((m) => m.user_id);

  const profilesMap = new Map<string, { full_name: string | null; email: string | null; phone: string | null }>();
  if (userIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, email, phone")
      .in("id", userIds);

    for (const p of profiles ?? []) {
      profilesMap.set(p.id, { full_name: p.full_name, email: p.email, phone: p.phone });
    }
  }

  const branchesByMember = new Map<string, string[]>();
  for (const row of memberBranchesRes.data ?? []) {
    const list = branchesByMember.get(row.member_id) ?? [];
    list.push(row.branch_id);
    branchesByMember.set(row.member_id, list);
  }

  return members.map((m) => {
    const profile = profilesMap.get(m.user_id);
    return {
      memberId: m.id,
      userId: m.user_id,
      fullName: profile?.full_name ?? null,
      email: profile?.email ?? null,
      phone: profile?.phone ?? null,
      roleId: m.role_id,
      roleKey: m.role_info.key,
      roleName: m.role_info.name,
      status: m.status,
      isOwner: m.user_id === ownerId || m.role_info.key === "owner",
      assignedBranchIds: branchesByMember.get(m.id) ?? [],
      createdAt: m.created_at,
    };
  });
}

/** Loads all roles for the active business plus the global permissions catalog & matrix mapping. */
export async function getRolePermissionMatrix(businessId: string): Promise<{
  roles: RoleWithPermissions[];
  permissions: PermissionCatalogItem[];
}> {
  const supabase = await createClient();

  const [rolesRes, permsRes] = await Promise.all([
    supabase
      .from("roles")
      .select("id, key, name, description, is_system")
      .eq("business_id", businessId)
      .order("is_system", { ascending: false })
      .order("created_at", { ascending: true }),
    supabase.from("permissions").select("key, module, description").order("module", { ascending: true }),
  ]);

  if (rolesRes.error) throw new Error(`Failed to load roles: ${rolesRes.error.message}`);
  if (permsRes.error) throw new Error(`Failed to load permissions: ${permsRes.error.message}`);

  const roles = rolesRes.data ?? [];
  const roleIds = roles.map((r) => r.id);

  const permsByRole = new Map<string, string[]>();
  if (roleIds.length > 0) {
    const { data: rolePerms } = await supabase
      .from("role_permissions")
      .select("role_id, permission_key")
      .in("role_id", roleIds);

    for (const rp of rolePerms ?? []) {
      const list = permsByRole.get(rp.role_id) ?? [];
      list.push(rp.permission_key);
      permsByRole.set(rp.role_id, list);
    }
  }

  return {
    roles: roles.map((r) => ({
      id: r.id,
      key: r.key,
      name: r.name,
      description: r.description,
      isSystem: r.is_system,
      permissions: permsByRole.get(r.id) ?? [],
    })),
    permissions: permsRes.data ?? [],
  };
}
