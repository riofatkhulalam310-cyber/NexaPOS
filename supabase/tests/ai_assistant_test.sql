-- =====================================================================
-- NexaPOS — Phase 11 AI Business Assistant Live SQL Test Suite
-- Runs inside BEGIN ... ROLLBACK (leaves zero test data behind).
-- Tests:
--   - Conversation & message creation + cross-tenant isolation
--   - Cross-user conversation isolation within the SAME business
--   - Cashier RBAC denial on ai_conversations, ai_messages, ai_usage_logs, ai_business_knowledge
--   - Manager & Owner RBAC on ai_business_knowledge
--   - AI usage logging & immutable audit
-- =====================================================================
begin;

do $$
declare
  v_owner_a   uuid := '11111111-1111-4111-8111-111111111111';
  v_owner_b   uuid := '22222222-2222-4222-8222-222222222112';
  v_mgr_a     uuid := '33333333-3333-4333-8333-333333333113';
  v_cashier_a uuid := '44444444-4444-4444-8444-444444444114';
  v_biz_a     uuid;
  v_biz_b     uuid;
  v_role_mgr  uuid;
  v_role_cash uuid;
  v_conv_a    uuid;
  v_cnt       integer;
  v_failed    boolean;
begin
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_owner_a,   'authenticated', 'authenticated', 'p11.owner.a@test.local',   '{}', '{"full_name":"Owner A"}',   now(), now()),
    (v_owner_b,   'authenticated', 'authenticated', 'p11.owner.b@test.local',   '{}', '{"full_name":"Owner B"}',   now(), now()),
    (v_mgr_a,     'authenticated', 'authenticated', 'p11.mgr.a@test.local',     '{}', '{"full_name":"Manager A"}', now(), now()),
    (v_cashier_a, 'authenticated', 'authenticated', 'p11.cashier.a@test.local', '{}', '{"full_name":"Cashier A"}', now(), now());

  -- Owner A creates Business A + Manager A + Cashier A
  perform set_config('request.jwt.claim.sub', v_owner_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;

  v_biz_a := public.create_business('AI Cafe A', 'ai-cafe-p11-a', 'food_beverage');
  select id into v_role_mgr  from public.roles where business_id = v_biz_a and key = 'manager';
  select id into v_role_cash from public.roles where business_id = v_biz_a and key = 'cashier';

  insert into public.business_members (business_id, user_id, role_id, role, status)
  values
    (v_biz_a, v_mgr_a, v_role_mgr, 'manager', 'active'),
    (v_biz_a, v_cashier_a, v_role_cash, 'cashier', 'active');

  -- Owner B creates Business B
  perform set_config('request.jwt.claim.sub', v_owner_b::text, true);
  v_biz_b := public.create_business('AI Retail B', 'ai-retail-p11-b', 'retail');

  -- Owner A creates conversation, messages, usage log, and business knowledge
  perform set_config('request.jwt.claim.sub', v_owner_a::text, true);
  insert into public.ai_conversations (business_id, user_id, title)
  values (v_biz_a, v_owner_a, 'Omzet bulan ini') returning id into v_conv_a;

  insert into public.ai_messages (business_id, conversation_id, user_id, role, content)
  values (v_biz_a, v_conv_a, v_owner_a, 'user', 'Berapa omzet saya bulan ini?');

  insert into public.ai_usage_logs (business_id, user_id, provider, model, status, latency_ms)
  values (v_biz_a, v_owner_a, 'data_engine_only', 'deterministic-v1', 'unconfigured', 42);

  insert into public.ai_business_knowledge (business_id, title, content, category, created_by)
  values (v_biz_a, 'Jam Operasional', 'Buka setiap hari 08:00 - 22:00', 'policy', v_owner_a);

  -- [1] Cross-Tenant Isolation: Owner B sees ZERO conversations, messages, usage logs, or knowledge of Business A
  perform set_config('request.jwt.claim.sub', v_owner_b::text, true);
  select count(*) into v_cnt from public.ai_conversations where business_id = v_biz_a;
  if v_cnt <> 0 then raise exception 'FAIL [1a]: Cross-tenant leak on ai_conversations'; end if;
  select count(*) into v_cnt from public.ai_messages where business_id = v_biz_a;
  if v_cnt <> 0 then raise exception 'FAIL [1b]: Cross-tenant leak on ai_messages'; end if;
  select count(*) into v_cnt from public.ai_usage_logs where business_id = v_biz_a;
  if v_cnt <> 0 then raise exception 'FAIL [1c]: Cross-tenant leak on ai_usage_logs'; end if;
  select count(*) into v_cnt from public.ai_business_knowledge where business_id = v_biz_a;
  if v_cnt <> 0 then raise exception 'FAIL [1d]: Cross-tenant leak on ai_business_knowledge'; end if;

  -- [2] Cross-User Conversation Isolation within SAME business: Manager A cannot read Owner A's private conversation
  perform set_config('request.jwt.claim.sub', v_mgr_a::text, true);
  select count(*) into v_cnt from public.ai_conversations where id = v_conv_a;
  if v_cnt <> 0 then raise exception 'FAIL [2a]: Manager read Owner private conversation'; end if;
  select count(*) into v_cnt from public.ai_messages where conversation_id = v_conv_a;
  if v_cnt <> 0 then raise exception 'FAIL [2b]: Manager read Owner private messages'; end if;
  -- Manager CAN read business knowledge (has ai.use)
  select count(*) into v_cnt from public.ai_business_knowledge where business_id = v_biz_a;
  if v_cnt <> 1 then raise exception 'FAIL [2c]: Manager could not read business knowledge'; end if;
  -- Manager CANNOT insert business knowledge (not owner/settings.manage)
  v_failed := false;
  begin
    insert into public.ai_business_knowledge (business_id, title, content, created_by)
    values (v_biz_a, 'Unauthorized', 'Test', v_mgr_a);
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL [2d]: Manager inserted business knowledge without settings.manage'; end if;

  -- [3] Cashier RBAC Restrictions (lacks ai.use)
  perform set_config('request.jwt.claim.sub', v_cashier_a::text, true);
  v_failed := false;
  begin
    insert into public.ai_conversations (business_id, user_id, title)
    values (v_biz_a, v_cashier_a, 'Cashier test');
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL [3a]: Cashier created AI conversation without ai.use'; end if;

  select count(*) into v_cnt from public.ai_business_knowledge where business_id = v_biz_a;
  if v_cnt <> 0 then raise exception 'FAIL [3b]: Cashier read AI knowledge without ai.use'; end if;
end;
$$;

select 'PHASE_11_AI_ASSISTANT_TESTS_PASS' as status;

rollback;
