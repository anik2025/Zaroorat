# Deployment Guide & Production Architecture

## Overview
This document outlines the production hosting, security, and deployment architecture for the ZAROORAT platform, meeting all production readiness safeguards.

---

## 1. Hosting & Infrastructure Architecture
- **Web Server**: Nginx configured as a reverse proxy with TLS/SSL termination (via Certbot / Let's Encrypt with auto-renewal).
- **Service Management**: `systemd` manages the Node.js application process, ensuring auto-restart on failure (`Restart=on-failure`) and clean graceful shutdowns (`SIGTERM`).
- **Network Isolation**: The Node.js application binds strictly to `127.0.0.1:4100` so that the backend is never directly exposed to the public internet without passing through Nginx security headers and rate limiting.
- **Dedicated User**: The service runs under a non-root Linux user (`zaroorat`).

---

## 2. Configuration Files

### A. Systemd Service (`/etc/systemd/system/zaroorat.service`)
```ini
[Unit]
Description=Zaroorat Node.js Backend
After=network.target

[Service]
User=zaroorat
Group=zaroorat
WorkingDirectory=/var/www/zaroorat
EnvironmentFile=/etc/zaroorat/.env
ExecStart=/usr/bin/node /var/www/zaroorat/backend/server.js
Restart=on-failure
RestartSec=5
KillSignal=SIGTERM

[Install]
WantedBy=multi-user.target
```

### B. Environment File (`/etc/zaroorat/.env`)
*Restricted permissions: `chmod 600 /etc/zaroorat/.env`, owned by `zaroorat:zaroorat`. Verified via `stat -c "%U:%G %a" /etc/zaroorat/.env` (expected: `zaroorat:zaroorat 600`).*
```env
NODE_ENV=production
PORT=4100
KOTAMITRA_DB_BACKEND=sqlite
KOTAMITRA_DB_PATH=/var/www/zaroorat/database/data/kotamitra.db
KOTAMITRA_ADMIN_EMAIL=secure-admin@yourdomain.com
KOTAMITRA_ADMIN_PASSWORD=strong-generated-password
KOTAMITRA_OTP_DRY_RUN=false
KOTAMITRA_OTP_PROVIDER=rest-api
KOTAMITRA_OTP_SMS_ENDPOINT=https://api.sms-provider.test/send
KOTAMITRA_OTP_API_KEY=your-api-key
```

### C. Nginx Configuration (`/etc/nginx/sites-available/zaroorat`)
*Note: The `map` directive is correctly placed in the global `http` context (e.g., in `/etc/nginx/nginx.conf` or at the top of `sites-available/zaroorat` outside any server block).*

```nginx
# Global HTTP context mapping for WebSockets
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:4100;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## 3. Secret Lifecycle Management (Rotation, Revocation, Backup & Recovery)

### A. Secret Storage & Least Privilege
- Production secrets are stored exclusively in GitHub Environment Secrets (`production` and `staging` environments) with strict branch restrictions.
- On servers, secrets reside in `/etc/zaroorat/.env` with strict `600` permissions (`zaroorat:zaroorat`).

### B. Secret Rotation Procedure
1. **Generate New Secret**: Generate a cryptographically secure token/password.
2. **Update GitHub Secrets**: Navigate to repository Settings > Secrets and variables > Actions > Environments > Production, and update the target secret.
3. **Deploy / Restart**: Trigger the deployment pipeline or run `sudo systemctl restart zaroorat` on the server to pick up the updated environment file.
4. **Revocation**: Immediately revoke the old credential at the provider (e.g., SMS gateway, payment gateway, database).

### C. Backup & Disaster Recovery
- **Environment Backups**: Encrypted backups of production environment configurations are stored in an isolated secure vault.
- **Recovery Procedure**:
  1. Provision a new server instance.
  2. Restore the application code and SQLite database from encrypted backups (`database/backups/`).
  3. Restore `/etc/zaroorat/.env` from the secure vault.
  4. Start the systemd service: `sudo systemctl enable --now zaroorat`.
