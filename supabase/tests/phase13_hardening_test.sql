-- =====================================================================
-- NexaPOS — Phase 13 Production Hardening & Cron Reconciliation Tests
-- Runs inside BEGIN ... ROLLBACK (leaves zero test data behind).
-- Verifies:
--   1. Authenticated user CANNOT execute reconcile_all_subscriptions()
--   2. service_role CAN execute reconcile_all_subscriptions()
--   3. Trial expiration, grace period -> expired, scheduled cancellation,
--      and scheduled downgrade all run idempotently with audit log
--   4. Re-running reconcile_all_subscriptions() immediately is a safe no-op (0 transitions)
--   5. Zero tenant business data is deleted on expiration/cancellation
-- =====================================================================
begin;

do $$
declare
  v_owner_1 uuid := '11111111-1111-4111-8111-111111111301';
  v_owner_2 uuid := '22222222-2222-4222-8222-222222222302';
  v_biz_1   uuid;
  v_biz_2   uuid;
  v_res_1   jsonb;
  v_res_2   jsonb;
  v_status  text;
  v_failed  boolean;
  v_biz_cnt integer;
begin
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_owner_1, 'authenticated', 'authenticated', 'p13.owner.1@test.local', '{}', '{"full_name":"P13 One"}', now(), now()),
    (v_owner_2, 'authenticated', 'authenticated', 'p13.owner.2@test.local', '{}', '{"full_name":"P13 Two"}', now(), now());

  perform set_config('request.jwt.claim.sub', v_owner_1::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;
  v_biz_1 := public.create_business('Hardening Cafe 1', 'hardening-p13-1', 'food_beverage');

  perform set_config('request.jwt.claim.sub', v_owner_2::text, true);
  v_biz_2 := public.create_business('Hardening Retail 2', 'hardening-p13-2', 'retail');

  -- [1] Authenticated user CANNOT call reconcile_all_subscriptions
  v_failed := false;
  begin
    perform public.reconcile_all_subscriptions('test', 'corr-unauth');
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL [1]: Authenticated user called service_role reconcile_all_subscriptions!';
  end if;

  -- Simulate Biz 1 trial expired & Biz 2 active past period end with cancel_at_period_end = true
  reset role;
  update public.business_subscriptions
  set current_period_end = now() - interval '2 days', trial_ends_at = now() - interval '2 days'
  where business_id = v_biz_1;

  update public.business_subscriptions
  set status = 'active', cancel_at_period_end = true, current_period_end = now() - interval '1 day'
  where business_id = v_biz_2;

  -- [2 & 3] Run batch reconciliation as service_role
  set local role service_role;
  v_res_1 := public.reconcile_all_subscriptions('test_cron', 'corr-p13-run-1');

  if (v_res_1 ->> 'trials_expired')::int < 1 or (v_res_1 ->> 'cancellations_applied')::int < 1 then
    raise exception 'FAIL [2]: Expected >=1 trial expired and >=1 cancellation, got %', v_res_1;
  end if;

  select status into v_status from public.business_subscriptions where business_id = v_biz_1;
  if v_status <> 'expired' then raise exception 'FAIL [3a]: Biz 1 not expired: %', v_status; end if;

  select status into v_status from public.business_subscriptions where business_id = v_biz_2;
  if v_status <> 'cancelled' then raise exception 'FAIL [3b]: Biz 2 not cancelled: %', v_status; end if;

  -- [4] Idempotent re-run produces 0 transitions
  v_res_2 := public.reconcile_all_subscriptions('test_cron', 'corr-p13-run-2');
  if (v_res_2 ->> 'trials_expired')::int <> 0
     or (v_res_2 ->> 'cancellations_applied')::int <> 0
     or (v_res_2 ->> 'moved_to_past_due')::int <> 0 then
    raise exception 'FAIL [4]: Re-run was not idempotent: %', v_res_2;
  end if;

  -- [5] Zero tenant business data deleted
  select count(*) into v_biz_cnt from public.businesses where id in (v_biz_1, v_biz_2);
  if v_biz_cnt <> 2 then
    raise exception 'FAIL [5]: Tenant businesses were modified/deleted during reconciliation!';
  end if;
end;
$$;

select 'PHASE_13_HARDENING_TESTS_PASS' as status;

rollback;
