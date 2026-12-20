# Deploy ke VPS dengan domain Cloudflare

Panduan langkah demi langkah menjalankan Personal Work Timeline Tracker 2027 di VPS Ubuntu, dengan domain yang DNS-nya dikelola Cloudflare (proxy "awan oranye" aktif).

Gambaran arsitektur:

```
Browser ──HTTPS──> Cloudflare ──HTTPS (Origin Certificate)──> Nginx :443 di VPS ──HTTP──> app 127.0.0.1:3000 ──> PostgreSQL (jaringan Docker internal)
```

Contoh di panduan ini memakai domain **`tracker.domainanda.com`** dan IP VPS **`203.0.113.10`**. Ganti keduanya dengan milik Anda.

---

## 0. Yang perlu disiapkan

| Kebutuhan | Catatan |
|---|---|
| VPS Ubuntu 22.04 / 24.04 | Minimal 1 vCPU dan 2 GB RAM (build image Next.js butuh memori; kita tambah swap di langkah 1) |
| Domain di Cloudflare | Status domain **Active** di dashboard Cloudflare |
| Akun SMTP untuk mengirim email | Gmail + App Password, Brevo, Mailgun, Amazon SES, dll. **Cloudflare Email Routing hanya bisa menerima email, tidak bisa mengirim**, jadi tetap butuh SMTP |
| Inbox email asli | Alamat ini menjadi `ADMIN_EMAIL`; kode login dikirim ke sini |

---

## 1. Siapkan VPS

Login sebagai root (atau user dengan sudo):

```bash
ssh root@203.0.113.10
```

Update sistem dan buat user khusus (disarankan):

```bash
apt update && apt upgrade -y
adduser deploy                 # isi password
usermod -aG sudo deploy
```

Tambahkan swap 2 GB (supaya build tidak kehabisan memori):

```bash
fallocate -l 2G /swapfile && chmod 600 /swapfile
mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

Aktifkan firewall (hanya SSH, HTTP, HTTPS):

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
```

> Port 3000 sengaja **tidak** dibuka. Aplikasi hanya mendengarkan di `127.0.0.1` dan diakses lewat Nginx.

---

## 2. Install Docker dan Nginx

```bash
curl -fsSL https://get.docker.com | sh
usermod -aG docker deploy
apt install -y nginx curl
```

Keluar, lalu login ulang sebagai `deploy` (agar grup docker aktif):

```bash
exit
ssh deploy@203.0.113.10
docker compose version         # harus tampil versinya
```

---

## 3. Upload kode aplikasi dari Windows

Di **PowerShell di laptop Windows** (bukan di VPS), buat arsip tanpa file yang tidak perlu:

```powershell
cd C:\Users\fandh\Downloads\tracker
tar --exclude=node_modules --exclude=.next --exclude=dist --exclude=backups --exclude=graphify-out --exclude=.claude --exclude=.env -czf tracker.tgz personal-work-tracker
scp tracker.tgz deploy@203.0.113.10:~/
```

> `.env` lokal **tidak** ikut diupload, karena isinya konfigurasi development. Di VPS kita buat `.env` baru.

Di VPS, ekstrak:

```bash
cd ~
tar -xzf tracker.tgz
mv personal-work-tracker work-tracker
cd work-tracker
```

(Kalau kode Anda simpan di Git, cukup `git clone <repo> work-tracker`.)

---

## 4. Buat file `.env` produksi

```bash
cp .env.example .env
openssl rand -base64 48        # salin hasilnya untuk AUTH_SECRET
openssl rand -hex 24           # salin hasilnya untuk POSTGRES_PASSWORD
nano .env
```

Isi minimal berikut (nilai lain biarkan default):

```ini
POSTGRES_PASSWORD=<hasil openssl rand -hex 24>
AUTH_SECRET=<hasil openssl rand -base64 48>

ADMIN_EMAIL=anda@domainanda.com          # inbox asli, kode login dikirim ke sini
ADMIN_NAME=Nama Anda
ADMIN_PASSWORD=<password login, minimal 12 karakter>

APP_BIND_ADDRESS=127.0.0.1
SECURE_COOKIES=true
SEED_SAMPLE_DATA=false
TRUST_PROXY=true
DEFAULT_TIMEZONE=Asia/Jakarta

# Kode verifikasi email saat login
LOGIN_EMAIL_CODE=true
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=akun.pengirim@gmail.com
SMTP_PASS=<app password 16 karakter>
SMTP_FROM=Work Tracker <akun.pengirim@gmail.com>
```

Contoh SMTP lain:

| Provider | Setelan |
|---|---|
| Gmail | `smtp.gmail.com`, port `465`, `SMTP_SECURE=true`, password = **App Password** dari https://myaccount.google.com/apppasswords (wajib 2-Step Verification aktif) |
| Brevo | `smtp-relay.brevo.com`, port `587`, `SMTP_SECURE=false`, user/password dari menu SMTP & API |
| Mailgun / SES / Postmark | host, user, password dari dashboard provider, port `587`, `SMTP_SECURE=false` |

Amankan file:

```bash
chmod 600 .env
```

---

## 5. Atur DNS di Cloudflare

Dashboard Cloudflare → pilih domain → **DNS → Records → Add record**:

| Type | Name | IPv4 address | Proxy status |
|---|---|---|---|
| `A` | `tracker` | `203.0.113.10` | **Proxied** (awan oranye) |

Kalau ingin aplikasi di domain utama (`domainanda.com`), isi Name dengan `@`.

### Record email (kalau memakai domain sendiri sebagai pengirim)

Kalau `SMTP_FROM` memakai alamat di domain Anda (misalnya `no-reply@domainanda.com`), tambahkan record dari provider SMTP Anda (SPF, DKIM, DMARC). Semua record ini harus **DNS only** (awan abu-abu). Contoh:

| Type | Name | Content |
|---|---|---|
| `TXT` | `@` | `v=spf1 include:<dari provider> ~all` |
| `TXT` / `CNAME` | `<selector>._domainkey` | `<nilai DKIM dari provider>` |
| `TXT` | `_dmarc` | `v=DMARC1; p=none; rua=mailto:anda@domainanda.com` |

Tanpa record ini, email kode login mudah masuk folder spam.

---

## 6. Atur SSL di Cloudflare dan pasang Origin Certificate

### 6a. Mode SSL

**SSL/TLS → Overview → pilih `Full (strict)`.**

> Jangan pakai **Flexible**: aplikasi akan masuk loop redirect, dan cookie login (yang hanya dikirim lewat HTTPS) tidak bekerja.

### 6b. Buat Origin Certificate

**SSL/TLS → Origin Server → Create Certificate**:
- Biarkan "Generate private key and CSR with Cloudflare", key type RSA (2048)
- Hostnames: `tracker.domainanda.com` (atau `*.domainanda.com, domainanda.com`)
- Validity: 15 years
- Klik **Create**

Cloudflare menampilkan **Origin Certificate** dan **Private Key**. Private key hanya ditampilkan sekali, jadi salin keduanya sekarang.

Di VPS:

```bash
sudo mkdir -p /etc/ssl/cloudflare
sudo nano /etc/ssl/cloudflare/origin.pem     # tempel Origin Certificate, simpan
sudo nano /etc/ssl/cloudflare/origin.key     # tempel Private Key, simpan
sudo chmod 600 /etc/ssl/cloudflare/origin.key
```

### 6c. Setelan Cloudflare lain yang disarankan

| Menu | Setelan |
|---|---|
| SSL/TLS → Edge Certificates | **Always Use HTTPS**: On · **Minimum TLS Version**: 1.2 |
| Speed → Optimization (atau Settings) | **Rocket Loader**: **Off** (menyuntik script dan bentrok dengan Content-Security-Policy aplikasi) |
| Caching | Biarkan default. Cloudflare tidak meng-cache HTML/JSON, dan `/api` tidak boleh di-cache |

---

## 7. Konfigurasi Nginx

```bash
cd ~/work-tracker
sudo cp deploy/nginx/work-tracker-cloudflare.conf /etc/nginx/sites-available/work-tracker
sudo sed -i 's/tracker.example.com/tracker.domainanda.com/g' /etc/nginx/sites-available/work-tracker
sudo ln -s /etc/nginx/sites-available/work-tracker /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
```

Agar Nginx melihat **IP asli pengunjung**, bukan IP Cloudflare, jalankan script berikut. Ini penting untuk rate limit login:

```bash
sudo bash deploy/nginx/cloudflare-realip.sh
```

Script itu membuat `/etc/nginx/conf.d/cloudflare-realip.conf` dari daftar IP resmi Cloudflare, lalu menjalankan `nginx -t` dan reload. Kalau muncul `syntax is ok` dan `Wrote ...`, berarti berhasil.

Perbarui daftar IP Cloudflare otomatis tiap bulan:

```bash
echo '0 3 1 * * root bash /home/deploy/work-tracker/deploy/nginx/cloudflare-realip.sh >/dev/null 2>&1' | sudo tee /etc/cron.d/cloudflare-realip
```

---

## 8. Jalankan aplikasi

```bash
cd ~/work-tracker
docker compose up -d --build
```

Build pertama memakan waktu sekitar 3–8 menit. Cek statusnya:

```bash
docker compose ps                  # app harus "healthy"
docker compose logs -f app         # tunggu "Ready in ...", lalu Ctrl+C
curl -s http://127.0.0.1:3000/api/health
```

> **Jangan** sertakan `docker-compose.mailpit.yml` di VPS. File itu hanya untuk tes lokal.

---

## 9. Tes dari browser

1. Buka `https://tracker.domainanda.com`
2. Login dengan `ADMIN_EMAIL` dan `ADMIN_PASSWORD`
3. Cek inbox (dan folder spam), lalu masukkan kode 6 digit
4. Setelah masuk, buka **Settings → Security** dan ganti password bila perlu

Kalau email tidak datang:

```bash
docker compose logs app | grep -iE "email|smtp|sign-in"
```

Log `Email sent` berarti email sudah diterima server SMTP (cek folder spam). Error SMTP biasanya berarti user, password, port, atau `SMTP_SECURE` salah.

Setelah login pertama berhasil, Anda boleh menghapus baris `ADMIN_PASSWORD` dari `.env`. Nilai itu hanya dipakai saat akun dibuat. Setelah itu jalankan `docker compose up -d`.

---

## 10. Pengamanan tambahan (opsional, disarankan)

**a. Hanya terima trafik web dari Cloudflare.** Ini mencegah orang melewati Cloudflare dengan langsung ke IP VPS:

```bash
for ip in $(curl -fsS https://www.cloudflare.com/ips-v4) $(curl -fsS https://www.cloudflare.com/ips-v6); do
  sudo ufw allow proto tcp from "$ip" to any port 80,443
done
sudo ufw delete allow 80/tcp
sudo ufw delete allow 443/tcp
sudo ufw status
```

**b. Rate limit di Cloudflare.** Buka **Security → WAF → Rate limiting rules → Create rule**:
- If: URI Path *starts with* `/api/auth/`
- Rate: 20 request per 1 menit per IP
- Action: Block selama 10 menit

**c. Backup keluar server.** Backup otomatis harian ada di `~/work-tracker/backups`. Salin berkala ke laptop:

```powershell
scp -r deploy@203.0.113.10:~/work-tracker/backups C:\Users\fandh\Downloads\tracker-backups
```

Backup manual lengkap (database + lampiran): `bash scripts/backup.sh`. Restore: `bash scripts/restore.sh backups/<folder>`.

---

## 11. Update aplikasi di kemudian hari

Dari Windows, buat ulang `tracker.tgz` (langkah 3) lalu upload. Di VPS:

```bash
cd ~
bash work-tracker/scripts/backup.sh                       # backup dulu
tar -xzf tracker.tgz
rsync -a --exclude=.env --exclude=backups personal-work-tracker/ work-tracker/
rm -rf personal-work-tracker
cd work-tracker
docker compose up -d --build                              # migrasi database berjalan otomatis
```

---

## 12. Troubleshooting

| Gejala | Penyebab & solusi |
|---|---|
| **Error 521** (Web server is down) | Nginx mati atau port 443 diblokir firewall. Jalankan `sudo systemctl status nginx` dan `sudo ufw status` |
| **Error 522** (Connection timed out) | Firewall VPS atau provider memblokir 80/443, atau IP di record DNS salah |
| **Error 525 / 526** (SSL handshake / invalid certificate) | Origin Certificate belum terpasang atau salah tempel, atau hostname tidak cocok. Cek `/etc/ssl/cloudflare/*` dan `sudo nginx -t` |
| **ERR_TOO_MANY_REDIRECTS** | SSL mode masih **Flexible**. Ubah ke **Full (strict)** |
| Login berhasil tapi kembali ke halaman login | Situs dibuka lewat HTTP, atau `SECURE_COOKIES` salah. Pastikan akses lewat `https://` dan `SECURE_COOKIES=true` |
| "Cross-origin request blocked" | Proxy mengubah header Host. Pakai config Nginx dari repo (`proxy_set_header Host $host`) |
| "Too many sign-in attempts" padahal baru sekali | `cloudflare-realip.sh` belum dijalankan, jadi semua pengunjung terlihat sebagai IP Cloudflare. Jalankan langkah 7, atau tunggu 15 menit / `docker compose restart app` |
| "SMTP is not configured" | `SMTP_HOST` atau `SMTP_FROM` kosong di `.env`. Isi, lalu `docker compose up -d` |
| Tidak bisa login karena email bermasalah | Set `LOGIN_EMAIL_CODE=false` di `.env`, `docker compose up -d`, login, perbaiki SMTP, lalu kembalikan ke `true` |
| Lupa password | Set `ADMIN_PASSWORD=<baru>` dan `ADMIN_RESET_PASSWORD=true`, `docker compose up -d`, lalu kembalikan `ADMIN_RESET_PASSWORD=false` |
| Build gagal / "Killed" | RAM kurang. Pastikan swap aktif (langkah 1): `free -h` |

Perintah harian yang berguna:

```bash
docker compose ps                     # status
docker compose logs -f app            # log aplikasi
docker compose restart app            # restart aplikasi
docker compose down                   # stop (data tetap aman di volume)
```
