# Production deployment runbook (1 GB RAM VPS)

This runbook deploys the BridgeHub Spaces backend using Docker Compose with PostgreSQL 16 Alpine, Node.js 20 Alpine, and Caddy 2 (automatic Let's Encrypt HTTPS).

## 1. Prepare VPS swapfile (required for 1 GB RAM)

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h
```

## 2. Firewall and DNS

- Point your domain (`bridgehubspaces.duckdns.org`) to the VPS public IP.
- Allow only ports `22` (SSH), `80` (HTTP for ACME challenge), and `443` (HTTPS) in Oracle Cloud VCN Security Lists and Ubuntu `ufw`.
- Never expose port `5432` or `5000` publicly; both services stay inside `bridgehub_internal`.

## 3. Configure production environment

```bash
git clone https://github.com/rebelchain/backend-bridgehub.git
cd backend-bridgehub
cp .env.example .env
```

Generate strong secrets and fill `.env`:

```bash
openssl rand -hex 32   # Use for JWT_SECRET
openssl rand -hex 32   # Use for PAYMENT_WEBHOOK_SECRET
openssl rand -hex 24   # Use for POSTGRES_PASSWORD
```

Set `FRONTEND_URL`, `CORS_ORIGINS`, `API_DOMAIN`, and real SMTP credentials in `.env`.

## 4. Build, start, and sync database

### Shared VPS with existing host Nginx (recommended if Nginx hosts other sites)

Default `docker compose up -d --build` starts **only** `postgres` and `api` (bound strictly to `127.0.0.1:5000`, never exposed publicly). Keep your existing Nginx and PM2 bots untouched, and point your Nginx site block (`backend-coworking`) to `http://127.0.0.1:5000`.

```bash
docker compose up -d --build
docker compose exec api npx prisma db push
docker compose exec api npm run seed
```

### Dedicated VPS with Caddy Auto-SSL (only if port 80/443 are unused)

```bash
docker compose --profile caddy up -d --build
docker compose exec api npx prisma db push
docker compose exec api npm run seed
```

## 5. Verify live health and memory footprint

```bash
docker compose ps
docker stats --no-stream
curl -i https://bridgehubspaces.duckdns.org/v1/health/ready
```

## 6. Daily automated PostgreSQL backup (cron)

Create `/opt/backups` and add a daily 02:00 UTC backup keeping 7 days of compressed dumps:

```bash
sudo mkdir -p /opt/backups && sudo chown $USER:$USER /opt/backups
crontab -e
```

Add this line (adjust the repository path if needed):

```cron
0 2 * * * docker exec bridgehub-postgres pg_dump -U bridgehub bridgehub | gzip > /opt/backups/bridgehub-$(date +\%F).sql.gz && find /opt/backups -name 'bridgehub-*.sql.gz' -mtime +7 -delete
```
