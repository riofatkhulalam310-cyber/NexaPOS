# Panduan Integrasi Supabase — NexaPOS

Dokumen ini berisi langkah manual penyiapan environment, penerapan migrasi SQL secara berurutan, konfigurasi Authentication Redirect URLs, checklist pengujian End-to-End, dan prosedur verifikasi isolasi Multi-Tenant RLS.

> **Keamanan:** Jangan pernah memasukkan file `.env.local` atau nilai API key/secret asli ke dalam Git, screenshot publik, atau log terminal.

---

## 1. Konfigurasi `.env.local`

File `.env.local` sudah dilindungi oleh `.gitignore` melalui pola `.env*.local`.

1. Salin template `.env.example` menjadi `.env.local`:
   ```powershell
   Copy-Item .env.example .env.local
   ```
2. Buka **Supabase Dashboard → Project Settings → API** lalu isi variabel berikut di `.env.local`:
   - `NEXT_PUBLIC_APP_URL` — `http://localhost:3000` (untuk lokal; ganti ke domain produksi saat deploy)
   - `NEXT_PUBLIC_SUPABASE_URL` — Project URL (`https://<project-ref>.supabase.co`)
   - **Pilih salah satu** public key berikut:
     - `NEXT_PUBLIC_SUPABASE_ANON_KEY` *(legacy anon key)*, **atau**
     - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` *(modern `sb_publishable_...` key — direkomendasikan)*
   - `SUPABASE_SERVICE_ROLE_KEY` — *(opsional untuk Tahap 3, khusus server-side admin/webhooks; jangan pernah diprefix `NEXT_PUBLIC_`)*

---

## 2. Urutan Penerapan Migration di Supabase SQL Editor

Terapkan kedua file migrasi **secara berurutan** (jangan dibalik dan jangan jalankan ulang file yang sudah berhasil diterapkan):

### Langkah 1 — Fondasi Multi-Tenant
1. Buka **Supabase Dashboard → SQL Editor → New Query**.
2. Salin seluruh isi file:
   `supabase/migrations/20261216000000_multi_tenant_foundation.sql`
3. Klik **Run** dan pastikan muncul pesan **Success (No rows returned)**.
4. Yang dibuat: enum `business_type` & `member_status`, tabel `profiles`, `businesses`, `branches`, `permissions`, `roles`, `role_permissions`, `business_members`, `member_branches`, helper RLS (`is_business_member`, `has_permission`), seed 12 permission dasar, serta trigger `handle_new_user`.

### Langkah 2 — Schema Auth, Onboarding & Hardened RLS
1. Buka tab query baru di **SQL Editor → New Query**.
2. Salin seluruh isi file:
   `supabase/migrations/20261216000001_auth_onboarding_schema.sql`
3. Klik **Run** dan pastikan muncul pesan **Success**.
4. Yang diperbarui/dibuat:
   - Kolom `profiles.email` + trigger `handle_new_user()` anti-gagal (`exception when others`) + proteksi `profiles.email` dari client `UPDATE`.
   - Kolom `businesses.email`, `phone`, `address`.
   - Kolom `business_members.role` yang otomatis disinkronkan oleh trigger `sync_member_role_key()`.
   - Tabel `business_settings` (`JSONB`) dengan RLS khusus Owner.
   - Helper `is_business_owner()`, proteksi anti self-role escalation pada `business_members`, dan RPC atomik `create_business(...)`.

### Verifikasi Cepat Setelah Migrasi
Jalankan query baca berikut di SQL Editor untuk memastikan seluruh tabel dan RLS aktif:
```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
```
Pastikan seluruh tabel (`branches`, `business_members`, `business_settings`, `businesses`, `member_branches`, `permissions`, `profiles`, `role_permissions`, `roles`) menampilkan `rowsecurity = true`.

---

## 3. Konfigurasi Authentication Redirect URLs

Buka **Supabase Dashboard → Authentication → URL Configuration**, lalu atur:

- **Site URL**:
  - Lokal: `http://localhost:3000`
  - Produksi: `https://<domain-anda>`
- **Redirect URLs** (tambahkan seluruh pola berikut):
  - `http://localhost:3000/auth/callback`
  - `http://localhost:3000/auth/callback**`
  - `http://localhost:3000/auth/confirm`
  - `http://localhost:3000/auth/confirm**`
  - `http://localhost:3000/reset-password`

> **Catatan Email Provider:** Pada **Authentication → Providers → Email**, pastikan **Enable Email provider** aktif. Untuk pengujian lokal cepat tanpa menunggu SMTP, Anda dapat menonaktifkan sementara *Confirm email* (atau memeriksa email di Inbox / Inbucket).

---

## 4. Checklist Pengujian End-to-End (Manual via `npm run dev`)

Jalankan `npm run dev`, lalu uji secara berurutan menggunakan akun uji terpisah:

- [ ] **Akses Tanpa Login**: Buka `/dashboard` dan `/onboarding` pada jendela Incognito → keduanya otomatis redirect ke `/login?next=...`.
- [ ] **Register (`/register`)**: Daftar akun baru (`owner1@example.com`). Pastikan baris baru terbuat di `auth.users` dan `public.profiles`.
- [ ] **Onboarding (`/onboarding`)**:
  - [ ] Step 1 (*Let's Set Up Your Business*): Lengkapi/verifikasi nama pemilik.
  - [ ] Step 2: Isi nama bisnis, pilih 1 dari 9 kategori, email, telepon, alamat.
  - [ ] Uji **Resume Draft**: Refresh browser di Step 2/3 → pastikan draf tetap tersimpan dan dapat dilanjutkan.
  - [ ] Step 3: Pilih Currency (`IDR`) & Timezone (`Asia/Jakarta`), logo opsional.
  - [ ] Step 4: Konfirmasi ringkasan → klik **Buat Ruang Kerja Bisnis** → redirect otomatis ke `/dashboard`.
  - [ ] Verifikasi di **Table Editor**: baris baru terbuat pada `businesses`, `business_members` (`role = 'owner'`), `branches` (`MAIN`), `roles` (4 system roles), dan `business_settings`.
- [ ] **Dashboard (`/dashboard`)**: Menampilkan nama bisnis, kategori, role `Owner`, cabang utama, daftar permission, dan kartu **Profil Pengguna**.
- [ ] **Update Profil**: Ubah nama/telepon di kartu Profil Pengguna → klik **Simpan Profil** → refresh halaman dan pastikan perubahan tersimpan di `public.profiles`.
- [ ] **Logout**: Klik tombol **Logout** → konfirmasi pada dialog → redirect ke `/login` dan akses ulang `/dashboard` ditolak (redirect ke `/login`).
- [ ] **Login (`/login`)**: Masuk kembali dengan akun yang baru dibuat → langsung masuk ke `/dashboard` tanpa diminta onboarding ulang.
- [ ] **Forgot Password & Reset Password**: Klik *Forgot password?* di `/login`, kirim email reset, buka tautan dari email (`/auth/callback?next=/reset-password`), atur kata sandi baru di `/reset-password`, lalu login menggunakan kata sandi baru.

---

## 5. Prosedur Pengujian RLS Antar-Tenant

### A. Pengujian Otomatis di SQL Editor (Tanpa Meninggalkan Data Uji)
1. Buka **Supabase Dashboard → SQL Editor → New Query**.
2. Salin seluruh isi file:
   `supabase/tests/rls_isolation_test.sql`
3. Klik **Run**.
4. Karena dibungkus `BEGIN ... ROLLBACK`, skrip ini aman dijalankan berulang kali dan tidak menyisakan data uji.
5. **Hasil yang Diharapkan**: Muncul pesan NOTICE:
   `ALL RLS & MULTI-TENANT AUTHORIZATION TESTS PASSED!`
   Yang diuji secara otomatis:
   - Auto-create `profiles` untuk 3 user uji.
   - Owner B tidak dapat membaca `businesses` maupun `business_settings` milik Owner A.
   - Owner B diblokir saat mencoba self-insert ke `business_members` milik Business A.
   - Staff A (`cashier`) dapat membaca Business A, tetapi gagal mengubah `businesses`, gagal mengubah `business_settings`, dan gagal menaikkan role dirinya sendiri menjadi `owner`.
   - Owner A berhasil mengubah `businesses` dan `business_settings` miliknya sendiri.

### B. Pengujian Lintas Tenant via Aplikasi (2 Browser / Incognito)
1. Buat akun kedua (`owner2@example.com`) di jendela Incognito terpisah dan selesaikan onboarding untuk **Bisnis B**.
2. Pastikan Dashboard Akun 2 hanya menampilkan **Bisnis B** dan tidak pernah menampilkan data **Bisnis A**.
3. Coba panggil switch bisnis atau ubah cookie `nexapos_business_id` di DevTools menjadi UUID milik **Bisnis A** lalu refresh `/dashboard` → server tetap mengabaikan UUID tersebut dan hanya me-render **Bisnis B** karena RLS memfilter keanggotaan di level PostgreSQL.
