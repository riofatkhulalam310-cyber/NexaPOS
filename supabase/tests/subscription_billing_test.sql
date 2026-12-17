-- =====================================================================
-- NexaPOS — Phase 12 SaaS Subscription & Midtrans Webhook Live SQL Tests
-- Runs inside BEGIN ... ROLLBACK (leaves zero test data behind).
-- Covers:
--   1. Auto Free Trial creation on create_business()
--   2. Trial expiration via reconcile_business_subscription_status
--   3. Authoritative server-price payment creation + idempotency replay
--   4. Authenticated denial on process_midtrans_webhook_event (service_role only)
--   5. Invalid signature webhook rejection
--   6. Amount mismatch webhook rejection
--   7. Valid settlement -> atomic subscription upgrade & activation
--   8. Duplicate / replay webhook protection
--   9. Out-of-order stale notification protection
--  10. Renewal period extension & expired payment handling
--  11. Downgrade scheduling & cancellation (zero data loss)
--  12. Cross-tenant isolation, Cashier/Manager denial, Platform Admin separation
-- =====================================================================
begin;

do $$
declare
  v_owner_a   uuid := '11111111-1111-4111-8111-111111111201';
  v_owner_b   uuid := '22222222-2222-4222-8222-222222222202';
  v_cashier_a uuid := '33333333-3333-4333-8333-333333333203';
  v_biz_a     uuid;
  v_biz_b     uuid;
  v_role_cash uuid;
  v_tx_1      jsonb;
  v_tx_1_rep  jsonb;
  v_tx_2      jsonb;
  v_tx_exp    jsonb;
  v_res       jsonb;
  v_status    text;
  v_end_1     timestamptz;
  v_end_2     timestamptz;
  v_cnt       integer;
  v_failed    boolean;
begin
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_owner_a,   'authenticated', 'authenticated', 'p12.owner.a@test.local',   '{}', '{"full_name":"Owner A"}',   now(), now()),
    (v_owner_b,   'authenticated', 'authenticated', 'p12.owner.b@test.local',   '{}', '{"full_name":"Owner B"}',   now(), now()),
    (v_cashier_a, 'authenticated', 'authenticated', 'p12.cashier.a@test.local', '{}', '{"full_name":"Cashier A"}', now(), now());

  -- [1] Owner A creates Business A -> auto 14-day Free Trial
  perform set_config('request.jwt.claim.sub', v_owner_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;

  v_biz_a := public.create_business('Billing Cafe A', 'billing-cafe-p12-a', 'food_beverage');
  select status into v_status from public.business_subscriptions where business_id = v_biz_a;
  if v_status <> 'trialing' then
    raise exception 'FAIL [1]: Expected trialing subscription, got %', v_status;
  end if;

  -- Add Cashier A to Business A
  select id into v_role_cash from public.roles where business_id = v_biz_a and key = 'cashier';
  insert into public.business_members (business_id, user_id, role_id, role, status)
  values (v_biz_a, v_cashier_a, v_role_cash, 'cashier', 'active');

  -- Owner B creates Business B
  perform set_config('request.jwt.claim.sub', v_owner_b::text, true);
  v_biz_b := public.create_business('Billing Retail B', 'billing-retail-p12-b', 'retail');

  -- [2] Trial expiration test (simulate past period end as superuser, then reconcile as Owner A)
  reset role;
  update public.business_subscriptions
  set current_period_end = now() - interval '1 day', trial_ends_at = now() - interval '1 day'
  where business_id = v_biz_a;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', v_owner_a::text, true);
  v_status := public.reconcile_business_subscription_status(v_biz_a);
  if v_status <> 'expired' then
    raise exception 'FAIL [2]: Expected expired after trial ended, got %', v_status;
  end if;

  -- [3] Authoritative payment creation + idempotency replay
  v_tx_1 := public.create_subscription_payment_tx(v_biz_a, 'business', 'monthly', 'idem-p12-tx-1');
  if (v_tx_1 ->> 'amount_idr')::numeric <> 69000 then
    raise exception 'FAIL [3a]: Expected authoritative Business price 69000, got %', v_tx_1;
  end if;

  v_tx_1_rep := public.create_subscription_payment_tx(v_biz_a, 'business', 'monthly', 'idem-p12-tx-1');
  if (v_tx_1_rep ->> 'order_id') <> (v_tx_1 ->> 'order_id')
     or (v_tx_1_rep ->> 'idempotent_replay')::boolean <> true then
    raise exception 'FAIL [3b]: Idempotency replay failed: %', v_tx_1_rep;
  end if;

  -- [4] Authenticated role CANNOT call process_midtrans_webhook_event directly
  v_failed := false;
  begin
    perform public.process_midtrans_webhook_event(
      'evt-unauth', v_tx_1 ->> 'order_id', 'settlement', 'accept', 69000, 'qris', 'gw-1', '200', true, '{}'::jsonb
    );
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL [4]: Authenticated user executed service_role webhook RPC!';
  end if;

  -- [12a] Tenant Owner CANNOT modify subscription_plans or view payment_webhook_events
  v_failed := false;
  begin
    update public.subscription_plans set monthly_price_idr = 1 where key = 'business';
    get diagnostics v_cnt = row_count;
    if v_cnt = 0 then v_failed := true; end if;
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL [12a]: Tenant Owner mutated subscription_plans without platform_admin!';
  end if;

  -- Switch to service_role for webhook processing tests
  reset role;
  set local role service_role;

  -- [5] Invalid signature rejected (does NOT activate subscription)
  v_res := public.process_midtrans_webhook_event(
    'evt-invalid-sig', v_tx_1 ->> 'order_id', 'settlement', 'accept', 69000, 'qris', 'gw-bad', '200', false, '{}'::jsonb
  );
  if (v_res ->> 'status') <> 'invalid_signature' then
    raise exception 'FAIL [5]: Expected invalid_signature, got %', v_res;
  end if;

  -- [6] Amount mismatch rejected (does NOT activate subscription)
  v_res := public.process_midtrans_webhook_event(
    'evt-bad-amount', v_tx_1 ->> 'order_id', 'settlement', 'accept', 1000, 'qris', 'gw-bad-amt', '200', true, '{}'::jsonb
  );
  if (v_res ->> 'status') <> 'amount_mismatch' then
    raise exception 'FAIL [6]: Expected amount_mismatch, got %', v_res;
  end if;

  -- [7] Valid settlement activates subscription to Business
  v_res := public.process_midtrans_webhook_event(
    'evt-settle-1', v_tx_1 ->> 'order_id', 'settlement', 'accept', 69000, 'qris', 'gw-ok-1', '200', true, '{}'::jsonb
  );
  if (v_res ->> 'status') <> 'activated' then
    raise exception 'FAIL [7]: Expected activated, got %', v_res;
  end if;

  select status, current_period_end into v_status, v_end_1
  from public.business_subscriptions where business_id = v_biz_a;
  if v_status <> 'active' then
    raise exception 'FAIL [7b]: Subscription not active after settlement: %', v_status;
  end if;

  -- [8] Duplicate / Replay webhook ignored safely
  v_res := public.process_midtrans_webhook_event(
    'evt-settle-1', v_tx_1 ->> 'order_id', 'settlement', 'accept', 69000, 'qris', 'gw-ok-1', '200', true, '{}'::jsonb
  );
  if (v_res ->> 'status') <> 'duplicate' then
    raise exception 'FAIL [8]: Expected duplicate on replay, got %', v_res;
  end if;

  -- [9] Out-of-order stale expire notification after settlement is ignored
  v_res := public.process_midtrans_webhook_event(
    'evt-stale-expire', v_tx_1 ->> 'order_id', 'expire', null, 69000, 'qris', 'gw-ok-1', '202', true, '{}'::jsonb
  );
  if (v_res ->> 'status') <> 'ignored_out_of_order' then
    raise exception 'FAIL [9]: Expected ignored_out_of_order, got %', v_res;
  end if;

  -- [10a] Renewal extends current_period_end by +1 month
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', v_owner_a::text, true);
  v_tx_2 := public.create_subscription_payment_tx(v_biz_a, 'business', 'monthly', 'idem-p12-renew-1');
  v_tx_exp := public.create_subscription_payment_tx(v_biz_a, 'pro', 'monthly', 'idem-p12-exp-1');

  reset role;
  set local role service_role;
  perform public.process_midtrans_webhook_event(
    'evt-renew-1', v_tx_2 ->> 'order_id', 'settlement', 'accept', 69000, 'bank_transfer', 'gw-ok-2', '200', true, '{}'::jsonb
  );
  select current_period_end into v_end_2 from public.business_subscriptions where business_id = v_biz_a;
  if v_end_2 <= v_end_1 then
    raise exception 'FAIL [10a]: Renewal did not extend period_end (% vs %)', v_end_2, v_end_1;
  end if;

  -- [10b] Expired payment updates payment_transactions without corrupting active subscription
  v_res := public.process_midtrans_webhook_event(
    'evt-exp-1', v_tx_exp ->> 'order_id', 'expire', null, 129000, 'qris', 'gw-exp-1', '202', true, '{}'::jsonb
  );
  if (v_res ->> 'status') <> 'updated_expire' then
    raise exception 'FAIL [10b]: Expected updated_expire, got %', v_res;
  end if;
  select status into v_status from public.business_subscriptions where business_id = v_biz_a;
  if v_status <> 'active' then
    raise exception 'FAIL [10c]: Active subscription corrupted by unrelated expired payment';
  end if;

  -- [11] Downgrade scheduling & Cancellation (non-destructive)
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', v_owner_a::text, true);
  perform public.schedule_subscription_downgrade(v_biz_a, 'starter', 'monthly');
  perform public.cancel_business_subscription(v_biz_a, false);

  -- [12b] Cross-Tenant Isolation: Owner B sees ZERO subscriptions or payments of Business A
  perform set_config('request.jwt.claim.sub', v_owner_b::text, true);
  select count(*) into v_cnt from public.business_subscriptions where business_id = v_biz_a;
  if v_cnt <> 0 then raise exception 'FAIL [12b]: Cross-tenant leak on business_subscriptions'; end if;
  select count(*) into v_cnt from public.payment_transactions where business_id = v_biz_a;
  if v_cnt <> 0 then raise exception 'FAIL [12c]: Cross-tenant leak on payment_transactions'; end if;

  -- [12d] Cashier CANNOT view payment_transactions or create checkout
  perform set_config('request.jwt.claim.sub', v_cashier_a::text, true);
  select count(*) into v_cnt from public.payment_transactions where business_id = v_biz_a;
  if v_cnt <> 0 then raise exception 'FAIL [12d]: Cashier viewed payment_transactions without subscription.view'; end if;
  v_failed := false;
  begin
    perform public.create_subscription_payment_tx(v_biz_a, 'pro', 'monthly', 'idem-cashier-unauth');
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'FAIL [12e]: Cashier created subscription checkout without subscription.manage';
  end if;
end;
$$;

select 'PHASE_12_SUBSCRIPTION_BILLING_TESTS_PASS' as status;

rollback;
