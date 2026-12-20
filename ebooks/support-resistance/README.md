# E-BOOK — Support & Resistance

E-book edukasi trading berbahasa Indonesia, 13 bab, 30 halaman A4. Ditujukan untuk trader yang **belum tahu apa-apa tentang pasar**: mulai dari apa itu lilin harga, lantai/plafon, zona, sampai tiga cara masuk posisi dan cara mencatatnya di jurnal.

Hasil akhir: **`E-BOOK-Support-dan-Resistance.pdf`** di folder ini.

---

## 1. Isi paket

| Path | Fungsi |
| --- | --- |
| `E-BOOK-Support-dan-Resistance.pdf` | Produk jadi — siap dibaca / dicetak / dibagikan |
| `src/content.json` | **Sumber tunggal** seluruh teks, daftar istilah, dan daftar sumber |
| `src/charts/*.png` | 11 chart contoh (candlestick asli + anotasi) |
| `src/ebook.html`, `src/cover.html` | HTML cetak yang dipakai untuk membuat PDF |
| `scripts/chart-data.mjs` | Definisi skenario harga + generator OHLC deterministik |
| `scripts/render-charts.mjs` | Render chart PNG memakai TradingView Lightweight Charts |
| `scripts/render-ebook.mjs` | HTML → PDF + footer/nomor halaman |
| `scripts/sync-app.mjs` | Menyalin isi e-book ke aplikasi LE JURNAL TRADING |
| `scripts/build.mjs` | Satu perintah untuk semua langkah di atas |
| `scripts/preview-pages.mjs` | Cek visual section sebelum PDF dibuat (render check) |
| `scripts/preview-app.mjs` | Cek visual halaman pembaca di aplikasi (butuh dev server jalan) |

Semua harga di chart **buatan/deterministik** untuk keperluan ilustrasi. Tidak ada angka yang diambil dari pasar live dan tidak ada klaim profit.

---

## 2. Cara membangun ulang

Butuh Node 20+ dan Google Chrome terpasang (script memakai `puppeteer-core`, bukan mengunduh browser).

```powershell
cd ebooks\support-resistance

# pertama kali saja, jika node_modules belum ada
cd .tooling
npm.cmd install
cd ..

node scripts/build.mjs
```

`build.mjs` menjalankan: render chart → render PDF → sinkron ke web.

Jika `node` tidak menemukan `puppeteer-core`, pastikan junction `node_modules` → `.tooling/node_modules` ada. Di Windows:

```powershell
New-Item -ItemType Junction -Path node_modules -Target .tooling\node_modules -Force
```

---

## 3. Cara memakai di LE JURNAL TRADING

Integrasi sudah dilakukan, bukan sekadar panduan teori.

### Yang sudah terpasang

1. **Menu E-BOOK** di sidebar (grup *Information*), mengarah ke `/ebooks` (rak buku).
2. **Halaman pembaca** — `/ebooks/support-resistance`: daftar isi di kiri, halaman bergaya kertas di kanan, dua halaman berdampingan, bookmark lokal, navigasi keyboard, dan tombol **Unduh PDF**.
3. **PDF** tersedia di `/ebooks/support-resistance.pdf` (disalin ke `apps/web/public/ebooks/`).
4. **Semua 13 bab** dibaca dari `apps/web/src/lib/education/content.ts` lewat model buku di `apps/web/src/lib/books/content.ts`. Kartu **Perpustakaan E-BOOK** di halaman **Overview** otomatis terisi.
5. **Chart** tersedia di `/ebooks/sr/*.png` untuk dipakai di halaman mana pun.

### Cara pakai sehari-hari

1. Buka aplikasi → sidebar → **E-BOOK**.
2. Baca **satu bab per hari**. Jangan habiskan sekali duduk.
3. Buka chart trading Anda, gambar **satu level saja** sesuai bab hari itu.
4. Ambil screenshot dan simpan lewat **TradingView → Manual Journal** (empat kategori screenshot tersedia).
5. Isi kolom **Analysis** dengan kalimat pendek, misalnya:
   `Support 1.0810, entry setelah lilin hijau ditutup, stop 1.0790, target 1.0900.`
6. Tutup trade, isi hasilnya, lalu lihat apakah levelnya bekerja. AI Coach hanya menganalisis catatan ini — jadi Catatan yang rapi adalah sumber datanya.

### Alur jika materi diedit

`src/content.json` adalah satu-satunya tempat yang boleh diubah. Setelah mengubah teks atau chart:

```powershell
node scripts\build.mjs
```

Perintah itu menulis ulang PDF, chart, dan `content.ts` secara otomatis. Jangan mengedit `content.ts` langsung — akan ditimpa.

---

## 4. Catatan visual

Chart dibuat dengan **TradingView Lightweight Charts** (repo asli ada di `vendor/lightweight-charts`, klon dangkal dari repo resmi). Anotasi zona, garis, trendline, dan panah digambar sebagai overlay SVG di atas canvas chart — hasilnya menyerupai chart trading sungguhan, bukan diagram buatan.

Tipografi sengaja memakai font sistem (`Constantia`, `Georgia`, `Segoe UI`, `Consolas`) supaya PDF terbaca natural dan tidak bergantung pada font eksternal. Warna mengikuti palet merek LE JURNAL TRADING (navy `#14213D`, kream `#F4EDE0`, aksen `#C87046`).

---

## 5. Sumber materi

Dirangkum dari sumber terkenal dan kelas pemula: Investopedia, Fidelity, IG Academy, CME Group, BabyPips School of Pipsology, Babypips Forexpedia, CFI, Britannica Money, Capital.com, seri video YouTube Babypips, dan buku klasik *Technical Analysis of the Financial Markets* (John J. Murphy). Daftar lengkap beserta URL ada di `src/content.json` bagian `sources` dan di halaman terakhir PDF.

Bukan nasihat investasi. Tidak ada strategi yang menjamin keuntungan. Uji di akun demo sebelum memakai uang sungguhan.
