# BridgeHub Spaces backend API

[English version](README.en.md)

REST API untuk platform booking dan manajemen coworking space **BridgeHub Spaces**. Dibangun menggunakan Node.js, Express, Prisma ORM, dan PostgreSQL, serta dioptimalkan untuk deployment Docker Compose pada VPS 1 GB RAM.

- **Live base API:** `https://bridgehubspaces.duckdns.org/v1`
- **Swagger UI:** `https://bridgehubspaces.duckdns.org/v1/docs`
- **OpenAPI JSON (import Postman):** `https://bridgehubspaces.duckdns.org/v1/docs/openapi.json`
- **Health readiness probe:** `https://bridgehubspaces.duckdns.org/v1/health/ready`

## Arsitektur dan keamanan utama

- **Hardening middleware:** `trust proxy`, header korelasi `X-Request-Id`, Helmet security headers, strict CORS whitelist, batas payload JSON 100 KB, rate limiter (global, auth, dan endpoint sensitif), serta validasi Joi dengan `stripUnknown`.
- **Autentikasi stateful:** Access token JWT 15 menit yang dipasangkan dengan opaque refresh token 7 hari (disimpan sebagai hash SHA-256 di PostgreSQL) dengan rotasi `familyId` dan deteksi penggunaan ulang (*reuse detection*). Registrasi publik memblokir role `ADMIN`.
- **Alur persetujuan space:** Pengajuan space dari Vendor otomatis berstatus `PENDING` dan wajib disetujui Admin (`APPROVED` atau `REJECTED` beserta alasan) sebelum tampil di katalog publik.
- **Reservasi anti double-booking:** `POST /v1/reservations` menggunakan PostgreSQL advisory lock per transaksi (`pg_advisory_xact_lock(hashtext(spaceId))`) untuk mencegah bentrok jadwal paralel, dengan masa hold pembayaran 15 menit (`PENDING_PAYMENT`).
- **Simulasi pembayaran dan webhook:** `POST /v1/payments/webhook` memverifikasi `X-Webhook-Signature` (HMAC-SHA256 menggunakan `crypto.timingSafeEqual`) serta mendukung idempotent replay. Pembayaran `PAID` otomatis mengubah reservasi menjadi `CONFIRMED` dan mengirim email konfirmasi SMTP.
- **Observabilitas dan audit trail:** Structured JSON logging di production, endpoint `/v1/health` dan `/v1/health/ready`, analitik paralel untuk Admin dan Vendor, serta endpoint `GET /v1/audit-logs` khusus Admin.

## Tech stack

- **Runtime:** Node.js 20 Alpine
- **Framework:** Express 4, Passport JWT, Joi, Winston, Morgan
- **Database:** PostgreSQL 16 Alpine dengan Prisma 5 ORM
- **Dokumentasi:** Swagger UI & OpenAPI 3.0 (`swagger-jsdoc`)
- **Deployment:** Docker Compose (`postgres` + `api` pada `127.0.0.1:5000`, profil Caddy opsional, Nginx SSL host)

## Pengembangan lokal

```bash
git clone https://github.com/rebelchain/backend-bridgehub.git
cd backend-bridgehub
npm install
cp .env.example .env
```

Jalankan container PostgreSQL 16 lokal:

```bash
docker run -d --name bridgehub-pg \
  -e POSTGRES_USER=bridgehub \
  -e POSTGRES_PASSWORD=devpassword123 \
  -e POSTGRES_DB=bridgehub \
  -p 5432:5432 \
  postgres:16-alpine
```

Sinkronkan schema, jalankan seed data demo, dan nyalakan server dev:

```bash
npx prisma generate
npx prisma db push
npm run seed
npm run dev
```

## Akun demo seed

Dibuat secara idempotent melalui `npm run seed` (password dapat diubah melalui env `SEED_ADMIN_PASSWORD`, `SEED_VENDOR_PASSWORD`, dan `SEED_CUSTOMER_PASSWORD`):

| Role | Email | Password default |
| :--- | :--- | :--- |
| `ADMIN` | `admin@bridgehub.id` | `Admin1234!` |
| `VENDOR` | `vendor@bridgehub.id` | `Vendor1234!` |
| `CUSTOMER` | `customer@bridgehub.id` | `Customer1234!` |

## Panduan testing

### Automated test suite dan lint

```bash
npm test
npm run lint
```

Test suite mencakup pemblokiran privilege escalation (`ADMIN` register), rotasi dan deteksi reuse refresh token, sanitasi hash password, RBAC approval space, kalkulasi slot ketersediaan per jam, proteksi anti-IDOR reservasi, verifikasi signature HMAC webhook, idempotency replay, RBAC dashboard, dan validasi kontrak OpenAPI.

### Testing manual via Swagger UI atau Postman

1. Buka `https://bridgehubspaces.duckdns.org/v1/docs` (atau `http://localhost:5000/v1/docs`).
2. Di Postman, klik **Import** lalu masukkan URL `https://bridgehubspaces.duckdns.org/v1/docs/openapi.json`.
3. Panggil `POST /v1/auth/login` dengan akun seed, salin `data.tokens.access.token`, lalu masukkan ke tombol **Authorize** (Bearer token).
4. Uji alur end-to-end:
   - `GET /v1/spaces` (hanya mengembalikan space `APPROVED`)
   - `GET /v1/spaces/:spaceId/availability?date=2028-06-15` (menampilkan slot jam real-time)
   - `POST /v1/reservations` (membuat hold `PENDING_PAYMENT` 15 menit + record `Payment`)
   - `POST /v1/payments/:paymentId/simulate` (mengubah status menjadi `PAID` dan auto-`CONFIRMED`)
   - `GET /v1/audit-logs` sebagai `ADMIN` (melihat jejak audit keamanan dan transaksi)

## Deployment production

Lihat [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) untuk panduan lengkap setup VPS 1 GB RAM, perintah Docker Compose, aturan firewall, dan cron backup `pg_dump` harian.
