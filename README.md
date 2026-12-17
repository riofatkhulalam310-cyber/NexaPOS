# NexaPOS

> **One Platform. Every Business.** — Universal POS & Business Management SaaS for UMKM.

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript (strict) · Tailwind CSS v4 · shadcn/ui (Radix) ·
Supabase (Auth + Postgres + RLS) · Lucide React · Framer Motion · Recharts · Zod

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in Supabase values
npm run dev                  # http://localhost:3000
```

| Script              | Purpose                    |
| ------------------- | -------------------------- |
| `npm run dev`       | Dev server                 |
| `npm run build`     | Production build           |
| `npm run start`     | Run production build       |
| `npm run lint`      | ESLint (flat config)       |
| `npm run typecheck` | `tsc --noEmit`             |

## Architecture

```
src/
  app/            Routes (App Router). (app)/ = authenticated app shell.
  components/
    ui/           shadcn/ui primitives (brand-tuned)
    layout/       App shell, sidebar, topbar, page header, logo, motion
    dashboard/    Dashboard widgets (stat card, empty state, checklist)
  features/       Feature modules (feature-based architecture)
  hooks/          Reusable React hooks
  lib/            Framework glue: env validation, Supabase clients, cn()
  services/       Server-side data access (always RLS-scoped)
  types/          Database + domain types
  config/         Site, navigation, permissions, business types
  utils/          Pure helpers (formatting, slugs)
  proxy.ts        Supabase session refresh (Next 16 "proxy", ex-middleware)
supabase/
  migrations/     SQL schema + RLS policies
```

## Multi-tenancy

- **Tenant = `businesses`.** Every tenant-owned table carries `business_id`.
- `business_members` links users to businesses with a per-business `role`.
- `roles` are per business; `permissions` is a global catalog; `role_permissions` maps them.
- `branches` belong to a business; `member_branches` optionally restricts staff to branches.
- RLS is enabled on **every** table. Policies use `is_business_member()` and `has_permission()`
  (`SECURITY DEFINER`, fixed `search_path`).
- Composite foreign keys + column-level `UPDATE` grants prevent cross-tenant links,
  moving rows between tenants, and ownership hijacking.
- New tenants are created atomically through the `create_business()` RPC.

### Security rules

- `SUPABASE_SERVICE_ROLE_KEY` is server-only (`src/lib/env.server.ts`, `server-only` guard).
- Use `lib/supabase/server.ts` (user-scoped, RLS) for app data. `admin.ts` bypasses RLS — trusted jobs only.
- Client-side permission checks (`features/tenant/lib/permissions.ts`) are UX only; RLS is authoritative.
