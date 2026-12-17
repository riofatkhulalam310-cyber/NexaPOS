-- =====================================================================
-- NexaPOS — Multi-Tenant RLS Isolation & Role Authorization Test Suite
-- Run inside Supabase SQL Editor (wrapped in BEGIN ... ROLLBACK so zero
-- test data is persisted after verification).
-- =====================================================================

begin;

do $$
declare
  v_owner_a   uuid := gen_random_uuid();
  v_owner_b   uuid := gen_random_uuid();
  v_staff_a   uuid := gen_random_uuid();
  v_biz_a     uuid;
  v_biz_b     uuid;
  v_role_cash uuid;
  v_role_own  uuid;
  v_count     int;
  v_updated   int;
  v_blocked   boolean;
begin
  -- 1. Seed 3 isolated test auth.users (triggers handle_new_user)
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values
    (v_owner_a, 'owner_a@rls-test.local', '{"full_name":"Owner A"}', 'authenticated', 'authenticated'),
    (v_owner_b, 'owner_b@rls-test.local', '{"full_name":"Owner B"}', 'authenticated', 'authenticated'),
    (v_staff_a, 'staff_a@rls-test.local', '{"full_name":"Staff A"}', 'authenticated', 'authenticated');

  -- Verify profiles were auto-created safely
  select count(*) into v_count from public.profiles where id in (v_owner_a, v_owner_b, v_staff_a);
  if v_count <> 3 then
    raise exception 'FAIL: Expected 3 auto-created profiles, got %', v_count;
  end if;

  -- 2. Act as Owner A -> create Business A via RPC
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);

  v_biz_a := public.create_business('Kopi Alpha', 'kopi-alpha-rls-test', 'food_beverage', 'a@test.local', '08111', 'Jl. Alpha', 'IDR', 'Asia/Jakarta');

  -- Add Staff A as Cashier to Business A (Owner A has members.manage)
  select id into v_role_cash from public.roles where business_id = v_biz_a and key = 'cashier';
  select id into v_role_own  from public.roles where business_id = v_biz_a and key = 'owner';

  insert into public.business_members (business_id, user_id, role_id, status)
  values (v_biz_a, v_staff_a, v_role_cash, 'active');

  -- 3. Act as Owner B -> create Business B via RPC
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  v_biz_b := public.create_business('Laundry Beta', 'laundry-beta-rls-test', 'laundry', 'b@test.local', '08222', 'Jl. Beta', 'IDR', 'Asia/Jakarta');

  -- TEST A: Owner B must NOT see Business A or Business A settings
  select count(*) into v_count from public.businesses where id = v_biz_a;
  if v_count <> 0 then
    raise exception 'FAIL: Cross-tenant leak! Owner B read Business A.';
  end if;

  select count(*) into v_count from public.business_settings where business_id = v_biz_a;
  if v_count <> 0 then
    raise exception 'FAIL: Cross-tenant leak! Owner B read Business A settings.';
  end if;

  -- TEST B: Owner B must NOT be able to add themselves to Business A
  -- Blocked either by BEFORE INSERT trigger (RLS hides Business A roles -> P0001)
  -- or by members_insert_manage RLS WITH CHECK (42501).
  v_blocked := false;
  begin
    insert into public.business_members (business_id, user_id, role_id, status)
    values (v_biz_a, v_owner_b, v_role_cash, 'active');
  exception when insufficient_privilege or raise_exception then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FAIL: Owner B was able to self-insert into Business A!';
  end if;

  -- TEST C: Staff A (Cashier) can READ Business A & settings, but CANNOT update Business A or business_settings
  perform set_config('request.jwt.claims', json_build_object('sub', v_staff_a, 'role', 'authenticated')::text, true);

  select count(*) into v_count from public.businesses where id = v_biz_a;
  if v_count <> 1 then
    raise exception 'FAIL: Staff A could not read own Business A.';
  end if;

  update public.businesses set name = 'Hacked Name' where id = v_biz_a;
  get diagnostics v_updated = row_count;
  if v_updated <> 0 then
    raise exception 'FAIL: Staff A updated critical businesses row!';
  end if;

  update public.business_settings set settings = '{"hacked":true}'::jsonb where business_id = v_biz_a;
  get diagnostics v_updated = row_count;
  if v_updated <> 0 then
    raise exception 'FAIL: Staff A updated owner-only business_settings!';
  end if;

  -- TEST C2: Staff A CANNOT escalate their own role to owner
  update public.business_members set role_id = v_role_own where business_id = v_biz_a and user_id = v_staff_a;
  get diagnostics v_updated = row_count;
  if v_updated <> 0 then
    raise exception 'FAIL: Staff A escalated their own role!';
  end if;

  -- TEST D: Owner A CAN update own business & business_settings
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);

  update public.businesses set name = 'Kopi Alpha Prime' where id = v_biz_a;
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    raise exception 'FAIL: Owner A could not update own Business A.';
  end if;

  update public.business_settings set settings = '{"tax_rate":11}'::jsonb where business_id = v_biz_a;
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    raise exception 'FAIL: Owner A could not update own business_settings.';
  end if;

  raise notice 'ALL RLS & MULTI-TENANT AUTHORIZATION TESTS PASSED!';
end;
$$;

rollback;
