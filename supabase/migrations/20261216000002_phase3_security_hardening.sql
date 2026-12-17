-- =====================================================================
-- NexaPOS — Phase 3 Final Hardening Migration
-- Resolves Supabase Security & Performance Advisor warnings without
-- altering table structures, data, or authorization semantics:
--   1. Revoke direct EXECUTE on trigger function `public.handle_new_user()`
--   2. Move internal RLS SECURITY DEFINER helpers into non-exposed `private` schema
--   3. Split `FOR ALL` policies on `role_permissions` & `member_branches`
--      into explicit INSERT/UPDATE/DELETE policies (eliminates multiple permissive SELECT)
--   4. Add covering indexes for the 3 unindexed foreign keys
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Trigger function: revoke unnecessary direct EXECUTE privileges
-- ---------------------------------------------------------------------
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Non-exposed `private` schema for internal RLS SECURITY DEFINER helpers
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_business_member(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

create or replace function private.is_business_owner(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.businesses b
    join public.business_members m
      on m.business_id = b.id
     and m.user_id = (select auth.uid())
     and m.status = 'active'
    where b.id = p_business_id
      and b.owner_id = (select auth.uid())
  );
$$;

create or replace function private.has_permission(p_business_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members m
    join public.role_permissions rp on rp.role_id = m.role_id
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and rp.permission_key = p_permission
  );
$$;

revoke all on function private.is_business_member(uuid) from public, anon;
revoke all on function private.is_business_owner(uuid) from public, anon;
revoke all on function private.has_permission(uuid, text) from public, anon;
grant execute on function private.is_business_member(uuid) to authenticated;
grant execute on function private.is_business_owner(uuid) to authenticated;
grant execute on function private.has_permission(uuid, text) to authenticated;

-- Rebind all RLS policies to `private.*` helpers and eliminate overlapping SELECT policies

-- profiles
drop policy if exists "profiles_select_self_or_comember" on public.profiles;
create policy "profiles_select_self_or_comember" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.business_members m
      where m.user_id = profiles.id
        and private.is_business_member(m.business_id)
    )
  );

-- businesses
drop policy if exists "businesses_select_member" on public.businesses;
create policy "businesses_select_member" on public.businesses
  for select to authenticated
  using (private.is_business_member(id));

drop policy if exists "businesses_update_owner" on public.businesses;
create policy "businesses_update_owner" on public.businesses
  for update to authenticated
  using (private.is_business_owner(id))
  with check (private.is_business_owner(id));

drop policy if exists "businesses_delete_owner" on public.businesses;
create policy "businesses_delete_owner" on public.businesses
  for delete to authenticated
  using (private.is_business_owner(id));

-- business_settings
drop policy if exists "business_settings_select_member" on public.business_settings;
create policy "business_settings_select_member" on public.business_settings
  for select to authenticated
  using (private.is_business_member(business_id));

drop policy if exists "business_settings_insert_owner" on public.business_settings;
create policy "business_settings_insert_owner" on public.business_settings
  for insert to authenticated
  with check (private.is_business_owner(business_id));

drop policy if exists "business_settings_update_owner" on public.business_settings;
create policy "business_settings_update_owner" on public.business_settings
  for update to authenticated
  using (private.is_business_owner(business_id))
  with check (private.is_business_owner(business_id));

drop policy if exists "business_settings_delete_owner" on public.business_settings;
create policy "business_settings_delete_owner" on public.business_settings
  for delete to authenticated
  using (private.is_business_owner(business_id));

-- branches
drop policy if exists "branches_select_member" on public.branches;
create policy "branches_select_member" on public.branches
  for select to authenticated
  using (private.is_business_member(business_id));

drop policy if exists "branches_insert_manage" on public.branches;
create policy "branches_insert_manage" on public.branches
  for insert to authenticated
  with check (private.has_permission(business_id, 'branches.manage'));

drop policy if exists "branches_update_manage" on public.branches;
create policy "branches_update_manage" on public.branches
  for update to authenticated
  using (private.has_permission(business_id, 'branches.manage'))
  with check (private.has_permission(business_id, 'branches.manage'));

drop policy if exists "branches_delete_manage" on public.branches;
create policy "branches_delete_manage" on public.branches
  for delete to authenticated
  using (private.has_permission(business_id, 'branches.manage'));

-- roles
drop policy if exists "roles_select_member" on public.roles;
create policy "roles_select_member" on public.roles
  for select to authenticated
  using (private.is_business_member(business_id));

drop policy if exists "roles_insert_manage" on public.roles;
create policy "roles_insert_manage" on public.roles
  for insert to authenticated
  with check (private.has_permission(business_id, 'roles.manage') and is_system = false);

drop policy if exists "roles_update_manage" on public.roles;
create policy "roles_update_manage" on public.roles
  for update to authenticated
  using (private.has_permission(business_id, 'roles.manage') and is_system = false)
  with check (private.has_permission(business_id, 'roles.manage') and is_system = false);

drop policy if exists "roles_delete_manage" on public.roles;
create policy "roles_delete_manage" on public.roles
  for delete to authenticated
  using (private.has_permission(business_id, 'roles.manage') and is_system = false);

-- role_permissions (split FOR ALL into INSERT/UPDATE/DELETE to avoid overlapping SELECT)
drop policy if exists "role_permissions_select_member" on public.role_permissions;
create policy "role_permissions_select_member" on public.role_permissions
  for select to authenticated
  using (exists (
    select 1 from public.roles r
    where r.id = role_permissions.role_id
      and private.is_business_member(r.business_id)
  ));

drop policy if exists "role_permissions_write_manage" on public.role_permissions;
create policy "role_permissions_insert_manage" on public.role_permissions
  for insert to authenticated
  with check (exists (
    select 1 from public.roles r
    where r.id = role_permissions.role_id
      and r.is_system = false
      and private.has_permission(r.business_id, 'roles.manage')
  ));

create policy "role_permissions_update_manage" on public.role_permissions
  for update to authenticated
  using (exists (
    select 1 from public.roles r
    where r.id = role_permissions.role_id
      and r.is_system = false
      and private.has_permission(r.business_id, 'roles.manage')
  ))
  with check (exists (
    select 1 from public.roles r
    where r.id = role_permissions.role_id
      and r.is_system = false
      and private.has_permission(r.business_id, 'roles.manage')
  ));

create policy "role_permissions_delete_manage" on public.role_permissions
  for delete to authenticated
  using (exists (
    select 1 from public.roles r
    where r.id = role_permissions.role_id
      and r.is_system = false
      and private.has_permission(r.business_id, 'roles.manage')
  ));

-- business_members
drop policy if exists "members_select_member" on public.business_members;
create policy "members_select_member" on public.business_members
  for select to authenticated
  using (private.is_business_member(business_id));

drop policy if exists "members_insert_manage" on public.business_members;
create policy "members_insert_manage" on public.business_members
  for insert to authenticated
  with check (
    private.has_permission(business_id, 'members.manage')
    and not exists (select 1 from public.roles r where r.id = role_id and r.key = 'owner')
  );

drop policy if exists "members_update_manage" on public.business_members;
create policy "members_update_manage" on public.business_members
  for update to authenticated
  using (
    private.has_permission(business_id, 'members.manage')
    and user_id <> (select auth.uid())
    and user_id <> (select b.owner_id from public.businesses b where b.id = business_id)
  )
  with check (
    private.has_permission(business_id, 'members.manage')
    and user_id <> (select auth.uid())
    and not exists (select 1 from public.roles r where r.id = role_id and r.key = 'owner')
  );

drop policy if exists "members_delete_manage" on public.business_members;
create policy "members_delete_manage" on public.business_members
  for delete to authenticated
  using (
    private.has_permission(business_id, 'members.manage')
    and user_id <> (select auth.uid())
    and user_id <> (select b.owner_id from public.businesses b where b.id = business_id)
  );

-- member_branches (split FOR ALL into INSERT/UPDATE/DELETE to avoid overlapping SELECT)
drop policy if exists "member_branches_select_member" on public.member_branches;
create policy "member_branches_select_member" on public.member_branches
  for select to authenticated
  using (private.is_business_member(business_id));

drop policy if exists "member_branches_write_manage" on public.member_branches;
create policy "member_branches_insert_manage" on public.member_branches
  for insert to authenticated
  with check (private.has_permission(business_id, 'members.manage'));

create policy "member_branches_update_manage" on public.member_branches
  for update to authenticated
  using (private.has_permission(business_id, 'members.manage'))
  with check (private.has_permission(business_id, 'members.manage'));

create policy "member_branches_delete_manage" on public.member_branches
  for delete to authenticated
  using (private.has_permission(business_id, 'members.manage'));

-- Remove now-unused public copies of the internal RLS helpers so they are no longer
-- exposed as PostgREST RPC endpoints.
drop function if exists public.is_business_member(uuid);
drop function if exists public.is_business_owner(uuid);
drop function if exists public.has_permission(uuid, text);

-- ---------------------------------------------------------------------
-- 3. Covering indexes for unindexed foreign keys
-- ---------------------------------------------------------------------
create index if not exists business_members_business_role_id_idx
  on public.business_members (business_id, role_id);

create index if not exists member_branches_business_member_idx
  on public.member_branches (business_id, member_id);

create index if not exists role_permissions_permission_key_idx
  on public.role_permissions (permission_key);
