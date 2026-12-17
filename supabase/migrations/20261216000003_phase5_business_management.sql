-- =====================================================================
-- NexaPOS — Phase 5: Multi-Tenant Completion & Business Management
-- Adds:
--   1. `branches.is_main` flag + unique-per-business constraint + protection trigger
--      (prevents deleting or deactivating the main branch)
--   2. Updated `create_business()` RPC to mark initial Main Branch with `is_main = true`
--   3. Supabase Storage bucket `business-logos` with owner-only write RLS policies
--      (INSERT + SELECT + UPDATE + DELETE for safe upsert)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. branches.is_main + Main Branch protection trigger
-- ---------------------------------------------------------------------
alter table public.branches
  add column if not exists is_main boolean not null default false;

-- Backfill existing main branches (code = 'MAIN' or earliest branch per business)
update public.branches b
set is_main = true
where b.code = 'MAIN'
  and not exists (
    select 1 from public.branches b2
    where b2.business_id = b.business_id and b2.is_main = true
  );

update public.branches b
set is_main = true
where b.id in (
  select distinct on (business_id) id
  from public.branches
  order by business_id, created_at asc
)
and not exists (
  select 1 from public.branches b2
  where b2.business_id = b.business_id and b2.is_main = true
);

-- Guarantee at most one main branch per business
create unique index if not exists branches_one_main_per_business_idx
  on public.branches (business_id)
  where (is_main = true);

-- Prevent deleting or deactivating the main branch
create or replace function public.protect_main_branch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    -- Allow cascade deletion when the parent business itself is being deleted
    if old.is_main and exists (select 1 from public.businesses b where b.id = old.business_id) then
      raise exception 'Main branch cannot be deleted' using errcode = '42501';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if old.is_main and new.is_active = false then
      raise exception 'Main branch cannot be deactivated' using errcode = '42501';
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists branches_protect_main on public.branches;
create trigger branches_protect_main
  before update or delete on public.branches
  for each row execute function public.protect_main_branch();

-- ---------------------------------------------------------------------
-- 2. Update create_business() RPC to set is_main = true on Main Branch
-- ---------------------------------------------------------------------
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

  insert into public.role_permissions (role_id, permission_key)
  select v_owner_role, p.key from public.permissions p;

  insert into public.role_permissions (role_id, permission_key)
  select v_admin_role, p.key from public.permissions p where p.key not in ('roles.manage', 'settings.manage');

  insert into public.role_permissions (role_id, permission_key)
  select v_mgr_role, unnest(array[
    'dashboard.view', 'pos.access', 'products.view', 'products.manage',
    'inventory.manage', 'customers.view', 'customers.manage', 'reports.view'
  ]);

  insert into public.role_permissions (role_id, permission_key)
  select v_cash_role, unnest(array['pos.access', 'products.view', 'customers.view']);

  insert into public.business_members (business_id, user_id, role_id, role, status)
  values (v_business_id, v_user_id, v_owner_role, 'owner', 'active');

  insert into public.branches (business_id, name, code, address, phone, is_main)
  values (
    v_business_id,
    'Main Branch',
    'MAIN',
    nullif(trim(coalesce(p_address, '')), ''),
    nullif(trim(coalesce(p_phone, '')), ''),
    true
  );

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

-- ---------------------------------------------------------------------
-- 3. Supabase Storage bucket `business-logos` + Owner-Only RLS policies
-- Path structure: `{business_id}/logo.{ext}`
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'business-logos',
  'business-logos',
  true,
  2097152, -- 2 MB
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "business_logos_select_public" on storage.objects;
create policy "business_logos_select_public" on storage.objects
  for select to public
  using (bucket_id = 'business-logos');

drop policy if exists "business_logos_insert_owner" on storage.objects;
create policy "business_logos_insert_owner" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'business-logos'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.is_business_owner(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "business_logos_update_owner" on storage.objects;
create policy "business_logos_update_owner" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'business-logos'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.is_business_owner(((storage.foldername(name))[1])::uuid)
  )
  with check (
    bucket_id = 'business-logos'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.is_business_owner(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "business_logos_delete_owner" on storage.objects;
create policy "business_logos_delete_owner" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'business-logos'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.is_business_owner(((storage.foldername(name))[1])::uuid)
  );
