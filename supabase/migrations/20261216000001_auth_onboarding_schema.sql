-- =====================================================================
-- NexaPOS — Phase 3: Auth, Onboarding, Business Settings & Hardened RLS
-- Extends `20261216000000_multi_tenant_foundation.sql` without breaking
-- any existing tables, constraints, or RBAC foundations.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. profiles: add `email`, safe signup trigger, and self-insert policy
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists email text;

create index if not exists profiles_email_idx on public.profiles (email);

-- Replace handle_new_user() so profile creation is idempotent and NEVER
-- blocks auth.users registration if an auxiliary error occurs.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, avatar_url)
  values (
    new.id,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
    new.email,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'avatar_url', '')), '')
  )
  on conflict (id) do update
  set
    email      = coalesce(excluded.email, public.profiles.email),
    full_name  = coalesce(excluded.full_name, public.profiles.full_name),
    avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
    updated_at = now();

  return new;
exception
  when others then
    -- Do not abort user registration; profile can be self-healed on first login.
    raise warning '[NexaPOS] handle_new_user failed for user %: %', new.id, sqlerrm;
    return new;
end;
$$;

-- Allow an authenticated user to create their own profile row if missing.
drop policy if exists "profiles_insert_self" on public.profiles;
create policy "profiles_insert_self" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

-- Keep column-level UPDATE grants aligned on profiles.
-- `email` is intentionally excluded from client UPDATE so profiles.email cannot be spoofed
-- out of sync with auth.users.email.
revoke update on public.profiles from authenticated, anon;
grant update (full_name, avatar_url, phone)
  on public.profiles to authenticated;

-- ---------------------------------------------------------------------
-- 2. businesses: add contact fields (email, phone, address)
-- ---------------------------------------------------------------------
alter table public.businesses
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists address text;

-- ---------------------------------------------------------------------
-- 3. business_members: expose canonical `role` text synced from `roles.key`
-- ---------------------------------------------------------------------
alter table public.business_members
  add column if not exists role text not null default 'cashier';

-- Backfill existing rows if any exist.
update public.business_members bm
set role = r.key
from public.roles r
where r.id = bm.role_id
  and bm.role <> r.key;

create index if not exists business_members_business_role_idx
  on public.business_members (business_id, role);

-- Keep `business_members.role` strictly synchronized with `roles.key`.
create or replace function public.sync_member_role_key()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_role_key text;
begin
  select r.key into v_role_key
  from public.roles r
  where r.id = new.role_id
    and r.business_id = new.business_id;

  if v_role_key is null then
    raise exception 'Role does not belong to this business';
  end if;

  new.role := v_role_key;
  return new;
end;
$$;

drop trigger if exists business_members_sync_role on public.business_members;
create trigger business_members_sync_role
  before insert or update of role_id on public.business_members
  for each row execute function public.sync_member_role_key();

-- Prevent direct tampering with `role` text (only `role_id` and `status` are updatable).
revoke update on public.business_members from authenticated, anon;
grant update (role_id, status)
  on public.business_members to authenticated;

-- ---------------------------------------------------------------------
-- 4. business_settings (1:1 per business, JSONB payload)
-- ---------------------------------------------------------------------
create table if not exists public.business_settings (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses (id) on delete cascade,
  settings    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
-- Note: `business_id unique` already creates a unique B-tree index automatically.

drop trigger if exists business_settings_updated_at on public.business_settings;
create trigger business_settings_updated_at
  before update on public.business_settings
  for each row execute function public.set_updated_at();

alter table public.business_settings enable row level security;

revoke update on public.business_settings from authenticated, anon;
grant update (settings) on public.business_settings to authenticated;

-- ---------------------------------------------------------------------
-- 5. Hardened Non-Recursive Owner & Role RLS Helpers
-- ---------------------------------------------------------------------
create or replace function public.is_business_owner(p_business_id uuid)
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

revoke all on function public.is_business_owner(uuid) from public, anon;
grant execute on function public.is_business_owner(uuid) to authenticated;

-- Tighten businesses UPDATE/DELETE so ONLY the business owner can modify
-- critical business identity/settings or remove the business.
drop policy if exists "businesses_update_settings" on public.businesses;
drop policy if exists "businesses_update_owner" on public.businesses;
create policy "businesses_update_owner" on public.businesses
  for update to authenticated
  using (public.is_business_owner(id))
  with check (public.is_business_owner(id));

drop policy if exists "businesses_delete_owner" on public.businesses;
create policy "businesses_delete_owner" on public.businesses
  for delete to authenticated
  using (public.is_business_owner(id));

revoke update on public.businesses from authenticated, anon;
grant update (name, slug, business_type, email, phone, address, currency, timezone, logo_url)
  on public.businesses to authenticated;

-- business_settings RLS:
--   * Active business members can read settings
--   * ONLY the business owner can insert, update, or delete critical settings
drop policy if exists "business_settings_select_member" on public.business_settings;
create policy "business_settings_select_member" on public.business_settings
  for select to authenticated
  using (public.is_business_member(business_id));

drop policy if exists "business_settings_insert_owner" on public.business_settings;
create policy "business_settings_insert_owner" on public.business_settings
  for insert to authenticated
  with check (public.is_business_owner(business_id));

drop policy if exists "business_settings_update_owner" on public.business_settings;
create policy "business_settings_update_owner" on public.business_settings
  for update to authenticated
  using (public.is_business_owner(business_id))
  with check (public.is_business_owner(business_id));

drop policy if exists "business_settings_delete_owner" on public.business_settings;
create policy "business_settings_delete_owner" on public.business_settings
  for delete to authenticated
  using (public.is_business_owner(business_id));

-- Prevent self-role escalation and self-removal on business_members:
-- even a member with `members.manage` cannot modify or delete their own membership row.
drop policy if exists "members_update_manage" on public.business_members;
create policy "members_update_manage" on public.business_members
  for update to authenticated
  using (
    public.has_permission(business_id, 'members.manage')
    and user_id <> (select auth.uid())
    and user_id <> (select b.owner_id from public.businesses b where b.id = business_id)
  )
  with check (
    public.has_permission(business_id, 'members.manage')
    and user_id <> (select auth.uid())
    and not exists (select 1 from public.roles r where r.id = role_id and r.key = 'owner')
  );

drop policy if exists "members_delete_manage" on public.business_members;
create policy "members_delete_manage" on public.business_members
  for delete to authenticated
  using (
    public.has_permission(business_id, 'members.manage')
    and user_id <> (select auth.uid())
    and user_id <> (select b.owner_id from public.businesses b where b.id = business_id)
  );

-- ---------------------------------------------------------------------
-- 6. RPC: create_business — extended atomic onboarding bootstrap
-- ---------------------------------------------------------------------
drop function if exists public.create_business(text, text, public.business_type);

create or replace function public.create_business(
  p_name          text,
  p_slug          text,
  p_business_type public.business_type default 'other',
  p_email         text default null,
  p_phone         text default null,
  p_address       text default null,
  p_currency      text default 'IDR',
  p_timezone      text default 'Asia/Jakarta',
  p_logo_url      text default null,
  p_settings      jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid := auth.uid();
  v_user_email  text;
  v_business_id uuid;
  v_owner_role  uuid;
  v_admin_role  uuid;
  v_mgr_role    uuid;
  v_cash_role   uuid;
  v_currency    char(3);
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  v_currency := upper(left(coalesce(nullif(trim(p_currency), ''), 'IDR'), 3));

  -- Self-heal profile if the signup trigger was ever skipped.
  select u.email into v_user_email from auth.users u where u.id = v_user_id;
  insert into public.profiles (id, email)
  values (v_user_id, v_user_email)
  on conflict (id) do nothing;

  insert into public.businesses (
    name, slug, business_type, email, phone, address, currency, timezone, logo_url, owner_id
  )
  values (
    trim(p_name),
    lower(trim(p_slug)),
    p_business_type,
    nullif(trim(coalesce(p_email, '')), ''),
    nullif(trim(coalesce(p_phone, '')), ''),
    nullif(trim(coalesce(p_address, '')), ''),
    v_currency,
    coalesce(nullif(trim(p_timezone), ''), 'Asia/Jakarta'),
    nullif(trim(coalesce(p_logo_url, '')), ''),
    v_user_id
  )
  returning id into v_business_id;

  -- Create default system roles for this tenant.
  insert into public.roles (business_id, key, name, description, is_system) values
    (v_business_id, 'owner',   'Owner',   'Full access to the business and critical settings', true)
    returning id into v_owner_role;
  insert into public.roles (business_id, key, name, description, is_system) values
    (v_business_id, 'admin',   'Admin',   'Manage operations and team', true)
    returning id into v_admin_role;
  insert into public.roles (business_id, key, name, description, is_system) values
    (v_business_id, 'manager', 'Manager', 'Manage products, stock and reports', true)
    returning id into v_mgr_role;
  insert into public.roles (business_id, key, name, description, is_system) values
    (v_business_id, 'cashier', 'Cashier', 'Operate the point of sale', true)
    returning id into v_cash_role;

  -- owner: all permissions
  insert into public.role_permissions (role_id, permission_key)
  select v_owner_role, p.key from public.permissions p;

  -- admin: operational management (cannot manage custom roles or critical owner-only business updates)
  insert into public.role_permissions (role_id, permission_key)
  select v_admin_role, p.key from public.permissions p where p.key not in ('roles.manage', 'settings.manage');

  -- manager: products, inventory, customers, reports, pos
  insert into public.role_permissions (role_id, permission_key)
  select v_mgr_role, unnest(array[
    'dashboard.view', 'pos.access', 'products.view', 'products.manage',
    'inventory.manage', 'customers.view', 'customers.manage', 'reports.view'
  ]);

  -- cashier: POS & read-only products/customers
  insert into public.role_permissions (role_id, permission_key)
  select v_cash_role, unnest(array['pos.access', 'products.view', 'customers.view']);

  -- Assign calling user as active Owner.
  insert into public.business_members (business_id, user_id, role_id, role, status)
  values (v_business_id, v_user_id, v_owner_role, 'owner', 'active');

  -- Bootstrap default main branch.
  insert into public.branches (business_id, name, code, address, phone)
  values (
    v_business_id,
    'Main Branch',
    'MAIN',
    nullif(trim(coalesce(p_address, '')), ''),
    nullif(trim(coalesce(p_phone, '')), '')
  );

  -- Bootstrap business_settings JSONB document.
  insert into public.business_settings (business_id, settings)
  values (
    v_business_id,
    coalesce(p_settings, '{}'::jsonb) || jsonb_build_object(
      'onboarding_completed', true,
      'onboarding_completed_at', now()
    )
  );

  return v_business_id;
end;
$$;

revoke all on function public.create_business(
  text, text, public.business_type, text, text, text, text, text, text, jsonb
) from public, anon;

grant execute on function public.create_business(
  text, text, public.business_type, text, text, text, text, text, text, jsonb
) to authenticated;
