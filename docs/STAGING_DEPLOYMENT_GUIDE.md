# NexaPOS — Staging Deployment Guide (Vercel & GitHub Actions)

Panduan ini mempersiapkan deployment **Staging** NexaPOS tanpa mengaktifkan pembayaran Production (`MIDTRANS_IS_PRODUCTION=false`).

---

## 1. Evaluasi Kompatibilitas Vercel (`PASS`)

| Komponen NexaPOS | Konfigurasi Aktual | Kompatibilitas Vercel |
|---|---|---|
| Framework | Next.js `16.5.2` (App Router + Turbopack) | **Compatible** (Auto-detected) |
| Node.js Runtime | API routes (`node:crypto` untuk Midtrans SHA-512, `timingSafeEqual`, `logger.ts`) | **Compatible** (Default Node.js Serverless Runtime) |
| Proxy / Middleware | `src/proxy.ts` -> `src/lib/supabase/proxy.ts` (`@supabase/ssr`) | **Compatible** (Next.js 16 Proxy convention) |
| Dynamic Routes & SSR | 54 routes (16 Static + 38 Dynamic `force-dynamic`, mencegah cross-tenant cache) | **Compatible** |
| Security Headers | `next.config.ts` (`HSTS`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`) | **Compatible** |
| Build Command | `npm run build` (`next build`) | **PASS** (0 error) |
| Git Hygiene | `.gitignore` sudah memblokir `.env`, `.env*.local`, `/backups/`, `/playwright-report/` | **PASS** *(catatan: `.git` lokal belum diinisialisasi)* |

---

## 2. Langkah Deployment Staging ke Vercel

### Langkah 1 — Inisialisasi Git & Push ke Repository Privat
1. Pastikan `.env.local` **tidak pernah** ikut ter-commit (`.gitignore` sudah memblokir `.env*.local`):
   ```bash
   git init
   git status   # pastikan .env.local TIDAK muncul di daftar untracked/staged
   git add .
   git commit -m "feat: NexaPOS Phases 1-13.3 staging ready"
   git branch -M main
   git remote add origin <URL-GITHUB-REPO-PRIVAT-ANDA>
   git push -u origin main
   ```

### Langkah 2 — Import Project di Vercel
1. Buka **Vercel Dashboard** -> **Add New...** -> **Project**.
2. Pilih repository GitHub **NexaPOS**.
3. Pastikan pengaturan build:
   - **Framework Preset**: `Next.js`
   - **Build Command**: `npm run build`
   - **Install Command**: `npm install`
   - **Output Directory**: `.next` (default)
4. Sebelum klik **Deploy**, buka bagian **Environment Variables** dan isi seluruh variabel Staging sesuai [ENVIRONMENT_VARIABLES_GUIDE.md](ENVIRONMENT_VARIABLES_GUIDE.md) (pastikan `MIDTRANS_IS_PRODUCTION=false`!).
5. Klik **Deploy** dan tunggu hingga Vercel memberikan URL Staging HTTPS (mis. `https://nexapos-staging.vercel.app`).

### Langkah 3 — Sinkronisasi URL Staging ke Supabase & Midtrans Sandbox
1. **Vercel Env**: Perbarui `NEXT_PUBLIC_APP_URL` menjadi URL HTTPS Staging Anda, lalu **Redeploy**.
2. **Supabase Dashboard** -> **Authentication** -> **URL Configuration**:
   - **Site URL**: `https://<staging-url>`
   - **Additional Redirect URLs**:
     - `https://<staging-url>/auth/callback`
     - `https://<staging-url>/auth/confirm`
     - `https://<staging-url>/reset-password`
3. **Midtrans Dashboard (Sandbox)** -> **Settings** -> **Configuration**:
   - **Payment Notification URL**: `https://<staging-url>/api/webhooks/midtrans`
   - **Finish Redirect URL**: `https://<staging-url>/dashboard/subscription`

---

## 3. Deployment Subscription Cron (GitHub Actions)

File workflow: `.github/workflows/subscription-reconcile.yml`.
- **Jadwal**: Setiap jam menit ke-5 (`5 * * * *` UTC) + tombol manual **`workflow_dispatch`**.
- **Keamanan**: Wajib `https://` pada `APP_BASE_URL`, memakai `Authorization: Bearer ${{ secrets.CRON_SECRET }}`, dan tidak pernah mencetak secret ke log.

### Cara Aktivasi & Verifikasi Log Cron
1. Buka **GitHub Repository** -> **Settings** -> **Secrets and variables** -> **Actions** -> **New repository secret**:
   - `APP_BASE_URL`: `https://<staging-url>` (tanpa trailing slash)
   - `CRON_SECRET`: nilai yang sama persis dengan `CRON_SECRET` di Vercel Environment Variables.
2. Buka tab **Actions** -> pilih **Subscription Reconciliation Cron** -> klik **Run workflow** (manual test).
3. Klik hasil run -> buka step **Trigger NexaPOS Subscription Reconciliation** -> pastikan exit code `0` dan output JSON `{"ok":true,"result":{...}}`.
4. Cek audit log di tabel Supabase `public.subscription_reconciliation_logs`.

---

## 4. Verifikasi Pasca-Deployment Staging

Jalankan Playwright terhadap URL Staging secara langsung tanpa perlu menyentuh database production:
```bash
PLAYWRIGHT_BASE_URL=https://<staging-url> npm run test:e2e
```
Pastikan seluruh 10 tes publik/keamanan lulus (dan 11/11 lulus jika `E2E_TEST_EMAIL` & `E2E_TEST_PASSWORD` terisi).
