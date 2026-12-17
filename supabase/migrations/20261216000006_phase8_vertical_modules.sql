-- =====================================================================
-- NexaPOS — Phase 8: Universal Business Vertical Modules
-- Covers all 9 business categories on one unified multi-tenant schema:
--   Shared  : business_module_settings, customers, business_services,
--             appointments (with double-booking prevention),
--             business_orders, business_order_items, business_order_status_logs
--   Vertical: fnb_tables, product_variants (Retail), product_units (Grocery),
--             wholesale_price_tiers (Wholesale), customer_vehicles (Automotive)
--   RPCs    : create_business_order, update_business_order_status,
--             get_public_qr_menu, submit_qr_table_order,
--             resolve_wholesale_unit_price, convert_grocery_unit_quantity
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Vertical RBAC Permissions
-- ---------------------------------------------------------------------
insert into public.permissions (key, module, description) values
  ('fnb.manage',          'fnb',          'Manage F&B tables, menu, and QR ordering'),
  ('fnb.orders_view',     'fnb',          'View F&B table and QR orders'),
  ('fnb.orders_manage',   'fnb',          'Create and update F&B orders'),
  ('fnb.kitchen_view',    'fnb',          'View and update Kitchen Display System'),
  ('retail.manage',       'retail',       'Manage retail product variants and barcodes'),
  ('grocery.manage',      'grocery',      'Manage grocery units and conversion rules'),
  ('laundry.manage',      'laundry',      'Manage laundry orders and workflow statuses'),
  ('appointments.view',   'appointments', 'View barbershop and salon appointments'),
  ('appointments.manage', 'appointments', 'Create and manage appointments and services'),
  ('automotive.manage',   'automotive',   'Manage customer vehicles and service orders'),
  ('wholesale.manage',    'wholesale',    'Manage wholesale pricing tiers and packages')
on conflict (key) do nothing;

-- Backfill permissions for existing system roles (Cashier stays strictly scoped!)
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
cross join (
  values
    ('fnb.manage'), ('fnb.orders_view'), ('fnb.orders_manage'), ('fnb.kitchen_view'),
    ('retail.manage'), ('grocery.manage'), ('laundry.manage'),
    ('appointments.view'), ('appointments.manage'),
    ('automotive.manage'), ('wholesale.manage')
) as p(key)
where r.is_system = true
  and r.key in ('owner', 'admin', 'manager')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
cross join (
  values ('fnb.orders_view'), ('fnb.kitchen_view'), ('appointments.view')
) as p(key)
where r.is_system = true
  and r.key = 'cashier'
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 2. Enums
-- ---------------------------------------------------------------------
create type public.appointment_status as enum (
  'pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show'
);

create type public.fnb_table_status as enum (
  'available', 'occupied', 'reserved', 'cleaning'
);

create type public.customer_type as enum ('regular', 'vip', 'wholesale');

-- ---------------------------------------------------------------------
-- 3. business_module_settings (per-business vertical module config)
-- ---------------------------------------------------------------------
create table public.business_module_settings (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses (id) on delete cascade,
  module_key    text not null check (module_key ~ '^[a-z0-9_]+$'),
  is_enabled    boolean not null default true,
  configuration jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (business_id, module_key)
);

create index business_module_settings_business_id_idx on public.business_module_settings (business_id);
create trigger business_module_settings_updated_at before update on public.business_module_settings
  for each row execute function public.set_updated_at();

alter table public.business_module_settings enable row level security;

create policy "module_settings_select_member" on public.business_module_settings
  for select to authenticated using (private.is_business_member(business_id));
create policy "module_settings_insert_owner" on public.business_module_settings
  for insert to authenticated with check (private.is_business_owner(business_id));
create policy "module_settings_update_owner" on public.business_module_settings
  for update to authenticated
  using (private.is_business_owner(business_id))
  with check (private.is_business_owner(business_id));
create policy "module_settings_delete_owner" on public.business_module_settings
  for delete to authenticated using (private.is_business_owner(business_id));

revoke update on public.business_module_settings from authenticated, anon;
grant update (is_enabled, configuration) on public.business_module_settings to authenticated;

-- ---------------------------------------------------------------------
-- 4. customers (shared multi-vertical customer foundation)
-- ---------------------------------------------------------------------
create table public.customers (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 140),
  phone         text,
  email         text,
  customer_type public.customer_type not null default 'regular',
  address       text,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index customers_business_id_idx on public.customers (business_id);
create index customers_business_name_idx on public.customers (business_id, name);
create unique index customers_business_phone_unique_idx
  on public.customers (business_id, phone)
  where phone is not null and phone <> '';
create unique index customers_business_email_unique_idx
  on public.customers (business_id, lower(email))
  where email is not null and email <> '';

create trigger customers_updated_at before update on public.customers
  for each row execute function public.set_updated_at();

alter table public.customers enable row level security;

create policy "customers_select_member" on public.customers
  for select to authenticated using (private.is_business_member(business_id));
create policy "customers_insert_manage" on public.customers
  for insert to authenticated with check (private.has_permission(business_id, 'customers.manage'));
create policy "customers_update_manage" on public.customers
  for update to authenticated
  using (private.has_permission(business_id, 'customers.manage'))
  with check (private.has_permission(business_id, 'customers.manage'));
create policy "customers_delete_manage" on public.customers
  for delete to authenticated using (private.has_permission(business_id, 'customers.manage'));

revoke update on public.customers from authenticated, anon;
grant update (name, phone, email, customer_type, address, notes) on public.customers to authenticated;

-- ---------------------------------------------------------------------
-- 5. business_services (Laundry, Barbershop, Salon, Automotive, Other)
-- ---------------------------------------------------------------------
create table public.business_services (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  name             text not null check (char_length(name) between 1 and 160),
  description      text,
  duration_minutes integer check (duration_minutes is null or duration_minutes > 0),
  price            numeric(14,2) not null check (price >= 0),
  unit             text not null default 'service',
  is_active        boolean not null default true,
  metadata         jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index business_services_business_id_idx on public.business_services (business_id);
create trigger business_services_updated_at before update on public.business_services
  for each row execute function public.set_updated_at();

alter table public.business_services enable row level security;

create policy "business_services_select_member" on public.business_services
  for select to authenticated using (private.is_business_member(business_id));
create policy "business_services_insert_manage" on public.business_services
  for insert to authenticated with check (
    private.has_permission(business_id, 'appointments.manage')
    or private.has_permission(business_id, 'laundry.manage')
    or private.has_permission(business_id, 'automotive.manage')
    or private.has_permission(business_id, 'products.manage')
  );
create policy "business_services_update_manage" on public.business_services
  for update to authenticated
  using (
    private.has_permission(business_id, 'appointments.manage')
    or private.has_permission(business_id, 'laundry.manage')
    or private.has_permission(business_id, 'automotive.manage')
    or private.has_permission(business_id, 'products.manage')
  )
  with check (
    private.has_permission(business_id, 'appointments.manage')
    or private.has_permission(business_id, 'laundry.manage')
    or private.has_permission(business_id, 'automotive.manage')
    or private.has_permission(business_id, 'products.manage')
  );
create policy "business_services_delete_manage" on public.business_services
  for delete to authenticated using (
    private.has_permission(business_id, 'appointments.manage')
    or private.has_permission(business_id, 'laundry.manage')
    or private.has_permission(business_id, 'automotive.manage')
    or private.has_permission(business_id, 'products.manage')
  );

revoke update on public.business_services from authenticated, anon;
grant update (name, description, duration_minutes, price, unit, is_active, metadata)
  on public.business_services to authenticated;

-- ---------------------------------------------------------------------
-- 6. appointments (shared booking engine for Barbershop & Salon)
--    Includes DB-level double-booking prevention trigger per staff member
-- ---------------------------------------------------------------------
create table public.appointments (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  branch_id        uuid not null references public.branches (id) on delete restrict,
  customer_id      uuid references public.customers (id) on delete set null,
  customer_name    text not null check (char_length(customer_name) between 1 and 140),
  customer_phone   text,
  service_id       uuid not null references public.business_services (id) on delete restrict,
  staff_member_id  uuid not null references public.business_members (id) on delete restrict,
  appointment_date date not null,
  start_time       time not null,
  end_time         time not null,
  status           public.appointment_status not null default 'pending',
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (end_time > start_time)
);

create index appointments_business_date_idx on public.appointments (business_id, branch_id, appointment_date);
create index appointments_staff_date_idx on public.appointments (staff_member_id, appointment_date);
create index appointments_branch_id_idx on public.appointments (branch_id);
create index appointments_service_id_idx on public.appointments (service_id);
create index appointments_customer_id_idx on public.appointments (customer_id);

-- Prevent overlapping active appointments for the same staff member on the same date
create or replace function public.prevent_appointment_double_booking()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status in ('cancelled', 'no_show') then
    return new;
  end if;

  if not exists (
    select 1 from public.business_members bm
    where bm.id = new.staff_member_id and bm.business_id = new.business_id
  ) then
    raise exception 'Staff member does not belong to this business' using errcode = '23503';
  end if;

  if not exists (
    select 1 from public.business_services bs
    where bs.id = new.service_id and bs.business_id = new.business_id
  ) then
    raise exception 'Service does not belong to this business' using errcode = '23503';
  end if;

  if exists (
    select 1 from public.appointments a
    where a.business_id = new.business_id
      and a.staff_member_id = new.staff_member_id
      and a.appointment_date = new.appointment_date
      and a.status not in ('cancelled', 'no_show')
      and a.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
      and new.start_time < a.end_time
      and new.end_time > a.start_time
  ) then
    raise exception 'Double booking detected: staff member already booked in this time slot' using errcode = '23P01';
  end if;

  return new;
end;
$$;

create trigger appointments_prevent_double_booking
  before insert or update on public.appointments
  for each row execute function public.prevent_appointment_double_booking();

create trigger appointments_updated_at before update on public.appointments
  for each row execute function public.set_updated_at();

alter table public.appointments enable row level security;

create policy "appointments_select_branch_member" on public.appointments
  for select to authenticated using (private.can_access_branch(business_id, branch_id));
create policy "appointments_insert_manage" on public.appointments
  for insert to authenticated with check (
    private.has_permission(business_id, 'appointments.manage')
    and private.can_access_branch(business_id, branch_id)
  );
create policy "appointments_update_manage" on public.appointments
  for update to authenticated
  using (
    private.has_permission(business_id, 'appointments.manage')
    and private.can_access_branch(business_id, branch_id)
  )
  with check (
    private.has_permission(business_id, 'appointments.manage')
    and private.can_access_branch(business_id, branch_id)
  );
create policy "appointments_delete_manage" on public.appointments
  for delete to authenticated using (
    private.has_permission(business_id, 'appointments.manage')
    and private.can_access_branch(business_id, branch_id)
  );

revoke update on public.appointments from authenticated, anon;
grant update (customer_id, customer_name, customer_phone, service_id, staff_member_id, appointment_date, start_time, end_time, status, notes)
  on public.appointments to authenticated;

-- ---------------------------------------------------------------------
-- 7. fnb_tables (Food & Beverage Table Management + QR Ordering Token)
-- ---------------------------------------------------------------------
create table public.fnb_tables (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  branch_id    uuid not null references public.branches (id) on delete cascade,
  table_number text not null check (char_length(table_number) between 1 and 32),
  area         text not null default 'Main Hall',
  capacity     integer not null default 4 check (capacity > 0),
  status       public.fnb_table_status not null default 'available',
  qr_token     text not null unique default replace(gen_random_uuid()::text, '-', ''),
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (business_id, branch_id, table_number)
);

create index fnb_tables_business_branch_idx on public.fnb_tables (business_id, branch_id);
create index fnb_tables_branch_id_idx on public.fnb_tables (branch_id);

create trigger fnb_tables_updated_at before update on public.fnb_tables
  for each row execute function public.set_updated_at();

alter table public.fnb_tables enable row level security;

create policy "fnb_tables_select_branch_member" on public.fnb_tables
  for select to authenticated using (private.can_access_branch(business_id, branch_id));
create policy "fnb_tables_insert_manage" on public.fnb_tables
  for insert to authenticated with check (
    private.has_permission(business_id, 'fnb.manage')
    and private.can_access_branch(business_id, branch_id)
  );
create policy "fnb_tables_update_manage" on public.fnb_tables
  for update to authenticated
  using (
    (private.has_permission(business_id, 'fnb.manage') or private.has_permission(business_id, 'fnb.orders_manage'))
    and private.can_access_branch(business_id, branch_id)
  )
  with check (
    (private.has_permission(business_id, 'fnb.manage') or private.has_permission(business_id, 'fnb.orders_manage'))
    and private.can_access_branch(business_id, branch_id)
  );
create policy "fnb_tables_delete_manage" on public.fnb_tables
  for delete to authenticated using (
    private.has_permission(business_id, 'fnb.manage')
    and private.can_access_branch(business_id, branch_id)
  );

revoke update on public.fnb_tables from authenticated, anon;
grant update (table_number, area, capacity, status, is_active) on public.fnb_tables to authenticated;

-- ---------------------------------------------------------------------
-- 8. business_orders, business_order_items, business_order_status_logs
--    Shared snapshot order engine for F&B, Laundry, Automotive, Other
-- ---------------------------------------------------------------------
create table public.business_orders (
  id                 uuid primary key default gen_random_uuid(),
  business_id        uuid not null references public.businesses (id) on delete cascade,
  branch_id          uuid not null references public.branches (id) on delete restrict,
  order_number       text not null,
  idempotency_key    text,
  customer_id        uuid references public.customers (id) on delete set null,
  table_id           uuid references public.fnb_tables (id) on delete set null,
  pos_transaction_id uuid references public.transactions (id) on delete set null,
  order_type         text not null check (order_type in ('fnb_dine_in', 'fnb_qr', 'fnb_takeaway', 'laundry', 'automotive', 'custom')),
  status             text not null,
  subtotal           numeric(14,2) not null default 0 check (subtotal >= 0),
  discount_amount    numeric(14,2) not null default 0 check (discount_amount >= 0),
  grand_total        numeric(14,2) not null default 0 check (grand_total >= 0),
  notes              text,
  metadata           jsonb not null default '{}'::jsonb,
  created_by         uuid references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (business_id, order_number)
);

create index business_orders_business_branch_idx on public.business_orders (business_id, branch_id, created_at desc);
create index business_orders_branch_id_idx on public.business_orders (branch_id);
create index business_orders_customer_id_idx on public.business_orders (customer_id);
create index business_orders_table_id_idx on public.business_orders (table_id);
create index business_orders_pos_tx_id_idx on public.business_orders (pos_transaction_id);
create index business_orders_created_by_idx on public.business_orders (created_by);
create unique index business_orders_idempotency_idx
  on public.business_orders (business_id, idempotency_key)
  where idempotency_key is not null;

create trigger business_orders_updated_at before update on public.business_orders
  for each row execute function public.set_updated_at();

alter table public.business_orders enable row level security;

create policy "business_orders_select_branch_member" on public.business_orders
  for select to authenticated using (private.can_access_branch(business_id, branch_id));

create table public.business_order_items (
  id                 uuid primary key default gen_random_uuid(),
  business_id        uuid not null references public.businesses (id) on delete cascade,
  order_id           uuid not null references public.business_orders (id) on delete cascade,
  service_id         uuid references public.business_services (id) on delete set null,
  product_id         uuid references public.products (id) on delete set null,
  item_name_snapshot text not null,
  quantity           numeric(12,3) not null check (quantity > 0),
  unit_price         numeric(14,2) not null check (unit_price >= 0),
  subtotal           numeric(14,2) not null check (subtotal >= 0),
  metadata           jsonb not null default '{}'::jsonb,
  created_at         timestamptz not null default now()
);

create index business_order_items_order_id_idx on public.business_order_items (order_id);
create index business_order_items_business_id_idx on public.business_order_items (business_id);
create index business_order_items_service_id_idx on public.business_order_items (service_id);
create index business_order_items_product_id_idx on public.business_order_items (product_id);

alter table public.business_order_items enable row level security;

create policy "business_order_items_select_branch_member" on public.business_order_items
  for select to authenticated
  using (exists (
    select 1 from public.business_orders o
    where o.id = business_order_items.order_id
      and private.can_access_branch(o.business_id, o.branch_id)
  ));

create table public.business_order_status_logs (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  order_id    uuid not null references public.business_orders (id) on delete cascade,
  from_status text,
  to_status   text not null,
  changed_by  uuid references auth.users (id) on delete set null,
  notes       text,
  created_at  timestamptz not null default now()
);

create index business_order_status_logs_order_id_idx on public.business_order_status_logs (order_id, created_at desc);
create index business_order_status_logs_business_id_idx on public.business_order_status_logs (business_id);
create index business_order_status_logs_changed_by_idx on public.business_order_status_logs (changed_by);

alter table public.business_order_status_logs enable row level security;

create policy "order_status_logs_select_branch_member" on public.business_order_status_logs
  for select to authenticated
  using (exists (
    select 1 from public.business_orders o
    where o.id = business_order_status_logs.order_id
      and private.can_access_branch(o.business_id, o.branch_id)
  ));

-- ---------------------------------------------------------------------
-- 9. Retail Variants, Grocery Units, Wholesale Tiers, Automotive Vehicles
--    (Extend `products` & `customers` without duplicating tables!)
-- ---------------------------------------------------------------------
create table public.product_variants (
  id                     uuid primary key default gen_random_uuid(),
  business_id            uuid not null references public.businesses (id) on delete cascade,
  product_id             uuid not null references public.products (id) on delete cascade,
  sku                    text,
  barcode                text,
  size                   text,
  color                  text,
  model                  text,
  selling_price_override numeric(14,2) check (selling_price_override is null or selling_price_override >= 0),
  is_active              boolean not null default true,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create index product_variants_business_product_idx on public.product_variants (business_id, product_id);
create index product_variants_product_id_idx on public.product_variants (product_id);
create unique index product_variants_business_sku_idx on public.product_variants (business_id, lower(sku)) where sku is not null and sku <> '';
create unique index product_variants_business_barcode_idx on public.product_variants (business_id, barcode) where barcode is not null and barcode <> '';

create trigger product_variants_updated_at before update on public.product_variants
  for each row execute function public.set_updated_at();

alter table public.product_variants enable row level security;
create policy "product_variants_select_member" on public.product_variants
  for select to authenticated using (private.is_business_member(business_id));
create policy "product_variants_insert_manage" on public.product_variants
  for insert to authenticated with check (private.has_permission(business_id, 'retail.manage') or private.has_permission(business_id, 'products.manage'));
create policy "product_variants_update_manage" on public.product_variants
  for update to authenticated
  using (private.has_permission(business_id, 'retail.manage') or private.has_permission(business_id, 'products.manage'))
  with check (private.has_permission(business_id, 'retail.manage') or private.has_permission(business_id, 'products.manage'));
create policy "product_variants_delete_manage" on public.product_variants
  for delete to authenticated using (private.has_permission(business_id, 'retail.manage') or private.has_permission(business_id, 'products.manage'));

revoke update on public.product_variants from authenticated, anon;
grant update (sku, barcode, size, color, model, selling_price_override, is_active) on public.product_variants to authenticated;

create table public.product_units (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references public.businesses (id) on delete cascade,
  product_id        uuid not null references public.products (id) on delete cascade,
  unit_name         text not null check (unit_name in ('pcs', 'kg', 'gram', 'liter', 'ml', 'dus', 'pack')),
  conversion_factor numeric(14,4) not null default 1 check (conversion_factor > 0),
  unit_price        numeric(14,2) not null check (unit_price >= 0),
  wholesale_price   numeric(14,2) check (wholesale_price is null or wholesale_price >= 0),
  is_weighable      boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (business_id, product_id, unit_name)
);

create index product_units_product_id_idx on public.product_units (product_id);
create trigger product_units_updated_at before update on public.product_units
  for each row execute function public.set_updated_at();

alter table public.product_units enable row level security;
create policy "product_units_select_member" on public.product_units
  for select to authenticated using (private.is_business_member(business_id));
create policy "product_units_insert_manage" on public.product_units
  for insert to authenticated with check (private.has_permission(business_id, 'grocery.manage') or private.has_permission(business_id, 'products.manage'));
create policy "product_units_update_manage" on public.product_units
  for update to authenticated
  using (private.has_permission(business_id, 'grocery.manage') or private.has_permission(business_id, 'products.manage'))
  with check (private.has_permission(business_id, 'grocery.manage') or private.has_permission(business_id, 'products.manage'));
create policy "product_units_delete_manage" on public.product_units
  for delete to authenticated using (private.has_permission(business_id, 'grocery.manage') or private.has_permission(business_id, 'products.manage'));

revoke update on public.product_units from authenticated, anon;
grant update (unit_name, conversion_factor, unit_price, wholesale_price, is_weighable) on public.product_units to authenticated;

create table public.wholesale_price_tiers (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses (id) on delete cascade,
  product_id    uuid not null references public.products (id) on delete cascade,
  min_quantity  integer not null check (min_quantity > 0),
  unit_price    numeric(14,2) not null check (unit_price >= 0),
  customer_type public.customer_type not null default 'wholesale',
  package_name  text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (business_id, product_id, customer_type, min_quantity)
);

create index wholesale_price_tiers_product_id_idx on public.wholesale_price_tiers (product_id);
create trigger wholesale_price_tiers_updated_at before update on public.wholesale_price_tiers
  for each row execute function public.set_updated_at();

alter table public.wholesale_price_tiers enable row level security;
create policy "wholesale_tiers_select_member" on public.wholesale_price_tiers
  for select to authenticated using (private.is_business_member(business_id));
create policy "wholesale_tiers_insert_manage" on public.wholesale_price_tiers
  for insert to authenticated with check (private.has_permission(business_id, 'wholesale.manage') or private.has_permission(business_id, 'products.manage'));
create policy "wholesale_tiers_update_manage" on public.wholesale_price_tiers
  for update to authenticated
  using (private.has_permission(business_id, 'wholesale.manage') or private.has_permission(business_id, 'products.manage'))
  with check (private.has_permission(business_id, 'wholesale.manage') or private.has_permission(business_id, 'products.manage'));
create policy "wholesale_tiers_delete_manage" on public.wholesale_price_tiers
  for delete to authenticated using (private.has_permission(business_id, 'wholesale.manage') or private.has_permission(business_id, 'products.manage'));

revoke update on public.wholesale_price_tiers from authenticated, anon;
grant update (min_quantity, unit_price, customer_type, package_name) on public.wholesale_price_tiers to authenticated;

create table public.customer_vehicles (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  customer_id  uuid references public.customers (id) on delete set null,
  plate_number text not null check (char_length(plate_number) between 2 and 24),
  brand        text not null,
  model        text not null,
  year         integer check (year is null or year between 1950 and 2100),
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (business_id, plate_number)
);

create index customer_vehicles_business_id_idx on public.customer_vehicles (business_id);
create index customer_vehicles_customer_id_idx on public.customer_vehicles (customer_id);
create trigger customer_vehicles_updated_at before update on public.customer_vehicles
  for each row execute function public.set_updated_at();

alter table public.customer_vehicles enable row level security;
create policy "customer_vehicles_select_member" on public.customer_vehicles
  for select to authenticated using (private.is_business_member(business_id));
create policy "customer_vehicles_insert_manage" on public.customer_vehicles
  for insert to authenticated with check (private.has_permission(business_id, 'automotive.manage'));
create policy "customer_vehicles_update_manage" on public.customer_vehicles
  for update to authenticated
  using (private.has_permission(business_id, 'automotive.manage'))
  with check (private.has_permission(business_id, 'automotive.manage'));
create policy "customer_vehicles_delete_manage" on public.customer_vehicles
  for delete to authenticated using (private.has_permission(business_id, 'automotive.manage'));

revoke update on public.customer_vehicles from authenticated, anon;
grant update (customer_id, plate_number, brand, model, year, notes) on public.customer_vehicles to authenticated;

-- ---------------------------------------------------------------------
-- 10. Atomic RPCs: Business Orders, Status Transitions, QR Ordering,
--     Wholesale Pricing & Grocery Unit Conversion
-- ---------------------------------------------------------------------
create or replace function public.create_business_order(
  p_business_id     uuid,
  p_branch_id       uuid,
  p_order_type      text,
  p_items           jsonb,
  p_customer_id     uuid default null,
  p_table_id        uuid default null,
  p_discount_amount numeric default 0,
  p_notes           text default null,
  p_metadata        jsonb default '{}'::jsonb,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id       uuid := auth.uid();
  v_existing_id   uuid;
  v_order_id      uuid;
  v_order_number  text;
  v_subtotal      numeric(14,2) := 0;
  v_discount      numeric(14,2) := coalesce(p_discount_amount, 0);
  v_grand_total   numeric(14,2);
  v_item          jsonb;
  v_prod_id       uuid;
  v_svc_id        uuid;
  v_qty           numeric(12,3);
  v_name          text;
  v_price         numeric(14,2);
  v_line_sub      numeric(14,2);
  v_init_status   text := 'received';
  v_idem          text := nullif(trim(coalesce(p_idempotency_key, '')), '');
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not private.can_access_branch(p_business_id, p_branch_id) then
    raise exception 'Branch access denied' using errcode = '42501';
  end if;

  if p_order_type in ('fnb_dine_in', 'fnb_takeaway', 'fnb_qr') and not (
    private.has_permission(p_business_id, 'fnb.orders_manage') or private.has_permission(p_business_id, 'fnb.manage')
  ) then
    raise exception 'Insufficient permission for F&B orders' using errcode = '42501';
  elsif p_order_type = 'laundry' and not private.has_permission(p_business_id, 'laundry.manage') then
    raise exception 'Insufficient permission for laundry orders' using errcode = '42501';
  elsif p_order_type = 'automotive' and not private.has_permission(p_business_id, 'automotive.manage') then
    raise exception 'Insufficient permission for automotive orders' using errcode = '42501';
  end if;

  if v_idem is not null then
    select o.id into v_existing_id
    from public.business_orders o
    where o.business_id = p_business_id and o.idempotency_key = v_idem;
    if v_existing_id is not null then
      return v_existing_id;
    end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Order must contain at least one item' using errcode = '22023';
  end if;

  -- Pass 1: validate items against DB catalog (never trust client price)
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_prod_id := nullif(v_item ->> 'product_id', '')::uuid;
    v_svc_id  := nullif(v_item ->> 'service_id', '')::uuid;
    v_qty     := (v_item ->> 'quantity')::numeric(12,3);

    if v_qty is null or v_qty <= 0 or (v_prod_id is null and v_svc_id is null) then
      raise exception 'Invalid order item' using errcode = '22023';
    end if;

    if v_prod_id is not null then
      select p.name, p.selling_price into v_name, v_price
      from public.products p
      where p.id = v_prod_id and p.business_id = p_business_id and p.is_active = true;
    else
      select s.name, s.price into v_name, v_price
      from public.business_services s
      where s.id = v_svc_id and s.business_id = p_business_id and s.is_active = true;
    end if;

    if v_name is null then
      raise exception 'Catalog item not found or inactive in this business' using errcode = '22023';
    end if;

    v_subtotal := v_subtotal + round(v_price * v_qty, 2);
  end loop;

  if v_discount < 0 or v_discount > v_subtotal then
    raise exception 'Invalid discount amount' using errcode = '22023';
  end if;

  v_grand_total := round(v_subtotal - v_discount, 2);
  v_order_number := 'ORD-' || to_char(now() at time zone 'UTC', 'YYYYMMDD') || '-' ||
                    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.business_orders (
    business_id, branch_id, order_number, idempotency_key,
    customer_id, table_id, order_type, status,
    subtotal, discount_amount, grand_total, notes, metadata, created_by
  )
  values (
    p_business_id, p_branch_id, v_order_number, v_idem,
    p_customer_id, p_table_id, p_order_type, v_init_status,
    v_subtotal, v_discount, v_grand_total,
    nullif(trim(coalesce(p_notes, '')), ''), coalesce(p_metadata, '{}'::jsonb), v_user_id
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_prod_id := nullif(v_item ->> 'product_id', '')::uuid;
    v_svc_id  := nullif(v_item ->> 'service_id', '')::uuid;
    v_qty     := (v_item ->> 'quantity')::numeric(12,3);

    if v_prod_id is not null then
      select p.name, p.selling_price into v_name, v_price
      from public.products p where p.id = v_prod_id and p.business_id = p_business_id;
    else
      select s.name, s.price into v_name, v_price
      from public.business_services s where s.id = v_svc_id and s.business_id = p_business_id;
    end if;

    v_line_sub := round(v_price * v_qty, 2);

    insert into public.business_order_items (
      business_id, order_id, service_id, product_id,
      item_name_snapshot, quantity, unit_price, subtotal, metadata
    )
    values (
      p_business_id, v_order_id, v_svc_id, v_prod_id,
      v_name, v_qty, v_price, v_line_sub, coalesce(v_item -> 'metadata', '{}'::jsonb)
    );
  end loop;

  insert into public.business_order_status_logs (business_id, order_id, from_status, to_status, changed_by, notes)
  values (p_business_id, v_order_id, null, v_init_status, v_user_id, 'Order created');

  if p_table_id is not null then
    update public.fnb_tables set status = 'occupied' where id = p_table_id and business_id = p_business_id;
  end if;

  return v_order_id;
end;
$$;

revoke all on function public.create_business_order(uuid, uuid, text, jsonb, uuid, uuid, numeric, text, jsonb, text) from public, anon;
grant execute on function public.create_business_order(uuid, uuid, text, jsonb, uuid, uuid, numeric, text, jsonb, text) to authenticated;

create or replace function public.update_business_order_status(
  p_business_id uuid,
  p_order_id    uuid,
  p_new_status  text,
  p_notes       text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_order   record;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into v_order
  from public.business_orders o
  where o.id = p_order_id and o.business_id = p_business_id
  for update;

  if v_order is null then
    raise exception 'Order not found' using errcode = '22023';
  end if;

  if not private.can_access_branch(p_business_id, v_order.branch_id) then
    raise exception 'Branch access denied' using errcode = '42501';
  end if;

  if v_order.order_type in ('fnb_dine_in', 'fnb_takeaway', 'fnb_qr') and not (
    private.has_permission(p_business_id, 'fnb.orders_manage')
    or private.has_permission(p_business_id, 'fnb.kitchen_view')
    or private.has_permission(p_business_id, 'fnb.manage')
  ) then
    raise exception 'Insufficient permission to update F&B order status' using errcode = '42501';
  elsif v_order.order_type = 'laundry' and not private.has_permission(p_business_id, 'laundry.manage') then
    raise exception 'Insufficient permission to update laundry order status' using errcode = '42501';
  elsif v_order.order_type = 'automotive' and not private.has_permission(p_business_id, 'automotive.manage') then
    raise exception 'Insufficient permission to update automotive order status' using errcode = '42501';
  end if;

  update public.business_orders
  set status = p_new_status
  where id = v_order.id;

  insert into public.business_order_status_logs (business_id, order_id, from_status, to_status, changed_by, notes)
  values (p_business_id, v_order.id, v_order.status, p_new_status, v_user_id, nullif(trim(coalesce(p_notes, '')), ''));

  return v_order.id;
end;
$$;

revoke all on function public.update_business_order_status(uuid, uuid, text, text) from public, anon;
grant execute on function public.update_business_order_status(uuid, uuid, text, text) to authenticated;

-- Public QR Ordering Menu (exposes ONLY safe menu fields for a valid QR token)
create or replace function public.get_public_qr_menu(p_qr_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_table record;
  v_items jsonb;
begin
  select
    t.id as table_id, t.table_number, t.area, t.business_id, t.branch_id,
    b.name as business_name, b.currency, br.name as branch_name
  into v_table
  from public.fnb_tables t
  join public.businesses b on b.id = t.business_id
  join public.branches br on br.id = t.branch_id
  where t.qr_token = p_qr_token
    and t.is_active = true
    and b.business_type = 'food_beverage';

  if v_table is null then
    return null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'category', p.category,
    'selling_price', p.selling_price,
    'image_url', p.image_url
  ) order by p.category, p.name), '[]'::jsonb)
  into v_items
  from public.products p
  where p.business_id = v_table.business_id and p.is_active = true;

  return jsonb_build_object(
    'business_name', v_table.business_name,
    'branch_name', v_table.branch_name,
    'table_number', v_table.table_number,
    'area', v_table.area,
    'currency', v_table.currency,
    'products', v_items
  );
end;
$$;

revoke all on function public.get_public_qr_menu(text) from public;
grant execute on function public.get_public_qr_menu(text) to anon, authenticated;

-- Public QR Ordering Submission (server-priced, zero client total trust, idempotent)
create or replace function public.submit_qr_table_order(
  p_qr_token        text,
  p_items           jsonb,
  p_customer_name   text default null,
  p_notes           text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_table        record;
  v_existing     record;
  v_order_id     uuid;
  v_order_number text;
  v_subtotal     numeric(14,2) := 0;
  v_item         jsonb;
  v_prod_id      uuid;
  v_qty          integer;
  v_name         text;
  v_price        numeric(14,2);
  v_idem         text := nullif(trim(coalesce(p_idempotency_key, '')), '');
begin
  select t.id as table_id, t.business_id, t.branch_id, t.table_number
  into v_table
  from public.fnb_tables t
  join public.businesses b on b.id = t.business_id
  where t.qr_token = p_qr_token
    and t.is_active = true
    and b.business_type = 'food_beverage';

  if v_table is null then
    raise exception 'Invalid or inactive QR table' using errcode = '22023';
  end if;

  if v_idem is not null then
    select o.id, o.order_number, o.grand_total into v_existing
    from public.business_orders o
    where o.business_id = v_table.business_id and o.idempotency_key = v_idem;
    if v_existing is not null then
      return jsonb_build_object('order_id', v_existing.id, 'order_number', v_existing.order_number, 'grand_total', v_existing.grand_total);
    end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Order must contain at least one item' using errcode = '22023';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_prod_id := (v_item ->> 'product_id')::uuid;
    v_qty := (v_item ->> 'quantity')::integer;
    if v_prod_id is null or v_qty is null or v_qty <= 0 or v_qty > 100 then
      raise exception 'Invalid item or quantity' using errcode = '22023';
    end if;

    select p.name, p.selling_price into v_name, v_price
    from public.products p
    where p.id = v_prod_id and p.business_id = v_table.business_id and p.is_active = true;

    if v_name is null then
      raise exception 'Product not available' using errcode = '22023';
    end if;

    v_subtotal := v_subtotal + round(v_price * v_qty, 2);
  end loop;

  v_order_number := 'QR-' || to_char(now() at time zone 'UTC', 'YYYYMMDD') || '-' ||
                    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.business_orders (
    business_id, branch_id, order_number, idempotency_key,
    table_id, order_type, status, subtotal, discount_amount, grand_total,
    notes, metadata
  )
  values (
    v_table.business_id, v_table.branch_id, v_order_number, v_idem,
    v_table.table_id, 'fnb_qr', 'received', v_subtotal, 0, v_subtotal,
    nullif(trim(coalesce(p_notes, '')), ''),
    jsonb_build_object('customer_name', nullif(trim(coalesce(p_customer_name, '')), ''), 'table_number', v_table.table_number)
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_prod_id := (v_item ->> 'product_id')::uuid;
    v_qty := (v_item ->> 'quantity')::integer;
    select p.name, p.selling_price into v_name, v_price
    from public.products p where p.id = v_prod_id and p.business_id = v_table.business_id;

    insert into public.business_order_items (
      business_id, order_id, product_id, item_name_snapshot, quantity, unit_price, subtotal
    )
    values (
      v_table.business_id, v_order_id, v_prod_id, v_name, v_qty, v_price, round(v_price * v_qty, 2)
    );
  end loop;

  insert into public.business_order_status_logs (business_id, order_id, from_status, to_status, notes)
  values (v_table.business_id, v_order_id, null, 'received', 'Submitted via QR table ' || v_table.table_number);

  update public.fnb_tables set status = 'occupied' where id = v_table.table_id;

  return jsonb_build_object('order_id', v_order_id, 'order_number', v_order_number, 'grand_total', v_subtotal);
end;
$$;

revoke all on function public.submit_qr_table_order(text, jsonb, text, text, text) from public;
grant execute on function public.submit_qr_table_order(text, jsonb, text, text, text) to anon, authenticated;

-- Server-side Wholesale Tier Pricing Resolver
create or replace function public.resolve_wholesale_unit_price(
  p_business_id   uuid,
  p_product_id    uuid,
  p_quantity      integer,
  p_customer_type public.customer_type default 'wholesale'
)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tier_price numeric(14,2);
  v_base_price numeric(14,2);
begin
  if not private.is_business_member(p_business_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select wt.unit_price into v_tier_price
  from public.wholesale_price_tiers wt
  where wt.business_id = p_business_id
    and wt.product_id = p_product_id
    and wt.customer_type = p_customer_type
    and wt.min_quantity <= p_quantity
  order by wt.min_quantity desc
  limit 1;

  if v_tier_price is not null then
    return v_tier_price;
  end if;

  select p.selling_price into v_base_price
  from public.products p
  where p.id = p_product_id and p.business_id = p_business_id;

  return v_base_price;
end;
$$;

revoke all on function public.resolve_wholesale_unit_price(uuid, uuid, integer, public.customer_type) from public, anon;
grant execute on function public.resolve_wholesale_unit_price(uuid, uuid, integer, public.customer_type) to authenticated;

-- Server-side Grocery Unit Conversion Resolver
create or replace function public.convert_grocery_unit_quantity(
  p_business_id uuid,
  p_product_id  uuid,
  p_unit_name   text,
  p_quantity    numeric
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_unit record;
begin
  if not private.is_business_member(p_business_id) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  if p_quantity is null or p_quantity <= 0 then
    raise exception 'Quantity must be positive' using errcode = '22023';
  end if;

  select * into v_unit
  from public.product_units pu
  where pu.business_id = p_business_id
    and pu.product_id = p_product_id
    and pu.unit_name = p_unit_name;

  if v_unit is null then
    raise exception 'Unit "%" not configured for this product', p_unit_name using errcode = '22023';
  end if;

  return jsonb_build_object(
    'unit_name', v_unit.unit_name,
    'base_quantity', round(p_quantity * v_unit.conversion_factor, 4),
    'unit_price', v_unit.unit_price,
    'line_subtotal', round(p_quantity * v_unit.unit_price, 2)
  );
end;
$$;

revoke all on function public.convert_grocery_unit_quantity(uuid, uuid, text, numeric) from public, anon;
grant execute on function public.convert_grocery_unit_quantity(uuid, uuid, text, numeric) to authenticated;

-- ---------------------------------------------------------------------
-- 14. Update create_business() so new businesses receive Phase 7 & 8
--     permissions on Manager and Cashier system roles automatically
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
    'customers.view', 'customers.manage', 'reports.view',
    'fnb.manage', 'fnb.orders_view', 'fnb.orders_manage', 'fnb.kitchen_view',
    'retail.manage', 'grocery.manage', 'laundry.manage',
    'appointments.view', 'appointments.manage', 'automotive.manage', 'wholesale.manage'
  ]);

  insert into public.role_permissions (role_id, permission_key)
  select v_cash_role, unnest(array[
    'pos.access', 'products.view', 'customers.view', 'inventory.view',
    'fnb.orders_view', 'fnb.kitchen_view', 'appointments.view'
  ]);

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
-- 15. Enable Supabase Realtime for Kitchen Display & F&B Tables
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'business_orders'
    ) then
      alter publication supabase_realtime add table public.business_orders;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'fnb_tables'
    ) then
      alter publication supabase_realtime add table public.fnb_tables;
    end if;
  end if;
end;
$$;
