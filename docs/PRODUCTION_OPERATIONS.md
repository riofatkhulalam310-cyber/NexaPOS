# NexaPOS — Production Operations, Backup & Deployment Guide

## 1. Environment Variables Checklist (Production)

Configure these in your hosting provider (e.g., Vercel / Node server). **NEVER** commit `.env.local` or expose server-only keys with `NEXT_PUBLIC_`.

| Variable | Scope | Required | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Public | Yes | Canonical HTTPS URL (e.g. `https://app.yourdomain.com`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) | Public | Yes | Browser-safe key; RLS enforces isolation |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server Only** | Yes | Required for Midtrans webhook & cron reconciliation |
| `MIDTRANS_SERVER_KEY` | **Server Only** | Yes (Billing) | Use Sandbox key first; rotate before Production |
| `MIDTRANS_CLIENT_KEY` | Server / Snap | Yes (Billing) | Matches Sandbox/Production environment |
| `MIDTRANS_IS_PRODUCTION` | **Server Only** | Yes | Keep `false` until Midtrans Production approval |
| `CRON_SECRET` | **Server Only** | Yes | Random >= 32 char secret for `POST /api/cron/reconcile-subscriptions` |
| `OPENAI_API_KEY` | **Server Only** | Optional | Enables LLM narration in AI Assistant (falls back to Data Engine Mode if unset) |
| `OPENAI_MODEL` | **Server Only** | Optional | Default `gpt-4o-mini` |
| `AI_RATE_LIMIT_PER_HOUR` | **Server Only** | Optional | Default `30` per user |
| `AI_TENANT_RATE_LIMIT_PER_HOUR` | **Server Only** | Optional | Default `150` per business |

---

## 2. Supabase Production Security Checklist

1. **Auth Redirect URLs** (Supabase Dashboard -> Authentication -> URL Configuration):
   - Site URL: `https://<your-domain>`
   - Additional Redirect URLs: `https://<your-domain>/auth/callback`, `https://<your-domain>/auth/confirm`, `https://<your-domain>/reset-password`
2. **Enable Leaked Password Protection** (Supabase Dashboard -> Authentication -> Providers -> Email / Password Security):
   - Turn ON HaveIBeenPwned leaked password check (flagged by Supabase Security Advisor).
3. **Platform Admin Bootstrap**:
   - Insert your first platform administrator directly via Supabase SQL Editor into `public.platform_admins (user_id, role)` — never grant via browser.
4. **Midtrans Webhook URL** (Midtrans Dashboard -> Settings -> Configuration):
   - Payment Notification URL: `https://<your-domain>/api/webhooks/midtrans`

---

## 3. Scheduled Subscription Reconciliation (Cron)

Invoke `POST https://<your-domain>/api/cron/reconcile-subscriptions` hourly (or daily at `00:05 UTC`) with header:
```http
Authorization: Bearer <CRON_SECRET>
```
- Idempotent & safe to re-run: executes `public.reconcile_all_subscriptions()` via `service_role`.
- Transitions `trialing -> expired`, `active -> past_due` (grace period), `active + cancel_at_period_end -> cancelled`, applies `pending_plan_id` downgrades, and transitions `past_due -> expired` after grace period.
- Never deletes tenant business data. Every run is logged in `public.subscription_reconciliation_logs`.

---

## 4. Backup & Disaster Recovery

| Metric / Component | Target / Policy |
|---|---|
| **RPO (Recovery Point Objective)** | <= 24 hours (Supabase Daily Backups on Pro) or <= 5 minutes with Supabase **Point-in-Time Recovery (PITR)** enabled |
| **RTO (Recovery Time Objective)** | <= 60 minutes (restore to new Supabase branch/project + point `NEXT_PUBLIC_SUPABASE_URL` & keys) |
| **Database Backups** | Enable Supabase automated daily backups + PITR before onboarding paying production tenants. Retain minimum 7–30 days. |
| **Storage Backups** | Periodically sync `business-logos` (and receipt/proof buckets) to secondary object storage (e.g., S3/R2) via scheduled backup job. |
| **Migration Recovery** | All 12 SQL migrations live in `supabase/migrations/`. Never edit applied migrations; fix forward with a new numbered migration. |
| **Restore Drill Procedure (Staging Only)** | 1) Create an isolated staging Supabase project/branch. 2) Restore latest snapshot or apply `supabase/migrations/*` in order. 3) Run `supabase/tests/*.sql` (`BEGIN ... ROLLBACK`). 4) Verify row counts & RLS isolation before promoting. **Never run destructive restores on live production.** |

---

## 5. Observability & Health Monitoring

- **Health Check**: `GET /api/health` (returns HTTP `200`, `status: "ok"`, `correlationId`, zero secrets).
- **Structured Logs**: Server events (`src/lib/logger.ts`) emit JSON lines with `ts`, `level`, `service`, `event`, and `correlationId` with automatic redaction of passwords, API keys, tokens, and signatures.
- **External Monitoring (Optional)**: Forward stdout JSON logs from Vercel/Node to Datadog, Axiom, or Sentry (configure `SENTRY_DSN` if desired in a future ops sprint).
