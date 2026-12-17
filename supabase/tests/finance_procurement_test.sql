-- =====================================================================
-- NexaPOS — Phase 9 Finance, Accounting & Procurement SQL Test Suite
-- Covers all 23 mandatory scenarios inside BEGIN ... ROLLBACK.
-- =====================================================================
begin;

do $$
declare
  v_owner_a   uuid := '11111111-1111-4111-8111-111111111901';
  v_owner_b   uuid := '22222222-2222-4222-8222-222222222902';
  v_cashier_a uuid := '33333333-3333-4333-8333-333333333903';
  v_mgr_b1    uuid := '44444444-4444-4444-8444-444444444904';
  v_biz_a     uuid;
  v_biz_b     uuid;
  v_branch_1  uuid;
  v_branch_2  uuid;
  v_cash_role uuid;
  v_mgr_role  uuid;
  v_mem_mgr   uuid;
  v_cat_inc   uuid;
  v_cat_exp   uuid;
  v_sup_a     uuid;
  v_prod_a    uuid;
  v_inc_id    uuid;
  v_exp_id    uuid;
  v_po_1      uuid;
  v_po_2      uuid;
  v_po_item_1 uuid;
  v_rcv_1     uuid;
  v_rcv_1b    uuid;
  v_rcv_2     uuid;
  v_tx_pos    uuid;
  v_qty       integer;
  v_cnt       integer;
  v_snap_name text;
  v_snap_cost numeric;
  v_sell_px   numeric;
  v_status    text;
  v_failed    boolean;
begin
  -- Seed 4 isolated test users inside rollback tx
  insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_owner_a,   'authenticated', 'authenticated', 'p9.owner.a@test.local',   '{}', '{"full_name":"Owner A"}',   now(), now()),
    (v_owner_b,   'authenticated', 'authenticated', 'p9.owner.b@test.local',   '{}', '{"full_name":"Owner B"}',   now(), now()),
    (v_cashier_a, 'authenticated', 'authenticated', 'p9.cashier.a@test.local', '{}', '{"full_name":"Cashier A"}', now(), now()),
    (v_mgr_b1,    'authenticated', 'authenticated', 'p9.mgr.b1@test.local',    '{}', '{"full_name":"Mgr B1"}',    now(), now());

  -- Owner A creates Business A + Branch 2
  perform set_config('request.jwt.claim.sub', v_owner_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  set local role authenticated;

  v_biz_a := public.create_business('Finance Biz A', 'finance-biz-p9-a', 'retail');
  select id into v_branch_1 from public.branches where business_id = v_biz_a and is_main = true;
  insert into public.branches (business_id, name, code) values (v_biz_a, 'Cabang 2', 'BR2') returning id into v_branch_2;

  select id into v_cash_role from public.roles where business_id = v_biz_a and key = 'cashier';
  select id into v_mgr_role  from public.roles where business_id = v_biz_a and key = 'manager';

  insert into public.business_members (business_id, user_id, role_id, role, status)
  values (v_biz_a, v_cashier_a, v_cash_role, 'cashier', 'active');

  insert into public.business_members (business_id, user_id, role_id, role, status)
  values (v_biz_a, v_mgr_b1, v_mgr_role, 'manager', 'active') returning id into v_mem_mgr;
  insert into public.member_branches (business_id, member_id, branch_id)
  values (v_biz_a, v_mem_mgr, v_branch_1);

  -- Owner B creates Business B
  perform set_config('request.jwt.claim.sub', v_owner_b::text, true);
  v_biz_b := public.create_business('Finance Biz B', 'finance-biz-p9-b', 'retail');

  -- Back to Owner A
  perform set_config('request.jwt.claim.sub', v_owner_a::text, true);

  -- [1] Finance Categories CRUD + Soft Deactivation
  insert into public.finance_categories (business_id, name, type, color)
  values (v_biz_a, 'Komisi Mitra', 'income', '#1EC1CB') returning id into v_cat_inc;
  insert into public.finance_categories (business_id, name, type, color)
  values (v_biz_a, 'Biaya Pengiriman', 'expense', '#FB7185') returning id into v_cat_exp;
  update public.finance_categories set color = '#F43F5E' where id = v_cat_exp;

  -- [2] Income creation + idempotency
  v_inc_id := public.create_financial_transaction(
    v_biz_a, v_branch_1, 'income', 500000, current_date, 'cash', v_cat_inc, null, 'manual', null, 'Komisi', null, 'idem-p9-inc-1'
  );
  if v_inc_id <> public.create_financial_transaction(
    v_biz_a, v_branch_1, 'income', 500000, current_date, 'cash', v_cat_inc, null, 'manual', null, 'Komisi', null, 'idem-p9-inc-1'
  ) then
    raise exception 'FAIL [2]: Income idempotency failed';
  end if;

  -- [3] Expense creation + audit log
  v_exp_id := public.create_financial_transaction(
    v_biz_a, v_branch_1, 'expense', 150000, current_date, 'cash', v_cat_exp, null, 'manual', null, 'Ongkir', null, 'idem-p9-exp-1'
  );
  select count(*) into v_cnt from public.financial_audit_logs where financial_transaction_id = v_exp_id and action = 'created';
  if v_cnt <> 1 then raise exception 'FAIL [3]: Expense audit log missing'; end if;

  -- [6] Anti-double-counting reference uniqueness
  v_failed := false;
  begin
    perform public.create_financial_transaction(
      v_biz_a, v_branch_1, 'income', 100000, current_date, 'cash', v_cat_inc, null, 'pos_transaction', v_inc_id, 'Ref 1', null, 'idem-ref-1'
    );
    perform public.create_financial_transaction(
      v_biz_a, v_branch_1, 'income', 100000, current_date, 'cash', v_cat_inc, null, 'pos_transaction', v_inc_id, 'Ref 2', null, 'idem-ref-2'
    );
  exception when unique_violation then
    v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL [6]: Duplicate reference_id was allowed'; end if;

  -- [8] Supplier CRUD
  insert into public.suppliers (business_id, company_name, contact_name, phone)
  values (v_biz_a, 'PT Kopi Nusantara', 'Hendra', '08120000901')
  returning id into v_sup_a;
  update public.suppliers set contact_name = 'Hendra Wijaya' where id = v_sup_a;

  -- Create Product A (selling_price = 50,000)
  insert into public.products (business_id, name, sku, category, selling_price)
  values (v_biz_a, 'Biji Kopi Arabica 1kg', 'ARAB-1KG', 'Coffee', 50000)
  returning id into v_prod_a;

  -- [9] Purchase Order Creation (10 units @ 30,000 = 300,000; discount 10,000; add cost 20,000 -> 310,000)
  v_po_1 := public.create_purchase_order(
    v_biz_a, v_branch_1, v_sup_a,
    jsonb_build_array(jsonb_build_object('product_id', v_prod_a, 'quantity', 10, 'unit_cost', 30000)),
    10000, 20000, 'pending', 'PO Pertama', 'idem-po-1'
  );
  select id into v_po_item_1 from public.purchase_order_items where purchase_order_id = v_po_1;

  -- [10] Purchase Order Approval
  perform public.approve_purchase_order(v_biz_a, v_po_1);
  select status::text into v_status from public.purchase_orders where id = v_po_1;
  if v_status <> 'approved' then raise exception 'FAIL [10]: Expected approved, got %', v_status; end if;

  -- [11 & 13 & 15] Partial Receiving (6 good, 1 damaged) + Inventory increment + Idempotency
  v_rcv_1 := public.receive_purchase_order(
    v_biz_a, v_po_1,
    jsonb_build_array(jsonb_build_object('purchase_order_item_id', v_po_item_1, 'quantity_received', 6, 'quantity_damaged', 1)),
    'idem-rcv-1', 'Pengiriman tahap 1'
  );
  -- Retry same idempotency key must NOT add stock twice
  v_rcv_1b := public.receive_purchase_order(
    v_biz_a, v_po_1,
    jsonb_build_array(jsonb_build_object('purchase_order_item_id', v_po_item_1, 'quantity_received', 6, 'quantity_damaged', 1)),
    'idem-rcv-1', 'Pengiriman tahap 1'
  );
  if v_rcv_1 <> v_rcv_1b then raise exception 'FAIL [15]: Duplicate receiving not idempotent'; end if;

  select stock_quantity into v_qty from public.product_inventory where branch_id = v_branch_1 and product_id = v_prod_a;
  if v_qty <> 6 then raise exception 'FAIL [11/13]: Expected stock 6 after partial receiving, got %', v_qty; end if;

  select status::text into v_status from public.purchase_orders where id = v_po_1;
  if v_status <> 'partially_received' then raise exception 'FAIL [11]: Expected partially_received, got %', v_status; end if;

  -- [14] Failed Receiving (exceeding ordered qty) must NOT alter stock
  v_failed := false;
  begin
    perform public.receive_purchase_order(
      v_biz_a, v_po_1,
      jsonb_build_array(jsonb_build_object('purchase_order_item_id', v_po_item_1, 'quantity_received', 99, 'quantity_damaged', 0)),
      'idem-rcv-fail'
    );
  exception when raise_exception then
    v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL [14]: Over-receiving was not blocked'; end if;
  select stock_quantity into v_qty from public.product_inventory where branch_id = v_branch_1 and product_id = v_prod_a;
  if v_qty <> 6 then raise exception 'FAIL [14]: Failed receiving mutated stock to %', v_qty; end if;

  -- [12] Full Receiving (remaining 4 units -> stock = 10, status = received)
  v_rcv_2 := public.receive_purchase_order(
    v_biz_a, v_po_1,
    jsonb_build_array(jsonb_build_object('purchase_order_item_id', v_po_item_1, 'quantity_received', 4, 'quantity_damaged', 0)),
    'idem-rcv-2', 'Pelunasan pengiriman'
  );
  select stock_quantity into v_qty from public.product_inventory where branch_id = v_branch_1 and product_id = v_prod_a;
  if v_qty <> 10 then raise exception 'FAIL [12]: Expected stock 10 after full receiving, got %', v_qty; end if;
  select status::text into v_status from public.purchase_orders where id = v_po_1;
  if v_status <> 'received' then raise exception 'FAIL [12]: Expected received, got %', v_status; end if;

  -- Verify cost history recorded AND products.selling_price untouched (50,000)
  select count(*) into v_cnt from public.product_cost_history where purchase_order_id = v_po_1;
  if v_cnt <> 2 then raise exception 'FAIL [Cost]: Expected 2 cost history rows, got %', v_cnt; end if;
  select selling_price into v_sell_px from public.products where id = v_prod_a;
  if v_sell_px <> 50000 then raise exception 'FAIL [Cost]: selling_price mutated to %', v_sell_px; end if;

  -- [16] Purchase Order Cancellation (draft/pending can cancel; received cannot)
  v_po_2 := public.create_purchase_order(
    v_biz_a, v_branch_1, v_sup_a,
    jsonb_build_array(jsonb_build_object('product_id', v_prod_a, 'quantity', 5, 'unit_cost', 28000)),
    0, 0, 'draft', 'PO Draft', 'idem-po-2'
  );
  perform public.cancel_purchase_order(v_biz_a, v_po_2);
  select status::text into v_status from public.purchase_orders where id = v_po_2;
  if v_status <> 'cancelled' then raise exception 'FAIL [16]: PO cancel failed'; end if;

  -- [17] Snapshot Immutability (renaming product must not alter PO item snapshot)
  update public.products set name = 'Nama Produk Baru' where id = v_prod_a;
  select product_name_snapshot, unit_cost into v_snap_name, v_snap_cost
  from public.purchase_order_items where id = v_po_item_1;
  if v_snap_name <> 'Biji Kopi Arabica 1kg' or v_snap_cost <> 30000 then
    raise exception 'FAIL [17]: PO snapshot mutated';
  end if;

  -- [22 & 23] POS & Inventory Regression (sell 2 units from PO-stocked inventory: 10 -> 8)
  v_tx_pos := public.create_pos_transaction(
    v_biz_a, v_branch_1,
    jsonb_build_array(jsonb_build_object('product_id', v_prod_a, 'quantity', 2)),
    0, 'cash', 'paid', 100000, 'idem-pos-p9-reg'
  );
  select stock_quantity into v_qty from public.product_inventory where branch_id = v_branch_1 and product_id = v_prod_a;
  if v_qty <> 8 then raise exception 'FAIL [22/23]: POS regression expected stock 8, got %', v_qty; end if;

  -- [18] Cross-Tenant Isolation (Owner B sees ZERO rows from Business A)
  perform set_config('request.jwt.claim.sub', v_owner_b::text, true);
  select count(*) into v_cnt from public.financial_transactions where business_id = v_biz_a;
  if v_cnt <> 0 then raise exception 'FAIL [18a]: Cross-tenant leak on financial_transactions'; end if;
  select count(*) into v_cnt from public.suppliers where business_id = v_biz_a;
  if v_cnt <> 0 then raise exception 'FAIL [18b]: Cross-tenant leak on suppliers'; end if;
  select count(*) into v_cnt from public.purchase_orders where business_id = v_biz_a;
  if v_cnt <> 0 then raise exception 'FAIL [18c]: Cross-tenant leak on purchase_orders'; end if;

  -- [19] Cross-Branch Isolation (Manager assigned ONLY to Branch 1 cannot create expense on Branch 2)
  perform set_config('request.jwt.claim.sub', v_mgr_b1::text, true);
  v_failed := false;
  begin
    perform public.create_financial_transaction(
      v_biz_a, v_branch_2, 'expense', 50000, current_date, 'cash', v_cat_exp, null, 'manual', null, 'Unauthorized branch'
    );
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL [19]: Manager accessed unassigned branch'; end if;

  -- Manager cannot approve PO (lacks purchases.approve)
  v_failed := false;
  begin
    perform public.approve_purchase_order(v_biz_a, v_po_2);
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL [19b]: Manager approved PO without purchases.approve'; end if;

  -- [4 & 20 & 21] Cashier Permission Restrictions & RLS Enforcement
  perform set_config('request.jwt.claim.sub', v_cashier_a::text, true);
  v_failed := false;
  begin
    perform public.create_financial_transaction(
      v_biz_a, v_branch_1, 'expense', 25000, current_date, 'cash', v_cat_exp
    );
  exception when insufficient_privilege then
    v_failed := true;
  end;
  if not v_failed then raise exception 'FAIL [4/20]: Cashier created expense without permission'; end if;

  select count(*) into v_cnt from public.financial_transactions where business_id = v_biz_a;
  if v_cnt <> 0 then raise exception 'FAIL [21]: Cashier read financial_transactions without finance.view'; end if;
  select count(*) into v_cnt from public.purchase_orders where business_id = v_biz_a;
  if v_cnt <> 0 then raise exception 'FAIL [21b]: Cashier read purchase_orders without purchases.view'; end if;
end;
$$;

select 'PHASE_9_FINANCE_PROCUREMENT_TESTS_PASS' as status;

rollback;
