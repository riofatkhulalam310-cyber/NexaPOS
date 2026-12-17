-- =====================================================================
-- NexaPOS — Phase 7 Inventory & Stock Mutation Engine Test Suite
-- Covers all 17 mandatory scenarios inside BEGIN ... ROLLBACK.
-- =====================================================================
begin;

do $$
declare
  v_owner_a     uuid := gen_random_uuid();
  v_owner_b     uuid := gen_random_uuid();
  v_cashier_a   uuid := gen_random_uuid();
  v_mgr_b1_only uuid := gen_random_uuid();
  v_biz_a       uuid;
  v_biz_b       uuid;
  v_branch_1    uuid;
  v_branch_2    uuid;
  v_role_cash   uuid;
  v_role_mgr    uuid;
  v_mem_cash    uuid;
  v_mem_mgr     uuid;
  v_prod_1      uuid;
  v_prod_unconf uuid;
  v_mov_id      uuid;
  v_tx_id       uuid;
  v_tx_retry    uuid;
  v_trf_id      uuid;
  v_trf_big_id  uuid;
  v_qty_b1      int;
  v_qty_b2      int;
  v_count       int;
  v_updated     int;
  v_blocked     boolean;
begin
  -- Seed 4 isolated test users
  insert into auth.users (id, email, raw_user_meta_data, aud, role)
  values
    (v_owner_a,     'inv_owner_a@test.local',   '{"full_name":"Inv Owner A"}',   'authenticated', 'authenticated'),
    (v_owner_b,     'inv_owner_b@test.local',   '{"full_name":"Inv Owner B"}',   'authenticated', 'authenticated'),
    (v_cashier_a,   'inv_cashier_a@test.local', '{"full_name":"Inv Cashier A"}', 'authenticated', 'authenticated'),
    (v_mgr_b1_only, 'inv_mgr_b1@test.local',    '{"full_name":"Inv Mgr B1"}',    'authenticated', 'authenticated');

  -- Act as Owner A: create Business A, Branch 2, roles, members, and 2 products
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_a, 'role', 'authenticated')::text, true);

  v_biz_a := public.create_business('Inv Cafe A', 'inv-cafe-a-test', 'food_beverage', null, null, null, 'IDR', 'Asia/Jakarta');
  select id into v_branch_1 from public.branches where business_id = v_biz_a and is_main = true;

  insert into public.branches (business_id, name, code, is_active, is_main)
  values (v_biz_a, 'Cabang Dua', 'BR-02', true, false)
  returning id into v_branch_2;

  select id into v_role_cash from public.roles where business_id = v_biz_a and key = 'cashier';
  select id into v_role_mgr  from public.roles where business_id = v_biz_a and key = 'manager';

  insert into public.business_members (business_id, user_id, role_id, status)
  values (v_biz_a, v_cashier_a, v_role_cash, 'active') returning id into v_mem_cash;

  insert into public.business_members (business_id, user_id, role_id, status)
  values (v_biz_a, v_mgr_b1_only, v_role_mgr, 'active') returning id into v_mem_mgr;

  -- Restrict Manager to Branch 1 ONLY
  insert into public.member_branches (business_id, member_id, branch_id)
  values (v_biz_a, v_mem_mgr, v_branch_1);

  insert into public.products (business_id, name, sku, category, selling_price)
  values (v_biz_a, 'Matcha Latte', 'MTC-01', 'Beverage', 30000) returning id into v_prod_1;

  insert into public.products (business_id, name, sku, category, selling_price)
  values (v_biz_a, 'Unconfigured Item', 'UNC-01', 'Other', 15000) returning id into v_prod_unconf;

  -- TEST 1 & 2: Create inventory + Opening stock (20 units, min_stock 5)
  v_mov_id := public.adjust_product_stock(
    v_biz_a, v_branch_1, v_prod_1, 'opening', 20, 'Initial opening stock', 'idem-open-1', 5, false
  );
  select stock_quantity into v_qty_b1 from public.product_inventory where branch_id = v_branch_1 and product_id = v_prod_1;
  if v_qty_b1 <> 20 then raise exception 'FAIL T1/T2: Expected opening stock 20, got %', v_qty_b1; end if;

  -- TEST 3: Adjustment IN (+10 -> 30)
  perform public.adjust_product_stock(v_biz_a, v_branch_1, v_prod_1, 'adjustment_in', 10, 'Restock', 'idem-adj-in-1');
  select stock_quantity into v_qty_b1 from public.product_inventory where branch_id = v_branch_1 and product_id = v_prod_1;
  if v_qty_b1 <> 30 then raise exception 'FAIL T3: Expected stock 30 after adjustment_in, got %', v_qty_b1; end if;

  -- TEST 4: Adjustment OUT (-5 -> 25)
  perform public.adjust_product_stock(v_biz_a, v_branch_1, v_prod_1, 'adjustment_out', 5, 'Damaged unit', 'idem-adj-out-1');
  select stock_quantity into v_qty_b1 from public.product_inventory where branch_id = v_branch_1 and product_id = v_prod_1;
  if v_qty_b1 <> 25 then raise exception 'FAIL T4: Expected stock 25 after adjustment_out, got %', v_qty_b1; end if;

  -- TEST 5: Prevent negative stock when allow_negative_stock = false
  v_blocked := false;
  begin
    perform public.adjust_product_stock(v_biz_a, v_branch_1, v_prod_1, 'adjustment_out', 100, 'Over deduct', 'idem-neg-1');
  exception when raise_exception then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'FAIL T5: Negative stock was allowed!'; end if;

  -- TEST 6: POS transaction deducts stock automatically (25 - 4 = 21)
  v_tx_id := public.create_pos_transaction(
    v_biz_a, v_branch_1,
    jsonb_build_array(jsonb_build_object('product_id', v_prod_1, 'quantity', 4)),
    0, 'cash', 'paid', 120000, 'idem-pos-sale-1'
  );
  select stock_quantity into v_qty_b1 from public.product_inventory where branch_id = v_branch_1 and product_id = v_prod_1;
  if v_qty_b1 <> 21 then raise exception 'FAIL T6: Expected stock 21 after POS sale of 4, got %', v_qty_b1; end if;

  -- TEST 7a: POS transaction on unconfigured product fails explicitly & does not corrupt state
  v_blocked := false;
  begin
    perform public.create_pos_transaction(
      v_biz_a, v_branch_1,
      jsonb_build_array(jsonb_build_object('product_id', v_prod_unconf, 'quantity', 1)),
      0, 'cash', 'paid', 15000, 'idem-pos-unconf-1'
    );
  exception when raise_exception then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'FAIL T7a: Unconfigured product succeeded in POS!'; end if;

  -- TEST 7b: POS transaction with insufficient stock fails & rolls back (stock remains 21)
  v_blocked := false;
  begin
    perform public.create_pos_transaction(
      v_biz_a, v_branch_1,
      jsonb_build_array(jsonb_build_object('product_id', v_prod_1, 'quantity', 50)),
      0, 'cash', 'paid', 2000000, 'idem-pos-insuff-1'
    );
  exception when raise_exception then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'FAIL T7b: Insufficient stock POS sale was allowed!'; end if;
  select stock_quantity into v_qty_b1 from public.product_inventory where branch_id = v_branch_1 and product_id = v_prod_1;
  if v_qty_b1 <> 21 then raise exception 'FAIL T7b: Stock mutated on failed POS sale (%)', v_qty_b1; end if;

  -- TEST 8: Retry POS transaction with same idempotency_key does NOT deduct stock twice
  v_tx_retry := public.create_pos_transaction(
    v_biz_a, v_branch_1,
    jsonb_build_array(jsonb_build_object('product_id', v_prod_1, 'quantity', 4)),
    0, 'cash', 'paid', 120000, 'idem-pos-sale-1'
  );
  if v_tx_retry <> v_tx_id then raise exception 'FAIL T8: Retry returned different tx id!'; end if;
  select stock_quantity into v_qty_b1 from public.product_inventory where branch_id = v_branch_1 and product_id = v_prod_1;
  if v_qty_b1 <> 21 then raise exception 'FAIL T8: Retry deducted stock twice (%)', v_qty_b1; end if;

  -- TEST 9: Stock movements recorded accurately (opening, adjustment_in, adjustment_out, sale = 4 rows)
  select count(*) into v_count from public.stock_movements where business_id = v_biz_a and product_id = v_prod_1;
  if v_count <> 4 then raise exception 'FAIL T9: Expected 4 stock movements, got %', v_count; end if;

  -- TEST 10: Inter-branch transfer (Branch 1 -> Branch 2, qty 6 => B1: 21->15, B2: 0->6)
  v_trf_id := public.create_stock_transfer(
    v_biz_a, v_branch_1, v_branch_2,
    jsonb_build_array(jsonb_build_object('product_id', v_prod_1, 'quantity', 6)),
    'Transfer to Branch 2'
  );
  perform public.complete_stock_transfer(v_biz_a, v_trf_id);

  select stock_quantity into v_qty_b1 from public.product_inventory where branch_id = v_branch_1 and product_id = v_prod_1;
  select stock_quantity into v_qty_b2 from public.product_inventory where branch_id = v_branch_2 and product_id = v_prod_1;
  if v_qty_b1 <> 15 or v_qty_b2 <> 6 then
    raise exception 'FAIL T10: Expected B1=15 & B2=6 after transfer, got B1=%, B2=%', v_qty_b1, v_qty_b2;
  end if;

  -- TEST 11: Transfer fails if source stock insufficient (request 50 when B1 has 15)
  v_trf_big_id := public.create_stock_transfer(
    v_biz_a, v_branch_1, v_branch_2,
    jsonb_build_array(jsonb_build_object('product_id', v_prod_1, 'quantity', 50)),
    'Too large transfer'
  );
  v_blocked := false;
  begin
    perform public.complete_stock_transfer(v_biz_a, v_trf_big_id);
  exception when raise_exception then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'FAIL T11: Insufficient source stock transfer succeeded!'; end if;
  -- Cancel the pending oversized transfer cleanly
  perform public.cancel_stock_transfer(v_biz_a, v_trf_big_id);

  -- TEST 12: Completed transfer CANNOT be completed twice or cancelled
  v_blocked := false;
  begin
    perform public.complete_stock_transfer(v_biz_a, v_trf_id);
  exception when raise_exception then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'FAIL T12a: Completed transfer was completed twice!'; end if;

  v_blocked := false;
  begin
    perform public.cancel_stock_transfer(v_biz_a, v_trf_id);
  exception when raise_exception then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'FAIL T12b: Completed transfer was cancelled!'; end if;

  -- TEST 13 & 17: Cross-branch isolation (Manager restricted to Branch 1 cannot read/adjust Branch 2)
  perform set_config('request.jwt.claims', json_build_object('sub', v_mgr_b1_only, 'role', 'authenticated')::text, true);
  select count(*) into v_count from public.product_inventory where branch_id = v_branch_2;
  if v_count <> 0 then raise exception 'FAIL T13: Cross-branch leak! Manager B1 read Branch 2 inventory.'; end if;

  v_blocked := false;
  begin
    perform public.adjust_product_stock(v_biz_a, v_branch_2, v_prod_1, 'adjustment_in', 5, 'Illegal B2 adj', 'idem-b2-illegal');
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'FAIL T13: Manager B1 adjusted Branch 2 stock!'; end if;

  -- TEST 15 & 16: Cashier CANNOT adjust stock AND cannot directly mutate stock_movements or product_inventory
  perform set_config('request.jwt.claims', json_build_object('sub', v_cashier_a, 'role', 'authenticated')::text, true);
  v_blocked := false;
  begin
    perform public.adjust_product_stock(v_biz_a, v_branch_1, v_prod_1, 'adjustment_in', 5, 'Cashier adj', 'idem-cash-illegal');
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then raise exception 'FAIL T15: Cashier adjusted stock without permission!'; end if;

  update public.stock_movements set notes = 'tampered' where business_id = v_biz_a;
  get diagnostics v_updated = row_count;
  if v_updated <> 0 then raise exception 'FAIL T16a: User mutated immutable stock_movements!'; end if;

  update public.product_inventory set stock_quantity = 9999 where business_id = v_biz_a;
  get diagnostics v_updated = row_count;
  if v_updated <> 0 then raise exception 'FAIL T16b: User directly mutated product_inventory!'; end if;

  -- TEST 14: Cross-tenant isolation (Owner B sees 0 rows of Business A inventory/movements/transfers)
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner_b, 'role', 'authenticated')::text, true);
  v_biz_b := public.create_business('Inv Retail B', 'inv-retail-b-test', 'retail', null, null, null, 'IDR', 'Asia/Jakarta');

  select count(*) into v_count from public.product_inventory where business_id = v_biz_a;
  if v_count <> 0 then raise exception 'FAIL T14a: Cross-tenant leak on product_inventory!'; end if;

  select count(*) into v_count from public.stock_movements where business_id = v_biz_a;
  if v_count <> 0 then raise exception 'FAIL T14b: Cross-tenant leak on stock_movements!'; end if;

  select count(*) into v_count from public.stock_transfers where business_id = v_biz_a;
  if v_count <> 0 then raise exception 'FAIL T14c: Cross-tenant leak on stock_transfers!'; end if;

  raise notice 'ALL 17 PHASE 7 INVENTORY & STOCK MUTATION ENGINE TESTS PASSED!';
end;
$$;

rollback;
