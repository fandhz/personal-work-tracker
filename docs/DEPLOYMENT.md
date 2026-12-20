# Deployment guide

> Domain di Cloudflare? Ikuti [DEPLOY-VPS-CLOUDFLARE.md](DEPLOY-VPS-CLOUDFLARE.md) (Bahasa Indonesia), which uses a Cloudflare Origin Certificate and real-IP forwarding instead of certbot.

This guide deploys the tracker on a Linux VPS (Ubuntu 22.04/24.04 or Debian 12) behind Nginx with a free Let's Encrypt certificate. The same `docker compose` setup also runs on any machine with Docker, including Windows and macOS.

## 1. Server prerequisites

```bash
# Docker Engine + Compose plugin
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER   # log out and back in

# Nginx + certbot (only for HTTPS with a domain)
sudo apt install -y nginx certbot

# Firewall: SSH + HTTP/HTTPS only (the app port stays private behind Nginx)
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
```

Point your domain's DNS **A record** (e.g. `tracker.example.com`) at the server IP.

## 2. Get the code and configure

```bash
git clone <your-repo> work-tracker   # or copy the folder with scp/rsync
cd work-tracker
cp .env.example .env
nano .env
```

Set at least:

```ini
POSTGRES_PASSWORD=<long random, letters/digits/-/_ only>
AUTH_SECRET=<output of: openssl rand -base64 48>
ADMIN_EMAIL=you@yourdomain.com # a REAL inbox: sign-in codes are emailed here
ADMIN_PASSWORD=<your login password, 12+ chars>
APP_BIND_ADDRESS=127.0.0.1     # only Nginx can reach the app (default)
SECURE_COOKIES=true            # cookies only over HTTPS (default)
SEED_SAMPLE_DATA=false         # start empty (default)

# SMTP for the sign-in verification code (required while LOGIN_EMAIL_CODE=true)
SMTP_HOST=smtp.yourprovider.com
SMTP_PORT=587                  # 465 + SMTP_SECURE=true for implicit TLS
SMTP_SECURE=false              # false = STARTTLS (enforced)
SMTP_USER=<smtp username>
SMTP_PASS=<smtp password / app password>
SMTP_FROM=Work Tracker <no-reply@yourdomain.com>
```

Protect the file: `chmod 600 .env`.

### Email verification code at sign-in

After the password is accepted, the app emails a 6-digit code to the account's email and only then
issues the session. The code is valid for `LOGIN_CODE_TTL_MINUTES` (10), allows 5 attempts, and can be
re-sent after 60 seconds (max 5 times per sign-in). In production the app refuses to sign in if SMTP is
missing, so configure SMTP before the first login.

| Provider | Settings |
|---|---|
| Gmail / Google Workspace | `SMTP_HOST=smtp.gmail.com SMTP_PORT=465 SMTP_SECURE=true`, `SMTP_USER` = the address, `SMTP_PASS` = an [app password](https://myaccount.google.com/apppasswords) (needs 2-step verification) |
| Brevo, Mailgun, Amazon SES, Postmark… | host/user/password from the provider dashboard, `SMTP_PORT=587 SMTP_SECURE=false`; verify your sender domain (SPF/DKIM) so codes do not land in spam |

Test delivery after start: open the site, sign in, and watch `docker compose logs -f app` for
`Email sent` (or an SMTP error). To turn the code off (not recommended) set `LOGIN_EMAIL_CODE=false`.

Locked out (mail broken)? Set `LOGIN_EMAIL_CODE=false`, `docker compose up -d`, sign in, fix SMTP, set it back to `true`.

## 3. Start the stack

```bash
docker compose up -d --build
docker compose ps                 # app and db should be "healthy"
docker compose logs -f app        # migrations → seed → "Ready"
curl http://127.0.0.1:3000/api/health
```

## 4. Nginx + HTTPS

```bash
sudo cp deploy/nginx/work-tracker.conf /etc/nginx/sites-available/work-tracker.conf
sudo sed -i 's/tracker.example.com/YOUR.DOMAIN/g' /etc/nginx/sites-available/work-tracker.conf
sudo ln -s /etc/nginx/sites-available/work-tracker.conf /etc/nginx/sites-enabled/
```

The config references certificate files that don't exist yet. Obtain them first:

```bash
# 1. temporarily comment out the `listen 443` server block, then:
sudo nginx -t && sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/html -d YOUR.DOMAIN
# 2. uncomment the 443 block again
sudo nginx -t && sudo systemctl reload nginx
```

`certbot` installs a timer that renews certificates automatically. Check it with `sudo certbot renew --dry-run`, and add `--deploy-hook "systemctl reload nginx"` if you want Nginx to pick up renewals immediately.

Open `https://YOUR.DOMAIN` and sign in.

> Without a domain you can skip Nginx: set `APP_BIND_ADDRESS=0.0.0.0`, `SECURE_COOKIES=false` and `TRUST_PROXY=false`, open port 3000 in the firewall and use `http://SERVER_IP:3000`. Traffic, including your password, is then unencrypted, so only do this on a trusted network or VPN.

## 5. Updating

```bash
cd work-tracker
./scripts/backup.sh               # always back up first
git pull                          # or copy the new files
docker compose up -d --build      # migrations run automatically on start
docker image prune -f
```

## 6. Backups

- **Automatic:** the `db-backup` service writes `backups/auto-*.dump` every `BACKUP_INTERVAL_HOURS` (default 24) and deletes dumps older than `BACKUP_RETENTION_DAYS` (default 14).
- **Manual (DB + attachments):** `./scripts/backup.sh` writes `backups/manual-<timestamp>/`.
- **Off-site:** copy `backups/` to another machine or to object storage, for example with a nightly cron job:
  `0 3 * * * rsync -a /home/me/work-tracker/backups/ backup-host:/srv/work-tracker/`

Restore (stops the app, replaces all data, starts it again):

```bash
./scripts/restore.sh backups/manual-20270115-030000
./scripts/restore.sh backups/auto-20270115-030000.dump   # database only
```

## 7. Operations cheat-sheet

| Task | Command |
|---|---|
| Status / health | `docker compose ps` |
| Logs | `docker compose logs -f app` |
| Restart | `docker compose restart app` |
| Stop (keeps data) | `docker compose down` |
| Reset forgotten password | set `ADMIN_RESET_PASSWORD=true` and a new `ADMIN_PASSWORD` in `.env`, `docker compose up -d`, then set it back to `false` |
| Database shell | `docker compose exec db sh -c 'psql -U "$POSTGRES_USER" "$POSTGRES_DB"'` |
| Smoke test | `BASE_URL=https://YOUR.DOMAIN npm run test:smoke` (needs Node 20+) |
| **Delete everything** | `docker compose down -v` (removes database and attachments!) |

## 8. Security notes

- The database has no published port; only the containers on the internal network can reach it.
- The app container runs as the unprivileged `node` user, with `tini` as PID 1.
- Sign-in is two-step: password, then a 6-digit code emailed to the account (stored only as an HMAC, single use, 5 attempts, 10-minute expiry).
- Sessions are signed HttpOnly, SameSite=Lax, Secure cookies with a `typ` claim and a per-user session version: changing the password (or `ADMIN_RESET_PASSWORD`) signs out every other session. Changing the login email requires the current password.
- Password sign-in is limited to 10 failures per IP and per account per 15 minutes; wrong codes to 20 per IP; Nginx adds `limit_req` (10/min) on `/api/auth/login|verify|resend`. The Nginx config overwrites `X-Forwarded-For` so clients cannot spoof their IP; keep `APP_BIND_ADDRESS=127.0.0.1` so the app is reachable only through Nginx.
- A Content-Security-Policy restricts scripts, styles, images and connections to the app's own origin and forbids framing.
- Uploaded files are stored under random names. Only images, PDFs and plain text are shown inline; everything else is downloaded.
- Keep `.env` and `backups/` private: the backups contain all your data.
