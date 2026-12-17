# NexaPOS — Operational Readiness & Go-Live Runbook (Phase 13.1)

Dokumen ini menuntaskan seluruh panduan konfigurasi operasional untuk item yang masih berstatus `NEEDS CONFIGURATION` sebelum Go-Live ke production. **Jangan pernah membagikan secret/API key melalui chat atau menyimpannya ke Git.**

---

## 1. Supabase Security & Auth Checklist

### A. Aktifkan Leaked Password Protection (Wajib sebelum Go-Live)
Status saat ini di Supabase Security Advisor (`bsxsborqzeluxxftuhgj`): **Belum Aktif (`NEEDS CONFIGURATION`)**.

Langkah aktivasi di Supabase Dashboard:
1. Buka **Supabase Dashboard** -> pilih project **NexaPOS**.
2. Masuk ke **Authentication** -> **Providers** -> **Email** (atau **Authentication** -> **Attack Protection / Password Security**).
3. Aktifkan toggle **Prevent the use of leaked passwords (HaveIBeenPwned.org)**.
4. Pastikan **Minimum password length** minimal `8` karakter dengan kombinasi huruf & angka.
5. Klik **Save**, lalu jalankan ulang **Database -> Advisors -> Security Advisor** untuk memastikan warning `auth_leaked_password_protection` hilang.

### B. Auth URL Configuration
Masuk ke **Authentication** -> **URL Configuration**:
- **Site URL**: `https://<domain-production-anda>` (lokal: `http://localhost:3000`)
- **Additional Redirect URLs**:
  - `https://<domain-production-anda>/auth/callback`
  - `https://<domain-production-anda>/auth/confirm`
  - `https://<domain-production-anda>/reset-password`
- **Email Verification**: Pastikan **Confirm email** aktif di production agar akun spam tidak dapat membuat tenant tanpa verifikasi.

### C. RLS Coverage & Database Advisor
- Seluruh tabel `public.*` (Phases 1–13) memiliki `ENABLE ROW LEVEL SECURITY`.
- Performance Advisor: **0 warning** (`multiple_permissive_policies` telah diselesaikan di Phase 13).
- Security Advisor: **0 error**; tersisa 1 item konfigurasi dashboard (`auth_leaked_password_protection`) dan 2 warning `SECURITY DEFINER` yang terverifikasi aman (hanya QR ordering publik yang diizinkan untuk `anon`; seluruh RPC operasional lainnya mensyaratkan `authenticated` + validasi RBAC/membership atau `service_role`).

---

## 2. Midtrans Sandbox End-to-End Testing Playbook

Status saat ini: `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` belum diisi di `.env.local` (**`NEEDS CONFIGURATION`**). Kode aplikasi secara default memaksa `MIDTRANS_IS_PRODUCTION=false` (Sandbox).

### Prasyarat Environment (Server-Only di `.env.local` / Hosting Env)
```env
SUPABASE_SERVICE_ROLE_KEY=<service-role-key-dari-supabase>
MIDTRANS_SERVER_KEY=<SB-Mid-server-...>
MIDTRANS_CLIENT_KEY=<SB-Mid-client-...>
MIDTRANS_IS_PRODUCTION=false
```
> **Penting**: Jangan pernah menaruh `MIDTRANS_SERVER_KEY` dengan prefix `NEXT_PUBLIC_`, dan jangan aktifkan `MIDTRANS_IS_PRODUCTION=true` selama pengujian Sandbox.

### Langkah Pengujian End-to-End Midtrans Sandbox
1. **Konfigurasi Webhook URL** di **Midtrans Dashboard (Sandbox)** -> **Settings** -> **Configuration**:
   - **Payment Notification URL**: `https://<domain-staging-atau-tunnel>/api/webhooks/midtrans`
   - **Finish Redirect URL**: `https://<domain-staging-atau-tunnel>/dashboard/subscription`
2. **Buat Checkout**:
   - Login sebagai **Owner** akun pengujian -> buka `/dashboard/subscription` atau `/pricing`.
   - Pilih paket (mis. **Business — Bulanan Rp69.000**) -> klik **Upgrade via Midtrans**.
   - Verifikasi `POST /api/subscription/checkout` mengembalikan `orderId`, `snapToken`, dan `redirectUrl` (`https://app.sandbox.midtrans.com/...`).
3. **Selesaikan Pembayaran di Midtrans Sandbox Simulator**:
   - Buka halaman Snap Sandbox, pilih metode pembayaran (mis. QRIS atau Virtual Account BCA).
   - Salin nomor VA / QR lalu selesaikan pembayaran di **Midtrans Payment Simulator** (`https://simulator.sandbox.midtrans.com`).
4. **Verifikasi Webhook & Settlement**:
   - Cek log server (`event: "webhook.midtrans.processed"`, `outcome: "activated"`).
   - Verifikasi tabel `public.payment_webhook_events` mencatat `signature_valid = true` dan `processing_result = 'activated'`.
   - Verifikasi `public.payment_transactions.status = 'settlement'` dan `public.business_subscriptions.status = 'active'` dengan paket `business`.
5. **Uji Rekonsiliasi Manual & Idempotensi**:
   - Kirim ulang notifikasi webhook yang sama dari Midtrans Dashboard -> pastikan respon `duplicate` dan `current_period_end` tidak bertambah dua kali.
   - Uji tombol **Cek Status** di `/dashboard/subscription` (`POST /api/subscription/reconcile`).

---

## 3. Subscription Cron Scheduler Configuration

Endpoint: `POST /api/cron/reconcile-subscriptions`
Header wajib: `Authorization: Bearer <CRON_SECRET>`

### Opsi A — GitHub Actions (Host-Agnostic, sudah disiapkan)
File workflow siap pakai: `.github/workflows/subscription-reconcile.yml`.
Aktifkan dengan menambahkan 2 **Repository Secrets** di GitHub:
1. `APP_BASE_URL` — contoh `https://app.yourdomain.com` (tanpa trailing slash).
2. `CRON_SECRET` — string acak minimal 32 karakter (sama dengan `CRON_SECRET` di server Next.js).

### Opsi B — Vercel Cron (jika hosting di Vercel)
Tambahkan di `vercel.json` dan pastikan header `Authorization: Bearer <CRON_SECRET>` terkonfigurasi:
```json
{
  "crons": [
    {
      "path": "/api/cron/reconcile-subscriptions",
      "schedule": "5 * * * *"
    }
  ]
}
```

### Opsi C — Supabase `pg_cron` (Langsung di PostgreSQL)
Jika mengaktifkan ekstensi `pg_cron` di Supabase Pro:
```sql
select cron.schedule(
  'nexapos-reconcile-subscriptions',
  '5 * * * *',
  $$select public.reconcile_all_subscriptions('pg_cron', gen_random_uuid()::text);$$
);
```

---

## 4. Backup & Disaster Recovery Checklist

| Item | Target / Kebijakan | Status |
|---|---|---|
| **Database Daily Backups** | Aktif di Supabase Pro (retensi minimal 7–30 hari) | `NEEDS CONFIGURATION` |
| **Point-in-Time Recovery (PITR)** | Aktifkan add-on PITR Supabase (RPO <= 5 menit) | `NEEDS CONFIGURATION` |
| **External Storage Backup** | Jadwalkan sync bucket `business-logos` ke S3/Cloudflare R2 mingguan | `NEEDS CONFIGURATION` |
| **Migration Recovery** | Seluruh 12 migration tersimpan terurut di `supabase/migrations/` | `PASS` |
| **Target RPO / RTO** | RPO <= 5 mnt (PITR) / <= 24 jam (Daily); RTO <= 60 mnt | Terdokumentasi |

### Prosedur Restore Drill (Hanya di Lingkungan Staging Terpisah!)
> **PERINGATAN**: Jangan pernah menjalankan restore atau `DROP` pada database production.

1. Buat project/branch **Staging** terpisah di Supabase.
2. Restore snapshot backup terbaru ke project Staging (atau jalankan seluruh 12 file di `supabase/migrations/` secara berurutan).
3. Jalankan suite verifikasi SQL (`BEGIN ... ROLLBACK`) terhadap Staging:
   - `supabase/tests/analytics_bi_test.sql`
   - `supabase/tests/ai_assistant_test.sql`
   - `supabase/tests/subscription_billing_test.sql`
   - `supabase/tests/phase13_hardening_test.sql`
4. Arahkan instance Next.js Staging ke Staging Supabase, lalu jalankan `npm run test:e2e`.
5. Catat durasi pemulihan (RTO aktual) dan hapus/pause project Staging setelah drill lulus.
