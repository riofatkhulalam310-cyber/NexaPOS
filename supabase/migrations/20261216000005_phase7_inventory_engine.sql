-- =====================================================================
-- NexaPOS — Phase 7: Inventory Management & Stock Mutation Engine
-- Tables : product_inventory, stock_movements, stock_transfers,
--          stock_transfer_items
-- RPCs   : adjust_product_stock, create_stock_transfer,
--          complete_stock_transfer, cancel_stock_transfer,
--          create_pos_transaction (upgraded with atomic stock mutation)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Granular Inventory Permissions (RBAC)
-- ---------------------------------------------------------------------
insert into public.permissions (key, module, description) values
  ('inventory.view',     'inventory', 'View branch inventory levels and stock movements'),
  ('inventory.adjust',   'inventory', 'Perform stock adjustments and set minimum stock'),
  ('inventory.transfer', 'inventory', 'Create, confirm, and cancel inter-branch stock transfers')
on conflict (key) do nothing;

-- Backfill new inventory permissions for all existing businesses' system roles
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
cross join (values ('inventory.view'), ('inventory.adjust'), ('inventory.transfer')) as p(key)
where r.is_system = true
  and r.key in ('owner', 'admin', 'manager')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, 'inventory.view'
from public.roles r
where r.is_system = true
  and r.key = 'cashier'
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 2. Enums
-- ---------------------------------------------------------------------
create type public.stock_movement_type as enum (
  'opening',
  'purchase',
  'sale',
  'adjustment_in',
  'adjustment_out',
  'transfer_in',
  'transfer_out',
  'return_in'
);

create type public.stock_transfer_status as enum ('pending', 'completed', 'cancelled');

-- ---------------------------------------------------------------------
-- 3. product_inventory (per-branch stock state, mutated ONLY via RPCs)
-- ---------------------------------------------------------------------
create table public.product_inventory (
  id                   uuid primary key default gen_random_uuid(),
  business_id          uuid not null references public.businesses (id) on delete cascade,
  branch_id            uuid not null references public.branches (id) on delete cascade,
  product_id           uuid not null references public.products (id) on delete cascade,
  stock_quantity       integer not null default 0,
  minimum_stock        integer not null default 5 check (minimum_stock >= 0),
  allow_negative_stock boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (business_id, branch_id, product_id),
  check (allow_negative_stock or stock_quantity >= 0)
);

create index product_inventory_business_branch_idx on public.product_inventory (business_id, branch_id);
create index product_inventory_branch_id_idx on public.product_inventory (branch_id);
create index product_inventory_product_id_idx on public.product_inventory (product_id);

create or replace function public.ensure_inventory_tenant_consistency()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.branches b
    where b.id = new.branch_id and b.business_id = new.business_id
  ) then
    raise exception 'Branch does not belong to this business' using errcode = '23503';
  end if;

  if not exists (
    select 1 from public.products p
    where p.id = new.product_id and p.business_id = new.business_id
  ) then
    raise exception 'Product does not belong to this business' using errcode = '23503';
  end if;

  return new;
end;
$$;

create trigger product_inventory_tenant_check
  before insert or update on public.product_inventory
  for each row execute function public.ensure_inventory_tenant_consistency();

create trigger product_inventory_updated_at
  before update on public.product_inventory
  for each row execute function public.set_updated_at();

alter table public.product_inventory enable row level security;

-- Read-only RLS for authorized branch members.
-- No direct INSERT/UPDATE/DELETE policies: clients CANNOT mutate stock_quantity directly.
create policy "product_inventory_select_branch_member" on public.product_inventory
  for select to authenticated
  using (private.can_access_branch(business_id, branch_id));

-- ---------------------------------------------------------------------
-- 4. stock_movements (immutable stock audit ledger)
-- ---------------------------------------------------------------------
create table public.stock_movements (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses (id) on delete cascade,
  branch_id       uuid not null references public.branches (id) on delete restrict,
  product_id      uuid not null references public.products (id) on delete restrict,
  movement_type   public.stock_movement_type not null,
  quantity        integer not null check (quantity > 0),
  stock_before    integer not null,
  stock_after     integer not null,
  reference_type  text not null,
  reference_id    uuid,
  notes           text,
  performed_by    uuid not null references auth.users (id) on delete restrict,
  idempotency_key text,
  created_at      timestamptz not null default now()
);

create index stock_movements_business_created_idx
  on public.stock_movements (business_id, created_at desc);
create index stock_movements_branch_product_idx
  on public.stock_movements (business_id, branch_id, product_id, created_at desc);
create index stock_movements_branch_id_idx on public.stock_movements (branch_id);
create index stock_movements_product_id_idx on public.stock_movements (product_id);
create index stock_movements_performed_by_idx on public.stock_movements (performed_by);
create unique index stock_movements_business_idempotency_idx
  on public.stock_movements (business_id, idempotency_key)
  where idempotency_key is not null;

alter table public.stock_movements enable row level security;

-- Read-only RLS for authorized branch members. Immutable: zero client write policies.
create policy "stock_movements_select_branch_member" on public.stock_movements
  for select to authenticated
  using (private.can_access_branch(business_id, branch_id));

-- ---------------------------------------------------------------------
-- 5. stock_transfers & stock_transfer_items (inter-branch transfers)
-- ---------------------------------------------------------------------
create table public.stock_transfers (
  id                    uuid primary key default gen_random_uuid(),
  business_id           uuid not null references public.businesses (id) on delete cascade,
  source_branch_id      uuid not null references public.branches (id) on delete restrict,
  destination_branch_id uuid not null references public.branches (id) on delete restrict,
  transfer_number       text not null,
  status                public.stock_transfer_status not null default 'pending',
  notes                 text,
  created_by            uuid not null references auth.users (id) on delete restrict,
  confirmed_by          uuid references auth.users (id) on delete restrict,
  created_at            timestamptz not null default now(),
  completed_at          timestamptz,
  unique (business_id, transfer_number),
  check (source_branch_id <> destination_branch_id)
);

create index stock_transfers_business_created_idx on public.stock_transfers (business_id, created_at desc);
create index stock_transfers_source_branch_idx on public.stock_transfers (source_branch_id);
create index stock_transfers_dest_branch_idx on public.stock_transfers (destination_branch_id);
create index stock_transfers_created_by_idx on public.stock_transfers (created_by);
create index stock_transfers_confirmed_by_idx on public.stock_transfers (confirmed_by);

alter table public.stock_transfers enable row level security;

create policy "stock_transfers_select_branch_member" on public.stock_transfers
  for select to authenticated
  using (
    private.is_business_member(business_id)
    and (
      private.can_access_branch(business_id, source_branch_id)
      or private.can_access_branch(business_id, destination_branch_id)
    )
  );

create table public.stock_transfer_items (
  id                    uuid primary key default gen_random_uuid(),
  business_id           uuid not null references public.businesses (id) on delete cascade,
  transfer_id           uuid not null references public.stock_transfers (id) on delete cascade,
  product_id            uuid not null references public.products (id) on delete restrict,
  product_name_snapshot text not null,
  quantity              integer not null check (quantity > 0),
  created_at            timestamptz not null default now(),
  unique (transfer_id, product_id)
);

create index stock_transfer_items_transfer_id_idx on public.stock_transfer_items (transfer_id);
create index stock_transfer_items_product_id_idx on public.stock_transfer_items (product_id);
create index stock_transfer_items_business_id_idx on public.stock_transfer_items (business_id);

alter table public.stock_transfer_items enable row level security;

create policy "stock_transfer_items_select_branch_member" on public.stock_transfer_items
  for select to authenticated
  using (exists (
    select 1 from public.stock_transfers st
    where st.id = stock_transfer_items.transfer_id
      and private.is_business_member(st.business_id)
      and (
        private.can_access_branch(st.business_id, st.source_branch_id)
        or private.can_access_branch(st.business_id, st.destination_branch_id)
      )
  ));

-- ---------------------------------------------------------------------
-- 6. Update create_business() so new businesses receive Phase 7 permissions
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
    'inventory.manage', 'inventory.view', 'inventory.adjust', 'inventory.transfer',
    'customers.view', 'customers.manage', 'reports.view'
  ]);

  insert into public.role_permissions (role_id, permission_key)
  select v_cash_role, unnest(array['pos.access', 'products.view', 'inventory.view', 'customers.view']);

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
-- 7. RPC: adjust_product_stock (atomic, idempotent, audited)
--    Modes: 'opening' | 'purchase' | 'adjustment_in' | 'adjustment_out'
--           | 'return_in' | 'set_stock' (physical stocktake count)
-- ---------------------------------------------------------------------
create or replace function public.adjust_product_stock(
  p_business_id          uuid,
  p_branch_id            uuid,
  p_product_id           uuid,
  p_mode                 text,
  p_quantity             integer,
  p_notes                text,
  p_idempotency_key      text,
  p_minimum_stock        integer default null,
  p_allow_negative_stock boolean default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id       uuid := auth.uid();
  v_existing_mov  uuid;
  v_inv           record;
  v_before        integer;
  v_after         integer;
  v_delta         integer;
  v_mov_type      public.stock_movement_type;
  v_mov_id        uuid;
  v_min_stock     integer;
  v_allow_neg     boolean;
  v_notes         text := nullif(trim(coalesce(p_notes, '')), '');
  v_idem          text := nullif(trim(coalesce(p_idempotency_key, '')), '');
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not (
    private.has_permission(p_business_id, 'inventory.adjust')
    or private.has_permission(p_business_id, 'inventory.manage')
  ) then
    raise exception 'Insufficient permission: inventory.adjust required' using errcode = '42501';
  end if;

  if not private.can_access_branch(p_business_id, p_branch_id) then
    raise exception 'Branch access denied or invalid branch' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.products p
    where p.id = p_product_id and p.business_id = p_business_id
  ) then
    raise exception 'Product not found in this business' using errcode = '22023';
  end if;

  if v_notes is null then
    raise exception 'Adjustment reason/notes is required' using errcode = '22023';
  end if;

  if v_idem is null then
    raise exception 'Idempotency key is required' using errcode = '22023';
  end if;

  -- Idempotency check
  select sm.id into v_existing_mov
  from public.stock_movements sm
  where sm.business_id = p_business_id and sm.idempotency_key = v_idem;

  if v_existing_mov is not null then
    return v_existing_mov;
  end if;

  -- Ensure inventory row exists, then lock FOR UPDATE
  insert into public.product_inventory (
    business_id, branch_id, product_id, stock_quantity,
    minimum_stock, allow_negative_stock
  )
  values (
    p_business_id, p_branch_id, p_product_id, 0,
    coalesce(p_minimum_stock, 5),
    coalesce(p_allow_negative_stock, false)
  )
  on conflict (business_id, branch_id, product_id) do nothing;

  select * into v_inv
  from public.product_inventory pi
  where pi.business_id = p_business_id
    and pi.branch_id = p_branch_id
    and pi.product_id = p_product_id
  for update;

  v_before := v_inv.stock_quantity;
  v_min_stock := coalesce(p_minimum_stock, v_inv.minimum_stock);
  v_allow_neg := coalesce(p_allow_negative_stock, v_inv.allow_negative_stock);

  if v_min_stock < 0 then
    raise exception 'Minimum stock cannot be negative' using errcode = '22023';
  end if;

  if p_mode in ('opening', 'purchase', 'adjustment_in', 'return_in') then
    if p_quantity is null or p_quantity <= 0 then
      raise exception 'Quantity must be greater than zero' using errcode = '22023';
    end if;
    v_after := v_before + p_quantity;
    v_delta := p_quantity;
    v_mov_type := p_mode::public.stock_movement_type;
  elsif p_mode = 'adjustment_out' then
    if p_quantity is null or p_quantity <= 0 then
      raise exception 'Quantity must be greater than zero' using errcode = '22023';
    end if;
    v_after := v_before - p_quantity;
    v_delta := p_quantity;
    v_mov_type := 'adjustment_out';
  elsif p_mode = 'set_stock' then
    if p_quantity is null or (not v_allow_neg and p_quantity < 0) then
      raise exception 'Target stock quantity cannot be negative' using errcode = '22023';
    end if;
    v_after := p_quantity;
    if v_after = v_before then
      -- Only update configuration fields if stock count did not change
      update public.product_inventory
      set minimum_stock = v_min_stock, allow_negative_stock = v_allow_neg
      where id = v_inv.id;
      return v_inv.id;
    elsif v_after > v_before then
      v_delta := v_after - v_before;
      v_mov_type := 'adjustment_in';
    else
      v_delta := v_before - v_after;
      v_mov_type := 'adjustment_out';
    end if;
  else
    raise exception 'Unsupported adjustment mode: %', p_mode using errcode = '22023';
  end if;

  if v_after < 0 and not v_allow_neg then
    raise exception 'Insufficient stock (current: %, resulting: %)', v_before, v_after using errcode = 'P0001';
  end if;

  update public.product_inventory
  set
    stock_quantity = v_after,
    minimum_stock = v_min_stock,
    allow_negative_stock = v_allow_neg
  where id = v_inv.id;

  insert into public.stock_movements (
    business_id, branch_id, product_id, movement_type, quantity,
    stock_before, stock_after, reference_type, reference_id,
    notes, performed_by, idempotency_key
  )
  values (
    p_business_id, p_branch_id, p_product_id, v_mov_type, v_delta,
    v_before, v_after,
    case when p_mode = 'opening' then 'opening_stock' else 'manual_adjustment' end,
    v_inv.id, v_notes, v_user_id, v_idem
  )
  returning id into v_mov_id;

  return v_mov_id;
end;
$$;

revoke all on function public.adjust_product_stock(uuid, uuid, uuid, text, integer, text, text, integer, boolean) from public, anon;
grant execute on function public.adjust_product_stock(uuid, uuid, uuid, text, integer, text, text, integer, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 8. RPCs: Inter-Branch Stock Transfers (create / complete / cancel)
-- ---------------------------------------------------------------------
create or replace function public.create_stock_transfer(
  p_business_id           uuid,
  p_source_branch_id      uuid,
  p_destination_branch_id uuid,
  p_items                 jsonb,
  p_notes                 text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid := auth.uid();
  v_transfer_id uuid;
  v_trf_number  text;
  v_item        jsonb;
  v_prod_id     uuid;
  v_qty         integer;
  v_prod_name   text;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not (
    private.has_permission(p_business_id, 'inventory.transfer')
    or private.has_permission(p_business_id, 'inventory.manage')
  ) then
    raise exception 'Insufficient permission: inventory.transfer required' using errcode = '42501';
  end if;

  if p_source_branch_id = p_destination_branch_id then
    raise exception 'Source and destination branches must be different' using errcode = '22023';
  end if;

  if not private.can_access_branch(p_business_id, p_source_branch_id)
     or not private.can_access_branch(p_business_id, p_destination_branch_id) then
    raise exception 'Access denied for source or destination branch' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.branches b where b.id = p_source_branch_id and b.business_id = p_business_id and b.is_active = true
  ) or not exists (
    select 1 from public.branches b where b.id = p_destination_branch_id and b.business_id = p_business_id and b.is_active = true
  ) then
    raise exception 'Both branches must be active in this business' using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Transfer must contain at least one product' using errcode = '22023';
  end if;

  v_trf_number := 'TRF-' || to_char(now() at time zone 'UTC', 'YYYYMMDD') || '-' ||
                  upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.stock_transfers (
    business_id, source_branch_id, destination_branch_id, transfer_number, status, notes, created_by
  )
  values (
    p_business_id, p_source_branch_id, p_destination_branch_id, v_trf_number, 'pending',
    nullif(trim(coalesce(p_notes, '')), ''), v_user_id
  )
  returning id into v_transfer_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_prod_id := (v_item ->> 'product_id')::uuid;
    v_qty := (v_item ->> 'quantity')::integer;

    if v_prod_id is null or v_qty is null or v_qty <= 0 then
      raise exception 'Invalid transfer item or quantity' using errcode = '22023';
    end if;

    select p.name into v_prod_name
    from public.products p
    where p.id = v_prod_id and p.business_id = p_business_id;

    if v_prod_name is null then
      raise exception 'Product not found in this business' using errcode = '22023';
    end if;

    insert into public.stock_transfer_items (business_id, transfer_id, product_id, product_name_snapshot, quantity)
    values (p_business_id, v_transfer_id, v_prod_id, v_prod_name, v_qty);
  end loop;

  return v_transfer_id;
end;
$$;

revoke all on function public.create_stock_transfer(uuid, uuid, uuid, jsonb, text) from public, anon;
grant execute on function public.create_stock_transfer(uuid, uuid, uuid, jsonb, text) to authenticated;

create or replace function public.complete_stock_transfer(
  p_business_id uuid,
  p_transfer_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id   uuid := auth.uid();
  v_trf       record;
  v_item      record;
  v_src_inv   record;
  v_dst_inv   record;
  v_src_after integer;
  v_dst_after integer;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not (
    private.has_permission(p_business_id, 'inventory.transfer')
    or private.has_permission(p_business_id, 'inventory.manage')
  ) then
    raise exception 'Insufficient permission: inventory.transfer required' using errcode = '42501';
  end if;

  -- Lock transfer row FOR UPDATE to prevent double completion
  select * into v_trf
  from public.stock_transfers st
  where st.id = p_transfer_id and st.business_id = p_business_id
  for update;

  if v_trf is null then
    raise exception 'Stock transfer not found' using errcode = '22023';
  end if;

  if v_trf.status <> 'pending' then
    raise exception 'Transfer cannot be completed (current status: %)', v_trf.status using errcode = 'P0001';
  end if;

  if not private.can_access_branch(p_business_id, v_trf.source_branch_id)
     or not private.can_access_branch(p_business_id, v_trf.destination_branch_id) then
    raise exception 'Access denied for source or destination branch' using errcode = '42501';
  end if;

  for v_item in
    select * from public.stock_transfer_items sti
    where sti.transfer_id = v_trf.id
    order by sti.product_id
  loop
    -- Lock source inventory
    select * into v_src_inv
    from public.product_inventory pi
    where pi.business_id = p_business_id
      and pi.branch_id = v_trf.source_branch_id
      and pi.product_id = v_item.product_id
    for update;

    if v_src_inv is null then
      raise exception 'Source branch has no inventory configured for product "%"', v_item.product_name_snapshot using errcode = 'P0001';
    end if;

    v_src_after := v_src_inv.stock_quantity - v_item.quantity;
    if v_src_after < 0 and not v_src_inv.allow_negative_stock then
      raise exception 'Insufficient source stock for "%" (available: %, requested: %)',
        v_item.product_name_snapshot, v_src_inv.stock_quantity, v_item.quantity using errcode = 'P0001';
    end if;

    update public.product_inventory
    set stock_quantity = v_src_after
    where id = v_src_inv.id;

    insert into public.stock_movements (
      business_id, branch_id, product_id, movement_type, quantity,
      stock_before, stock_after, reference_type, reference_id,
      notes, performed_by, idempotency_key
    )
    values (
      p_business_id, v_trf.source_branch_id, v_item.product_id, 'transfer_out', v_item.quantity,
      v_src_inv.stock_quantity, v_src_after, 'stock_transfer', v_trf.id,
      'Transfer ' || v_trf.transfer_number || coalesce(' — ' || v_trf.notes, ''),
      v_user_id, 'trf-out:' || v_trf.id || ':' || v_item.product_id
    );

    -- Upsert & lock destination inventory
    insert into public.product_inventory (business_id, branch_id, product_id, stock_quantity, minimum_stock, allow_negative_stock)
    values (p_business_id, v_trf.destination_branch_id, v_item.product_id, 0, v_src_inv.minimum_stock, v_src_inv.allow_negative_stock)
    on conflict (business_id, branch_id, product_id) do nothing;

    select * into v_dst_inv
    from public.product_inventory pi
    where pi.business_id = p_business_id
      and pi.branch_id = v_trf.destination_branch_id
      and pi.product_id = v_item.product_id
    for update;

    v_dst_after := v_dst_inv.stock_quantity + v_item.quantity;

    update public.product_inventory
    set stock_quantity = v_dst_after
    where id = v_dst_inv.id;

    insert into public.stock_movements (
      business_id, branch_id, product_id, movement_type, quantity,
      stock_before, stock_after, reference_type, reference_id,
      notes, performed_by, idempotency_key
    )
    values (
      p_business_id, v_trf.destination_branch_id, v_item.product_id, 'transfer_in', v_item.quantity,
      v_dst_inv.stock_quantity, v_dst_after, 'stock_transfer', v_trf.id,
      'Transfer ' || v_trf.transfer_number || coalesce(' — ' || v_trf.notes, ''),
      v_user_id, 'trf-in:' || v_trf.id || ':' || v_item.product_id
    );
  end loop;

  update public.stock_transfers
  set status = 'completed', confirmed_by = v_user_id, completed_at = now()
  where id = v_trf.id;

  return v_trf.id;
end;
$$;

revoke all on function public.complete_stock_transfer(uuid, uuid) from public, anon;
grant execute on function public.complete_stock_transfer(uuid, uuid) to authenticated;

create or replace function public.cancel_stock_transfer(
  p_business_id uuid,
  p_transfer_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_trf     record;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not (
    private.has_permission(p_business_id, 'inventory.transfer')
    or private.has_permission(p_business_id, 'inventory.manage')
  ) then
    raise exception 'Insufficient permission: inventory.transfer required' using errcode = '42501';
  end if;

  select * into v_trf
  from public.stock_transfers st
  where st.id = p_transfer_id and st.business_id = p_business_id
  for update;

  if v_trf is null then
    raise exception 'Stock transfer not found' using errcode = '22023';
  end if;

  if v_trf.status <> 'pending' then
    raise exception 'Only pending transfers can be cancelled' using errcode = 'P0001';
  end if;

  if not private.can_access_branch(p_business_id, v_trf.source_branch_id)
     or not private.can_access_branch(p_business_id, v_trf.destination_branch_id) then
    raise exception 'Access denied for source or destination branch' using errcode = '42501';
  end if;

  update public.stock_transfers
  set status = 'cancelled', confirmed_by = v_user_id
  where id = v_trf.id;

  return v_trf.id;
end;
$$;

revoke all on function public.cancel_stock_transfer(uuid, uuid) from public, anon;
grant execute on function public.cancel_stock_transfer(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 9. Upgrade RPC: create_pos_transaction — Atomic Stock Deduction + Movement
--    Preserves exact Phase 6 signature & security contract while adding:
--      * Strict stock check (products without inventory config fail explicitly)
--      * Row-level FOR UPDATE locking on product_inventory
--      * Atomic stock deduction + `sale` movement logging
--      * Idempotent retry protection (never deducts stock twice)
-- ---------------------------------------------------------------------
create or replace function public.create_pos_transaction(
  p_business_id      uuid,
  p_branch_id        uuid,
  p_items            jsonb,
  p_discount_amount  numeric default 0,
  p_payment_method   public.payment_method default 'cash',
  p_payment_status   public.payment_status default 'paid',
  p_amount_tendered  numeric default null,
  p_idempotency_key  text default null,
  p_notes            text default null,
  p_metadata         jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id          uuid := auth.uid();
  v_existing_id      uuid;
  v_tx_id            uuid;
  v_tx_number        text;
  v_cashier_name     text;
  v_subtotal         numeric(14,2) := 0;
  v_discount         numeric(14,2) := coalesce(p_discount_amount, 0);
  v_grand_total      numeric(14,2);
  v_tendered         numeric(14,2) := p_amount_tendered;
  v_change           numeric(14,2) := 0;
  v_idempotency      text;
  v_agg              record;
  v_inv              record;
  v_prod_name        text;
  v_prod_price       numeric(14,2);
  v_line_subtotal    numeric(14,2);
  v_stock_after      integer;
  v_branch_active    boolean;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not private.has_permission(p_business_id, 'pos.access') then
    raise exception 'Insufficient permission: pos.access required' using errcode = '42501';
  end if;

  if not private.can_access_branch(p_business_id, p_branch_id) then
    raise exception 'Branch access denied or invalid branch' using errcode = '42501';
  end if;

  select b.is_active into v_branch_active
  from public.branches b
  where b.id = p_branch_id and b.business_id = p_business_id;

  if coalesce(v_branch_active, false) = false then
    raise exception 'Branch is inactive' using errcode = '22023';
  end if;

  v_idempotency := nullif(trim(coalesce(p_idempotency_key, '')), '');
  if v_idempotency is null then
    raise exception 'Idempotency key is required' using errcode = '22023';
  end if;

  -- Idempotency check BEFORE any stock mutation: retry never deducts stock twice
  select t.id into v_existing_id
  from public.transactions t
  where t.business_id = p_business_id
    and t.idempotency_key = v_idempotency;

  if v_existing_id is not null then
    return v_existing_id;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Transaction must contain at least one item' using errcode = '22023';
  end if;

  if v_discount < 0 then
    raise exception 'Discount cannot be negative' using errcode = '22023';
  end if;

  -- Pass 1: Aggregate quantities per product_id in deterministic order (prevents deadlocks),
  --         validate product existence, lock inventory FOR UPDATE, verify stock, and sum subtotal.
  for v_agg in
    select
      (elem ->> 'product_id')::uuid as product_id,
      sum((elem ->> 'quantity')::integer)::integer as total_qty,
      min((elem ->> 'quantity')::integer) as min_qty
    from jsonb_array_elements(p_items) as elem
    group by (elem ->> 'product_id')::uuid
    order by (elem ->> 'product_id')::uuid
  loop
    if v_agg.product_id is null or v_agg.min_qty is null or v_agg.min_qty <= 0 then
      raise exception 'Invalid item or quantity' using errcode = '22023';
    end if;

    select p.name, p.selling_price
    into v_prod_name, v_prod_price
    from public.products p
    where p.id = v_agg.product_id
      and p.business_id = p_business_id
      and p.is_active = true;

    if v_prod_name is null then
      raise exception 'Product not found or inactive in this business' using errcode = '22023';
    end if;

    -- Lock inventory row FOR UPDATE — products without inventory config fail explicitly
    select * into v_inv
    from public.product_inventory pi
    where pi.business_id = p_business_id
      and pi.branch_id = p_branch_id
      and pi.product_id = v_agg.product_id
    for update;

    if v_inv is null then
      raise exception 'Inventory not configured for product "%" at this branch', v_prod_name using errcode = 'P0001';
    end if;

    if (v_inv.stock_quantity - v_agg.total_qty) < 0 and not v_inv.allow_negative_stock then
      raise exception 'Insufficient stock for product "%" (available: %, requested: %)',
        v_prod_name, v_inv.stock_quantity, v_agg.total_qty using errcode = 'P0001';
    end if;

    v_subtotal := v_subtotal + round(v_prod_price * v_agg.total_qty, 2);
  end loop;

  if v_discount > v_subtotal then
    raise exception 'Discount cannot exceed subtotal' using errcode = '22023';
  end if;

  v_grand_total := round(v_subtotal - v_discount, 2);

  if p_payment_method = 'cash' and p_payment_status = 'paid' then
    if v_tendered is null then
      v_tendered := v_grand_total;
    end if;
    if v_tendered < v_grand_total then
      raise exception 'Cash tendered is less than grand total' using errcode = '22023';
    end if;
    v_change := round(v_tendered - v_grand_total, 2);
  else
    v_change := 0;
  end if;

  select coalesce(nullif(trim(pr.full_name), ''), pr.email, 'Cashier')
  into v_cashier_name
  from public.profiles pr
  where pr.id = v_user_id;

  v_cashier_name := coalesce(v_cashier_name, 'Cashier');

  v_tx_number := 'NXP-' || to_char(now() at time zone 'UTC', 'YYYYMMDD') || '-' ||
                 upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.transactions (
    business_id, branch_id, cashier_id, cashier_name_snapshot,
    transaction_number, idempotency_key, subtotal, discount_amount,
    grand_total, amount_tendered, change_amount, payment_method,
    payment_status, notes, metadata
  )
  values (
    p_business_id, p_branch_id, v_user_id, v_cashier_name,
    v_tx_number, v_idempotency, v_subtotal, v_discount,
    v_grand_total, v_tendered, v_change, p_payment_method,
    p_payment_status, nullif(trim(coalesce(p_notes, '')), ''), coalesce(p_metadata, '{}'::jsonb)
  )
  returning id into v_tx_id;

  -- Pass 2: Deduct locked inventory, record `sale` stock movements, and insert item snapshots
  for v_agg in
    select
      (elem ->> 'product_id')::uuid as product_id,
      sum((elem ->> 'quantity')::integer)::integer as total_qty
    from jsonb_array_elements(p_items) as elem
    group by (elem ->> 'product_id')::uuid
    order by (elem ->> 'product_id')::uuid
  loop
    select p.name, p.selling_price
    into v_prod_name, v_prod_price
    from public.products p
    where p.id = v_agg.product_id and p.business_id = p_business_id;

    select * into v_inv
    from public.product_inventory pi
    where pi.business_id = p_business_id
      and pi.branch_id = p_branch_id
      and pi.product_id = v_agg.product_id;

    v_stock_after := v_inv.stock_quantity - v_agg.total_qty;
    v_line_subtotal := round(v_prod_price * v_agg.total_qty, 2);

    update public.product_inventory
    set stock_quantity = v_stock_after
    where id = v_inv.id;

    insert into public.stock_movements (
      business_id, branch_id, product_id, movement_type, quantity,
      stock_before, stock_after, reference_type, reference_id,
      notes, performed_by, idempotency_key
    )
    values (
      p_business_id, p_branch_id, v_agg.product_id, 'sale', v_agg.total_qty,
      v_inv.stock_quantity, v_stock_after, 'pos_transaction', v_tx_id,
      'POS Sale ' || v_tx_number, v_user_id,
      'pos:' || v_tx_id || ':' || v_agg.product_id
    );

    insert into public.transaction_items (
      business_id, transaction_id, product_id, product_name_snapshot,
      price_snapshot, quantity, subtotal
    )
    values (
      p_business_id, v_tx_id, v_agg.product_id, v_prod_name,
      v_prod_price, v_agg.total_qty, v_line_subtotal
    );
  end loop;

  return v_tx_id;
end;
$$;
