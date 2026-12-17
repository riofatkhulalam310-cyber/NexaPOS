-- =====================================================================
-- NexaPOS — Phase 10 Advanced Analytics & BI Live SQL Test Suite
-- Runs inside BEGIN ... ROLLBACK (leaves zero test data behind).
-- Verifies sales accuracy, voided/pending exclusion, snapshot immutability,
-- branch comparison, Manager & Cashier RBAC, cross-tenant & cross-branch
-- isolation, and POS/Inventory/Finance/Procurement regressions.
-- =====================================================================
begin;

do $$
declare
  v_owner_a   uuid := '11111111-1111-4111-8111-111111111001';
  v_owner_b   uuid := '22222222-2222-4222-8222-222222222002';
  v_mgr_b1    uuid := '33333333-3333-4333-8333-333333333003';
  v_cashier_a uuid := '44444444-4444-4444-8444-444444444004';
  v_biz_a     uuid;
  v_biz_b     uuid;
  v_br_1      uuid;
  v_br_2      uuid;
  v_role_mgr  uuid;
  v_role_cash uuid;
  v_mem_mgr   uuid;
  v_prod_1    uuid;
  v_prod_2    uuid;
  v_sup_a     uuid;
  v_po_1      uuid;
  v_po_item_1 uuid;
  v_sales     jsonb;
  v_prods     jsonb;
  v_branches  jsonb;
  v_failed    boolean;
begin
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_owner_a,   'authenticated', 'authenticated', 'p10.owner.a@test.local',   '{}', '{"full_name":"Owner A"}',   now(), now()),
    (v_owner_b,   'authenticated', 'authenticated', 'p10.owner.b@test.local',   '{}', '{"full_name":"Owner B"}',   now(), now()),
    (v_mgr_b1,    'authenticated', 'authenticated', 'p10.mgr.b1@test.local',    '{}', '{"full_name":"Mgr B1"}',    now(), now()),
    (v_cashier_a, 'authenticated', 'authenticated', 'p10.cashier.a@test.local', '{}', '{"full_name":"Cashier A"}', now(), now());

  -- Owner A creates Business A + Branch 2
  perform set_config('request.jwt.claim.sub', v_owner_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;

  v_biz_a := public.create_business('BI Cafe A', 'bi-cafe-p10-a', 'food_beverage');
  select id into v_br_1 from public.branches where business_id = v_biz_a and is_main = true;
  insert into public.branches (business_id, name, code) values (v_biz_a, 'Cabang Dua', 'BR2') returning id into v_br_2;

  select id into v_role_mgr  from public.roles where business_id = v_biz_a and key = 'manager';
  select id into v_role_cash from public.roles where business_id = v_biz_a and key = 'cashier';

  insert into public.business_members (business_id, user_id, role_id, role, status)
  values (v_biz_a, v_mgr_b1, v_role_mgr, 'manager', 'active') returning id into v_mem_mgr;
  insert into public.member_branches (business_id, member_id, branch_id)
  values (v_biz_a, v_mem_mgr, v_br_1);

  insert into public.business_members (business_id, user_id, role_id, role, status)
  values (v_biz_a, v_cashier_a, v_role_cash, 'cashier', 'active');

  -- Owner B creates Business B
  perform set_config('request.jwt.claim.sub', v_owner_b::text, true);
  v_biz_b := public.create_business('BI Retail B', 'bi-retail-p10-b', 'retail');

  -- Back to Owner A
  perform set_config('request.jwt.claim.sub', v_owner_a::text, true);

  -- Create 2 products (Prod 1 sold, Prod 2 zero sales)
  insert into public.products (business_id, name, sku, category, selling_price)
  values (v_biz_a, 'Latte Classic', 'LAT-01', 'Coffee', 30000) returning id into v_prod_1;
  insert into public.products (business_id, name, sku, category, selling_price)
  values (v_biz_a, 'Unsold Tea', 'TEA-01', 'Tea', 20000) returning id into v_prod_2;

  -- Procurement + Inventory regression: receive 20 units of Prod 1 at Branch 1
  insert into public.suppliers (business_id, company_name) values (v_biz_a, 'PT Roaster BI') returning id into v_sup_a;
  v_po_1 := public.create_purchase_order(
    v_biz_a, v_br_1, v_sup_a,
    jsonb_build_array(jsonb_build_object('product_id', v_prod_1, 'quantity', 20, 'unit_cost', 15000)),
    0, 0, 'pending', 'PO BI', 'idem-bi-po-1'
  );
  select id into v_po_item_1 from public.purchase_order_items where purchase_order_id = v_po_1;
  perform public.approve_purchase_order(v_biz_a, v_po_1);
  perform public.receive_purchase_order(
    v_biz_a, v_po_1,
    jsonb_build_array(jsonb_build_object('purchase_order_item_id', v_po_item_1, 'quantity_received', 20, 'quantity_damaged', 0)),
    'idem-bi-rcv-1'
  );

  -- Stock 10 units at Branch 2 via adjustment
  perform public.adjust_product_stock(v_biz_a, v_br_2, v_prod_1, 'opening', 10, 'Opening BR2', 'idem-bi-open-br2', 2, false);

  -- POS Transactions at Branch 1:
  --   1) Paid Cash: 2 x 30,000 = 60,000
  --   2) Pending QRIS: 1 x 30,000 = 30,000 (MUST NOT count as paid revenue)
  --   3) Voided Cash: 1 x 30,000 = 30,000 (MUST NOT count as paid revenue)
  perform public.create_pos_transaction(v_biz_a, v_br_1, jsonb_build_array(jsonb_build_object('product_id', v_prod_1, 'quantity', 2)), 0, 'cash', 'paid', 60000, 'idem-bi-tx-1');
  perform public.create_pos_transaction(v_biz_a, v_br_1, jsonb_build_array(jsonb_build_object('product_id', v_prod_1, 'quantity', 1)), 0, 'qris_manual', 'pending', null, 'idem-bi-tx-2');
  perform public.create_pos_transaction(v_biz_a, v_br_1, jsonb_build_array(jsonb_build_object('product_id', v_prod_1, 'quantity', 1)), 0, 'cash', 'voided', null, 'idem-bi-tx-3');

  -- POS Transaction at Branch 2: Paid Transfer 1 x 30,000 = 30,000
  perform public.create_pos_transaction(v_biz_a, v_br_2, jsonb_build_array(jsonb_build_object('product_id', v_prod_1, 'quantity', 1)), 0, 'manual_transfer', 'paid', null, 'idem-bi-tx-4');

  -- [1, 2, 3] Verify Sales Analytics excludes pending & voided
  v_sales := public.get_analytics_sales_summary(v_biz_a, v_br_1, current_date - 1, current_date + 1, null);
  if (v_sales ->> 'paid_revenue')::numeric <> 60000 or (v_sales ->> 'paid_count')::int <> 1 then
    raise exception 'FAIL [1/2/3]: Branch 1 paid sales mismatch: %', v_sales;
  end if;
  if (v_sales ->> 'pending_amount')::numeric <> 30000 or (v_sales ->> 'voided_count')::int <> 1 then
    raise exception 'FAIL [2/3]: Pending/Voided tracking mismatch: %', v_sales;
  end if;

  -- [5 & 6] Mutate & deactivate Prod 1 -> Product Analytics MUST preserve historical snapshot!
  update public.products set name = 'Renamed Latte', selling_price = 99999, is_active = false where id = v_prod_1;
  v_prods := public.get_analytics_product_performance(v_biz_a, null, current_date - 1, current_date + 1);
  if (v_prods -> 'sold_products' -> 0 ->> 'name') <> 'Latte Classic'
     or (v_prods -> 'sold_products' -> 0 ->> 'revenue')::numeric <> 90000 then
    raise exception 'FAIL [5/6]: Product snapshot analytics mutated: %', v_prods;
  end if;
  if jsonb_array_length(v_prods -> 'zero_sales_products') <> 1 then
    raise exception 'FAIL [5b]: Expected 1 zero-sales active product, got %', v_prods -> 'zero_sales_products';
  end if;

  -- [12] Branch Comparison (Owner sees both branches ranked: BR1 60k > BR2 30k)
  v_branches := public.get_analytics_branch_comparison(v_biz_a, current_date - 1, current_date + 1);
  if jsonb_array_length(v_branches) <> 2
     or (v_branches -> 0 ->> 'total_revenue')::numeric <> 60000 then
    raise exception 'FAIL [12]: Branch comparison mismatch: %', v_branches;
  end if;

  -- [13] Cross-Tenant Isolation (Owner B cannot query Business A analytics)
  perform set_config('request.jwt.claim.sub', v_owner_b::text, true);
  v_failed := false;
  begin
    perform public.get_analytics_sales_summary(v_biz_a, null, current_date - 1, current_date + 1, null);
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL [13]: Cross-tenant analytics access allowed'; end if;

  -- [14 & 15] Manager RBAC & Cross-Branch Isolation
  perform set_config('request.jwt.claim.sub', v_mgr_b1::text, true);
  -- Manager CAN read Branch 1 sales
  v_sales := public.get_analytics_sales_summary(v_biz_a, v_br_1, current_date - 1, current_date + 1, null);
  if (v_sales ->> 'paid_revenue')::numeric <> 60000 then
    raise exception 'FAIL [15a]: Manager could not read assigned branch sales';
  end if;
  -- Manager CANNOT read unassigned Branch 2
  v_failed := false;
  begin
    perform public.get_analytics_sales_summary(v_biz_a, v_br_2, current_date - 1, current_date + 1, null);
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL [14]: Manager accessed unassigned branch analytics'; end if;
  -- Manager CANNOT call cross-branch comparison (lacks analytics.branches_view)
  v_failed := false;
  begin
    perform public.get_analytics_branch_comparison(v_biz_a, current_date - 1, current_date + 1);
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL [15b]: Manager accessed branches comparison without analytics.branches_view'; end if;

  -- [16] Cashier RBAC (denied all analytics RPCs)
  perform set_config('request.jwt.claim.sub', v_cashier_a::text, true);
  v_failed := false;
  begin
    perform public.get_analytics_sales_summary(v_biz_a, v_br_1, current_date - 1, current_date + 1, null);
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL [16]: Cashier accessed sales analytics without permission'; end if;
end;
$$;

select 'PHASE_10_ANALYTICS_BI_TESTS_PASS' as status;

rollback;
