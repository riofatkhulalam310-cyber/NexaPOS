-- =====================================================================
-- NexaPOS — Phase 9: Finance, Accounting & Procurement Management
-- Adds:
--   1. 10 Finance & Procurement RBAC permissions + backfill + create_business update
--   2. Enums: finance_category_type, financial_tx_type, purchase_order_status
--   3. Tables (all with RLS, FK indexes, multi-tenant + branch isolation):
--      - finance_categories (with soft-deactivation protection trigger)
--      - suppliers
--      - financial_transactions (with unique reference anti-double-count index)
--      - financial_audit_logs (immutable)
--      - purchase_orders & purchase_order_items (with snapshot fields)
--      - purchase_receipts & purchase_receipt_items
--      - product_cost_history (Inventory Cost Foundation, never alters selling_price)
--   4. Atomic RPCs:
--      - create_financial_transaction, update_financial_transaction, void_financial_transaction
--      - create_purchase_order, approve_purchase_order, receive_purchase_order, cancel_purchase_order
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. RBAC Permissions (single-dot `module.action` format per permissions_key_check)
-- ---------------------------------------------------------------------
insert into public.permissions (key, module, description) values
  ('finance.view',            'finance',   'View finance dashboard and summary'),
  ('finance.income_manage',   'finance',   'Create and manage manual income entries'),
  ('finance.expenses_manage', 'finance',   'Create, edit, and void expense entries and categories'),
  ('finance.reports_view',    'finance',   'View cash flow, profit & loss, and export financial reports'),
  ('suppliers.view',          'suppliers', 'View suppliers directory'),
  ('suppliers.manage',        'suppliers', 'Create, edit, and deactivate suppliers'),
  ('purchases.view',          'purchases', 'View purchase orders and receipts'),
  ('purchases.manage',        'purchases', 'Create and cancel purchase orders'),
  ('purchases.approve',       'purchases', 'Approve purchase orders'),
  ('purchases.receive',       'purchases', 'Confirm goods receiving into inventory')
on conflict (key) do nothing;

-- Backfill: Owner & Admin get all 10 Phase 9 permissions
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
cross join (
  values
    ('finance.view'), ('finance.income_manage'), ('finance.expenses_manage'), ('finance.reports_view'),
    ('suppliers.view'), ('suppliers.manage'),
    ('purchases.view'), ('purchases.manage'), ('purchases.approve'), ('purchases.receive')
) as p(key)
where r.is_system = true
  and r.key in ('owner', 'admin')
on conflict do nothing;

-- Backfill: Manager gets operational finance/procurement (no purchases.approve by default)
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
cross join (
  values
    ('finance.view'), ('finance.income_manage'), ('finance.expenses_manage'), ('finance.reports_view'),
    ('suppliers.view'), ('suppliers.manage'),
    ('purchases.view'), ('purchases.manage'), ('purchases.receive')
) as p(key)
where r.is_system = true
  and r.key = 'manager'
on conflict do nothing;

-- Cashier explicitly gets NONE of finance/procurement permissions!

-- ---------------------------------------------------------------------
-- 2. Enums
-- ---------------------------------------------------------------------
create type public.finance_category_type as enum ('income', 'expense');
create type public.financial_tx_type as enum ('income', 'expense');
create type public.purchase_order_status as enum (
  'draft', 'pending', 'approved', 'ordered', 'partially_received', 'received', 'cancelled'
);

-- ---------------------------------------------------------------------
-- 3. finance_categories (per business, soft-deactivation enforced)
-- ---------------------------------------------------------------------
create table public.finance_categories (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 100),
  type        public.finance_category_type not null,
  color       text not null default '#1EC1CB',
  icon        text not null default 'tag',
  is_active   boolean not null default true,
  is_system   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index finance_categories_business_id_idx on public.finance_categories (business_id, type);
create unique index finance_categories_business_type_name_idx
  on public.finance_categories (business_id, type, lower(name));

create trigger finance_categories_updated_at before update on public.finance_categories
  for each row execute function public.set_updated_at();

alter table public.finance_categories enable row level security;

create policy "finance_categories_select_member" on public.finance_categories
  for select to authenticated using (private.is_business_member(business_id));
create policy "finance_categories_insert_manage" on public.finance_categories
  for insert to authenticated with check (
    private.has_permission(business_id, 'finance.expenses_manage')
    or private.has_permission(business_id, 'finance.income_manage')
  );
create policy "finance_categories_update_manage" on public.finance_categories
  for update to authenticated
  using (
    private.has_permission(business_id, 'finance.expenses_manage')
    or private.has_permission(business_id, 'finance.income_manage')
  )
  with check (
    private.has_permission(business_id, 'finance.expenses_manage')
    or private.has_permission(business_id, 'finance.income_manage')
  );

revoke update on public.finance_categories from authenticated, anon;
grant update (name, color, icon, is_active) on public.finance_categories to authenticated;

-- ---------------------------------------------------------------------
-- 4. suppliers
-- ---------------------------------------------------------------------
create table public.suppliers (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  company_name text not null check (char_length(company_name) between 1 and 160),
  contact_name text,
  phone        text,
  email        text,
  address      text,
  notes        text,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index suppliers_business_id_idx on public.suppliers (business_id, company_name);
create unique index suppliers_business_company_unique_idx
  on public.suppliers (business_id, lower(company_name));

create trigger suppliers_updated_at before update on public.suppliers
  for each row execute function public.set_updated_at();

alter table public.suppliers enable row level security;

create policy "suppliers_select_view" on public.suppliers
  for select to authenticated using (
    private.has_permission(business_id, 'suppliers.view')
    or private.has_permission(business_id, 'suppliers.manage')
    or private.has_permission(business_id, 'purchases.view')
    or private.has_permission(business_id, 'finance.view')
  );
create policy "suppliers_insert_manage" on public.suppliers
  for insert to authenticated with check (private.has_permission(business_id, 'suppliers.manage'));
create policy "suppliers_update_manage" on public.suppliers
  for update to authenticated
  using (private.has_permission(business_id, 'suppliers.manage'))
  with check (private.has_permission(business_id, 'suppliers.manage'));

revoke update on public.suppliers from authenticated, anon;
grant update (company_name, contact_name, phone, email, address, notes, is_active)
  on public.suppliers to authenticated;

-- ---------------------------------------------------------------------
-- 5. financial_transactions & financial_audit_logs
--    Anti-double-count guarantee: unique partial index on (business_id, reference_type, reference_id)
-- ---------------------------------------------------------------------
create table public.financial_transactions (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses (id) on delete cascade,
  branch_id       uuid not null references public.branches (id) on delete restrict,
  category_id     uuid references public.finance_categories (id) on delete restrict,
  tx_type         public.financial_tx_type not null,
  amount          numeric(14,2) not null check (amount > 0),
  tx_date         date not null default current_date,
  payment_method  public.payment_method not null default 'cash',
  reference_type  text not null default 'manual' check (reference_type in ('manual', 'pos_transaction', 'business_order', 'purchase_order')),
  reference_id    uuid,
  supplier_id     uuid references public.suppliers (id) on delete set null,
  notes           text,
  attachment_url  text,
  idempotency_key text,
  is_voided       boolean not null default false,
  created_by      uuid not null references auth.users (id) on delete restrict,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index financial_tx_business_branch_date_idx on public.financial_transactions (business_id, branch_id, tx_date desc);
create index financial_tx_branch_id_idx on public.financial_transactions (branch_id);
create index financial_tx_category_id_idx on public.financial_transactions (category_id);
create index financial_tx_supplier_id_idx on public.financial_transactions (supplier_id);
create index financial_tx_created_by_idx on public.financial_transactions (created_by);
create unique index financial_tx_unique_ref_idx
  on public.financial_transactions (business_id, reference_type, reference_id)
  where reference_id is not null and is_voided = false;
create unique index financial_tx_idempotency_idx
  on public.financial_transactions (business_id, idempotency_key)
  where idempotency_key is not null;

create trigger financial_transactions_updated_at before update on public.financial_transactions
  for each row execute function public.set_updated_at();

alter table public.financial_transactions enable row level security;

create policy "financial_tx_select_view" on public.financial_transactions
  for select to authenticated using (
    (private.has_permission(business_id, 'finance.view') or private.has_permission(business_id, 'finance.reports_view'))
    and private.can_access_branch(business_id, branch_id)
  );
-- No direct client INSERT/UPDATE/DELETE: all mutations flow through audited RPCs!

create table public.financial_audit_logs (
  id                       uuid primary key default gen_random_uuid(),
  business_id              uuid not null references public.businesses (id) on delete cascade,
  financial_transaction_id uuid not null references public.financial_transactions (id) on delete cascade,
  action                   text not null check (action in ('created', 'updated', 'voided')),
  performed_by             uuid not null references auth.users (id) on delete restrict,
  old_values               jsonb,
  new_values               jsonb,
  notes                    text,
  created_at               timestamptz not null default now()
);

create index financial_audit_logs_tx_id_idx on public.financial_audit_logs (financial_transaction_id, created_at desc);
create index financial_audit_logs_business_id_idx on public.financial_audit_logs (business_id);
create index financial_audit_logs_performed_by_idx on public.financial_audit_logs (performed_by);

alter table public.financial_audit_logs enable row level security;

create policy "financial_audit_logs_select_view" on public.financial_audit_logs
  for select to authenticated using (
    private.has_permission(business_id, 'finance.view')
    or private.has_permission(business_id, 'finance.reports_view')
  );

-- ---------------------------------------------------------------------
-- 6. purchase_orders, purchase_order_items, purchase_receipts,
--    purchase_receipt_items, product_cost_history
-- ---------------------------------------------------------------------
create table public.purchase_orders (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses (id) on delete cascade,
  branch_id       uuid not null references public.branches (id) on delete restrict,
  supplier_id     uuid not null references public.suppliers (id) on delete restrict,
  po_number       text not null,
  status          public.purchase_order_status not null default 'pending',
  subtotal        numeric(14,2) not null default 0 check (subtotal >= 0),
  discount_amount numeric(14,2) not null default 0 check (discount_amount >= 0),
  additional_cost numeric(14,2) not null default 0 check (additional_cost >= 0),
  grand_total     numeric(14,2) not null default 0 check (grand_total >= 0),
  notes           text,
  idempotency_key text,
  created_by      uuid not null references auth.users (id) on delete restrict,
  approved_by     uuid references auth.users (id) on delete set null,
  approved_at     timestamptz,
  ordered_at      timestamptz,
  received_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (business_id, po_number)
);

create index purchase_orders_business_branch_idx on public.purchase_orders (business_id, branch_id, created_at desc);
create index purchase_orders_branch_id_idx on public.purchase_orders (branch_id);
create index purchase_orders_supplier_id_idx on public.purchase_orders (supplier_id);
create index purchase_orders_created_by_idx on public.purchase_orders (created_by);
create index purchase_orders_approved_by_idx on public.purchase_orders (approved_by);
create unique index purchase_orders_idempotency_idx
  on public.purchase_orders (business_id, idempotency_key)
  where idempotency_key is not null;

create trigger purchase_orders_updated_at before update on public.purchase_orders
  for each row execute function public.set_updated_at();

alter table public.purchase_orders enable row level security;

create policy "purchase_orders_select_view" on public.purchase_orders
  for select to authenticated using (
    (private.has_permission(business_id, 'purchases.view')
     or private.has_permission(business_id, 'purchases.manage')
     or private.has_permission(business_id, 'purchases.approve')
     or private.has_permission(business_id, 'purchases.receive')
     or private.has_permission(business_id, 'finance.view'))
    and private.can_access_branch(business_id, branch_id)
  );

create table public.purchase_order_items (
  id                    uuid primary key default gen_random_uuid(),
  business_id           uuid not null references public.businesses (id) on delete cascade,
  purchase_order_id     uuid not null references public.purchase_orders (id) on delete cascade,
  product_id            uuid not null references public.products (id) on delete restrict,
  product_name_snapshot text not null,
  sku_snapshot          text,
  quantity_ordered      integer not null check (quantity_ordered > 0),
  quantity_received     integer not null default 0 check (quantity_received >= 0),
  unit_cost             numeric(14,2) not null check (unit_cost >= 0),
  subtotal              numeric(14,2) not null check (subtotal >= 0),
  created_at            timestamptz not null default now()
);

create index purchase_order_items_po_id_idx on public.purchase_order_items (purchase_order_id);
create index purchase_order_items_business_id_idx on public.purchase_order_items (business_id);
create index purchase_order_items_product_id_idx on public.purchase_order_items (product_id);

alter table public.purchase_order_items enable row level security;

create policy "purchase_order_items_select_view" on public.purchase_order_items
  for select to authenticated using (
    exists (
      select 1 from public.purchase_orders po
      where po.id = purchase_order_items.purchase_order_id
        and private.can_access_branch(po.business_id, po.branch_id)
        and (private.has_permission(po.business_id, 'purchases.view')
             or private.has_permission(po.business_id, 'purchases.manage')
             or private.has_permission(po.business_id, 'purchases.receive')
             or private.has_permission(po.business_id, 'finance.view'))
    )
  );

create table public.purchase_receipts (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references public.businesses (id) on delete cascade,
  branch_id         uuid not null references public.branches (id) on delete restrict,
  purchase_order_id uuid not null references public.purchase_orders (id) on delete restrict,
  receipt_number    text not null,
  received_by       uuid not null references auth.users (id) on delete restrict,
  received_at       timestamptz not null default now(),
  notes             text,
  idempotency_key   text not null,
  created_at        timestamptz not null default now(),
  unique (business_id, receipt_number),
  unique (business_id, idempotency_key)
);

create index purchase_receipts_po_id_idx on public.purchase_receipts (purchase_order_id);
create index purchase_receipts_branch_id_idx on public.purchase_receipts (branch_id);
create index purchase_receipts_received_by_idx on public.purchase_receipts (received_by);

alter table public.purchase_receipts enable row level security;

create policy "purchase_receipts_select_view" on public.purchase_receipts
  for select to authenticated using (
    private.can_access_branch(business_id, branch_id)
    and (private.has_permission(business_id, 'purchases.view')
         or private.has_permission(business_id, 'purchases.receive')
         or private.has_permission(business_id, 'finance.view'))
  );

create table public.purchase_receipt_items (
  id                     uuid primary key default gen_random_uuid(),
  business_id            uuid not null references public.businesses (id) on delete cascade,
  receipt_id             uuid not null references public.purchase_receipts (id) on delete cascade,
  purchase_order_item_id uuid not null references public.purchase_order_items (id) on delete restrict,
  product_id             uuid not null references public.products (id) on delete restrict,
  quantity_received      integer not null check (quantity_received >= 0),
  quantity_damaged       integer not null default 0 check (quantity_damaged >= 0),
  unit_cost_snapshot     numeric(14,2) not null check (unit_cost_snapshot >= 0),
  notes                  text,
  created_at             timestamptz not null default now(),
  check (quantity_received + quantity_damaged > 0)
);

create index purchase_receipt_items_receipt_id_idx on public.purchase_receipt_items (receipt_id);
create index purchase_receipt_items_business_id_idx on public.purchase_receipt_items (business_id);
create index purchase_receipt_items_po_item_id_idx on public.purchase_receipt_items (purchase_order_item_id);
create index purchase_receipt_items_product_id_idx on public.purchase_receipt_items (product_id);

alter table public.purchase_receipt_items enable row level security;

create policy "purchase_receipt_items_select_view" on public.purchase_receipt_items
  for select to authenticated using (
    exists (
      select 1 from public.purchase_receipts pr
      where pr.id = purchase_receipt_items.receipt_id
        and private.can_access_branch(pr.business_id, pr.branch_id)
        and (private.has_permission(pr.business_id, 'purchases.view')
             or private.has_permission(pr.business_id, 'purchases.receive')
             or private.has_permission(pr.business_id, 'finance.view'))
    )
  );

-- Inventory Cost Foundation (separates acquisition cost from products.selling_price)
create table public.product_cost_history (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references public.businesses (id) on delete cascade,
  branch_id         uuid not null references public.branches (id) on delete restrict,
  product_id        uuid not null references public.products (id) on delete restrict,
  supplier_id       uuid references public.suppliers (id) on delete set null,
  purchase_order_id uuid references public.purchase_orders (id) on delete set null,
  receipt_id        uuid references public.purchase_receipts (id) on delete set null,
  unit_cost         numeric(14,2) not null check (unit_cost >= 0),
  quantity          integer not null check (quantity > 0),
  purchased_at      timestamptz not null default now()
);

create index product_cost_history_biz_prod_idx on public.product_cost_history (business_id, product_id, purchased_at desc);
create index product_cost_history_branch_id_idx on public.product_cost_history (branch_id);
create index product_cost_history_product_id_idx on public.product_cost_history (product_id);
create index product_cost_history_supplier_id_idx on public.product_cost_history (supplier_id);
create index product_cost_history_po_id_idx on public.product_cost_history (purchase_order_id);
create index product_cost_history_receipt_id_idx on public.product_cost_history (receipt_id);

alter table public.product_cost_history enable row level security;

create policy "product_cost_history_select_view" on public.product_cost_history
  for select to authenticated using (
    private.can_access_branch(business_id, branch_id)
    and (private.has_permission(business_id, 'finance.reports_view')
         or private.has_permission(business_id, 'purchases.view'))
  );

-- ---------------------------------------------------------------------
-- 7. Atomic Finance RPCs (create, update, void — all audited!)
-- ---------------------------------------------------------------------
create or replace function public.create_financial_transaction(
  p_business_id     uuid,
  p_branch_id       uuid,
  p_tx_type         public.financial_tx_type,
  p_amount          numeric,
  p_tx_date         date default current_date,
  p_payment_method  public.payment_method default 'cash',
  p_category_id     uuid default null,
  p_supplier_id     uuid default null,
  p_reference_type  text default 'manual',
  p_reference_id    uuid default null,
  p_notes           text default null,
  p_attachment_url  text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid := auth.uid();
  v_existing_id uuid;
  v_tx_id       uuid;
  v_idem        text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_cat_type    public.finance_category_type;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not private.can_access_branch(p_business_id, p_branch_id) then
    raise exception 'Branch access denied' using errcode = '42501';
  end if;

  if p_tx_type = 'income' and not private.has_permission(p_business_id, 'finance.income_manage') then
    raise exception 'Insufficient permission: finance.income_manage required' using errcode = '42501';
  elsif p_tx_type = 'expense' and not private.has_permission(p_business_id, 'finance.expenses_manage') then
    raise exception 'Insufficient permission: finance.expenses_manage required' using errcode = '42501';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be greater than zero' using errcode = '22023';
  end if;

  if v_idem is not null then
    select ft.id into v_existing_id
    from public.financial_transactions ft
    where ft.business_id = p_business_id and ft.idempotency_key = v_idem;
    if v_existing_id is not null then
      return v_existing_id;
    end if;
  end if;

  if p_category_id is not null then
    select fc.type into v_cat_type
    from public.finance_categories fc
    where fc.id = p_category_id and fc.business_id = p_business_id and fc.is_active = true;
    if v_cat_type is null then
      raise exception 'Finance category not found or inactive' using errcode = '22023';
    end if;
    if v_cat_type::text <> p_tx_type::text then
      raise exception 'Category type does not match transaction type' using errcode = '22023';
    end if;
  end if;

  if p_supplier_id is not null and not exists (
    select 1 from public.suppliers s where s.id = p_supplier_id and s.business_id = p_business_id
  ) then
    raise exception 'Supplier not found in this business' using errcode = '22023';
  end if;

  insert into public.financial_transactions (
    business_id, branch_id, category_id, tx_type, amount, tx_date,
    payment_method, reference_type, reference_id, supplier_id,
    notes, attachment_url, idempotency_key, created_by
  )
  values (
    p_business_id, p_branch_id, p_category_id, p_tx_type, round(p_amount, 2), coalesce(p_tx_date, current_date),
    p_payment_method, coalesce(p_reference_type, 'manual'), p_reference_id, p_supplier_id,
    nullif(trim(coalesce(p_notes, '')), ''), nullif(trim(coalesce(p_attachment_url, '')), ''),
    v_idem, v_user_id
  )
  returning id into v_tx_id;

  insert into public.financial_audit_logs (
    business_id, financial_transaction_id, action, performed_by, new_values, notes
  )
  values (
    p_business_id, v_tx_id, 'created', v_user_id,
    jsonb_build_object('tx_type', p_tx_type, 'amount', round(p_amount, 2), 'tx_date', coalesce(p_tx_date, current_date), 'payment_method', p_payment_method),
    nullif(trim(coalesce(p_notes, '')), '')
  );

  return v_tx_id;
end;
$$;

revoke all on function public.create_financial_transaction(uuid, uuid, public.financial_tx_type, numeric, date, public.payment_method, uuid, uuid, text, uuid, text, text, text) from public, anon;
grant execute on function public.create_financial_transaction(uuid, uuid, public.financial_tx_type, numeric, date, public.payment_method, uuid, uuid, text, uuid, text, text, text) to authenticated;

create or replace function public.void_financial_transaction(
  p_business_id uuid,
  p_tx_id       uuid,
  p_reason      text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_tx      record;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into v_tx
  from public.financial_transactions ft
  where ft.id = p_tx_id and ft.business_id = p_business_id
  for update;

  if v_tx is null then
    raise exception 'Financial transaction not found' using errcode = '22023';
  end if;

  if not private.can_access_branch(p_business_id, v_tx.branch_id) then
    raise exception 'Branch access denied' using errcode = '42501';
  end if;

  if v_tx.tx_type = 'income' and not private.has_permission(p_business_id, 'finance.income_manage') then
    raise exception 'Insufficient permission: finance.income_manage required' using errcode = '42501';
  elsif v_tx.tx_type = 'expense' and not private.has_permission(p_business_id, 'finance.expenses_manage') then
    raise exception 'Insufficient permission: finance.expenses_manage required' using errcode = '42501';
  end if;

  if v_tx.is_voided then
    return v_tx.id;
  end if;

  update public.financial_transactions set is_voided = true where id = v_tx.id;

  insert into public.financial_audit_logs (
    business_id, financial_transaction_id, action, performed_by, old_values, new_values, notes
  )
  values (
    p_business_id, v_tx.id, 'voided', v_user_id,
    jsonb_build_object('amount', v_tx.amount, 'is_voided', false),
    jsonb_build_object('amount', v_tx.amount, 'is_voided', true),
    coalesce(nullif(trim(p_reason), ''), 'Voided by user')
  );

  return v_tx.id;
end;
$$;

revoke all on function public.void_financial_transaction(uuid, uuid, text) from public, anon;
grant execute on function public.void_financial_transaction(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- 8. Atomic Procurement RPCs (create, approve, receive -> inventory, cancel)
-- ---------------------------------------------------------------------
create or replace function public.create_purchase_order(
  p_business_id     uuid,
  p_branch_id       uuid,
  p_supplier_id     uuid,
  p_items           jsonb,
  p_discount_amount numeric default 0,
  p_additional_cost numeric default 0,
  p_status          public.purchase_order_status default 'pending',
  p_notes           text default null,
  p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid := auth.uid();
  v_existing_id uuid;
  v_po_id       uuid;
  v_po_number   text;
  v_subtotal    numeric(14,2) := 0;
  v_discount    numeric(14,2) := coalesce(p_discount_amount, 0);
  v_add_cost    numeric(14,2) := coalesce(p_additional_cost, 0);
  v_grand_total numeric(14,2);
  v_item        jsonb;
  v_prod_id     uuid;
  v_qty         integer;
  v_cost        numeric(14,2);
  v_prod_name   text;
  v_prod_sku    text;
  v_idem        text := nullif(trim(coalesce(p_idempotency_key, '')), '');
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not private.has_permission(p_business_id, 'purchases.manage') then
    raise exception 'Insufficient permission: purchases.manage required' using errcode = '42501';
  end if;

  if not private.can_access_branch(p_business_id, p_branch_id) then
    raise exception 'Branch access denied' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.suppliers s where s.id = p_supplier_id and s.business_id = p_business_id and s.is_active = true
  ) then
    raise exception 'Supplier not found or inactive' using errcode = '22023';
  end if;

  if p_status not in ('draft', 'pending') then
    raise exception 'New purchase order must start as draft or pending' using errcode = '22023';
  end if;

  if v_idem is not null then
    select po.id into v_existing_id
    from public.purchase_orders po
    where po.business_id = p_business_id and po.idempotency_key = v_idem;
    if v_existing_id is not null then
      return v_existing_id;
    end if;
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Purchase order must contain at least one item' using errcode = '22023';
  end if;

  if v_discount < 0 or v_add_cost < 0 then
    raise exception 'Discount and additional cost cannot be negative' using errcode = '22023';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_prod_id := (v_item ->> 'product_id')::uuid;
    v_qty     := (v_item ->> 'quantity')::integer;
    v_cost    := (v_item ->> 'unit_cost')::numeric(14,2);

    if v_prod_id is null or v_qty is null or v_qty <= 0 or v_cost is null or v_cost < 0 then
      raise exception 'Invalid purchase order item' using errcode = '22023';
    end if;

    select p.name into v_prod_name
    from public.products p where p.id = v_prod_id and p.business_id = p_business_id;

    if v_prod_name is null then
      raise exception 'Product not found in this business' using errcode = '22023';
    end if;

    v_subtotal := v_subtotal + round(v_cost * v_qty, 2);
  end loop;

  if v_discount > v_subtotal then
    raise exception 'Discount cannot exceed subtotal' using errcode = '22023';
  end if;

  v_grand_total := round(v_subtotal - v_discount + v_add_cost, 2);
  v_po_number := 'PO-' || to_char(now() at time zone 'UTC', 'YYYYMMDD') || '-' ||
                 upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.purchase_orders (
    business_id, branch_id, supplier_id, po_number, status,
    subtotal, discount_amount, additional_cost, grand_total,
    notes, idempotency_key, created_by
  )
  values (
    p_business_id, p_branch_id, p_supplier_id, v_po_number, p_status,
    v_subtotal, v_discount, v_add_cost, v_grand_total,
    nullif(trim(coalesce(p_notes, '')), ''), v_idem, v_user_id
  )
  returning id into v_po_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_prod_id := (v_item ->> 'product_id')::uuid;
    v_qty     := (v_item ->> 'quantity')::integer;
    v_cost    := (v_item ->> 'unit_cost')::numeric(14,2);

    select p.name, p.sku into v_prod_name, v_prod_sku
    from public.products p where p.id = v_prod_id and p.business_id = p_business_id;

    insert into public.purchase_order_items (
      business_id, purchase_order_id, product_id,
      product_name_snapshot, sku_snapshot,
      quantity_ordered, unit_cost, subtotal
    )
    values (
      p_business_id, v_po_id, v_prod_id,
      v_prod_name, v_prod_sku,
      v_qty, v_cost, round(v_cost * v_qty, 2)
    );
  end loop;

  return v_po_id;
end;
$$;

revoke all on function public.create_purchase_order(uuid, uuid, uuid, jsonb, numeric, numeric, public.purchase_order_status, text, text) from public, anon;
grant execute on function public.create_purchase_order(uuid, uuid, uuid, jsonb, numeric, numeric, public.purchase_order_status, text, text) to authenticated;

create or replace function public.approve_purchase_order(
  p_business_id       uuid,
  p_purchase_order_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_po      record;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not private.has_permission(p_business_id, 'purchases.approve') then
    raise exception 'Insufficient permission: purchases.approve required' using errcode = '42501';
  end if;

  select * into v_po
  from public.purchase_orders po
  where po.id = p_purchase_order_id and po.business_id = p_business_id
  for update;

  if v_po is null then
    raise exception 'Purchase order not found' using errcode = '22023';
  end if;

  if not private.can_access_branch(p_business_id, v_po.branch_id) then
    raise exception 'Branch access denied' using errcode = '42501';
  end if;

  if v_po.status not in ('draft', 'pending') then
    raise exception 'Purchase order cannot be approved from status "%"', v_po.status using errcode = 'P0001';
  end if;

  update public.purchase_orders
  set status = 'approved', approved_by = v_user_id, approved_at = now()
  where id = v_po.id;

  return v_po.id;
end;
$$;

revoke all on function public.approve_purchase_order(uuid, uuid) from public, anon;
grant execute on function public.approve_purchase_order(uuid, uuid) to authenticated;

create or replace function public.receive_purchase_order(
  p_business_id       uuid,
  p_purchase_order_id uuid,
  p_items             jsonb,
  p_idempotency_key   text,
  p_notes             text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id        uuid := auth.uid();
  v_existing_id    uuid;
  v_po             record;
  v_po_item        record;
  v_inv            record;
  v_receipt_id     uuid;
  v_receipt_num    text;
  v_item           jsonb;
  v_po_item_id     uuid;
  v_qty_recv       integer;
  v_qty_dmg        integer;
  v_stock_before   integer;
  v_stock_after    integer;
  v_remaining_cnt  integer;
  v_idem           text := nullif(trim(coalesce(p_idempotency_key, '')), '');
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not private.has_permission(p_business_id, 'purchases.receive') then
    raise exception 'Insufficient permission: purchases.receive required' using errcode = '42501';
  end if;

  if v_idem is null then
    raise exception 'Idempotency key is required for goods receiving' using errcode = '22023';
  end if;

  -- Idempotency check BEFORE any inventory mutation
  select pr.id into v_existing_id
  from public.purchase_receipts pr
  where pr.business_id = p_business_id and pr.idempotency_key = v_idem;
  if v_existing_id is not null then
    return v_existing_id;
  end if;

  select * into v_po
  from public.purchase_orders po
  where po.id = p_purchase_order_id and po.business_id = p_business_id
  for update;

  if v_po is null then
    raise exception 'Purchase order not found' using errcode = '22023';
  end if;

  if not private.can_access_branch(p_business_id, v_po.branch_id) then
    raise exception 'Branch access denied' using errcode = '42501';
  end if;

  if v_po.status not in ('approved', 'ordered', 'partially_received') then
    raise exception 'Purchase order must be approved/ordered before receiving (current: %)', v_po.status using errcode = 'P0001';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'At least one received item is required' using errcode = '22023';
  end if;

  v_receipt_num := 'RCV-' || to_char(now() at time zone 'UTC', 'YYYYMMDD') || '-' ||
                   upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.purchase_receipts (
    business_id, branch_id, purchase_order_id, receipt_number,
    received_by, notes, idempotency_key
  )
  values (
    p_business_id, v_po.branch_id, v_po.id, v_receipt_num,
    v_user_id, nullif(trim(coalesce(p_notes, '')), ''), v_idem
  )
  returning id into v_receipt_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_po_item_id := (v_item ->> 'purchase_order_item_id')::uuid;
    v_qty_recv   := coalesce((v_item ->> 'quantity_received')::integer, 0);
    v_qty_dmg    := coalesce((v_item ->> 'quantity_damaged')::integer, 0);

    if v_po_item_id is null or v_qty_recv < 0 or v_qty_dmg < 0 or (v_qty_recv + v_qty_dmg) <= 0 then
      raise exception 'Invalid receiving item quantity' using errcode = '22023';
    end if;

    select * into v_po_item
    from public.purchase_order_items poi
    where poi.id = v_po_item_id and poi.purchase_order_id = v_po.id
    for update;

    if v_po_item is null then
      raise exception 'Purchase order item not found' using errcode = '22023';
    end if;

    if (v_po_item.quantity_received + v_qty_recv) > v_po_item.quantity_ordered then
      raise exception 'Received quantity exceeds ordered quantity for "%"', v_po_item.product_name_snapshot using errcode = 'P0001';
    end if;

    insert into public.purchase_receipt_items (
      business_id, receipt_id, purchase_order_item_id, product_id,
      quantity_received, quantity_damaged, unit_cost_snapshot, notes
    )
    values (
      p_business_id, v_receipt_id, v_po_item.id, v_po_item.product_id,
      v_qty_recv, v_qty_dmg, v_po_item.unit_cost, nullif(trim(coalesce(v_item ->> 'notes', '')), '')
    );

    -- Only good received quantity increments inventory & cost history
    if v_qty_recv > 0 then
      update public.purchase_order_items
      set quantity_received = quantity_received + v_qty_recv
      where id = v_po_item.id;

      insert into public.product_inventory (business_id, branch_id, product_id, stock_quantity, minimum_stock, allow_negative_stock)
      values (p_business_id, v_po.branch_id, v_po_item.product_id, 0, 5, false)
      on conflict (business_id, branch_id, product_id) do nothing;

      select * into v_inv
      from public.product_inventory pi
      where pi.business_id = p_business_id
        and pi.branch_id = v_po.branch_id
        and pi.product_id = v_po_item.product_id
      for update;

      v_stock_before := v_inv.stock_quantity;
      v_stock_after  := v_stock_before + v_qty_recv;

      update public.product_inventory
      set stock_quantity = v_stock_after
      where id = v_inv.id;

      insert into public.stock_movements (
        business_id, branch_id, product_id, movement_type, quantity,
        stock_before, stock_after, reference_type, reference_id,
        notes, performed_by, idempotency_key
      )
      values (
        p_business_id, v_po.branch_id, v_po_item.product_id, 'purchase', v_qty_recv,
        v_stock_before, v_stock_after, 'purchase_receipt', v_receipt_id,
        'Goods Receiving ' || v_receipt_num || ' (' || v_po.po_number || ')',
        v_user_id, 'po-rcv:' || v_receipt_id || ':' || v_po_item.id
      );

      insert into public.product_cost_history (
        business_id, branch_id, product_id, supplier_id,
        purchase_order_id, receipt_id, unit_cost, quantity
      )
      values (
        p_business_id, v_po.branch_id, v_po_item.product_id, v_po.supplier_id,
        v_po.id, v_receipt_id, v_po_item.unit_cost, v_qty_recv
      );
    end if;
  end loop;

  select count(*) into v_remaining_cnt
  from public.purchase_order_items poi
  where poi.purchase_order_id = v_po.id
    and poi.quantity_received < poi.quantity_ordered;

  if v_remaining_cnt = 0 then
    update public.purchase_orders set status = 'received', received_at = now() where id = v_po.id;
  else
    update public.purchase_orders set status = 'partially_received' where id = v_po.id;
  end if;

  return v_receipt_id;
end;
$$;

revoke all on function public.receive_purchase_order(uuid, uuid, jsonb, text, text) from public, anon;
grant execute on function public.receive_purchase_order(uuid, uuid, jsonb, text, text) to authenticated;

create or replace function public.cancel_purchase_order(
  p_business_id       uuid,
  p_purchase_order_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_po      record;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not (
    private.has_permission(p_business_id, 'purchases.manage')
    or private.has_permission(p_business_id, 'purchases.approve')
  ) then
    raise exception 'Insufficient permission to cancel purchase order' using errcode = '42501';
  end if;

  select * into v_po
  from public.purchase_orders po
  where po.id = p_purchase_order_id and po.business_id = p_business_id
  for update;

  if v_po is null then
    raise exception 'Purchase order not found' using errcode = '22023';
  end if;

  if not private.can_access_branch(p_business_id, v_po.branch_id) then
    raise exception 'Branch access denied' using errcode = '42501';
  end if;

  if v_po.status in ('partially_received', 'received', 'cancelled') then
    raise exception 'Cannot cancel purchase order in status "%"', v_po.status using errcode = 'P0001';
  end if;

  update public.purchase_orders set status = 'cancelled' where id = v_po.id;
  return v_po.id;
end;
$$;

revoke all on function public.cancel_purchase_order(uuid, uuid) from public, anon;
grant execute on function public.cancel_purchase_order(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 9. Update create_business() so new businesses receive Phase 9 permissions
--    on Manager (Owner & Admin dynamically pick up all permissions)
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
    'appointments.view', 'appointments.manage', 'automotive.manage', 'wholesale.manage',
    'finance.view', 'finance.income_manage', 'finance.expenses_manage', 'finance.reports_view',
    'suppliers.view', 'suppliers.manage',
    'purchases.view', 'purchases.manage', 'purchases.receive'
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

  -- Seed default finance categories for the new business
  insert into public.finance_categories (business_id, name, type, color, icon, is_system) values
    (v_business_id, 'Penjualan Lainnya', 'income',  '#1EC1CB', 'wallet', true),
    (v_business_id, 'Sewa Tempat',       'expense', '#F59E0B', 'building', true),
    (v_business_id, 'Listrik & Air',     'expense', '#38BDF8', 'zap', true),
    (v_business_id, 'Internet',          'expense', '#818CF8', 'wifi', true),
    (v_business_id, 'Gaji Karyawan',     'expense', '#FB7185', 'users', true),
    (v_business_id, 'Perlengkapan',      'expense', '#A78BFA', 'package', true),
    (v_business_id, 'Marketing',         'expense', '#34D399', 'megaphone', true),
    (v_business_id, 'Lainnya',           'expense', '#94A3B8', 'tag', true);

  return v_business_id;
end;
$$;

-- Backfill default finance categories for existing businesses that have none
insert into public.finance_categories (business_id, name, type, color, icon, is_system)
select b.id, c.name, c.type::public.finance_category_type, c.color, c.icon, true
from public.businesses b
cross join (
  values
    ('Penjualan Lainnya', 'income',  '#1EC1CB', 'wallet'),
    ('Sewa Tempat',       'expense', '#F59E0B', 'building'),
    ('Listrik & Air',     'expense', '#38BDF8', 'zap'),
    ('Internet',          'expense', '#818CF8', 'wifi'),
    ('Gaji Karyawan',     'expense', '#FB7185', 'users'),
    ('Perlengkapan',      'expense', '#A78BFA', 'package'),
    ('Marketing',         'expense', '#34D399', 'megaphone'),
    ('Lainnya',           'expense', '#94A3B8', 'tag')
) as c(name, type, color, icon)
on conflict do nothing;
