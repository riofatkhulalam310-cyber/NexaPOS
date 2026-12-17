# NexaPOS — Domain, DNS & HTTPS Configuration Guide

Panduan ini disiapkan tanpa mengasumsikan domain sudah dibeli dan tanpa melakukan perubahan DNS otomatis.

---

## 1. Struktur Domain yang Direkomendasikan
- **Staging**: `staging.<domain-anda>` (atau domain default `*.vercel.app` selama tahap staging awal).
- **Production**: `app.<domain-anda>` atau `<domain-anda>` (apex domain).

---

## 2. DNS Records (untuk Hosting Vercel)

Tambahkan record berikut di DNS provider Anda (Cloudflare, Namecheap, Route53, dll.) setelah domain terdaftar di **Vercel -> Project Settings -> Domains**:

| Tipe | Host / Name | Target / Value | Catatan |
|---|---|---|---|
| `CNAME` | `staging` | `cname.vercel-dns.com` | Untuk subdomain Staging (`staging.<domain-anda>`) |
| `CNAME` | `app` *(atau `www`)* | `cname.vercel-dns.com` | Untuk subdomain aplikasi Production |
| `A` | `@` *(apex domain)* | `76.76.21.21` | Hanya jika memakai root/apex domain (verifikasi IP terbaru yang ditampilkan Vercel Dashboard) |

> **Jika memakai Cloudflare DNS**: Selama verifikasi SSL awal di Vercel, set status proxy Cloudflare ke **DNS Only (awan abu-abu)** terlebih dahulu agar sertifikat Let's Encrypt terbit tanpa error.

---

## 3. HTTPS & Security Headers
- **Sertifikat TLS/HTTPS**: Diterbitkan dan diperpanjang otomatis oleh Vercel (Let's Encrypt) setelah propagasi DNS selesai.
- **Redirect HTTP -> HTTPS**: Aktif otomatis di Vercel.
- **Security Headers Aplikasi** (sudah terkonfigurasi di `next.config.ts`):
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`

---

## 4. Konfigurasi Supabase Auth URLs (Wajib Sinkron dengan Domain)

Buka **Supabase Dashboard -> Authentication -> URL Configuration**:

- **Site URL**:
  - Staging: `https://staging.<domain-anda>`
  - Production: `https://<domain-production-anda>`
- **Additional Redirect URLs**:
  - `https://staging.<domain-anda>/auth/callback`
  - `https://staging.<domain-anda>/auth/confirm`
  - `https://staging.<domain-anda>/reset-password`
  - *(Untuk Production, daftarkan pasangan URL domain production yang sama)*

---

## 5. Konfigurasi Midtrans Webhook URL (HTTPS Wajib)
- **Midtrans Sandbox (Staging)**: `https://staging.<domain-anda>/api/webhooks/midtrans`
- **Midtrans Production (Hanya setelah Go-Live)**: `https://<domain-production-anda>/api/webhooks/midtrans`
