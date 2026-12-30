# Tenders — Deployment Guide

## Architecture

| Component | Bind | Note |
|-----------|------|------|
| Backend (FastAPI / Uvicorn) | 127.0.0.1:8100 | TZ=Asia/Kolkata |
| Frontend (Next.js) | 127.0.0.1:3100 | — |
| Nginx (reverse proxy) | 0.0.0.0:80,443 | Routes by path prefix |
| PostgreSQL | localhost:5432 | Separate `TENDER_DB` |

Nginx routes `/api/*`, `/auth/*`, `/users/*`, `/login`, `/health` to the backend and everything else to the frontend.

---

## Prerequisites

- Ubuntu 22.04 LTS EC2 instance (t3.small or larger)
- Python 3.11+, Node.js 20 LTS, Nginx, PostgreSQL 15, Certbot
- Domain pointing to your EC2 public IP

---

## 1. Server prep

```bash
sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y nginx postgresql postgresql-contrib python3.11 python3.11-venv python3-pip nodejs npm certbot python3-certbot-nginx
```

---

## 2. Create the system user and directory structure

```bash
sudo useradd -r -m -s /bin/bash tenders
sudo mkdir -p /opt/tenders
sudo chown -R tenders:tenders /opt/tenders
```

---

## 3. Clone and place the code

```bash
sudo -u tenders bash -c "
  git clone https://github.com/RiteshKumar99812/Tenders.git /opt/tenders/app
  cp -r /opt/tenders/app/backend /opt/tenders/backend
  cp -r /opt/tenders/app/frontend /opt/tenders/frontend
"
```

---

## 4. Database setup

```bash
sudo -u postgres psql -c "CREATE USER tenders_user WITH PASSWORD 'STRONG_PASSWORD_HERE';"
sudo -u postgres psql -c "CREATE DATABASE TENDER_DB OWNER tenders_user;"
```

---

## 5. Backend .env

```bash
sudo -u tenders cp /opt/tenders/backend/.env.example /opt/tenders/backend/.env
sudo -u tenders nano /opt/tenders/backend/.env
```

Set at minimum:
- `DATABASE_HOSTNAME=localhost`
- `DATABASE_PORT=5432`
- `DATABASE_USERNAME=tenders_user`
- `DATABASE_PASSWORD=STRONG_PASSWORD_HERE`
- `DATABASE_NAME=TENDER_DB`
- `SECRET_KEY=` (generate: `python3 -c "import secrets; print(secrets.token_hex(32))"`)
- `FRONTEND_URL=https://YOUR_DOMAIN`
- `BACKEND_URL=https://YOUR_DOMAIN`
- `ENV=production`
- `SEED_DEMO=false`
- SMTP settings for email
- `GEMINI_API_KEY=` or `GROQ_API_KEY=`

---

## 6. Backend Python environment and migrations

```bash
sudo -u tenders bash -c "
  cd /opt/tenders/backend
  python3.11 -m venv /opt/tenders/venv
  /opt/tenders/venv/bin/pip install -r requirements.txt
  /opt/tenders/venv/bin/alembic upgrade head
"
```

---

## 7. Create the first officer account

```bash
sudo -u tenders bash -c "
  cd /opt/tenders/backend
  source /opt/tenders/venv/bin/activate
  OFFICER_PASSWORD='CHANGE_ME' python scripts/create_officer.py \
    --email officer@youragency.gov.in \
    --name 'Admin Officer' \
    --department 'Procurement' \
    --officer-id 'OFC001'
"
```

---

## 8. Frontend .env.local

```bash
sudo -u tenders bash -c "
  cat > /opt/tenders/frontend/.env.local <<EOF
NEXT_PUBLIC_API_URL=https://YOUR_DOMAIN
NEXT_PUBLIC_RECAPTCHA_SITE_KEY=YOUR_RECAPTCHA_SITE_KEY
EOF
"
```

---

## 9. Frontend build

```bash
sudo -u tenders bash -c "
  cd /opt/tenders/frontend
  npm ci
  npm run build
"
```

---

## 10. File storage directory

```bash
sudo -u tenders mkdir -p /opt/tenders/backend/storage
```

---

## 11. Install systemd services

```bash
sudo cp /opt/tenders/app/deploy/tenders-backend.service /etc/systemd/system/
sudo cp /opt/tenders/app/deploy/tenders-frontend.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable tenders-backend tenders-frontend
sudo systemctl start tenders-backend tenders-frontend
sudo systemctl status tenders-backend tenders-frontend
```

---

## 12. Nginx configuration

```bash
sudo cp /opt/tenders/app/deploy/tenders.nginx.conf /etc/nginx/sites-available/tenders
sed -i 's/YOUR_DOMAIN_HERE/YOUR_DOMAIN/g' /etc/nginx/sites-available/tenders
sudo ln -s /etc/nginx/sites-available/tenders /etc/nginx/sites-enabled/tenders
sudo nginx -t && sudo systemctl reload nginx
```

---

## 13. HTTPS with Certbot

```bash
sudo certbot --nginx -d YOUR_DOMAIN --non-interactive --agree-tos -m admin@YOUR_DOMAIN
sudo systemctl reload nginx
```

---

## 14. Backups

Add to crontab (`sudo crontab -e`):

```
0 2 * * * pg_dump -U tenders_user TENDER_DB | gzip > /backups/tenders_$(date +\%Y\%m\%d).sql.gz
```

---

## Ports summary

| Port | Service | Exposed |
|------|---------|---------|
| 80 | Nginx (HTTP → HTTPS redirect) | Public |
| 443 | Nginx (HTTPS proxy) | Public |
| 8100 | FastAPI backend | localhost only |
| 3100 | Next.js frontend | localhost only |
| 5432 | PostgreSQL | localhost only |

---

## Verification after deploy

```bash
curl https://YOUR_DOMAIN/health
curl https://YOUR_DOMAIN/api/analytics/public-stats
```

Both should return JSON `{"status": "healthy"}` and stats respectively.

---

## Troubleshooting

```bash
sudo journalctl -u tenders-backend -f
sudo journalctl -u tenders-frontend -f
sudo nginx -t
```
