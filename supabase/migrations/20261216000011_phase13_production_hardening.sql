-- =====================================================================
-- NexaPOS — Phase 13: Production Readiness & Security Hardening
-- Adds:
--   1. Eliminates multiple permissive SELECT policies on Phase 12 tables
--      (`subscription_plans`, `plan_features`, `business_subscriptions`).
--   2. Tightens `EXECUTE` privileges on `SECURITY DEFINER` functions
--      (revokes `anon` where not required).
--   3. `public.subscription_reconciliation_logs` — immutable audit trail
--      for scheduled subscription lifecycle reconciliation.
--   4. `public.reconcile_all_subscriptions()` — idempotent, service_role-only
--      batch reconciliation for trial expiration, grace period, pending
--      downgrade, cancellation, and subscription expiration (zero data loss).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Eliminate multiple permissive SELECT policies on Phase 12 tables
-- ---------------------------------------------------------------------
drop policy if exists "subscription_plans_manage_platform_admin" on public.subscription_plans;
create policy "subscription_plans_insert_platform_admin" on public.subscription_plans
  for insert to authenticated with check (private.is_platform_admin());
create policy "subscription_plans_update_platform_admin" on public.subscription_plans
  for update to authenticated
  using (private.is_platform_admin())
  with check (private.is_platform_admin());
create policy "subscription_plans_delete_platform_admin" on public.subscription_plans
  for delete to authenticated using (private.is_platform_admin());

drop policy if exists "plan_features_manage_platform_admin" on public.plan_features;
create policy "plan_features_insert_platform_admin" on public.plan_features
  for insert to authenticated with check (private.is_platform_admin());
create policy "plan_features_update_platform_admin" on public.plan_features
  for update to authenticated
  using (private.is_platform_admin())
  with check (private.is_platform_admin());
create policy "plan_features_delete_platform_admin" on public.plan_features
  for delete to authenticated using (private.is_platform_admin());

drop policy if exists "business_subscriptions_manage_platform_admin" on public.business_subscriptions;
create policy "business_subscriptions_insert_platform_admin" on public.business_subscriptions
  for insert to authenticated with check (private.is_platform_admin());
create policy "business_subscriptions_update_platform_admin" on public.business_subscriptions
  for update to authenticated
  using (private.is_platform_admin())
  with check (private.is_platform_admin());
create policy "business_subscriptions_delete_platform_admin" on public.business_subscriptions
  for delete to authenticated using (private.is_platform_admin());

-- ---------------------------------------------------------------------
-- 2. Harden EXECUTE grants on create_business (revoke public/anon)
-- ---------------------------------------------------------------------
revoke execute on function public.create_business(text, text, public.business_type, text, text, text, text, text, text, jsonb) from public, anon;
grant execute on function public.create_business(text, text, public.business_type, text, text, text, text, text, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 3. subscription_reconciliation_logs (audit trail for scheduled cron)
-- ---------------------------------------------------------------------
create table public.subscription_reconciliation_logs (
  id                     uuid primary key default gen_random_uuid(),
  triggered_by           text not null default 'cron',
  correlation_id         text,
  trials_expired         integer not null default 0 check (trials_expired >= 0),
  moved_to_past_due      integer not null default 0 check (moved_to_past_due >= 0),
  downgrades_applied     integer not null default 0 check (downgrades_applied >= 0),
  cancellations_applied  integer not null default 0 check (cancellations_applied >= 0),
  grace_expired          integer not null default 0 check (grace_expired >= 0),
  status                 text not null default 'success' check (status in ('success', 'error')),
  error_message          text,
  executed_at            timestamptz not null default now()
);

create index subscription_reconciliation_logs_executed_at_idx
  on public.subscription_reconciliation_logs (executed_at desc);

alter table public.subscription_reconciliation_logs enable row level security;

create policy "sub_reconciliation_logs_select_platform_admin"
  on public.subscription_reconciliation_logs
  for select to authenticated using (private.is_platform_admin());

-- ---------------------------------------------------------------------
-- 4. Idempotent Batch Subscription Reconciliation RPC (service_role ONLY)
-- ---------------------------------------------------------------------
create or replace function public.reconcile_all_subscriptions(
  p_triggered_by   text default 'cron',
  p_correlation_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now           timestamptz := now();
  v_trials_exp    integer := 0;
  v_past_due      integer := 0;
  v_downgrades    integer := 0;
  v_cancelled     integer := 0;
  v_grace_exp     integer := 0;
  v_log_id        uuid;
begin
  -- 1. Trial expiration (trialing -> expired)
  update public.business_subscriptions
  set status = 'expired'
  where status = 'trialing'
    and current_period_end < v_now;
  get diagnostics v_trials_exp = row_count;

  -- 2. Scheduled cancellation at period end (active + cancel_at_period_end -> cancelled)
  update public.business_subscriptions
  set status = 'cancelled',
      cancelled_at = coalesce(cancelled_at, v_now)
  where status = 'active'
    and cancel_at_period_end = true
    and current_period_end < v_now;
  get diagnostics v_cancelled = row_count;

  -- 3. Scheduled downgrade at period end (apply pending_plan_id -> past_due until settled)
  update public.business_subscriptions bs
  set plan_id = bs.pending_plan_id,
      billing_cycle = coalesce(bs.pending_billing_cycle, 'monthly'),
      pending_plan_id = null,
      pending_billing_cycle = null,
      status = 'past_due',
      grace_period_ends_at = bs.current_period_end + make_interval(days => greatest(1, coalesce(sp.grace_period_days, 3)))
  from public.subscription_plans sp
  where sp.id = bs.plan_id
    and bs.status = 'active'
    and bs.cancel_at_period_end = false
    and bs.pending_plan_id is not null
    and bs.current_period_end < v_now;
  get diagnostics v_downgrades = row_count;

  -- 4. Active subscription past period end -> past_due with grace period
  update public.business_subscriptions bs
  set status = 'past_due',
      grace_period_ends_at = bs.current_period_end + make_interval(days => greatest(1, coalesce(sp.grace_period_days, 3)))
  from public.subscription_plans sp
  where sp.id = bs.plan_id
    and bs.status = 'active'
    and bs.cancel_at_period_end = false
    and bs.pending_plan_id is null
    and bs.current_period_end < v_now;
  get diagnostics v_past_due = row_count;

  -- 5. Grace period ended (past_due -> expired)
  update public.business_subscriptions
  set status = 'expired'
  where status = 'past_due'
    and grace_period_ends_at is not null
    and grace_period_ends_at < v_now;
  get diagnostics v_grace_exp = row_count;

  -- 6. Immutable audit log entry
  insert into public.subscription_reconciliation_logs (
    triggered_by, correlation_id,
    trials_expired, moved_to_past_due, downgrades_applied,
    cancellations_applied, grace_expired, status
  )
  values (
    coalesce(nullif(trim(p_triggered_by), ''), 'cron'),
    p_correlation_id,
    v_trials_exp, v_past_due, v_downgrades,
    v_cancelled, v_grace_exp, 'success'
  )
  returning id into v_log_id;

  return jsonb_build_object(
    'log_id', v_log_id,
    'trials_expired', v_trials_exp,
    'moved_to_past_due', v_past_due,
    'downgrades_applied', v_downgrades,
    'cancellations_applied', v_cancelled,
    'grace_expired', v_grace_exp,
    'executed_at', v_now
  );
end;
$$;

revoke all on function public.reconcile_all_subscriptions(text, text) from public, anon, authenticated;
grant execute on function public.reconcile_all_subscriptions(text, text) to service_role;
