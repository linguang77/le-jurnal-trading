# Panduan Integrasi — LE JURNAL TRADING

Berlaku untuk mode **live** (Supabase). Pastikan:
1. `.env.local` sudah berisi `NEXT_PUBLIC_SUPABASE_URL` (format `https://<ref>.supabase.co`, **bukan** URL dashboard), anon key, service role key, dan `TRADINGVIEW_WEBHOOK_SECRET`.
2. Semua migrasi `supabase/BOOTSTRAP.sql` (0001–0007) sudah di-Run di Supabase SQL Editor.
3. Dev server sudah di-restart setelah mengubah `.env.local`.

---

## 1. TradingView

### A. Buat koneksi di website
1. Buka menu **TradingView** di sidebar.
2. Di kartu **Alert Webhook**, salin **Webhook URL** yang ditampilkan:
   ```
   https://<domain-anda>/api/integrations/tradingview/webhook?connection_id=<UUID-koneksi>
   ```

   `connection_id` wajib dikirim lewat query URL, header `x-connection-id`, atau field `connection_id` di payload. Tanpa itu webhook menolak dengan `400 CONNECTION_REQUIRED`. Gunakan **HTTPS publik** — `localhost`/`127.0.0.1` tidak bisa dijangkau TradingView.
3. Isi kolom **Webhook secret** dengan secret yang sama seperti `TRADINGVIEW_WEBHOOK_SECRET` di server, lalu klik **Create connection with secret**.
4. Status berubah menjadi **Configured**.

### B. Pasang alert di TradingView
Di TradingView → **Alert → Create Alert**:
- **Webhook URL**: tempel URL dari langkah A.
- **Message**: payload JSON berikut (boleh ditambah field lain):

```json
{
  "event_id": "TV-001",
  "symbol": "XAUUSD",
  "action": "BUY",
  "price": 2650.50,
  "timeframe": "M15",
  "strategy": "Breakout",
  "timestamp": "2026-11-22T10:00:00Z"
}
```

- **Secret**: kirim sebagai HTTP header `x-webhook-secret: <secret>`.
  - TradingView tidak mengirim custom header di semua plan. Alternatif: gunakan secret di dalam payload dan simpan hash-nya di `config.webhookSecretHash` melalui API koneksi.

### C. Verifikasi
- Klik **Test Webhook** di website → harus muncul toast *"Test alert accepted and queued"*.
- Buka **Alert History** → ada baris dengan `event_id` `TV-TEST-...`.
- Kirim alert yang sama dua kali → yang kedua ditandai **deduped** (tidak dobel).

> **PENTING:** Alert adalah **sinyal**, bukan transaksi broker. Alert tidak pernah otomatis masuk ke jurnal. Untuk mencatat transaksi, gunakan **Manual TradingView Journal** (`/integrations/tradingview/journal`), lalu cocokkan di menu **Matching**.

---

## 2. MT4

### A. Siapkan koneksi di website
1. Menu **MT4 Integration**.
2. Isi **Connection name**, mis. `MT4 Demo`.
3. Isi **API key** minimal 16 karakter, mis. `MT4_LJ_demo_2026_key`. Salin key ini.
4. Klik **Save connection**.

### B. Pasang Expert Advisor
1. Salin `integrations/metatrader/LE_JURNAL_MT4_SYNC.mq4` ke folder:
   ```
   <Data Folder>/MQL4/Experts
   ```
   (di MT4: **File → Open Data Folder**)
2. Buka MetaEditor, buka file, tekan **F7** (Compile). Pastikan tab **Errors** kosong.
3. MT4: **Tools → Options → Expert Advisors**:
   - centang **Allow automated trading**
   - centang **Allow WebRequest for listed URL**
   - klik **Add**, masukkan origin HTTPS saja, mis. `https://domain-anda.example`
4. Tarik EA ke chart, aktifkan tombol **Algo Trading**.
5. Set input EA:

| Input | Nilai |
|---|---|
| `InpApiBaseUrl` | `https://domain-anda.example` (tanpa `/api/...`) |
| `InpApiKey` | `MT4_LJ_demo_2026_key` |
| `InpAccountLabel` | `MT4 Demo` |
| `InpHistoryDays` | `30` |
| `InpDryRun` | `true` dulu |
| `InpAutoSync` | `true` |

6. Cek tab **Experts/Journal** — harus ada log dry-run.

### C. Manual sync
1. Set `InpDryRun = false`, tunggu satu interval (default 60 detik).
2. Di website, buka **MT4 Integration → Refresh**.
3. Tentukan **From / To**, lihat **preview** transaksi.
4. Centang transaksi → **Sync Selected Trades**, atau **Sync All History**.
5. **Retry Failed Sync** hanya memproses job gagal.

### D. Uji aman tanpa broker
```powershell
node integrations/metatrader/mock-api/server.cjs
```
Set `InpApiBaseUrl = http://localhost:4099`. Kirim payload dua kali → pertama `200`, kedua `409` (duplikat ditolak).

---

## 3. MT5

### A. Koneksi website
Sama seperti MT4, tapi pilih **MT5 Integration**. Gunakan API key berbeda, mis. `MT5_LJ_demo_2026_key`.

### B. EA
1. Salin `integrations/metatrader/LE_JURNAL_MT5_SYNC.mq5` ke `MQL5/Experts`.
2. Compile di MetaEditor (F7).
3. **Tools → Options → Expert Advisors → Allow WebRequest** → tambahkan origin HTTPS yang sama.
4. Pasang EA, aktifkan Algo Trading, set input:

| Input | Nilai |
|---|---|
| `InpApiBaseUrl` | `https://domain-anda.example` |
| `InpApiKey` | `MT5_LJ_demo_2026_key` |
| `InpAccountLabel` | `MT5 Demo` |
| `InpHistoryDays` | `30` |
| `InpDryRun` | `true` dulu |

5. Uji dry-run, lalu set `false`.

### C. Pencegahan dobel
MT5 memisahkan:
- **Deals** (`DEAL_ENTRY_OUT`) → satu-satunya sumber transaksi realized.
- **Positions** → `record_type: "position"`, `count_as_trade: false`.
- **Orders** → `record_type: "order"`, `count_as_trade: false`.

Backend **tidak** membuat baris `trades` untuk posisi/order. Semua punya `external_id` unik + idempotency key, sehingga auto sync dan manual sync tidak bisa saling menduplikasi.

### D. Manual sync
Sama seperti MT4: preview → pilih tanggal → **Sync Selected Trades** → cek **Sync Logs**.

---

## 4. Troubleshooting

| Gejala | Penyebab | Solusi |
|---|---|---|
| `Failed to fetch` saat login | URL Supabase salah (pakai URL dashboard) | Harus `https://<ref>.supabase.co`, lalu restart dev server |
| `relation "public.trades" does not exist` | Migrasi belum jalan di project itu | Run `supabase/BOOTSTRAP.sql` di project yang benar |
| EA `WebRequest not allowed` | URL belum di Allow WebRequest | Tambahkan **origin** persis (tanpa path `/api/...`) |
| HTTP 401 di log EA | API key beda dengan yang disimpan | Samakan `InpApiKey` dengan key di website |
| HTTP 409 | Duplikat | Normal — EA menandai record sudah terkirim |
| Alert tidak masuk | Secret / connection salah | Cek `x-webhook-secret` dan status koneksi |
| Bumi 3D tidak tampil | WebGL tidak tersedia | Pesan fallback muncul; halaman tetap berfungsi |

## 5. Batasan nyata

- **WebRequest tidak berjalan di Strategy Tester** MetaTrader. Uji dengan terminal demo + mock API.
- Forex Factory tidak punya API publik resmi; integrasi memakai mirror kalender komunitas dan di-cache 5 menit.
- Koneksi MT4/MT5 memerlukan akun demo/real + terminal yang berjalan.
- Build APK Android memerlukan Android SDK atau EAS.
