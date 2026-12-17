-- =====================================================================
-- NexaPOS — Phase 10: Advanced Analytics & Business Intelligence
-- Adds:
--   1. 8 Analytics RBAC permissions + least-privilege backfill + create_business update
--   2. Performance covering indexes for analytics aggregations
--   3. Database-side aggregate RPCs with strict tenant, branch & RBAC enforcement:
--      - get_analytics_sales_summary
--      - get_analytics_product_performance
--      - get_analytics_branch_comparison
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Analytics RBAC Permissions (single-dot `module.action` format)
-- ---------------------------------------------------------------------
insert into public.permissions (key, module, description) values
  ('analytics.view',           'analytics', 'View analytics overview dashboard'),
  ('analytics.sales_view',     'analytics', 'View sales analytics and period comparisons'),
  ('analytics.products_view',  'analytics', 'View product performance and ranking analytics'),
  ('analytics.inventory_view', 'analytics', 'View inventory and stock movement analytics'),
  ('analytics.financial_view', 'analytics', 'View financial and profitability analytics'),
  ('analytics.customers_view', 'analytics', 'View customer spending and retention analytics'),
  ('analytics.branches_view',  'analytics', 'View cross-branch performance comparison'),
  ('analytics.export',         'analytics', 'Export analytics reports to CSV')
on conflict (key) do nothing;

-- Backfill: Owner & Admin get all 8 analytics permissions
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
cross join (
  values
    ('analytics.view'), ('analytics.sales_view'), ('analytics.products_view'),
    ('analytics.inventory_view'), ('analytics.financial_view'), ('analytics.customers_view'),
    ('analytics.branches_view'), ('analytics.export')
) as p(key)
where r.is_system = true
  and r.key in ('owner', 'admin')
on conflict do nothing;

-- Backfill: Manager gets operational analytics (no cross-branch or financial analytics by default)
insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
cross join (
  values
    ('analytics.view'), ('analytics.sales_view'), ('analytics.products_view'),
    ('analytics.inventory_view'), ('analytics.customers_view'), ('analytics.export')
) as p(key)
where r.is_system = true
  and r.key = 'manager'
on conflict do nothing;

-- Cashier explicitly gets NONE of the analytics permissions!

-- ---------------------------------------------------------------------
-- 2. Performance Indexes for Database-Side Aggregations
-- ---------------------------------------------------------------------
create index if not exists transactions_biz_status_created_idx
  on public.transactions (business_id, payment_status, created_at desc);

create index if not exists transaction_items_biz_tx_idx
  on public.transaction_items (business_id, transaction_id);

create index if not exists stock_movements_biz_branch_created_idx
  on public.stock_movements (business_id, branch_id, created_at desc);

create index if not exists financial_tx_biz_void_date_idx
  on public.financial_transactions (business_id, is_voided, tx_date desc);

-- ---------------------------------------------------------------------
-- 3. RPC: get_analytics_sales_summary
--    Aggregates POS transactions strictly inside PostgreSQL:
--      * Voided transactions are excluded from sales/revenue
--      * Pending transactions are reported separately (never as paid revenue)
--      * Respects branch isolation via private.can_access_branch
-- ---------------------------------------------------------------------
create or replace function public.get_analytics_sales_summary(
  p_business_id    uuid,
  p_branch_id      uuid default null,
  p_from           date default (current_date - 29),
  p_to             date default current_date,
  p_payment_method public.payment_method default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id  uuid := auth.uid();
  v_from_ts  timestamptz := (p_from::timestamp at time zone 'UTC');
  v_to_ts    timestamptz := ((p_to + 1)::timestamp at time zone 'UTC');
  v_totals   record;
  v_methods  jsonb;
  v_daily    jsonb;
  v_hourly   jsonb;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not (
    private.has_permission(p_business_id, 'analytics.view')
    or private.has_permission(p_business_id, 'analytics.sales_view')
  ) then
    raise exception 'Insufficient permission: analytics.sales_view required' using errcode = '42501';
  end if;

  if p_branch_id is not null and not private.can_access_branch(p_business_id, p_branch_id) then
    raise exception 'Branch access denied' using errcode = '42501';
  end if;

  select
    coalesce(sum(case when t.payment_status = 'paid' then t.grand_total else 0 end), 0)::numeric(14,2) as paid_revenue,
    count(*) filter (where t.payment_status = 'paid')::integer as paid_count,
    coalesce(sum(case when t.payment_status = 'pending' then t.grand_total else 0 end), 0)::numeric(14,2) as pending_amount,
    count(*) filter (where t.payment_status = 'pending')::integer as pending_count,
    count(*) filter (where t.payment_status = 'voided')::integer as voided_count,
    coalesce(sum(case when t.payment_status = 'paid' and t.payment_method = 'cash' then t.grand_total else 0 end), 0)::numeric(14,2) as cash_revenue,
    coalesce(sum(case when t.payment_status = 'paid' and t.payment_method <> 'cash' then t.grand_total else 0 end), 0)::numeric(14,2) as non_cash_revenue
  into v_totals
  from public.transactions t
  where t.business_id = p_business_id
    and t.created_at >= v_from_ts
    and t.created_at < v_to_ts
    and (p_branch_id is null or t.branch_id = p_branch_id)
    and (p_payment_method is null or t.payment_method = p_payment_method)
    and private.can_access_branch(p_business_id, t.branch_id);

  select coalesce(jsonb_agg(jsonb_build_object(
    'payment_method', m.payment_method,
    'revenue', m.revenue,
    'transactions', m.tx_count
  ) order by m.revenue desc), '[]'::jsonb)
  into v_methods
  from (
    select
      t.payment_method,
      coalesce(sum(t.grand_total), 0)::numeric(14,2) as revenue,
      count(*)::integer as tx_count
    from public.transactions t
    where t.business_id = p_business_id
      and t.payment_status = 'paid'
      and t.created_at >= v_from_ts
      and t.created_at < v_to_ts
      and (p_branch_id is null or t.branch_id = p_branch_id)
      and (p_payment_method is null or t.payment_method = p_payment_method)
      and private.can_access_branch(p_business_id, t.branch_id)
    group by t.payment_method
  ) m;

  select coalesce(jsonb_agg(jsonb_build_object(
    'date', d.day_str,
    'revenue', d.revenue,
    'transactions', d.tx_count
  ) order by d.day_str asc), '[]'::jsonb)
  into v_daily
  from (
    select
      to_char(t.created_at at time zone 'UTC', 'YYYY-MM-DD') as day_str,
      coalesce(sum(t.grand_total), 0)::numeric(14,2) as revenue,
      count(*)::integer as tx_count
    from public.transactions t
    where t.business_id = p_business_id
      and t.payment_status = 'paid'
      and t.created_at >= v_from_ts
      and t.created_at < v_to_ts
      and (p_branch_id is null or t.branch_id = p_branch_id)
      and (p_payment_method is null or t.payment_method = p_payment_method)
      and private.can_access_branch(p_business_id, t.branch_id)
    group by 1
  ) d;

  select coalesce(jsonb_agg(jsonb_build_object(
    'hour', h.hr,
    'revenue', h.revenue,
    'transactions', h.tx_count
  ) order by h.hr asc), '[]'::jsonb)
  into v_hourly
  from (
    select
      extract(hour from t.created_at at time zone 'UTC')::integer as hr,
      coalesce(sum(t.grand_total), 0)::numeric(14,2) as revenue,
      count(*)::integer as tx_count
    from public.transactions t
    where t.business_id = p_business_id
      and t.payment_status = 'paid'
      and t.created_at >= v_from_ts
      and t.created_at < v_to_ts
      and (p_branch_id is null or t.branch_id = p_branch_id)
      and (p_payment_method is null or t.payment_method = p_payment_method)
      and private.can_access_branch(p_business_id, t.branch_id)
    group by 1
  ) h;

  return jsonb_build_object(
    'paid_revenue', v_totals.paid_revenue,
    'paid_count', v_totals.paid_count,
    'average_order_value', case when v_totals.paid_count > 0 then round(v_totals.paid_revenue / v_totals.paid_count, 2) else 0 end,
    'pending_amount', v_totals.pending_amount,
    'pending_count', v_totals.pending_count,
    'voided_count', v_totals.voided_count,
    'cash_revenue', v_totals.cash_revenue,
    'non_cash_revenue', v_totals.non_cash_revenue,
    'by_payment_method', v_methods,
    'daily', v_daily,
    'hourly', v_hourly
  );
end;
$$;

revoke all on function public.get_analytics_sales_summary(uuid, uuid, date, date, public.payment_method) from public, anon;
grant execute on function public.get_analytics_sales_summary(uuid, uuid, date, date, public.payment_method) to authenticated;

-- ---------------------------------------------------------------------
-- 4. RPC: get_analytics_product_performance
--    Uses immutable transaction_items snapshots (product_name_snapshot, subtotal)
--    so historical reports remain accurate even if products are renamed,
--    repriced, or deactivated.
-- ---------------------------------------------------------------------
create or replace function public.get_analytics_product_performance(
  p_business_id uuid,
  p_branch_id   uuid default null,
  p_from        date default (current_date - 29),
  p_to          date default current_date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id  uuid := auth.uid();
  v_from_ts  timestamptz := (p_from::timestamp at time zone 'UTC');
  v_to_ts    timestamptz := ((p_to + 1)::timestamp at time zone 'UTC');
  v_sold     jsonb;
  v_unsold   jsonb;
  v_cats     jsonb;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not (
    private.has_permission(p_business_id, 'analytics.view')
    or private.has_permission(p_business_id, 'analytics.products_view')
  ) then
    raise exception 'Insufficient permission: analytics.products_view required' using errcode = '42501';
  end if;

  if p_branch_id is not null and not private.can_access_branch(p_business_id, p_branch_id) then
    raise exception 'Branch access denied' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'product_id', s.product_id,
    'name', s.snap_name,
    'category', s.category,
    'is_active', s.is_active,
    'units_sold', s.units_sold,
    'revenue', s.revenue
  ) order by s.revenue desc), '[]'::jsonb)
  into v_sold
  from (
    select
      ti.product_id,
      ti.product_name_snapshot as snap_name,
      coalesce(p.category, 'Archived') as category,
      coalesce(p.is_active, false) as is_active,
      sum(ti.quantity)::integer as units_sold,
      sum(ti.subtotal)::numeric(14,2) as revenue
    from public.transaction_items ti
    join public.transactions t on t.id = ti.transaction_id
    left join public.products p on p.id = ti.product_id
    where ti.business_id = p_business_id
      and t.business_id = p_business_id
      and t.payment_status = 'paid'
      and t.created_at >= v_from_ts
      and t.created_at < v_to_ts
      and (p_branch_id is null or t.branch_id = p_branch_id)
      and private.can_access_branch(p_business_id, t.branch_id)
    group by ti.product_id, ti.product_name_snapshot, p.category, p.is_active
  ) s;

  select coalesce(jsonb_agg(jsonb_build_object(
    'product_id', p.id,
    'name', p.name,
    'sku', p.sku,
    'category', p.category,
    'selling_price', p.selling_price
  ) order by p.name asc), '[]'::jsonb)
  into v_unsold
  from public.products p
  where p.business_id = p_business_id
    and p.is_active = true
    and not exists (
      select 1
      from public.transaction_items ti
      join public.transactions t on t.id = ti.transaction_id
      where ti.business_id = p_business_id
        and ti.product_id = p.id
        and t.payment_status = 'paid'
        and t.created_at >= v_from_ts
        and t.created_at < v_to_ts
        and (p_branch_id is null or t.branch_id = p_branch_id)
        and private.can_access_branch(p_business_id, t.branch_id)
    );

  select coalesce(jsonb_agg(jsonb_build_object(
    'category', c.category,
    'units_sold', c.units_sold,
    'revenue', c.revenue
  ) order by c.revenue desc), '[]'::jsonb)
  into v_cats
  from (
    select
      coalesce(p.category, 'Archived') as category,
      sum(ti.quantity)::integer as units_sold,
      sum(ti.subtotal)::numeric(14,2) as revenue
    from public.transaction_items ti
    join public.transactions t on t.id = ti.transaction_id
    left join public.products p on p.id = ti.product_id
    where ti.business_id = p_business_id
      and t.business_id = p_business_id
      and t.payment_status = 'paid'
      and t.created_at >= v_from_ts
      and t.created_at < v_to_ts
      and (p_branch_id is null or t.branch_id = p_branch_id)
      and private.can_access_branch(p_business_id, t.branch_id)
    group by 1
  ) c;

  return jsonb_build_object(
    'sold_products', v_sold,
    'zero_sales_products', v_unsold,
    'by_category', v_cats
  );
end;
$$;

revoke all on function public.get_analytics_product_performance(uuid, uuid, date, date) from public, anon;
grant execute on function public.get_analytics_product_performance(uuid, uuid, date, date) to authenticated;

-- ---------------------------------------------------------------------
-- 5. RPC: get_analytics_branch_comparison
--    Strictly requires `analytics.branches_view` and only returns branches
--    accessible via `private.can_access_branch`.
-- ---------------------------------------------------------------------
create or replace function public.get_analytics_branch_comparison(
  p_business_id uuid,
  p_from        date default (current_date - 29),
  p_to          date default current_date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_from_ts timestamptz := (p_from::timestamp at time zone 'UTC');
  v_to_ts   timestamptz := ((p_to + 1)::timestamp at time zone 'UTC');
  v_rows    jsonb;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not private.has_permission(p_business_id, 'analytics.branches_view') then
    raise exception 'Insufficient permission: analytics.branches_view required' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'branch_id', br.id,
    'branch_name', br.name,
    'branch_code', br.code,
    'is_main', br.is_main,
    'pos_revenue', coalesce(pos.revenue, 0),
    'transactions', coalesce(pos.tx_count, 0),
    'average_order_value', case when coalesce(pos.tx_count, 0) > 0 then round(pos.revenue / pos.tx_count, 2) else 0 end,
    'manual_income', coalesce(fin.manual_income, 0),
    'expenses', coalesce(fin.expenses, 0),
    'total_revenue', coalesce(pos.revenue, 0) + coalesce(fin.manual_income, 0),
    'net_operating', (coalesce(pos.revenue, 0) + coalesce(fin.manual_income, 0)) - coalesce(fin.expenses, 0)
  ) order by (coalesce(pos.revenue, 0) + coalesce(fin.manual_income, 0)) desc), '[]'::jsonb)
  into v_rows
  from public.branches br
  left join (
    select
      t.branch_id,
      sum(t.grand_total)::numeric(14,2) as revenue,
      count(*)::integer as tx_count
    from public.transactions t
    where t.business_id = p_business_id
      and t.payment_status = 'paid'
      and t.created_at >= v_from_ts
      and t.created_at < v_to_ts
    group by t.branch_id
  ) pos on pos.branch_id = br.id
  left join (
    select
      ft.branch_id,
      sum(case when ft.tx_type = 'income' and ft.reference_type = 'manual' then ft.amount else 0 end)::numeric(14,2) as manual_income,
      sum(case when ft.tx_type = 'expense' then ft.amount else 0 end)::numeric(14,2) as expenses
    from public.financial_transactions ft
    where ft.business_id = p_business_id
      and ft.is_voided = false
      and ft.tx_date >= p_from
      and ft.tx_date <= p_to
    group by ft.branch_id
  ) fin on fin.branch_id = br.id
  where br.business_id = p_business_id
    and private.can_access_branch(p_business_id, br.id);

  return v_rows;
end;
$$;

revoke all on function public.get_analytics_branch_comparison(uuid, date, date) from public, anon;
grant execute on function public.get_analytics_branch_comparison(uuid, date, date) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Update create_business() so newly created businesses include Phase 10
--    analytics permissions on Manager (Owner & Admin dynamically pick up all)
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
    'purchases.view', 'purchases.manage', 'purchases.receive',
    'analytics.view', 'analytics.sales_view', 'analytics.products_view',
    'analytics.inventory_view', 'analytics.customers_view', 'analytics.export'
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
