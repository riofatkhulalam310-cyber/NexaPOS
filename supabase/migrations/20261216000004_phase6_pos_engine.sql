-- =====================================================================
-- NexaPOS — Phase 6: Point of Sale Engine
-- Tables : products, transactions, transaction_items
-- Helpers: private.can_access_branch(business_id, branch_id)
-- RPC    : public.create_pos_transaction(...) — atomic, server-priced,
--          idempotent (double-click safe), tenant & branch isolated
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Branch-level access helper in non-exposed `private` schema
--    Allows access if user is an active member of `p_business_id`,
--    `p_branch_id` belongs to `p_business_id`, AND either:
--      - user has no rows in `member_branches` (unrestricted), OR
--      - user is explicitly assigned to `p_branch_id` in `member_branches`
-- ---------------------------------------------------------------------
create or replace function private.can_access_branch(p_business_id uuid, p_branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_members m
    join public.branches b
      on b.id = p_branch_id
     and b.business_id = p_business_id
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and (
        not exists (
          select 1 from public.member_branches mb
          where mb.business_id = p_business_id
            and mb.member_id = m.id
        )
        or exists (
          select 1 from public.member_branches mb
          where mb.business_id = p_business_id
            and mb.member_id = m.id
            and mb.branch_id = p_branch_id
        )
      )
  );
$$;

revoke all on function private.can_access_branch(uuid, uuid) from public, anon;
grant execute on function private.can_access_branch(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Enums for Payment Method & Payment Status (Cash & Manual only)
-- ---------------------------------------------------------------------
create type public.payment_method as enum ('cash', 'manual_transfer', 'qris_manual', 'card_manual');
create type public.payment_status as enum ('paid', 'pending', 'voided');

-- ---------------------------------------------------------------------
-- 3. products (tenant-owned catalog, extensible per business category)
-- ---------------------------------------------------------------------
create table public.products (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 160),
  sku            text,
  barcode        text,
  category       text not null default 'General',
  selling_price  numeric(14,2) not null check (selling_price >= 0),
  image_url      text,
  is_active      boolean not null default true,
  metadata       jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index products_business_id_idx on public.products (business_id);
create index products_business_category_idx on public.products (business_id, category);
create index products_business_barcode_idx on public.products (business_id, barcode) where barcode is not null;
create unique index products_business_sku_unique_idx
  on public.products (business_id, lower(sku))
  where sku is not null and sku <> '';

create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

alter table public.products enable row level security;

create policy "products_select_member" on public.products
  for select to authenticated
  using (private.is_business_member(business_id));

create policy "products_insert_manage" on public.products
  for insert to authenticated
  with check (private.has_permission(business_id, 'products.manage'));

create policy "products_update_manage" on public.products
  for update to authenticated
  using (private.has_permission(business_id, 'products.manage'))
  with check (private.has_permission(business_id, 'products.manage'));

create policy "products_delete_manage" on public.products
  for delete to authenticated
  using (private.has_permission(business_id, 'products.manage'));

-- Prevent cross-tenant reassignment of `business_id`
revoke update on public.products from authenticated, anon;
grant update (name, sku, barcode, category, selling_price, image_url, is_active, metadata)
  on public.products to authenticated;

-- ---------------------------------------------------------------------
-- 4. transactions (immutable sales ledger, written ONLY via atomic RPC)
-- ---------------------------------------------------------------------
create table public.transactions (
  id                     uuid primary key default gen_random_uuid(),
  business_id            uuid not null references public.businesses (id) on delete cascade,
  branch_id              uuid not null references public.branches (id) on delete restrict,
  cashier_id             uuid not null references auth.users (id) on delete restrict,
  cashier_name_snapshot  text not null,
  transaction_number     text not null,
  idempotency_key        text not null,
  subtotal               numeric(14,2) not null check (subtotal >= 0),
  discount_amount        numeric(14,2) not null default 0 check (discount_amount >= 0),
  grand_total            numeric(14,2) not null check (grand_total >= 0),
  amount_tendered        numeric(14,2) check (amount_tendered is null or amount_tendered >= 0),
  change_amount          numeric(14,2) check (change_amount is null or change_amount >= 0),
  payment_method         public.payment_method not null default 'cash',
  payment_status         public.payment_status not null default 'paid',
  notes                  text,
  metadata               jsonb not null default '{}'::jsonb,
  created_at             timestamptz not null default now(),
  unique (business_id, transaction_number),
  unique (business_id, idempotency_key)
);

create index transactions_business_created_idx on public.transactions (business_id, created_at desc);
create index transactions_business_branch_created_idx on public.transactions (business_id, branch_id, created_at desc);
create index transactions_branch_id_idx on public.transactions (branch_id);
create index transactions_cashier_id_idx on public.transactions (cashier_id);

alter table public.transactions enable row level security;

-- Active members can read transactions ONLY for their business AND permitted branches.
-- No direct INSERT/UPDATE/DELETE policies: all writes go through `public.create_pos_transaction`.
create policy "transactions_select_branch_member" on public.transactions
  for select to authenticated
  using (private.can_access_branch(business_id, branch_id));

-- ---------------------------------------------------------------------
-- 5. transaction_items (immutable line-item snapshots)
-- ---------------------------------------------------------------------
create table public.transaction_items (
  id                     uuid primary key default gen_random_uuid(),
  business_id            uuid not null references public.businesses (id) on delete cascade,
  transaction_id         uuid not null references public.transactions (id) on delete cascade,
  product_id             uuid references public.products (id) on delete set null,
  product_name_snapshot  text not null,
  price_snapshot         numeric(14,2) not null check (price_snapshot >= 0),
  quantity               integer not null check (quantity > 0),
  subtotal               numeric(14,2) not null check (subtotal >= 0),
  created_at             timestamptz not null default now()
);

create index transaction_items_transaction_id_idx on public.transaction_items (transaction_id);
create index transaction_items_business_product_idx on public.transaction_items (business_id, product_id);
create index transaction_items_product_id_idx on public.transaction_items (product_id);

alter table public.transaction_items enable row level security;

create policy "transaction_items_select_branch_member" on public.transaction_items
  for select to authenticated
  using (exists (
    select 1 from public.transactions t
    where t.id = transaction_items.transaction_id
      and private.can_access_branch(t.business_id, t.branch_id)
  ));

-- ---------------------------------------------------------------------
-- 6. Atomic, Server-Priced, Idempotent RPC: public.create_pos_transaction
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
  v_item             jsonb;
  v_product_id       uuid;
  v_qty              integer;
  v_prod_name        text;
  v_prod_price       numeric(14,2);
  v_line_subtotal    numeric(14,2);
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

  -- Idempotency check: prevent duplicate transactions on double-click or retry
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

  -- Pass 1: validate every product against DB (never trust client prices) and sum subtotal
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_qty := (v_item ->> 'quantity')::integer;

    if v_product_id is null or v_qty is null or v_qty <= 0 then
      raise exception 'Invalid item or quantity' using errcode = '22023';
    end if;

    select p.name, p.selling_price
    into v_prod_name, v_prod_price
    from public.products p
    where p.id = v_product_id
      and p.business_id = p_business_id
      and p.is_active = true;

    if v_prod_name is null then
      raise exception 'Product not found or inactive in this business' using errcode = '22023';
    end if;

    v_subtotal := v_subtotal + round(v_prod_price * v_qty, 2);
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

  -- Snapshot cashier display name
  select coalesce(nullif(trim(pr.full_name), ''), pr.email, 'Cashier')
  into v_cashier_name
  from public.profiles pr
  where pr.id = v_user_id;

  v_cashier_name := coalesce(v_cashier_name, 'Cashier');

  -- Generate readable unique transaction number: NXP-YYYYMMDD-XXXXXX
  v_tx_number := 'NXP-' || to_char(now() at time zone 'UTC', 'YYYYMMDD') || '-' ||
                 upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.transactions (
    business_id,
    branch_id,
    cashier_id,
    cashier_name_snapshot,
    transaction_number,
    idempotency_key,
    subtotal,
    discount_amount,
    grand_total,
    amount_tendered,
    change_amount,
    payment_method,
    payment_status,
    notes,
    metadata
  )
  values (
    p_business_id,
    p_branch_id,
    v_user_id,
    v_cashier_name,
    v_tx_number,
    v_idempotency,
    v_subtotal,
    v_discount,
    v_grand_total,
    v_tendered,
    v_change,
    p_payment_method,
    p_payment_status,
    nullif(trim(coalesce(p_notes, '')), ''),
    coalesce(p_metadata, '{}'::jsonb)
  )
  returning id into v_tx_id;

  -- Pass 2: insert immutable product name & price snapshots
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_qty := (v_item ->> 'quantity')::integer;

    select p.name, p.selling_price
    into v_prod_name, v_prod_price
    from public.products p
    where p.id = v_product_id
      and p.business_id = p_business_id;

    v_line_subtotal := round(v_prod_price * v_qty, 2);

    insert into public.transaction_items (
      business_id,
      transaction_id,
      product_id,
      product_name_snapshot,
      price_snapshot,
      quantity,
      subtotal
    )
    values (
      p_business_id,
      v_tx_id,
      v_product_id,
      v_prod_name,
      v_prod_price,
      v_qty,
      v_line_subtotal
    );
  end loop;

  return v_tx_id;
end;
$$;

revoke all on function public.create_pos_transaction(
  uuid, uuid, jsonb, numeric, public.payment_method, public.payment_status, numeric, text, text, jsonb
) from public, anon;

grant execute on function public.create_pos_transaction(
  uuid, uuid, jsonb, numeric, public.payment_method, public.payment_status, numeric, text, text, jsonb
) to authenticated;
