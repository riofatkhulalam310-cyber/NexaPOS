-- =====================================================================
-- NexaPOS — Phase 12: SaaS Subscription & Payment Gateway (Midtrans)
-- Adds:
--   1. RBAC permissions: `subscription.view`, `subscription.manage` + backfill
--   2. Platform Administrator isolation: `public.platform_admins` + `private.is_platform_admin()`
--   3. Core tables (all with RLS, FK indexes, strict tenant isolation):
--      - subscription_plans (6 plans: free_trial, basic, starter, business, pro, enterprise)
--      - plan_features (11 feature entitlements per plan)
--      - business_subscriptions (lifecycle: trialing, active, pending, past_due, cancelled, expired)
--      - subscription_usage (monthly usage counters per business)
--      - payment_transactions (idempotent Midtrans payment records)
--      - payment_webhook_events (idempotent webhook audit & replay protection)
--   4. Atomic SECURITY DEFINER RPCs:
--      - reconcile_business_subscription_status
--      - create_subscription_payment_tx
--      - process_midtrans_webhook_event (service_role ONLY)
--      - cancel_business_subscription
--      - schedule_subscription_downgrade
--      - update_subscription_plan_pricing (platform_admin ONLY)
--   5. Updated `create_business()` to auto-start 14-day Free Trial + Phase 12 permissions
--   6. Safe backfill for existing businesses (14-day Free Trial, non-destructive)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. RBAC Permissions
-- ---------------------------------------------------------------------
insert into public.permissions (key, module, description) values
  ('subscription.view',   'subscription', 'View active subscription plan, usage limits, and payment history'),
  ('subscription.manage', 'subscription', 'Upgrade, downgrade, cancel subscription and initiate billing checkout')
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
cross join (values ('subscription.view'), ('subscription.manage')) as p(key)
where r.is_system = true and r.key = 'owner'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, 'subscription.view'
from public.roles r
where r.is_system = true and r.key = 'admin'
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 2. Platform Administrators (strictly separated from tenant roles)
-- ---------------------------------------------------------------------
create table public.platform_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       text not null default 'super_admin' check (role in ('super_admin', 'billing_admin')),
  is_active  boolean not null default true,
  notes      text,
  granted_at timestamptz not null default now()
);

alter table public.platform_admins enable row level security;

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins pa
    where pa.user_id = auth.uid()
      and pa.is_active = true
  );
$$;

revoke all on function private.is_platform_admin() from public;
grant execute on function private.is_platform_admin() to authenticated;

create policy "platform_admins_select_self_or_admin" on public.platform_admins
  for select to authenticated using (
    user_id = (select auth.uid()) or private.is_platform_admin()
  );

-- No client insert/update/delete policies on platform_admins; managed via service_role/SQL only.

-- ---------------------------------------------------------------------
-- 3. subscription_plans (centralized pricing catalog)
-- ---------------------------------------------------------------------
create table public.subscription_plans (
  id                uuid primary key default gen_random_uuid(),
  key               text not null unique check (key ~ '^[a-z0-9_]+$'),
  name              text not null,
  tagline           text not null default '',
  monthly_price_idr numeric(14,2) not null default 0 check (monthly_price_idr >= 0),
  yearly_price_idr  numeric(14,2) not null default 0 check (yearly_price_idr >= 0),
  trial_days        integer not null default 0 check (trial_days >= 0),
  grace_period_days integer not null default 3 check (grace_period_days >= 0),
  is_custom_price   boolean not null default false,
  is_active         boolean not null default true,
  is_highlighted    boolean not null default false,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create trigger subscription_plans_updated_at before update on public.subscription_plans
  for each row execute function public.set_updated_at();

alter table public.subscription_plans enable row level security;

create policy "subscription_plans_select_public" on public.subscription_plans
  for select to anon, authenticated using (
    is_active = true or private.is_platform_admin()
  );

create policy "subscription_plans_manage_platform_admin" on public.subscription_plans
  for all to authenticated
  using (private.is_platform_admin())
  with check (private.is_platform_admin());

-- Seed 6 centralized plans
insert into public.subscription_plans
  (key, name, tagline, monthly_price_idr, yearly_price_idr, trial_days, grace_period_days, is_custom_price, is_active, is_highlighted, sort_order)
values
  ('free_trial', 'Free Trial', 'Coba fitur operasional NexaPOS selama 14 hari tanpa biaya.',         0,       0,       14, 0, false, true, false, 1),
  ('basic',      'Basic',      'Fondasi kasir digital praktis untuk usaha rintisan & gerai tunggal.', 20000,   204000,   0, 3, false, true, false, 2),
  ('starter',    'Starter',    'Operasional lebih rapi dengan inventory, pelanggan & keuangan.',      35000,   357000,   0, 3, false, true, false, 3),
  ('business',   'Business',   'Solusi lengkap untuk bisnis bertumbuh dengan tim & analitik.',        69000,   703800,   0, 5, false, true, true,  4),
  ('pro',        'Pro',        'Skala penuh multi-cabang, procurement & AI Business Assistant.',      129000,  1315800,  0, 7, false, true, false, 5),
  ('enterprise', 'Enterprise', 'Kustomisasi penuh, SLA prioritas & integrasi skala enterprise.',      0,       0,        0, 14, true,  true, false, 6)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 4. plan_features (feature entitlements & quotas per plan)
-- ---------------------------------------------------------------------
create table public.plan_features (
  id          uuid primary key default gen_random_uuid(),
  plan_id     uuid not null references public.subscription_plans (id) on delete cascade,
  feature_key text not null check (feature_key ~ '^[a-z0-9_]+$'),
  is_enabled  boolean not null default true,
  limit_value integer check (limit_value is null or limit_value >= 0),
  description text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (plan_id, feature_key)
);

create index plan_features_plan_id_idx on public.plan_features (plan_id);

create trigger plan_features_updated_at before update on public.plan_features
  for each row execute function public.set_updated_at();

alter table public.plan_features enable row level security;

create policy "plan_features_select_public" on public.plan_features
  for select to anon, authenticated using (true);

create policy "plan_features_manage_platform_admin" on public.plan_features
  for all to authenticated
  using (private.is_platform_admin())
  with check (private.is_platform_admin());

-- Seed entitlements matrix for all 6 plans (null limit_value = unlimited)
with plan_matrix (plan_key, feature_key, is_enabled, limit_value, description) as (
  values
    -- Free Trial (14 days evaluation of core + limited AI)
    ('free_trial', 'max_branches',             true,  2,    'Maksimal 2 cabang selama masa trial'),
    ('free_trial', 'max_employees',            true,  5,    'Maksimal 5 karyawan'),
    ('free_trial', 'max_products',             true,  100,  'Maksimal 100 produk aktif'),
    ('free_trial', 'max_monthly_transactions', true,  500,  'Maksimal 500 transaksi POS/bulan'),
    ('free_trial', 'analytics_access',         true,  null, 'Akses Analytics & BI dasar'),
    ('free_trial', 'ai_assistant_access',      true,  null, 'Akses evaluasi AI Business Assistant'),
    ('free_trial', 'ai_monthly_quota',         true,  30,   'Kuota 30 pertanyaan AI/bulan selama trial'),
    ('free_trial', 'report_export',            true,  null, 'Export laporan CSV'),
    ('free_trial', 'advanced_inventory',       true,  null, 'Inventory multi-cabang & transfer stok'),
    ('free_trial', 'procurement_access',       true,  null, 'Supplier & Purchase Order'),
    ('free_trial', 'multi_branch_analytics',   false, null, 'Perbandingan analitik lintas cabang'),

    -- Basic (Rp20.000/mo)
    ('basic', 'max_branches',             true,  1,    '1 cabang utama'),
    ('basic', 'max_employees',            true,  3,    'Maksimal 3 karyawan'),
    ('basic', 'max_products',             true,  100,  'Maksimal 100 produk'),
    ('basic', 'max_monthly_transactions', true,  1000, 'Maksimal 1.000 transaksi POS/bulan'),
    ('basic', 'analytics_access',         false, null, 'Analytics lanjutan tidak termasuk'),
    ('basic', 'ai_assistant_access',      false, null, 'AI Assistant tidak termasuk'),
    ('basic', 'ai_monthly_quota',         false, 0,    'Kuota AI 0'),
    ('basic', 'report_export',            false, null, 'Export CSV tidak termasuk'),
    ('basic', 'advanced_inventory',       false, null, 'Transfer stok antarcabang tidak termasuk'),
    ('basic', 'procurement_access',       false, null, 'Procurement tidak termasuk'),
    ('basic', 'multi_branch_analytics',   false, null, 'Analitik lintas cabang tidak termasuk'),

    -- Starter (Rp35.000/mo)
    ('starter', 'max_branches',             true,  2,    'Maksimal 2 cabang'),
    ('starter', 'max_employees',            true,  8,    'Maksimal 8 karyawan'),
    ('starter', 'max_products',             true,  500,  'Maksimal 500 produk'),
    ('starter', 'max_monthly_transactions', true,  3000, 'Maksimal 3.000 transaksi POS/bulan'),
    ('starter', 'analytics_access',         true,  null, 'Akses Analytics & BI'),
    ('starter', 'ai_assistant_access',      false, null, 'AI Assistant tidak termasuk'),
    ('starter', 'ai_monthly_quota',         false, 0,    'Kuota AI 0'),
    ('starter', 'report_export',            true,  null, 'Export laporan CSV'),
    ('starter', 'advanced_inventory',       true,  null, 'Inventory & stock adjustment'),
    ('starter', 'procurement_access',       false, null, 'Procurement tidak termasuk'),
    ('starter', 'multi_branch_analytics',   false, null, 'Analitik lintas cabang tidak termasuk'),

    -- Business (Rp69.000/mo — Highlighted)
    ('business', 'max_branches',             true,  5,     'Maksimal 5 cabang'),
    ('business', 'max_employees',            true,  25,    'Maksimal 25 karyawan'),
    ('business', 'max_products',             true,  2500,  'Maksimal 2.500 produk'),
    ('business', 'max_monthly_transactions', true,  15000, 'Maksimal 15.000 transaksi POS/bulan'),
    ('business', 'analytics_access',         true,  null,  'Akses penuh Analytics & BI'),
    ('business', 'ai_assistant_access',      true,  null,  'Akses AI Business Assistant'),
    ('business', 'ai_monthly_quota',         true,  150,   'Kuota 150 pertanyaan AI/bulan'),
    ('business', 'report_export',            true,  null,  'Export laporan CSV'),
    ('business', 'advanced_inventory',       true,  null,  'Inventory & transfer stok antarcabang'),
    ('business', 'procurement_access',       true,  null,  'Supplier & Purchase Order'),
    ('business', 'multi_branch_analytics',   true,  null,  'Perbandingan performa lintas cabang'),

    -- Pro (Rp129.000/mo)
    ('pro', 'max_branches',             true,  20,   'Maksimal 20 cabang'),
    ('pro', 'max_employees',            true,  100,  'Maksimal 100 karyawan'),
    ('pro', 'max_products',             true,  null, 'Produk tanpa batas'),
    ('pro', 'max_monthly_transactions', true,  null, 'Transaksi POS tanpa batas'),
    ('pro', 'analytics_access',         true,  null, 'Akses penuh Analytics & BI'),
    ('pro', 'ai_assistant_access',      true,  null, 'Akses penuh AI Business Assistant'),
    ('pro', 'ai_monthly_quota',         true,  600,  'Kuota 600 pertanyaan AI/bulan'),
    ('pro', 'report_export',            true,  null, 'Export laporan CSV'),
    ('pro', 'advanced_inventory',       true,  null, 'Inventory & transfer stok antarcabang'),
    ('pro', 'procurement_access',       true,  null, 'Supplier & Purchase Order'),
    ('pro', 'multi_branch_analytics',   true,  null, 'Perbandingan performa lintas cabang'),

    -- Enterprise (Custom)
    ('enterprise', 'max_branches',             true,  null, 'Cabang tanpa batas'),
    ('enterprise', 'max_employees',            true,  null, 'Karyawan tanpa batas'),
    ('enterprise', 'max_products',             true,  null, 'Produk tanpa batas'),
    ('enterprise', 'max_monthly_transactions', true,  null, 'Transaksi tanpa batas'),
    ('enterprise', 'analytics_access',         true,  null, 'Akses penuh Analytics & BI'),
    ('enterprise', 'ai_assistant_access',      true,  null, 'Akses penuh AI Business Assistant'),
    ('enterprise', 'ai_monthly_quota',         true,  null, 'Kuota AI khusus (tanpa batas)'),
    ('enterprise', 'report_export',            true,  null, 'Export laporan CSV'),
    ('enterprise', 'advanced_inventory',       true,  null, 'Inventory & transfer stok antarcabang'),
    ('enterprise', 'procurement_access',       true,  null, 'Supplier & Purchase Order'),
    ('enterprise', 'multi_branch_analytics',   true,  null, 'Perbandingan performa lintas cabang')
)
insert into public.plan_features (plan_id, feature_key, is_enabled, limit_value, description)
select sp.id, pm.feature_key, pm.is_enabled, pm.limit_value, pm.description
from plan_matrix pm
join public.subscription_plans sp on sp.key = pm.plan_key
on conflict (plan_id, feature_key) do nothing;

-- ---------------------------------------------------------------------
-- 5. business_subscriptions (1 active subscription record per business)
-- ---------------------------------------------------------------------
create table public.business_subscriptions (
  id                    uuid primary key default gen_random_uuid(),
  business_id           uuid not null unique references public.businesses (id) on delete cascade,
  plan_id               uuid not null references public.subscription_plans (id) on delete restrict,
  billing_cycle         text not null default 'trial' check (billing_cycle in ('trial', 'monthly', 'yearly')),
  status                text not null default 'trialing' check (status in ('trialing', 'active', 'pending', 'past_due', 'cancelled', 'expired')),
  current_period_start  timestamptz not null default now(),
  current_period_end    timestamptz not null,
  trial_ends_at         timestamptz,
  grace_period_ends_at  timestamptz,
  cancel_at_period_end  boolean not null default false,
  cancelled_at          timestamptz,
  pending_plan_id       uuid references public.subscription_plans (id) on delete set null,
  pending_billing_cycle text check (pending_billing_cycle is null or pending_billing_cycle in ('monthly', 'yearly')),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index business_subscriptions_plan_id_idx on public.business_subscriptions (plan_id);
create index business_subscriptions_pending_plan_id_idx on public.business_subscriptions (pending_plan_id);
create index business_subscriptions_status_end_idx on public.business_subscriptions (status, current_period_end);

create trigger business_subscriptions_updated_at before update on public.business_subscriptions
  for each row execute function public.set_updated_at();

alter table public.business_subscriptions enable row level security;

create policy "business_subscriptions_select_member_or_admin" on public.business_subscriptions
  for select to authenticated using (
    private.is_business_member(business_id) or private.is_platform_admin()
  );

create policy "business_subscriptions_manage_platform_admin" on public.business_subscriptions
  for all to authenticated
  using (private.is_platform_admin())
  with check (private.is_platform_admin());

-- Tenant users CANNOT directly insert/update/delete business_subscriptions!

-- ---------------------------------------------------------------------
-- 6. subscription_usage (per-business monthly usage snapshot)
-- ---------------------------------------------------------------------
create table public.subscription_usage (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  period_key  text not null check (period_key ~ '^\d{4}-\d{2}$'),
  metric_key  text not null check (metric_key ~ '^[a-z0-9_]+$'),
  usage_count integer not null default 0 check (usage_count >= 0),
  updated_at  timestamptz not null default now(),
  unique (business_id, period_key, metric_key)
);

create index subscription_usage_biz_period_idx on public.subscription_usage (business_id, period_key);

alter table public.subscription_usage enable row level security;

create policy "subscription_usage_select_member_or_admin" on public.subscription_usage
  for select to authenticated using (
    private.is_business_member(business_id) or private.is_platform_admin()
  );

-- ---------------------------------------------------------------------
-- 7. payment_transactions (idempotent Midtrans billing transactions)
-- ---------------------------------------------------------------------
create table public.payment_transactions (
  id                     uuid primary key default gen_random_uuid(),
  business_id            uuid not null references public.businesses (id) on delete cascade,
  subscription_id        uuid not null references public.business_subscriptions (id) on delete cascade,
  plan_id                uuid not null references public.subscription_plans (id) on delete restrict,
  billing_cycle          text not null check (billing_cycle in ('monthly', 'yearly')),
  order_id               text not null unique,
  idempotency_key        text not null,
  gateway                text not null default 'midtrans',
  amount_idr             numeric(14,2) not null check (amount_idr > 0),
  currency               char(3) not null default 'IDR',
  status                 text not null default 'pending' check (status in ('pending', 'settlement', 'capture', 'deny', 'cancel', 'expire', 'failure', 'refund')),
  payment_type           text,
  snap_token             text,
  snap_redirect_url      text,
  gateway_transaction_id text,
  gateway_status_code    text,
  paid_at                timestamptz,
  expired_at             timestamptz,
  created_by             uuid not null references auth.users (id) on delete restrict,
  metadata               jsonb not null default '{}'::jsonb,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (business_id, idempotency_key)
);

create index payment_transactions_biz_created_idx on public.payment_transactions (business_id, created_at desc);
create index payment_transactions_sub_id_idx on public.payment_transactions (subscription_id);
create index payment_transactions_plan_id_idx on public.payment_transactions (plan_id);
create index payment_transactions_created_by_idx on public.payment_transactions (created_by);

create trigger payment_transactions_updated_at before update on public.payment_transactions
  for each row execute function public.set_updated_at();

alter table public.payment_transactions enable row level security;

create policy "payment_transactions_select_authorized" on public.payment_transactions
  for select to authenticated using (
    private.is_platform_admin()
    or (
      private.is_business_member(business_id)
      and (
        private.is_business_owner(business_id)
        or private.has_permission(business_id, 'subscription.view')
      )
    )
  );

-- No direct client insert/update/delete on payment_transactions!

-- ---------------------------------------------------------------------
-- 8. payment_webhook_events (idempotent webhook log & replay defense)
-- ---------------------------------------------------------------------
create table public.payment_webhook_events (
  id                 uuid primary key default gen_random_uuid(),
  gateway            text not null default 'midtrans',
  event_key          text not null unique,
  order_id           text not null,
  transaction_status text not null,
  gross_amount       numeric(14,2),
  signature_valid    boolean not null default false,
  processed          boolean not null default false,
  processing_result  text,
  payload            jsonb not null default '{}'::jsonb,
  received_at        timestamptz not null default now(),
  processed_at       timestamptz
);

create index payment_webhook_events_order_id_idx on public.payment_webhook_events (order_id, received_at desc);

alter table public.payment_webhook_events enable row level security;

create policy "payment_webhook_events_select_platform_admin" on public.payment_webhook_events
  for select to authenticated using (private.is_platform_admin());

-- ---------------------------------------------------------------------
-- 9. Atomic Subscription & Webhook RPCs
-- ---------------------------------------------------------------------

-- 9A. Reconcile subscription lifecycle status (trialing -> expired, active -> past_due -> expired, etc.)
create or replace function public.reconcile_business_subscription_status(
  p_business_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub   public.business_subscriptions%rowtype;
  v_plan  public.subscription_plans%rowtype;
  v_now   timestamptz := now();
  v_new   text;
begin
  if not (private.is_business_member(p_business_id) or private.is_platform_admin()) then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select * into v_sub
  from public.business_subscriptions
  where business_id = p_business_id
  for update;

  if not found then
    return 'none';
  end if;

  select * into v_plan from public.subscription_plans where id = v_sub.plan_id;
  v_new := v_sub.status;

  if v_sub.status = 'trialing' and v_now > v_sub.current_period_end then
    v_new := 'expired';
    update public.business_subscriptions
    set status = 'expired'
    where id = v_sub.id;

  elsif v_sub.status = 'active' and v_now > v_sub.current_period_end then
    if v_sub.cancel_at_period_end then
      v_new := 'cancelled';
      update public.business_subscriptions
      set status = 'cancelled', cancelled_at = coalesce(cancelled_at, v_now)
      where id = v_sub.id;
    elsif v_sub.pending_plan_id is not null then
      -- Apply scheduled downgrade at period end, moving to past_due until paid (or expired if no grace)
      v_new := 'past_due';
      update public.business_subscriptions
      set plan_id = v_sub.pending_plan_id,
          billing_cycle = coalesce(v_sub.pending_billing_cycle, 'monthly'),
          pending_plan_id = null,
          pending_billing_cycle = null,
          status = 'past_due',
          grace_period_ends_at = v_sub.current_period_end + make_interval(days => greatest(1, coalesce(v_plan.grace_period_days, 3)))
      where id = v_sub.id;
    else
      v_new := 'past_due';
      update public.business_subscriptions
      set status = 'past_due',
          grace_period_ends_at = v_sub.current_period_end + make_interval(days => greatest(1, coalesce(v_plan.grace_period_days, 3)))
      where id = v_sub.id;
    end if;

  elsif v_sub.status = 'past_due' and v_sub.grace_period_ends_at is not null and v_now > v_sub.grace_period_ends_at then
    v_new := 'expired';
    update public.business_subscriptions
    set status = 'expired'
    where id = v_sub.id;
  end if;

  return v_new;
end;
$$;

revoke all on function public.reconcile_business_subscription_status(uuid) from public;
grant execute on function public.reconcile_business_subscription_status(uuid) to authenticated;

-- 9B. Create idempotent subscription payment transaction (authoritative server price!)
create or replace function public.create_subscription_payment_tx(
  p_business_id     uuid,
  p_plan_key        text,
  p_billing_cycle   text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id  uuid := auth.uid();
  v_plan     public.subscription_plans%rowtype;
  v_sub      public.business_subscriptions%rowtype;
  v_existing public.payment_transactions%rowtype;
  v_amount   numeric(14,2);
  v_order_id text;
  v_tx_id    uuid;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if not (private.is_business_owner(p_business_id) or private.has_permission(p_business_id, 'subscription.manage')) then
    raise exception 'Insufficient permission: subscription.manage required' using errcode = '42501';
  end if;

  if p_billing_cycle not in ('monthly', 'yearly') then
    raise exception 'Invalid billing cycle' using errcode = '22023';
  end if;

  if coalesce(trim(p_idempotency_key), '') = '' then
    raise exception 'Idempotency key is required' using errcode = '22023';
  end if;

  -- Idempotency check
  select * into v_existing
  from public.payment_transactions
  where business_id = p_business_id
    and idempotency_key = trim(p_idempotency_key);

  if found then
    return jsonb_build_object(
      'id', v_existing.id,
      'order_id', v_existing.order_id,
      'amount_idr', v_existing.amount_idr,
      'billing_cycle', v_existing.billing_cycle,
      'status', v_existing.status,
      'snap_token', v_existing.snap_token,
      'snap_redirect_url', v_existing.snap_redirect_url,
      'idempotent_replay', true
    );
  end if;

  select * into v_plan
  from public.subscription_plans
  where key = lower(trim(p_plan_key))
    and is_active = true;

  if not found then
    raise exception 'Subscription plan not found or inactive' using errcode = 'P0002';
  end if;

  if v_plan.is_custom_price or v_plan.key = 'free_trial' then
    raise exception 'Plan cannot be checked out online' using errcode = '22023';
  end if;

  v_amount := case when p_billing_cycle = 'yearly' then v_plan.yearly_price_idr else v_plan.monthly_price_idr end;
  if v_amount <= 0 then
    raise exception 'Invalid plan amount' using errcode = '22023';
  end if;

  select * into v_sub
  from public.business_subscriptions
  where business_id = p_business_id
  for update;

  if not found then
    raise exception 'Business subscription record not found' using errcode = 'P0002';
  end if;

  v_order_id := 'NXP-' || to_char(now() at time zone 'UTC', 'YYYYMMDDHH24MISS') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  insert into public.payment_transactions (
    business_id, subscription_id, plan_id, billing_cycle,
    order_id, idempotency_key, gateway, amount_idr, currency, status, created_by
  )
  values (
    p_business_id, v_sub.id, v_plan.id, p_billing_cycle,
    v_order_id, trim(p_idempotency_key), 'midtrans', v_amount, 'IDR', 'pending', v_user_id
  )
  returning id into v_tx_id;

  return jsonb_build_object(
    'id', v_tx_id,
    'order_id', v_order_id,
    'amount_idr', v_amount,
    'plan_key', v_plan.key,
    'plan_name', v_plan.name,
    'billing_cycle', p_billing_cycle,
    'status', 'pending',
    'idempotent_replay', false
  );
end;
$$;

revoke all on function public.create_subscription_payment_tx(uuid, text, text, text) from public;
grant execute on function public.create_subscription_payment_tx(uuid, text, text, text) to authenticated;

-- 9C. Atomic Midtrans Webhook Processor (service_role ONLY!)
create or replace function public.process_midtrans_webhook_event(
  p_event_key          text,
  p_order_id           text,
  p_transaction_status text,
  p_fraud_status       text,
  p_gross_amount       numeric,
  p_payment_type       text,
  p_gateway_tx_id      text,
  p_status_code        text,
  p_signature_valid    boolean,
  p_payload            jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_tx       public.payment_transactions%rowtype;
  v_sub      public.business_subscriptions%rowtype;
  v_now      timestamptz := now();
  v_start    timestamptz;
  v_end      timestamptz;
  v_norm     text := lower(trim(coalesce(p_transaction_status, '')));
  v_fraud    text := lower(trim(coalesce(p_fraud_status, '')));
begin
  -- 1. Idempotency & replay check
  insert into public.payment_webhook_events (
    gateway, event_key, order_id, transaction_status,
    gross_amount, signature_valid, processed, payload
  )
  values (
    'midtrans', p_event_key, coalesce(p_order_id, ''), v_norm,
    p_gross_amount, coalesce(p_signature_valid, false), false, coalesce(p_payload, '{}'::jsonb)
  )
  on conflict (event_key) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    return jsonb_build_object('status', 'duplicate', 'processed', false);
  end if;

  -- 2. Signature verification gate
  if not coalesce(p_signature_valid, false) then
    update public.payment_webhook_events
    set processed = true, processing_result = 'invalid_signature', processed_at = v_now
    where id = v_event_id;
    return jsonb_build_object('status', 'invalid_signature', 'processed', false);
  end if;

  -- 3. Lock payment transaction by order_id
  select * into v_tx
  from public.payment_transactions
  where order_id = p_order_id
  for update;

  if not found then
    update public.payment_webhook_events
    set processed = true, processing_result = 'order_not_found', processed_at = v_now
    where id = v_event_id;
    return jsonb_build_object('status', 'order_not_found', 'processed', false);
  end if;

  -- 4. Authoritative amount verification (prevent tampering)
  if p_gross_amount is null or abs(v_tx.amount_idr - p_gross_amount) > 0.01 then
    update public.payment_webhook_events
    set processed = true, processing_result = 'amount_mismatch', processed_at = v_now
    where id = v_event_id;
    return jsonb_build_object(
      'status', 'amount_mismatch',
      'expected', v_tx.amount_idr,
      'received', p_gross_amount,
      'processed', false
    );
  end if;

  -- 5. Out-of-order protection: never downgrade an already settled transaction via stale pending/expire/cancel
  if v_tx.status in ('settlement', 'capture') and v_norm in ('pending', 'expire', 'cancel', 'deny') then
    update public.payment_webhook_events
    set processed = true, processing_result = 'ignored_out_of_order', processed_at = v_now
    where id = v_event_id;
    return jsonb_build_object('status', 'ignored_out_of_order', 'processed', false);
  end if;

  -- 6. Handle successful settlement/capture
  if v_norm = 'settlement' or (v_norm = 'capture' and v_fraud <> 'challenge') then
    update public.payment_transactions
    set status = 'settlement',
        payment_type = coalesce(nullif(p_payment_type, ''), payment_type),
        gateway_transaction_id = coalesce(nullif(p_gateway_tx_id, ''), gateway_transaction_id),
        gateway_status_code = coalesce(nullif(p_status_code, ''), gateway_status_code),
        paid_at = coalesce(paid_at, v_now)
    where id = v_tx.id;

    -- Activate or extend subscription atomically
    select * into v_sub
    from public.business_subscriptions
    where id = v_tx.subscription_id
    for update;

    if v_sub.status = 'active' and v_sub.plan_id = v_tx.plan_id and v_sub.current_period_end > v_now then
      v_start := v_sub.current_period_start;
      v_end := case
        when v_tx.billing_cycle = 'yearly' then v_sub.current_period_end + interval '1 year'
        else v_sub.current_period_end + interval '1 month'
      end;
    else
      v_start := v_now;
      v_end := case
        when v_tx.billing_cycle = 'yearly' then v_now + interval '1 year'
        else v_now + interval '1 month'
      end;
    end if;

    update public.business_subscriptions
    set plan_id = v_tx.plan_id,
        billing_cycle = v_tx.billing_cycle,
        status = 'active',
        current_period_start = v_start,
        current_period_end = v_end,
        grace_period_ends_at = null,
        cancel_at_period_end = false,
        cancelled_at = null,
        pending_plan_id = null,
        pending_billing_cycle = null
    where id = v_sub.id;

    update public.payment_webhook_events
    set processed = true, processing_result = 'activated', processed_at = v_now
    where id = v_event_id;

    return jsonb_build_object(
      'status', 'activated',
      'processed', true,
      'business_id', v_tx.business_id,
      'period_end', v_end
    );
  end if;

  -- 7. Handle pending / terminal non-success statuses safely
  if v_norm in ('pending', 'deny', 'cancel', 'expire', 'failure', 'refund') then
    update public.payment_transactions
    set status = v_norm,
        payment_type = coalesce(nullif(p_payment_type, ''), payment_type),
        gateway_transaction_id = coalesce(nullif(p_gateway_tx_id, ''), gateway_transaction_id),
        gateway_status_code = coalesce(nullif(p_status_code, ''), gateway_status_code),
        expired_at = case when v_norm = 'expire' then coalesce(expired_at, v_now) else expired_at end
    where id = v_tx.id;

    update public.payment_webhook_events
    set processed = true, processing_result = 'updated_' || v_norm, processed_at = v_now
    where id = v_event_id;

    return jsonb_build_object('status', 'updated_' || v_norm, 'processed', true);
  end if;

  update public.payment_webhook_events
  set processed = true, processing_result = 'unhandled_status', processed_at = v_now
  where id = v_event_id;

  return jsonb_build_object('status', 'unhandled_status', 'processed', false);
end;
$$;

revoke all on function public.process_midtrans_webhook_event(text, text, text, text, numeric, text, text, text, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.process_midtrans_webhook_event(text, text, text, text, numeric, text, text, text, boolean, jsonb) to service_role;

-- 9D. Cancel subscription (non-destructive; never deletes tenant data)
create or replace function public.cancel_business_subscription(
  p_business_id uuid,
  p_immediate   boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub public.business_subscriptions%rowtype;
begin
  if not (private.is_business_owner(p_business_id) or private.has_permission(p_business_id, 'subscription.manage')) then
    raise exception 'Insufficient permission: subscription.manage required' using errcode = '42501';
  end if;

  select * into v_sub from public.business_subscriptions where business_id = p_business_id for update;
  if not found then
    raise exception 'Subscription not found' using errcode = 'P0002';
  end if;

  if p_immediate then
    update public.business_subscriptions
    set status = 'cancelled',
        cancel_at_period_end = true,
        cancelled_at = now(),
        pending_plan_id = null,
        pending_billing_cycle = null
    where id = v_sub.id;
  else
    update public.business_subscriptions
    set cancel_at_period_end = true,
        cancelled_at = now()
    where id = v_sub.id;
  end if;

  return jsonb_build_object('ok', true, 'immediate', p_immediate);
end;
$$;

revoke all on function public.cancel_business_subscription(uuid, boolean) from public;
grant execute on function public.cancel_business_subscription(uuid, boolean) to authenticated;

-- 9E. Schedule downgrade at period end (preserves existing data)
create or replace function public.schedule_subscription_downgrade(
  p_business_id   uuid,
  p_plan_key      text,
  p_billing_cycle text default 'monthly'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.subscription_plans%rowtype;
  v_sub  public.business_subscriptions%rowtype;
begin
  if not (private.is_business_owner(p_business_id) or private.has_permission(p_business_id, 'subscription.manage')) then
    raise exception 'Insufficient permission: subscription.manage required' using errcode = '42501';
  end if;

  if p_billing_cycle not in ('monthly', 'yearly') then
    raise exception 'Invalid billing cycle' using errcode = '22023';
  end if;

  select * into v_plan
  from public.subscription_plans
  where key = lower(trim(p_plan_key)) and is_active = true and is_custom_price = false and key <> 'free_trial';

  if not found then
    raise exception 'Target downgrade plan not found' using errcode = 'P0002';
  end if;

  select * into v_sub from public.business_subscriptions where business_id = p_business_id for update;
  if not found then
    raise exception 'Subscription not found' using errcode = 'P0002';
  end if;

  update public.business_subscriptions
  set pending_plan_id = v_plan.id,
      pending_billing_cycle = p_billing_cycle,
      cancel_at_period_end = false
  where id = v_sub.id;

  return jsonb_build_object('ok', true, 'pending_plan_key', v_plan.key, 'pending_billing_cycle', p_billing_cycle);
end;
$$;

revoke all on function public.schedule_subscription_downgrade(uuid, text, text) from public;
grant execute on function public.schedule_subscription_downgrade(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 10. Update create_business() to initialize 14-day Free Trial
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
  v_trial_plan  uuid;
  v_trial_days  integer := 14;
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
  select v_admin_role, p.key from public.permissions p
  where p.key not in ('roles.manage', 'settings.manage', 'subscription.manage');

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
    'analytics.inventory_view', 'analytics.customers_view', 'analytics.export',
    'ai.use', 'ai.insights_view'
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

  -- Auto-start 14-day Free Trial subscription for every newly created business
  select id, greatest(1, trial_days) into v_trial_plan, v_trial_days
  from public.subscription_plans
  where key = 'free_trial'
  limit 1;

  if v_trial_plan is not null then
    insert into public.business_subscriptions (
      business_id, plan_id, billing_cycle, status,
      current_period_start, current_period_end, trial_ends_at
    )
    values (
      v_business_id, v_trial_plan, 'trial', 'trialing',
      now(), now() + make_interval(days => v_trial_days), now() + make_interval(days => v_trial_days)
    );
  end if;

  return v_business_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 11. Non-destructive backfill: grant Free Trial to existing businesses
-- ---------------------------------------------------------------------
insert into public.business_subscriptions (
  business_id, plan_id, billing_cycle, status,
  current_period_start, current_period_end, trial_ends_at
)
select
  b.id,
  sp.id,
  'trial',
  'trialing',
  now(),
  now() + make_interval(days => greatest(1, sp.trial_days)),
  now() + make_interval(days => greatest(1, sp.trial_days))
from public.businesses b
cross join public.subscription_plans sp
where sp.key = 'free_trial'
  and not exists (
    select 1 from public.business_subscriptions bs where bs.business_id = b.id
  );
