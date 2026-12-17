-- =====================================================================
-- NexaPOS — Phase 13.1: Fix anon SELECT evaluation on public.subscription_plans
-- Caught by live Playwright E2E test on `/pricing`:
-- `subscription_plans_select_public` evaluates `is_active = true or private.is_platform_admin()`.
-- Granting `usage` on non-exposed `private` schema and `execute` on
-- `private.is_platform_admin()` to `anon` (which always returns false when
-- `auth.uid()` is null) allows unauthenticated visitors to view active plans
-- on `/pricing` cleanly without exposing any RPC over PostgREST.
-- =====================================================================

grant usage on schema private to anon;
grant execute on function private.is_platform_admin() to anon;
