# Panduan Instalasi Integrasi MetaTrader — LE JURNAL TRADING

Panduan ini menjelaskan cara memasang Expert Advisor (EA) MetaTrader 4 / MetaTrader 5
yang mengirim data akun dan transaksi ke **LE JURNAL TRADING** melalui
`POST /api/integrations/mt/sync`.

File yang dibutuhkan:

| Platform | File EA | Folder tujuan | File state |
| --- | --- | --- | --- |
| MT4 | `integrations/metatrader/LE_JURNAL_MT4_SYNC.mq4` | `<data folder>/MQL4/Experts` | `<data folder>/MQL4/Files/LE_JOURNAL_MT4_state.csv` |
| MT5 | `integrations/metatrader/LE_JURNAL_MT5_SYNC.mq5` | `<data folder>/MQL5/Experts` | `<data folder>/MQL5/Files/LE_JOURNAL_MT5_state.csv` |

> **Penting — Strategy Tester tidak mendukung WebRequest.** Pengujian harus
> dilakukan dengan **terminal demo sungguhan** (bukan Strategy Tester) yang
> diarahkan ke mock API lokal. Lihat bagian [Pengujian Aman](#6-pengujian-aman).

---

## 1. Persyaratan

- MetaTrader 4 **build 600+** atau MetaTrader 5 (WebRequest tersedia sejak build
  MT4 600; versi lama tidak akan bisa dikompilasi/dijalankan dengan benar).
- Akun **demo** untuk pengujian awal. Jangan gunakan akun real sampai alur
  terverifikasi.
- API key pengguna dari halaman integrasi LE JURNAL TRADING (atau string dummy
  untuk mock API).
- URL API basis yang sudah HTTPS, tanpa path tambahan, misalnya
  `https://api.domainanda.com`.

Menemukan *data folder*: di MetaTrader pilih **File → Open Data Folder**. Di
dalamnya akan terlihat folder `MQL4` (MT4) atau `MQL5` (MT5).

---

## 2. Memasang dan mengompilasi EA

1. Tutup MetaTrader (opsional, tetapi memudahkan sinkronisasi folder).
2. Salin file `.mq4` ke `<data folder>/MQL4/Experts/`, atau file `.mq5` ke
   `<data folder>/MQL5/Experts/`.
3. Buka **MetaEditor** (tombol *MetaQuotes Language Editor* di toolbar, atau
   tekan `F4`).
4. Di *Navigator*, buka folder **Experts / MQL4 Experts**, klik kanan file EA →
   **Compile** (atau tekan `F7`).
5. Periksa tab **Errors / Warnings** di bagian bawah MetaEditor. Harus muncul
   `0 error(s)`, `0 warning(s)`. Jika ada error, jangan menjalankan EA — salin
   pesan error dan periksa kembali versi build terminal Anda.
6. Kembali ke MetaTrader, klik kanan panel **Navigator → Expert Advisors →
   Refresh** agar EA yang baru dikompilasi muncul.

---

## 3. Mengaktifkan Algo Trading

Agar EA bisa berjalan dan mengirim data:

1. Pastikan tombol **AutoTrading** (MT4) / **Algo Trading** (MT5) di toolbar
   berwarna hijau / status **ON**. Klik sekali jika masih merah.
2. Di MT5, tombolnya bernama **Algo Trading** (`Ctrl+Alt+A`); di MT4 bernama
   **Auto Trading**.
3. Jika muncul dialog peringatan *"Algorithm trading is disabled"*, aktifkan
   dan konfirmasi.
4. Saat EA dipasang, pastikan opsi **Allow live trading / Allow algorithmic
   trading** pada dialog input dicentang (MT4) atau status EA di pojok kanan
   chart menunjukkan ikon senyum/aktif (MT5).

Tanpa langkah ini EA tetap tampil di chart tetapi tidak pernah menjalankan
`OnTimer()` dan tidak mengirim apa pun.

---

## 4. Mengizinkan WebRequest (WAJIB)

MetaTrader memblokir semua request keluar kecuali URL yang didaftarkan secara
eksplisit. Tanpa ini, log akan menampilkan error **4066 / "WebRequest not
allowed"**.

Langkah-langkah:

1. Di MetaTrader buka **Tools → Options** (MT5: **File → Options**).
2. Pilih tab **Expert Advisors**.
3. Centang **Allow WebRequest for listed URL**.
4. Klik **Add new URL**.
5. Masukkan **URL basis API saja**, persis dengan yang diisi di input EA,
   termasuk skema `https://` dan **tanpa trailing path**:

   ```
   https://api.domainanda.com
   ```

   Jangan memasukkan `https://api.domainanda.com/api/integrations/mt/sync` —
   EA sudah menambahkan path endpoint sendiri. Jangan pula menambahkan `/`
   di akhir.
6. Klik **OK** dua kali untuk menyimpan.
7. Jika EA sedang dipasang, lepas lalu pasang kembali agar pengaturan baru
   dipakai.

### Peringatan keamanan URL HTTP

- **Produksi wajib HTTPS.** URL `http://...` mengirim API key dan data trading
  dalam teks biasa dan **tidak boleh** digunakan untuk akun real.
- HTTP hanya diperbolehkan untuk **localhost** saat pengujian dengan mock API,
  misalnya `http://localhost:4099`. Itu pun hanya untuk demo.
- Jangan pernah memasukkan URL alias, IP publik, atau URL dengan *query string*
  ke daftar WebRequest.

---

## 5. Mengatur parameter input EA

Klik kanan EA di Navigator → **Attach to a chart**, lalu pada tab **Inputs**
isi:

| Input | Contoh | Penjelasan |
| --- | --- | --- |
| `InpApiBaseUrl` | `https://api.domainanda.com` | Basis URL, tanpa path `/api/...` |
| `InpApiKey` | `ljt_xxxxx` | API key pengguna. **Rahasia** — tidak pernah ditulis ke log |
| `InpAccountLabel` | `MT4 Demo` | Label akun yang tampil di jurnal |
| `InpSyncIntervalSec` | `60` | Interval sinkronisasi otomatis (detik) |
| `InpHistoryDays` | `30` | Berapa hari riwayat transaksi yang dipindai |
| `InpAutoSync` | `true` | Aktifkan sinkronisasi via `OnTimer` |
| `InpMaxBatchSize` | `25` | Maksimal record per request |
| `InpRetryAttempts` | `3` | Percobaan ulang untuk error sementara |
| `InpTimeoutMs` | `10000` | Timeout WebRequest (milidetik) |
| `InpLogLevel` | `2` | `0`=none, `1`=error, `2`=info, `3`=debug |
| `InpDryRun` | `true` saat uji, `false` untuk produksi | Jika `true`, payload ditulis ke file tanpa dikirim |

Simpan sebagai *preset* agar tidak perlu mengisi ulang setiap kali.

Setelah EA aktif, lihat tab **Experts** (MT4) atau **Experts / Journal** (MT5).
Baris sukses terlihat seperti:

```
LE_JOURNAL_MT4 INFO: Initialized. Platform=MT4, interval=60s, history=30d, dryRun=no
LE_JOURNAL_MT4 INFO: synced 3 trade(s)
LE_JOURNAL_MT4 DEBUG: HTTP 200 response: {"ok":true,"accepted":3,...}
```

EA juga menampilkan status ringkas langsung di chart (status, HTTP terakhir,
jumlah terkirim/terlewat, mode, dan interval).

---

## 6. Pengujian aman

### 6.1 Dry-run

Set `InpDryRun = true`. EA tetap membaca akun dan transaksi, tetapi payload
ditulis ke:

- MT4: `<data folder>/MQL4/Files/LE_JOURNAL_MT4_payload.jsonl`
- MT5: `<data folder>/MQL5/Files/LE_JOURNAL_MT5_payload.jsonl`

File ini berisi satu baris JSON per batch, dengan API key sudah diganti
`<redacted>`. Periksa isinya sebelum mengaktifkan pengiriman sungguhan.

### 6.2 Uji dengan akun demo + mock API

1. Jalankan mock API (lihat
   [`integrations/metatrader/mock-api/README.md`](../integrations/metatrader/mock-api/README.md)):

   ```bash
   node integrations/metatrader/mock-api/server.cjs
   ```

2. Tambahkan `http://localhost:4099` ke daftar WebRequest (lihat bagian 4).
3. Set `InpApiBaseUrl = http://localhost:4099`, `InpApiKey = mock-demo-key`,
   `InpDryRun = false`, `InpLogLevel = 3`.
4. Pasang EA pada chart akun **demo**.
5. Amati konsol mock: setiap `external_id` baru dicetak sekali; pengiriman
   ulang menghasilkan `409`.
6. Cek `curl http://localhost:4099/health` untuk melihat jumlah batch dan
   duplikat.

### 6.3 Kenapa tidak bisa memakai Strategy Tester

`WebRequest` **tidak tersedia** di Strategy Tester (error 4066). Kedua EA
secara eksplisit mendeteksi `IsTesting()`, menampilkan pesan
*"WebRequest is not available in Strategy Tester..."* di chart, dan tidak
mengirim apa pun. Gunakan terminal demo + mock API seperti di atas, bukan
tester.

---

## 7. Pencegahan duplikat

Integrasi memakai dua lapis perlindungan:

1. **External ID yang stabil** pada setiap record:
   - MT4: `MT4_<account>_<ticket>`
   - MT5 deal (transaksi tertutup): `MT5_<account>_<dealTicket>`
   - MT5 posisi terbuka: `MT5_<account>_POS_<positionId>`
   - MT5 order pending: `MT5_<account>_ORD_<orderTicket>`

   Backend menjadikan kombinasi external id + akun + platform sebagai kunci
   unik, sehingga pengiriman ulang tidak membuat transaksi ganda.

2. **File state lokal** (`LE_JOURNAL_MT4_state.csv` /
   `LE_JOURNAL_MT5_state.csv`) menyimpan pasangan `external_id, idempotency_key`.
   Idempotency key adalah hash stabil dari external id ditambah nilai terakhir
   yang relevan (waktu tutup, profit, swap, komisi, dan lain-lain). Jika kunci
   belum berubah, EA melewati record tersebut. Jika berubah (misalnya broker
   mengoreksi swap), record dikirim ulang sebagai pembaruan.

Selain itu, header `X-Idempotency-Key` dihitung dari seluruh isi batch, sehingga
*retry* setelah timeout tidak membuat duplikat walaupun request pertama
sebenarnya sudah diterima server.

### Setelah reinstall MetaTrader atau menghapus file state

- Jika file state hilang, EA menganggap semua record sebagai baru. Backend tetap
  menolak duplikat dengan **`409`**, yang oleh EA diperlakukan sebagai
  *"sudah diterapkan"* dan ditandai selesai. Tidak ada transaksi ganda, tetapi
  akan ada banyak respons 409 di log — ini normal.
- Jika Anda **juga** menghapus data di backend dan ingin mengirim ulang dari
  nol, hapus file state setelah EA dilepas dari chart:

  ```
  <data folder>/MQL4/Files/LE_JOURNAL_MT4_state.csv
  <data folder>/MQL5/Files/LE_JOURNAL_MT5_state.csv
  ```

  Lalu pasang kembali EA.
- Jangan menghapus file state saat EA masih berjalan; EA akan menimpanya lagi
  pada siklus berikutnya.
- Berhati-hatilah dengan pengaturan `InpHistoryDays`: memperkecil nilai ini
  menghilangkan transaksi lama dari pemindaian, bukan menghapusnya dari jurnal.

---

## 8. Troubleshooting

| Gejala / Kode | Penyebab umum | Tindakan |
| --- | --- | --- |
| `401 Unauthorized` | API key salah atau sudah dicabut | Perbarui `InpApiKey`, lalu pasang ulang EA |
| `403 Forbidden` | API key tidak memiliki izin integrasi / akun tidak terhubung | Periksa izin API key di dashboard LE JURNAL TRADING |
| `404 Not Found` | Salah URL atau path dobel | Pakai URL basis saja di `InpApiBaseUrl` (tanpa `/api/integrations/mt/sync`) |
| `407 Proxy Authentication Required` | Proxy korporat / VPS memerlukan autentikasi | Konfigurasi proxy di sistem atau gunakan jaringan lain; WebRequest tidak punya input proxy khusus |
| `409 Conflict` | External id sudah ada di backend | Normal. EA menandai record sebagai selesai; tidak perlu tindakan |
| `429 Too Many Requests` | Rate limit backend | Besarkan `InpSyncIntervalSec`, kecilkan `InpMaxBatchSize`, atau kurangi retry |
| `500 / 502 / 503` | Gangguan sementara server | EA mencoba ulang otomatis; cek status layanan jika terus berlanjut |
| `timeout` / error `-1` | Jaringan lambat atau `InpTimeoutMs` terlalu kecil | Naikkan `InpTimeoutMs` menjadi `15000`–`30000` |
| `WebRequest not allowed` / error `4066` | URL belum terdaftar | Tambahkan URL basis ke Tools/File → Options → Expert Advisors → Allow WebRequest (bagian 4) |
| `invalid content type` | Request bukan JSON | Pastikan EA versi terbaru; jangan mengubah header `Content-Type: application/json` |
| EA tidak mengirim apa pun | AutoTrading mati, `InpAutoSync=false`, API key kosong, atau `InpDryRun=true` | Periksa toolbar Algo Trading dan tab Inputs |
| Log hanya muncul pesan Strategy Tester | EA dijalankan di tester | Gunakan terminal demo + mock API, bukan Strategy Tester |
| Semua record terlihat sebagai duplikat | File state terhapus saat reinstall | Normal (409). Biarkan EA menandainya; hindari menghapus state kembali |
| Angka P&L dobel di jurnal (MT5) | Record `order`/`position` ikut dihitung | Pastikan backend menghormati `count_as_trade:false`; hanya `record_type:"trade"` yang dihitung |

---

## 9. Catatan implementasi

- MQL4/MQL5 **tidak memiliki serializer JSON bawaan**. Kedua EA memakai builder
  JSON manual dengan escape yang benar untuk tanda kutip, backslash, karakter
  kontrol, dan Unicode (`\uXXXX`). Payload yang dihasilkan ASCII murni.
- API key **hanya** dikirim lewat header `X-Api-Key`; tidak pernah muncul di
  `Print()`, `Comment()`, atau file dry-run.
- MT5 memisahkan secara tegas **deal** (transaksi terealisasi, satu-satunya yang
  dihitung sebagai trade), **position** (snapshot, `count_as_trade:false`), dan
  **order** (snapshot pending, `record_type:"order"`, `count_as_trade:false`).
  Ini mencegah double counting.
- Status `409` dianggap sukses (already-applied) oleh EA sesuai kontrak API.
