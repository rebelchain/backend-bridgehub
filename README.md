# BridgeHub Spaces backend API

REST API for the BridgeHub coworking space booking and management platform. Built with Node.js, Express, Prisma ORM, and PostgreSQL, packaged for Docker Compose deployment on a 1 GB RAM VPS.

- **Live base API:** `https://bridgehubspaces.duckdns.org/v1`
- **Swagger UI:** `https://bridgehubspaces.duckdns.org/v1/docs`
- **OpenAPI JSON (Postman import):** `https://bridgehubspaces.duckdns.org/v1/docs/openapi.json`
- **Health readiness probe:** `https://bridgehubspaces.duckdns.org/v1/health/ready`

## Architecture overview

- **Security middleware:** `trust proxy`, `X-Request-Id` correlation headers, Helmet security headers, strict CORS origin whitelist, 100 KB JSON body limit, global/auth/sensitive rate limiters, and Joi validation with `stripUnknown`.
- **Stateful authentication:** 15-minute JWT access tokens paired with 7-day opaque refresh tokens stored as SHA-256 hashes in PostgreSQL with `familyId` rotation and reuse detection. Public registration blocks the `ADMIN` role.
- **Space approval workflow:** Vendor submissions start as `PENDING` and require `ADMIN` approval (`APPROVED` or `REJECTED` with reason) before appearing in the public catalog.
- **Concurrency-safe reservations:** `POST /v1/reservations` acquires a transaction-scoped PostgreSQL advisory lock (`pg_advisory_xact_lock(hashtext(spaceId))`) to prevent concurrent double-booking, holding slots for 15 minutes (`PENDING_PAYMENT`).
- **Simulated payment and webhooks:** `POST /v1/payments/webhook` verifies `X-Webhook-Signature` (HMAC-SHA256 via `crypto.timingSafeEqual`) and supports idempotent replays. Settled `PAID` payments automatically mark reservations `CONFIRMED` and trigger SMTP confirmation emails.
- **Observability and audit trail:** Structured JSON logging in production, `/v1/health` and `/v1/health/ready` probes, parallel Admin/Vendor analytics, and an Admin `GET /v1/audit-logs` viewer.

## Tech stack

- **Runtime:** Node.js 20 Alpine
- **Framework:** Express 4, Passport JWT, Joi, Winston, Morgan
- **Database:** PostgreSQL 16 Alpine with Prisma 5 ORM
- **Documentation:** Swagger UI & OpenAPI 3.0 (`swagger-jsdoc`)
- **Deployment:** Docker Compose (`postgres` + `api` bound to `127.0.0.1:5000`, optional Caddy profile, host Nginx SSL)

## Local development

```bash
git clone https://github.com/rebelchain/backend-bridgehub.git
cd backend-bridgehub
npm install
cp .env.example .env
```

Start a local PostgreSQL 16 container:

```bash
docker run -d --name bridgehub-pg \
  -e POSTGRES_USER=bridgehub \
  -e POSTGRES_PASSWORD=devpassword123 \
  -e POSTGRES_DB=bridgehub \
  -p 5432:5432 \
  postgres:16-alpine
```

Sync schema, seed demo data, and start the dev server:

```bash
npx prisma generate
npx prisma db push
npm run seed
npm run dev
```

## Demo seed accounts

Created idempotently by `npm run seed` (passwords can be overridden via `SEED_ADMIN_PASSWORD`, `SEED_VENDOR_PASSWORD`, and `SEED_CUSTOMER_PASSWORD`):

| Role | Email | Default password |
| :--- | :--- | :--- |
| `ADMIN` | `admin@bridgehub.id` | `Admin1234!` |
| `VENDOR` | `vendor@bridgehub.id` | `Vendor1234!` |
| `CUSTOMER` | `customer@bridgehub.id` | `Customer1234!` |

## Testing guide

### Automated test suite and lint

```bash
npm test
npm run lint
```

The test suite covers privilege escalation blocking, refresh token rotation and reuse detection, password hash stripping, space approval RBAC, hourly availability slots, anti-IDOR reservation guards, HMAC webhook verification, idempotency replay, dashboard RBAC, and OpenAPI contract validation.

### Manual testing with Swagger UI or Postman

1. Open `https://bridgehubspaces.duckdns.org/v1/docs` (or `http://localhost:5000/v1/docs`).
2. For Postman, click **Import** and paste `https://bridgehubspaces.duckdns.org/v1/docs/openapi.json`.
3. Call `POST /v1/auth/login` with one of the seed accounts, copy `data.tokens.access.token`, and authorize with Bearer token.
4. Test the full flow:
   - `GET /v1/spaces` (returns only `APPROVED` spaces)
   - `GET /v1/spaces/:spaceId/availability?date=2028-06-15` (returns hourly slots)
   - `POST /v1/reservations` (creates 15-minute `PENDING_PAYMENT` hold + `Payment`)
   - `POST /v1/payments/:paymentId/simulate` (marks `PAID` and auto-confirms reservation)
   - `GET /v1/audit-logs` as `ADMIN` (inspect security and business trail)

## Production deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the complete 1 GB RAM VPS setup, Docker Compose commands, firewall rules, and daily `pg_dump` backup cron job.
