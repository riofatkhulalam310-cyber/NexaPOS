import type { BusinessType, Json, MemberStatus, Tables } from "@/types/database";

export type Profile = Tables<"profiles">;
export type Business = Tables<"businesses">;
export type BusinessSettings = Tables<"business_settings">;
export type Branch = Tables<"branches">;
export type Role = Tables<"roles">;
export type BusinessMember = Tables<"business_members">;

export type BranchSummary = Pick<Branch, "id" | "name" | "code" | "address" | "is_main">;

/** The tenant context resolved for the current authenticated request/user. */
export type TenantContext = {
  business: Pick<
    Business,
    | "id"
    | "name"
    | "slug"
    | "business_type"
    | "email"
    | "phone"
    | "address"
    | "currency"
    | "timezone"
    | "logo_url"
    | "owner_id"
  >;
  /** Currently active branch, strictly validated against the active business & member_branches. */
  branch: BranchSummary | null;
  /** All active branches the current user is permitted to access inside the active business. */
  branches: readonly BranchSummary[];
  role: Pick<Role, "id" | "key" | "name">;
  isOwner: boolean;
  permissions: readonly string[];
  memberStatus: MemberStatus;
  settings: Json | null;
};

export type { BusinessType, MemberStatus };
