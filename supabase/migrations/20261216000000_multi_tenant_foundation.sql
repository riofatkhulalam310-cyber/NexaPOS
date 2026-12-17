-- =====================================================================
-- NexaPOS — Multi-tenant foundation
-- Tables : profiles, businesses, branches, permissions, roles,
--          role_permissions, business_members, member_branches
-- Every tenant-owned row carries `business_id`. Access is enforced by
-- Row Level Security using SECURITY DEFINER helper functions.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.business_type as enum (
  'food_beverage', 'retail', 'grocery', 'laundry', 'barbershop',
  'salon', 'automotive', 'wholesale', 'other'
);

create type public.member_status as enum ('invited', 'active', 'suspended');

-- ---------------------------------------------------------------------
-- Utility: updated_at trigger
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text,
  avatar_url  text,
  phone       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create a profile whenever a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- businesses (the tenant)
-- ---------------------------------------------------------------------
create table public.businesses (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(name) between 2 and 120),
  slug           text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  business_type  public.business_type not null default 'other',
  owner_id       uuid not null references auth.users (id) on delete restrict,
  currency       char(3) not null default 'IDR',
  timezone       text not null default 'Asia/Jakarta',
  logo_url       text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index businesses_owner_id_idx on public.businesses (owner_id);

create trigger businesses_updated_at before update on public.businesses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- branches (outlets / stores of a business)
-- ---------------------------------------------------------------------
create table public.branches (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 120),
  code         text,
  address      text,
  phone        text,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (business_id, code)
);

create index branches_business_id_idx on public.branches (business_id);

create trigger branches_updated_at before update on public.branches
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- permissions (global catalog, managed by platform migrations only)
-- ---------------------------------------------------------------------
create table public.permissions (
  key          text primary key check (key ~ '^[a-z_]+\.[a-z_]+$'),
  module       text not null,
  description  text
);

-- ---------------------------------------------------------------------
-- roles (scoped per business)
-- ---------------------------------------------------------------------
create table public.roles (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  key          text not null check (key ~ '^[a-z_]+$'),
  name         text not null,
  description  text,
  is_system    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (business_id, key),
  unique (business_id, id) -- enables composite FKs that guarantee same-tenant links
);

create index roles_business_id_idx on public.roles (business_id);

create trigger roles_updated_at before update on public.roles
  for each row execute function public.set_updated_at();

create table public.role_permissions (
  role_id         uuid not null references public.roles (id) on delete cascade,
  permission_key  text not null references public.permissions (key) on delete cascade,
  primary key (role_id, permission_key)
);

-- ---------------------------------------------------------------------
-- business_members (user <-> business, with a role)
-- ---------------------------------------------------------------------
create table public.business_members (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role_id      uuid not null,
  status       public.member_status not null default 'active',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (business_id, user_id),
  unique (business_id, id),
  -- the role MUST belong to the same business as the membership
  foreign key (business_id, role_id) references public.roles (business_id, id) on delete restrict
);

create index business_members_user_id_idx on public.business_members (user_id);
create index business_members_role_id_idx on public.business_members (role_id);

create trigger business_members_updated_at before update on public.business_members
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- member_branches (optional branch restriction for a member)
-- No rows for a member = access to all branches of the business.
-- ---------------------------------------------------------------------
create table public.member_branches (
  business_id  uuid not null,
  member_id    uuid not null,
  branch_id    uuid not null references public.branches (id) on delete cascade,
  primary key (member_id, branch_id),
  foreign key (business_id, member_id)
    references public.business_members (business_id, id) on delete cascade
);

create index member_branches_branch_id_idx on public.member_branches (branch_id);

-- Ensure the branch belongs to the same business as the member.
create or replace function public.ensure_member_branch_tenant()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.branches b
    where b.id = new.branch_id and b.business_id = new.business_id
  ) then
    raise exception 'Branch does not belong to this business';
  end if;
  return new;
end;
$$;

create trigger member_branches_tenant_check
  before insert or update on public.member_branches
  for each row execute function public.ensure_member_branch_tenant();

-- =====================================================================
-- RLS helper functions (SECURITY DEFINER avoids recursive RLS lookups)
-- =====================================================================
create or replace function public.is_business_member(p_business_id uuid)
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

create or replace function public.has_permission(p_business_id uuid, p_permission text)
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

revoke all on function public.is_business_member(uuid) from public, anon;
revoke all on function public.has_permission(uuid, text) from public, anon;
grant execute on function public.is_business_member(uuid) to authenticated;
grant execute on function public.has_permission(uuid, text) to authenticated;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles          enable row level security;
alter table public.businesses        enable row level security;
alter table public.branches          enable row level security;
alter table public.permissions       enable row level security;
alter table public.roles             enable row level security;
alter table public.role_permissions  enable row level security;
alter table public.business_members  enable row level security;
alter table public.member_branches   enable row level security;

-- profiles: a user sees/edits own profile, and profiles of co-members.
create policy "profiles_select_self_or_comember" on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.business_members m
      where m.user_id = profiles.id
        and public.is_business_member(m.business_id)
    )
  );

create policy "profiles_update_self" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- businesses: members can read; settings permission to update.
-- Creation goes through public.create_business() (no direct INSERT policy).
create policy "businesses_select_member" on public.businesses
  for select to authenticated
  using (public.is_business_member(id));

create policy "businesses_update_settings" on public.businesses
  for update to authenticated
  using (public.has_permission(id, 'settings.manage'))
  with check (public.has_permission(id, 'settings.manage'));

-- branches
create policy "branches_select_member" on public.branches
  for select to authenticated
  using (public.is_business_member(business_id));

create policy "branches_insert_manage" on public.branches
  for insert to authenticated
  with check (public.has_permission(business_id, 'branches.manage'));

create policy "branches_update_manage" on public.branches
  for update to authenticated
  using (public.has_permission(business_id, 'branches.manage'))
  with check (public.has_permission(business_id, 'branches.manage'));

create policy "branches_delete_manage" on public.branches
  for delete to authenticated
  using (public.has_permission(business_id, 'branches.manage'));

-- permissions: read-only catalog for signed-in users.
create policy "permissions_select_authenticated" on public.permissions
  for select to authenticated
  using (true);

-- roles
create policy "roles_select_member" on public.roles
  for select to authenticated
  using (public.is_business_member(business_id));

create policy "roles_insert_manage" on public.roles
  for insert to authenticated
  with check (public.has_permission(business_id, 'roles.manage') and is_system = false);

create policy "roles_update_manage" on public.roles
  for update to authenticated
  using (public.has_permission(business_id, 'roles.manage') and is_system = false)
  with check (public.has_permission(business_id, 'roles.manage') and is_system = false);

create policy "roles_delete_manage" on public.roles
  for delete to authenticated
  using (public.has_permission(business_id, 'roles.manage') and is_system = false);

-- role_permissions (scoped through the role's business)
create policy "role_permissions_select_member" on public.role_permissions
  for select to authenticated
  using (exists (
    select 1 from public.roles r
    where r.id = role_permissions.role_id
      and public.is_business_member(r.business_id)
  ));

create policy "role_permissions_write_manage" on public.role_permissions
  for all to authenticated
  using (exists (
    select 1 from public.roles r
    where r.id = role_permissions.role_id
      and r.is_system = false
      and public.has_permission(r.business_id, 'roles.manage')
  ))
  with check (exists (
    select 1 from public.roles r
    where r.id = role_permissions.role_id
      and r.is_system = false
      and public.has_permission(r.business_id, 'roles.manage')
  ));

-- business_members
create policy "members_select_member" on public.business_members
  for select to authenticated
  using (public.is_business_member(business_id));

-- Privilege-escalation guards:
--  * nobody can assign the system `owner` role through the API
--  * the business owner's membership cannot be modified or removed
create policy "members_insert_manage" on public.business_members
  for insert to authenticated
  with check (
    public.has_permission(business_id, 'members.manage')
    and not exists (select 1 from public.roles r where r.id = role_id and r.key = 'owner')
  );

create policy "members_update_manage" on public.business_members
  for update to authenticated
  using (
    public.has_permission(business_id, 'members.manage')
    and user_id <> (select b.owner_id from public.businesses b where b.id = business_id)
  )
  with check (
    public.has_permission(business_id, 'members.manage')
    and not exists (select 1 from public.roles r where r.id = role_id and r.key = 'owner')
  );

create policy "members_delete_manage" on public.business_members
  for delete to authenticated
  using (
    public.has_permission(business_id, 'members.manage')
    and user_id <> (select b.owner_id from public.businesses b where b.id = business_id)
  );

-- member_branches
create policy "member_branches_select_member" on public.member_branches
  for select to authenticated
  using (public.is_business_member(business_id));

create policy "member_branches_write_manage" on public.member_branches
  for all to authenticated
  using (public.has_permission(business_id, 'members.manage'))
  with check (public.has_permission(business_id, 'members.manage'));

-- =====================================================================
-- Column-level UPDATE grants
-- Prevent moving rows across tenants (business_id) or hijacking
-- ownership (owner_id) even when an UPDATE policy passes.
-- =====================================================================
revoke update on public.businesses, public.branches, public.roles,
  public.business_members, public.profiles from authenticated, anon;

grant update (name, slug, business_type, currency, timezone, logo_url)
  on public.businesses to authenticated;
grant update (name, code, address, phone, is_active)
  on public.branches to authenticated;
grant update (name, description)
  on public.roles to authenticated;
grant update (role_id, status)
  on public.business_members to authenticated;
grant update (full_name, avatar_url, phone)
  on public.profiles to authenticated;

-- =====================================================================
-- Seed: permission catalog
-- =====================================================================
insert into public.permissions (key, module, description) values
  ('dashboard.view',   'dashboard', 'View business dashboard'),
  ('settings.manage',  'settings',  'Manage business settings'),
  ('branches.manage',  'branches',  'Create, update and delete branches'),
  ('roles.manage',     'roles',     'Manage custom roles and permissions'),
  ('members.manage',   'members',   'Invite and manage team members'),
  ('pos.access',       'pos',       'Use the point of sale'),
  ('products.view',    'products',  'View products'),
  ('products.manage',  'products',  'Create, update and delete products'),
  ('inventory.manage', 'inventory', 'Manage stock and inventory'),
  ('customers.view',   'customers', 'View customers'),
  ('customers.manage', 'customers', 'Manage customers'),
  ('reports.view',     'reports',   'View reports and analytics')
on conflict (key) do nothing;

-- =====================================================================
-- RPC: create_business — atomic tenant bootstrap
-- Creates the business, default system roles, owner membership, and a
-- main branch, all owned by the calling user.
-- =====================================================================
create or replace function public.create_business(
  p_name text,
  p_slug text,
  p_business_type public.business_type default 'other'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid := auth.uid();
  v_business_id uuid;
  v_owner_role  uuid;
  v_admin_role  uuid;
  v_mgr_role    uuid;
  v_cash_role   uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  insert into public.businesses (name, slug, business_type, owner_id)
  values (p_name, p_slug, p_business_type, v_user_id)
  returning id into v_business_id;

  insert into public.roles (business_id, key, name, description, is_system) values
    (v_business_id, 'owner',   'Owner',   'Full access to the business', true)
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

  -- owner: everything
  insert into public.role_permissions (role_id, permission_key)
  select v_owner_role, p.key from public.permissions p;

  -- admin: everything except role management
  insert into public.role_permissions (role_id, permission_key)
  select v_admin_role, p.key from public.permissions p where p.key <> 'roles.manage';

  insert into public.role_permissions (role_id, permission_key)
  select v_mgr_role, unnest(array[
    'dashboard.view', 'pos.access', 'products.view', 'products.manage',
    'inventory.manage', 'customers.view', 'customers.manage', 'reports.view'
  ]);

  insert into public.role_permissions (role_id, permission_key)
  select v_cash_role, unnest(array['pos.access', 'products.view', 'customers.view']);

  insert into public.business_members (business_id, user_id, role_id, status)
  values (v_business_id, v_user_id, v_owner_role, 'active');

  insert into public.branches (business_id, name, code)
  values (v_business_id, 'Main Branch', 'MAIN');

  return v_business_id;
end;
$$;

revoke all on function public.create_business(text, text, public.business_type) from public, anon;
grant execute on function public.create_business(text, text, public.business_type) to authenticated;
