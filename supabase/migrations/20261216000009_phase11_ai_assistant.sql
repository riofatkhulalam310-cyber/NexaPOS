-- =====================================================================
-- NexaPOS — Phase 11: AI Business Assistant
-- Adds:
--   1. 2 AI RBAC permissions (`ai.use`, `ai.insights_view`) + backfill
--      (Owner, Admin, Manager get AI access; Cashier gets NONE!)
--   2. Tables (all with RLS, FK indexes, strict tenant + user isolation):
--      - ai_conversations
--      - ai_messages
--      - ai_usage_logs (immutable usage & rate-limit tracking)
--      - ai_business_knowledge (tenant-scoped RAG knowledge base foundation)
--   3. Updated `create_business()` so new businesses include Phase 11 permissions
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. RBAC Permissions
-- ---------------------------------------------------------------------
insert into public.permissions (key, module, description) values
  ('ai.use',           'ai', 'Use AI Business Assistant chat with read-only business tools'),
  ('ai.insights_view', 'ai', 'View automated AI Business Insights')
on conflict (key) do nothing;

insert into public.role_permissions (role_id, permission_key)
select r.id, p.key
from public.roles r
cross join (values ('ai.use'), ('ai.insights_view')) as p(key)
where r.is_system = true
  and r.key in ('owner', 'admin', 'manager')
on conflict do nothing;

-- Cashier explicitly receives NONE of ai.* permissions!

-- ---------------------------------------------------------------------
-- 2. ai_conversations (isolated per business AND per user)
-- ---------------------------------------------------------------------
create table public.ai_conversations (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 160),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index ai_conversations_biz_user_idx on public.ai_conversations (business_id, user_id, updated_at desc);
create index ai_conversations_user_id_idx on public.ai_conversations (user_id);

create trigger ai_conversations_updated_at before update on public.ai_conversations
  for each row execute function public.set_updated_at();

alter table public.ai_conversations enable row level security;

create policy "ai_conversations_select_own" on public.ai_conversations
  for select to authenticated using (
    user_id = (select auth.uid())
    and private.is_business_member(business_id)
    and private.has_permission(business_id, 'ai.use')
  );

create policy "ai_conversations_insert_own" on public.ai_conversations
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and private.is_business_member(business_id)
    and private.has_permission(business_id, 'ai.use')
  );

create policy "ai_conversations_update_own" on public.ai_conversations
  for update to authenticated
  using (
    user_id = (select auth.uid())
    and private.is_business_member(business_id)
    and private.has_permission(business_id, 'ai.use')
  )
  with check (
    user_id = (select auth.uid())
    and private.is_business_member(business_id)
    and private.has_permission(business_id, 'ai.use')
  );

create policy "ai_conversations_delete_own" on public.ai_conversations
  for delete to authenticated using (
    user_id = (select auth.uid())
    and private.is_business_member(business_id)
    and private.has_permission(business_id, 'ai.use')
  );

revoke update on public.ai_conversations from authenticated, anon;
grant update (title) on public.ai_conversations to authenticated;

-- ---------------------------------------------------------------------
-- 3. ai_messages (strictly scoped to owning user's conversation)
-- ---------------------------------------------------------------------
create table public.ai_messages (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses (id) on delete cascade,
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  user_id         uuid not null references auth.users (id) on delete cascade,
  role            text not null check (role in ('user', 'assistant', 'system')),
  content         text not null check (char_length(content) between 1 and 12000),
  metadata        jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now()
);

create index ai_messages_conv_created_idx on public.ai_messages (conversation_id, created_at asc);
create index ai_messages_business_id_idx on public.ai_messages (business_id);
create index ai_messages_user_id_idx on public.ai_messages (user_id);

alter table public.ai_messages enable row level security;

create policy "ai_messages_select_own_conv" on public.ai_messages
  for select to authenticated using (
    exists (
      select 1 from public.ai_conversations c
      where c.id = ai_messages.conversation_id
        and c.business_id = ai_messages.business_id
        and c.user_id = (select auth.uid())
        and private.is_business_member(c.business_id)
    )
  );

create policy "ai_messages_insert_own_conv" on public.ai_messages
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.ai_conversations c
      where c.id = ai_messages.conversation_id
        and c.business_id = ai_messages.business_id
        and c.user_id = (select auth.uid())
        and private.has_permission(c.business_id, 'ai.use')
    )
  );

-- ---------------------------------------------------------------------
-- 4. ai_usage_logs (immutable AI usage, token & rate-limit audit)
-- ---------------------------------------------------------------------
create table public.ai_usage_logs (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references public.businesses (id) on delete cascade,
  user_id           uuid not null references auth.users (id) on delete cascade,
  provider          text not null,
  model             text not null,
  prompt_tokens     integer not null default 0 check (prompt_tokens >= 0),
  completion_tokens integer not null default 0 check (completion_tokens >= 0),
  total_tokens      integer not null default 0 check (total_tokens >= 0),
  status            text not null check (status in ('success', 'error', 'rate_limited', 'unconfigured')),
  error_code        text,
  latency_ms        integer not null default 0 check (latency_ms >= 0),
  created_at        timestamptz not null default now()
);

create index ai_usage_logs_biz_user_created_idx on public.ai_usage_logs (business_id, user_id, created_at desc);
create index ai_usage_logs_user_id_idx on public.ai_usage_logs (user_id);

alter table public.ai_usage_logs enable row level security;

create policy "ai_usage_logs_select_own_or_owner" on public.ai_usage_logs
  for select to authenticated using (
    private.is_business_member(business_id)
    and (
      user_id = (select auth.uid())
      or private.is_business_owner(business_id)
    )
  );

create policy "ai_usage_logs_insert_own" on public.ai_usage_logs
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and private.is_business_member(business_id)
    and private.has_permission(business_id, 'ai.use')
  );

-- ---------------------------------------------------------------------
-- 5. ai_business_knowledge (tenant-scoped RAG knowledge base foundation)
-- ---------------------------------------------------------------------
create table public.ai_business_knowledge (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 160),
  content     text not null check (char_length(content) between 1 and 8000),
  category    text not null default 'policy',
  is_active   boolean not null default true,
  created_by  uuid not null references auth.users (id) on delete restrict,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index ai_business_knowledge_biz_idx on public.ai_business_knowledge (business_id, is_active);
create index ai_business_knowledge_created_by_idx on public.ai_business_knowledge (created_by);

create trigger ai_business_knowledge_updated_at before update on public.ai_business_knowledge
  for each row execute function public.set_updated_at();

alter table public.ai_business_knowledge enable row level security;

create policy "ai_knowledge_select_member" on public.ai_business_knowledge
  for select to authenticated using (
    private.is_business_member(business_id)
    and private.has_permission(business_id, 'ai.use')
  );
create policy "ai_knowledge_insert_owner" on public.ai_business_knowledge
  for insert to authenticated with check (
    created_by = (select auth.uid())
    and (private.is_business_owner(business_id) or private.has_permission(business_id, 'settings.manage'))
  );
create policy "ai_knowledge_update_owner" on public.ai_business_knowledge
  for update to authenticated
  using (private.is_business_owner(business_id) or private.has_permission(business_id, 'settings.manage'))
  with check (private.is_business_owner(business_id) or private.has_permission(business_id, 'settings.manage'));
create policy "ai_knowledge_delete_owner" on public.ai_business_knowledge
  for delete to authenticated using (
    private.is_business_owner(business_id) or private.has_permission(business_id, 'settings.manage')
  );

revoke update on public.ai_business_knowledge from authenticated, anon;
grant update (title, content, category, is_active) on public.ai_business_knowledge to authenticated;

-- ---------------------------------------------------------------------
-- 6. Update create_business() so new businesses include Phase 11 permissions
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
  select v_admin_role, p.key from public.permissions p where p.key not in ('roles.manage', 'settings.manage');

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

  return v_business_id;
end;
$$;
