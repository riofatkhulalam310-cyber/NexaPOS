# NexaPOS — Environment Variables Guide

Panduan pengelompokan seluruh environment variables NexaPOS. **Jangan pernah** menuliskan nilai secret ke repository Git atau membagikannya melalui chat.

---

## 1. Variabel Wajib (Staging & Production)

| Variable | Scope | Tujuan |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Public (Browser + Server) | URL HTTPS kanonis aplikasi untuk auth redirect & callback Midtrans (contoh: `https://staging.nexapos.app`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Public (Browser + Server) | URL project Supabase aktif |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` *(atau `NEXT_PUBLIC_SUPABASE_ANON_KEY`)* | Public (Browser + Server) | Key publik Supabase; isolasi data ditegakkan oleh PostgreSQL RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server Only** | Dipakai eksklusif di server untuk webhook Midtrans (`process_midtrans_webhook_event`), cron (`reconcile_all_subscriptions`), dan script backup storage |
| `CRON_SECRET` | **Server Only** | Token acak >= 32 karakter untuk otorisasi `POST /api/cron/reconcile-subscriptions` |
| `APP_BASE_URL` | **GitHub Actions Secret** | URL HTTPS aplikasi tujuan untuk workflow `.github/workflows/subscription-reconcile.yml` |

---

## 2. Variabel Midtrans — Mode Sandbox (Staging)

| Variable | Scope | Nilai Staging |
|---|---|---|
| `MIDTRANS_SERVER_KEY` | **Server Only** | Sandbox Server Key (`SB-Mid-server-...`) dari Midtrans Sandbox Dashboard |
| `MIDTRANS_CLIENT_KEY` | Server / Snap | Sandbox Client Key (`SB-Mid-client-...`) dari Midtrans Sandbox Dashboard |
| `MIDTRANS_IS_PRODUCTION` | **Server Only** | **`false`** (WAJIB `false` di lokal & Staging) |

---

## 3. Variabel Midtrans — Mode Production *(Jangan Aktifkan di Staging!)*

| Variable | Scope | Catatan |
|---|---|---|
| `MIDTRANS_SERVER_KEY` | **Server Only** | Production Server Key (`Mid-server-...`), hanya diisi setelah akun Midtrans Production disetujui & Staging lulus penuh |
| `MIDTRANS_CLIENT_KEY` | Server / Snap | Production Client Key (`Mid-client-...`) |
| `MIDTRANS_IS_PRODUCTION` | **Server Only** | `true` *(HANYA untuk environment Production setelah Go-Live disetujui)* |

---

## 4. Variabel Opsional

| Variable | Scope | Default | Tujuan |
|---|---|---|---|
| `OPENAI_API_KEY` | **Server Only** | *(kosong)* | Mengaktifkan narasi LLM pada AI Business Assistant; jika kosong, AI otomatis berjalan dalam **Data Engine Mode** langsung dari PostgreSQL |
| `OPENAI_MODEL` | **Server Only** | `gpt-4o-mini` | Model OpenAI yang digunakan |
| `AI_PROVIDER` | **Server Only** | `openai` | Abstraksi provider AI |
| `AI_REQUEST_TIMEOUT_MS` | **Server Only** | `20000` | Timeout panggilan provider AI (ms) |
| `AI_RATE_LIMIT_PER_HOUR` | **Server Only** | `30` | Batas permintaan AI per user per jam |
| `AI_TENANT_RATE_LIMIT_PER_HOUR` | **Server Only** | `150` | Batas permintaan AI per bisnis/tenant per jam |
| `E2E_TEST_EMAIL` / `E2E_TEST_PASSWORD` | **Lokal / CI Test Only** | *(kosong)* | Akun uji non-production untuk menjalankan `e2e/authenticated-flows.spec.ts` |

---

## Aturan Keamanan Wajib
1. **DILARANG** memberi prefix `NEXT_PUBLIC_` pada `SUPABASE_SERVICE_ROLE_KEY`, `MIDTRANS_SERVER_KEY`, `CRON_SECRET`, atau `OPENAI_API_KEY`.
2. Gunakan kunci yang berbeda antara environment **Staging** dan **Production**.
3. Rotasi `CRON_SECRET` secara berkala (minimal setiap 90 hari) secara serentak di Vercel dan GitHub Secrets.
