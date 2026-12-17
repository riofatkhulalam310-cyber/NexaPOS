-- =====================================================================
-- NexaPOS — Phase 6 POS Engine, Snapshot, Idempotency, Cross-Tenant &
--           Cross-Branch Isolation Test Suite (runs inside ROLLBACK)
-- =====================================================================
begin;

do $$
declare
  v_owner_a   uuid := gen_random_uuid();
  v_owner_b   uuid := gen_random_uuid();
  v_cashier_a uuid := gen_random_uuid();
  v_biz_a     uuid;
  v_biz_b     uuid;
  v_branch_1  uuid;
  v_branch_2  uuid;
  v_role_cash uuid;
  v_member_c  uuid;
  v_prod_1    uuid;
  v_prod_2    uuid;
  v_tx_1      uuid;
  v_tx_1_dup  uuid;
  v_tx_2      uuid;
  v_tx_row    record;
  v_item_row  record;
  v_count     int;
  v_blocked   boolean;
begin
  -- Seed 3 isolated auth users
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values
    (v_owner_a,   'pos_owner_a@test.local',   '{"full_name":"POS Owner A"}',   'authenticated', 'authenticated'),
    (v_owner_b,   'pos_owner_b@test.local',   '{"full_name":"POS Owner B"}',   'authenticated', 'authenticated'),
    (v_cashier_a, 'pos_cashier_a@test.local', '{"full_name":"POS Cashier A"}', 'authenticated', 'authenticated');

  -- Act as Owner A: create Business A + Branch 2 + Products + assign Cashier A to Branch 1 ONLY
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);

  v_biz_a := public.create_business('Cafe POS A', 'cafe-pos-a-test', 'food_beverage', null, null, null, 'IDR', 'Asia/Jakarta');
  select id into v_branch_1 from public.branches where business_id = v_biz_a and is_main = true;

  insert into public.branches (business_id, name, code, is_active, is_main)
  values (v_biz_a, 'Cabang Dua', 'BR-02', true, false)
  returning id into v_branch_2;

  select id into v_role_cash from public.roles where business_id = v_biz_a and key = 'cashier';
  insert into public.business_members (business_id, user_id, role_id, status)
  values (v_biz_a, v_cashier_a, v_role_cash, 'active')
  returning id into v_member_c;

  -- Restrict Cashier A to Branch 1 ONLY
  insert into public.member_branches (business_id, member_id, branch_id)
  values (v_biz_a, v_member_c, v_branch_1);

  -- TEST 1: Product CRUD as Owner A
  insert into public.products (business_id, name, sku, category, selling_price)
  values (v_biz_a, 'Iced Latte', 'LAT-01', 'Beverage', 28000)
  returning id into v_prod_1;

  insert into public.products (business_id, name, sku, category, selling_price)
  values (v_biz_a, 'Croissant', 'CRS-01', 'Pastry', 22000)
  returning id into v_prod_2;

  -- Owner A creates a transaction on Branch 2 (for cross-branch test later)
  v_tx_2 := public.create_pos_transaction(
    v_biz_a, v_branch_2,
    jsonb_build_array(jsonb_build_object('product_id', v_prod_1, 'quantity', 1)),
    0, 'cash', 'paid', 30000, 'idem-branch2-owner'
  );

  -- TEST 2: Cashier A CANNOT create/update products, CAN create POS transaction on Branch 1
  perform set_config('request.jwt.claims', json_build_object('sub', v_cashier_a, 'role', 'authenticated')::text, true);

  v_blocked := false;
  begin
    insert into public.products (business_id, name, selling_price) values (v_biz_a, 'Illegal Item', 1000);
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'FAIL: Cashier created a product!'; end if;

  -- TEST 3: Server-side cart, discount & change calculation (2x 28000 + 1x 22000 = 78000; disc 8000 -> 70000; tendered 100000 -> change 30000)
  v_tx_1 := public.create_pos_transaction(
    v_biz_a, v_branch_1,
    jsonb_build_array(
      jsonb_build_object('product_id', v_prod_1, 'quantity', 2),
      jsonb_build_object('product_id', v_prod_2, 'quantity', 1)
    ),
    8000, 'cash', 'paid', 100000, 'idem-cashier-tx-1', 'Meja 05'
  );

  select * into v_tx_row from public.transactions where id = v_tx_1;
  if v_tx_row.subtotal <> 78000 or v_tx_row.discount_amount <> 8000 or v_tx_row.grand_total <> 70000 or v_tx_row.change_amount <> 30000 then
    raise exception 'FAIL: Unexpected totals: sub=%, disc=%, grand=%, change=%',
      v_tx_row.subtotal, v_tx_row.discount_amount, v_tx_row.grand_total, v_tx_row.change_amount;
  end if;

  -- TEST 4: Duplicate submission protection (same idempotency_key returns same tx id, no duplicate row)
  v_tx_1_dup := public.create_pos_transaction(
    v_biz_a, v_branch_1,
    jsonb_build_array(jsonb_build_object('product_id', v_prod_1, 'quantity', 2)),
    0, 'cash', 'paid', 100000, 'idem-cashier-tx-1'
  );
  if v_tx_1_dup <> v_tx_1 then
    raise exception 'FAIL: Idempotency key created a duplicate transaction!';
  end if;

  -- TEST 5: Cross-branch isolation for Cashier A (restricted to Branch 1)
  select count(*) into v_count from public.transactions where id = v_tx_2;
  if v_count <> 0 then
    raise exception 'FAIL: Cross-branch leak! Cashier A read Branch 2 transaction.';
  end if;

  v_blocked := false;
  begin
    perform public.create_pos_transaction(
      v_biz_a, v_branch_2,
      jsonb_build_array(jsonb_build_object('product_id', v_prod_1, 'quantity', 1)),
      0, 'cash', 'paid', 30000, 'idem-cross-branch-attempt'
    );
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FAIL: Cashier A created a transaction on unauthorized Branch 2!';
  end if;

  -- TEST 6: Snapshot immutability (Owner A renames & reprices product; old transaction_items MUST stay unchanged)
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);
  update public.products set name = 'Super Latte V2', selling_price = 99000 where id = v_prod_1;

  select * into v_item_row from public.transaction_items where transaction_id = v_tx_1 and product_id = v_prod_1;
  if v_item_row.product_name_snapshot <> 'Iced Latte' or v_item_row.price_snapshot <> 28000 then
    raise exception 'FAIL: Transaction item snapshot mutated after product edit!';
  end if;

  -- TEST 7: Cross-tenant isolation (Owner B cannot see Business A products/transactions or checkout Business A product)
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  v_biz_b := public.create_business('Retail POS B', 'retail-pos-b-test', 'retail', null, null, null, 'IDR', 'Asia/Jakarta');

  select count(*) into v_count from public.products where business_id = v_biz_a;
  if v_count <> 0 then raise exception 'FAIL: Cross-tenant leak on products!'; end if;

  select count(*) into v_count from public.transactions where business_id = v_biz_a;
  if v_count <> 0 then raise exception 'FAIL: Cross-tenant leak on transactions!'; end if;

  v_blocked := false;
  begin
    perform public.create_pos_transaction(
      v_biz_a, v_branch_1,
      jsonb_build_array(jsonb_build_object('product_id', v_prod_1, 'quantity', 1)),
      0, 'cash', 'paid', 30000, 'idem-cross-tenant-attempt'
    );
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'FAIL: Owner B created transaction in Business A!'; end if;

  raise notice 'ALL PHASE 6 POS ENGINE & ISOLATION TESTS PASSED!';
end;
$$;

rollback;
