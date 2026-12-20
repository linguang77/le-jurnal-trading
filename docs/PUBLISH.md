# LE JURNAL TRADING — Publikasi (hari ini)

## URL publik (aktif sekarang)

**https://shield-cats-teeth-classified.trycloudflare.com**

(URL sebelumnya `specifies-guidance-giants-princess...` sudah tidak aktif setelah tunnel di-restart. URL terbaru selalu ada di `tunnel.log`.)

- Tunnel Cloudflare Quick (tanpa akun), mengarah ke `http://localhost:3000`.
- Berisi Mode Tamu — siapa pun bisa membuka dan memakai tanpa login.
- **Tidak ada jaminan uptime**: URL berubah saat tunnel/server dimatikan atau komputer restart. Untuk produksi permanen, pakai Vercel/Docker di bawah.

## Auto-start saat Windows login

Shortcut `LEJURNAL-AutoStart.lnk` sudah dipasang di folder Startup Windows. Setiap login, server + tunnel otomatis menyala kalau belum jalan. Tidak berlaku kalau laptop dimatikan.

## Deploy permanen (laptop boleh mati) — satu klik

Jalankan:

```powershell
.\DEPLOY-LEJURNAL.bat
```

Script otomatis: install Vercel CLI → login (browser terbuka sekali) → deploy produksi → mencetak URL HTTPS permanen. Ini satu-satunya langkah yang perlu Anda lakukan karena akun Vercel belum ada di mesin ini.

Cara menyalakan ulang manual:
```powershell
cd "C:\Users\asus\Documents\Default Project"
.\START-LEJURNAL.bat          # server (jendela terpisah)
.\cloudflared.exe tunnel --no-autoupdate --url http://localhost:3000
```

## Status

Aplikasi sudah bisa dipakai oleh siapa pun lewat **Mode Tamu** (`/login` → *Lanjut sebagai Tamu — tanpa akun*). Mode ini memakai data contoh lokal, tidak butuh Supabase, tidak mengirim data ke server.

## Jalankan sekarang (production, lokal/LAN)

```powershell
cd "C:\Users\asus\Documents\Default Project"
pnpm install
pnpm --filter @tradelog/web build
pnpm --filter @tradelog/web start
```

Buka:
- Komputer: `http://localhost:3000`
- Perangkat lain di Wi-Fi sama: `http://192.168.1.35:3000`

Jika HP tidak bisa akses, jalankan PowerShell **Administrator**:

```powershell
New-NetFirewallRule -DisplayName "LE JURNAL TRADING 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Any
```

## Publikasi ke internet

Dua opsi, pilih satu.

### Opsi A — Vercel (paling cepat)

1. Push repo ke GitHub (atau import langsung dari folder).
2. Buka https://vercel.com/new → Import repository.
3. Framework: **Next.js**, Root Directory: `apps/web`.
4. Environment variables (dari `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_DATA_MODE=supabase`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
   - `TRADINGVIEW_WEBHOOK_SECRET` (server-only)
5. Deploy. Domain gratis `*.vercel.app` langsung aktif.

Mode Tamu tetap jalan walau tanpa env Supabase.

### Opsi B — VPS / Docker

```bash
cp .env.example .env.production   # isi nilai asli
docker compose up -d --build
```

Nginx di `nginx.conf` menangani HTTPS. Ganti `lejurnal.example.com` dengan domain Anda, lalu:

```bash
docker compose exec nginx nginx -s reload
```

## Sebelum publikasi

```bash
pnpm typecheck
pnpm test
pnpm --filter @tradelog/web build
node .opencode/skills/hallmark/scripts/sloplint.mjs apps/web/src/app/globals.css --scope app --genre modern-minimal
```

## Yang tidak bisa saya lakukan dari sini

Saya tidak punya akun Vercel/ hosting atau domain Anda, jadi **tidak bisa menekan tombol Deploy final**. Semua konfigurasi sudah siap; tinggal Anda pilih host dan jalankan langkah di atas.

## Keamanan minimum yang sudah aktif

- Header `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` (`next.config.mjs`)
- Validasi Zod di semua endpoint
- Rahasia service-role & webhook secret hanya di server
- RLS Supabase per user
- Mode Tamu tidak menyentuh data Supabase
