# Perubahan UI/UX — permintaan pengguna (2026-11-26)

Ringkasan 8 perubahan yang diminta, beserta status dan keterangan jujurnya.

| # | Permintaan | Status | Catatan |
| --- | --- | --- | --- |
| 1 | Jam bulat: dua dial bersebelahan, angka kelipatan 2 saja, tapi ada garis tick di celah untuk angka ganjil | Selesai | `apps/web/src/components/ui/time-dial.tsx`. Dial Jam + Menit selalu tampil berdampingan; label hanya `00,02,…,22` / `00,02,…,58`; setiap nilai (termasuk ganjil) tetap bisa dipilih lewat tick. Preset + tombol ± tetap ada. |
| 2 | Hilangkan exit price, jam exit, tanggal exit dari tampilan entry | Selesai | Field tersebut tidak lagi di tampilan utama. Tetap tersedia di **Field lanjutan** untuk transaksi `closed` (default status kini `open`), supaya perhitungan P&L tetap benar. |
| 3 | Satu tampilan; field lanjutan tetap ada, diletakkan di bawah entry | Selesai | `apps/web/src/components/trades/trade-form.tsx` ditulis ulang sebagai satu Card: bagian Entry di atas, panel **Field lanjutan** (exit, biaya, evaluasi) di bawah. |
| 4 | Fitur ganti bahasa, utamakan Indonesia & Inggris | Selesai (terbatas) | `apps/web/src/lib/i18n/**` + `language-switcher.tsx`. **Bahasa Indonesia & Inggris diterjemahkan penuh.** 52 bahasa lain bisa dipilih tetapi memakai fallback Inggris dan ditandai badge **EN** + tooltip "Terjemahan sedang dikerjakan". Tidak ada klaim terjemahan palsu. |
| 5 | Sidebar lebih simpel seperti grup Telegram | Selesai | `sidebar.tsx`: daftar rata 16 item, tanpa judul grup; tiap baris berupa kotak ikon + label. Mode collapse tetap ada. |
| 6 | Fitur Edukasi di Overview (materi menyusul) | Selesai | `apps/web/src/lib/education/content.ts` sengaja **kosong** (`[]`) dengan contoh komentar. UI menampilkan 3 slot placeholder non-klik bertanda "Materi menyusul". Tempat memasukkan materi sudah siap. |
| 7 | Warna `#D8D8D8` light silver + shadow elegan | Selesai | `globals.css`, `tailwind.config.ts`, `layout.tsx`: default tema `light`, background `#D8D8D8`, card `#F5F5F5`, border `#BEBEBE`, shadow lembut. Tema gelap masih tersedia lewat toggle di Settings. |
| 8 | Fitur NEWS di Overview | Selesai | `apps/web/src/lib/news/store.ts` + seksi NEWS di Overview. Form tambah berita (judul, sumber, URL, ringkasan), tersimpan di localStorage, bisa dihapus. **Tidak ada berita palsu** — empty state eksplisit. |

## Verifikasi

```
pnpm typecheck                       → lolos (7 package)
pnpm test                            → 89 test lolos
pnpm --filter @tradelog/web build    → lolos, 29 static page, 39 route
```

## Putaran berikutnya (permintaan lanjutan)

| Permintaan | Status | Catatan |
| --- | --- | --- |
| Background hitam, logo hijau → silver | Selesai | `globals.css` kembali ke `#08090A`; `BrandMark` memakai gradasi perak `#F4F6F5 → #B9C0BB → #7E8882`. Aksen emerald tetap dipakai untuk profit/UI. |
| Kelompokkan fitur seperti kode awal + tambah Edukasi & News | Selesai | Sidebar kembali memakai judul grup (Overview, Journal, Intelligence, **Information**, Integrations, Workspace) dengan 18 item. Halaman `/edukasi` dan `/news` ditambahkan. |
| Logo bertema bintang | Selesai | `apps/web/src/components/layout/brand-mark.tsx`: bintang lima + dua sparkle pada ubin perak. Dipakai di sidebar, auth, dan Overview. |
| News terhubung ke Forex Factory | Selesai | `GET /api/news/forexfactory` mengambil mirror kalender komunitas `https://nfs.faireconomy.media/ff_calendar_thisweek.json`, cache 5 menit, normalisasi data. Halaman `/news` menampilkan tabel event (negara, dampak, forecast, previous) + berita lokal. Overview menampilkan 5 event High Impact. Jika upstream gagal → error nyata, bukan data palsu. |

**Transparansi Forex Factory:** Forex Factory tidak menyediakan API publik resmi. Integrasi ini memakai mirror kalender komunitas yang sudah diverifikasi Respons 200 dan data nyata. Tidak ada klaim API resmi.

Verifikasi putaran ini: typecheck lolos, 89 test lolos, build lolos (31 halaman statis + 41 route termasuk 3 route baru).

## Putaran ketiga (permintaan lanjutan)

| Permintaan | Status | Catatan |
| --- | --- | --- |
| Background hitam glossy + hijau → biru langit | Selesai | `--background` `#06080A` dengan sheen glossy; `--profit`/`--accent` = `#38BDF8` (sky blue). Loss tetap merah, logo tetap perak. |
| Jam di Tambah Jurnal dikembalikan seperti awal | Selesai | Jam entry/exit kembali memakai input waktu native (`type="time"`). |
| "Sisi" → "Posisi", tambah Emosi & keyakinan ber-emoji | Selesai | Field `confidence` ditambahkan ke `Trade`, validasi Zod, migrasi `0007`, mapper, form dan detail trade. Emosi dipindah ke tampilan utama. |
| News auto-update, periode mingguan, popup animasi; popup juga di kalender | Selesai | News: refresh tiap 5 menit + filter Minggu ini/Semua + `Dialog` animasi. Kalender: popup detail hari dengan animasi. |
| Materi yang dipakai Trading Coach | Dijelaskan | Kartu "Bahan apa yang dipakai Trading Coach?" di halaman AI: hanya transaksi nyata + aturan risiko + sample size. Materi Edukasi **tidak** dipakai. |
| Rekap trading bulanan otomatis di akhir bulan + animasi | Selesai | Komponen `MonthlyRecap` di Dashboard; tanggal akhir bulan dihitung dengan `new Date(y, m+1, 0).getDate()` (28/29/30/31), disimpan per `YYYY-MM` di localStorage. |

**Catatan:** migrasi `0007_trade_confidence.sql` perlu dijalankan di Supabase (sudah termasuk `supabase/BOOTSTRAP.sql` yang diperbarui).

## Putaran keempat (tampilan sinematik & 3D)

| Permintaan | Status | Catatan |
| --- | --- | --- |
| Tampilan awal seperti game Mobile Legends + animasi gerak | Selesai | `IntroSplash`: cinematic bars, silver star logo, reveal judul/tagline, progress bar, fade-out; sekali per sesi, ada tombol Lewati dan fallback `prefers-reduced-motion`. |
| Dashboard & halaman lain berbentuk 3D + shadow premium | Selesai | `.panel` dan `.premium-3d` di `globals.css`: perspective, rotateX/rotateY halus saat hover, shadow berlapis. |
| News ada 3D Bumi | Selesai | `Globe3D` memakai `three` + `@react-three/fiber` + `@react-three/drei`: bumi wireframe dengan glow, bintang, cincin, dan marker negara dari event kalender nyata. Dimuat dinamis tanpa SSR. |

Dependensi baru di `apps/web`: `three@0.170.0`, `@react-three/fiber@8.17.10`, `@react-three/drei@9.117.3`, `@types/three@0.170.0` (dipasang otomatis).

## Putaran kelima (identitas visual final & panduan)

| Permintaan | Status | Catatan |
| --- | --- | --- |
| Palet `#14213D` / `#F4EDE0` / `#87CEEB` untuk tombol | Selesai | Navy sebagai background, cream sebagai teks, sky blue khusus tombol/CTA; profit teal & loss merah tetap dibedakan. |
| Font Times New Roman + kapital di awal kata | Selesai | Font global `Times New Roman`; `text-transform: capitalize` pada heading, label, tombol, dan table head. Kode teknis (MT4, XAUUSD) sengaja dikecualikan dari kapitalisasi paksa. |
| Fitur Language benar-benar berfungsi | Selesai | Switcher tampil juga di layar kecil; terjemahan penuh ID/EN diperluas ke judul Overview, Dashboard, News, Edukasi, dan form. Bahasa lain tetap jujur memakai fallback Inggris berlabel EN. |
| Bumi 3D bergaya GetLayers di website | Selesai | `Globe3D`: 800 titik partikel, busana koneksi Bezier dengan titik berjalan, marker berdenyut, palet navy/cream/sky. Tetap WebGL-fallback. |
| Panduan integrasi TradingView / MT4 / MT5 | Selesai | `docs/INTEGRATION_GUIDE.md` — langkah koneksi, payload, secret, Allow WebRequest, input EA, manual sync, mock API, troubleshooting, batasan nyata. |

Verifikasi: typecheck 12/12, 89 test lolos, build lolos (31 halaman).

## Putaran keenam (ThreeUI source asli)

| Permintaan | Status | Catatan |
| --- | --- | --- |
| News bergaya Product Showcases + klik news → Bumi berputar & zoom ke negara | Selesai | News memakai tiga panel editorial bernomor Volume 01/02/03; klik event mengirim `focus: {country, impact}` ke `Globe3D`. Globe melakukan rotasi shortest-path ke negara + zoom kamera `3.7 → 2.55`, highlight berdenyut, lalu kembali saat fokus dihapus. |
| Edukasi = `CompleteShelfLandingPage` dari ThreeUI | Selesai | Memakai paket resmi `@designcodeio/threeui@1.2.0` dengan **delapan props persis** dari source. File kanonik `complete-shelf-v2.html` disalin dari paket; SHA-256 `606F200FED86…` sama persis dengan revisi sumber. Import memakai subpath untuk menghindari modul asset yang tidak kompatibel dengan webpack Next 14. |
| Intro = `SemanticBloom` dengan nama LE JURNAL TRADING + efek mati TV | Selesai | `<SemanticBloom mode="dark" text="LE JURNAL TRADING" size={1} opacity={1} />` persis; keluar dengan animasi `jl-tv-off` (collapse ke garis terang lalu hitam). Session-scoped, ada Lewati, reduced-motion, timeout 4 detik. |

**Catatan source:** sesuai instruksi, komponen tidak direkonstruksi dari preview/Screenshot — memakai source/package resmi ThreeUI. Verifikasi: SHA aset cocok, typecheck lolos, build lolos (hanya warning autoprefixer dari CSS ThreeUI), 89 test lolos, aset ter-serve HTTP 200 / 900.296 byte. Verifikasi visual penuh di browser tidak bisa dilakukan dari sesi agent karena halaman memerlukan login Supabase; silakan cek langsung di browser Anda setelah login.

## Putaran ketujuh (koreksi tampilan & repo)

| Permintaan | Status | Catatan |
| --- | --- | --- |
| Intro tidak muncul di laptop | Diperbaiki | Gate `sessionStorage` dihapus — intro kini diputar pada setiap pembukaan halaman penuh. Tombol Lewati tetap ada. Jalur reduced-motion diperpanjang menjadi 1,8 s agar tetap terlihat. |
| Edukasi satu frame saja | Selesai | Halaman Edukasi sekarang hanya satu `shader-frame` berisi `CompleteShelfLandingPage`; header dan seksi materi lain dihapus. |
| Bumi realistis + satu frame + panel kanan bulanan | Selesai | Tekstur Bumi nyata (NASA Blue Marble, 512 KB) disimpan lokal dan dipetakan ke bola. Grid/partikel direduksi agar daratan terbaca. News jadi satu Card: Bumi kiri, panel kanan mengambang dengan tab Kalender/Berita Saya, filter periode **Bulan ini/Semua**, klik event → fokus+zoom. |
| Repo awesome-design-md | Dipakai | Di-clone ke `vendor/awesome-design-md`; `DESIGN.md` (Bugatti) diadaptasi ke root sebagai otoritas visual premium, dengan atribusi. |
| Repo ECC | Dipakai | Di-clone ke `vendor/ECC`. Ini plugin harness agen, bukan dependency runtime; aturannya (TDD, security-first, immutability, no fake functionality) diadopsi ke `AGENTS.md`. Tidak dipasang sebagai npm dependency aplikasi. |
| Repo img2threejs | Dipakai sebagai referensi | Di-clone ke `vendor/img2threejs`. Pipeline Python tidak bisa dijalankan (tidak ada Python di environment); prinsip code-only/evidence-backed dipakai, Bumi memakai tekstur lokal. Detail di `docs/VENDOR_REPOS.md`. |

Verifikasi: typecheck lolos, 89 test lolos, build lolos (31 halaman).

## Putaran kedelapan (akses publik, aplikasi, keamanan)

| Permintaan | Status | Catatan |
| --- | --- | --- |
| News gambar tidak muncul | Diperbaiki | Tekstur Bumi ter-serve HTTP 200. Komponen kini punya lapisan gambar statis `/textures/earth.jpg` yang tampil saat WebGL belum siap / gagal / texture suspense; Canvas menimpa setelah siap. |
| Website bisa dipakai semua orang | Selesai | Tombol **Lanjut sebagai Tamu — tanpa akun** di `/login`. Mode tamu memakai data contoh localStorage, tidak menyentuh Supabase. |
| Buat aplikasinya | Selesai (web) / siap build (Android) | PWA: `manifest.webmanifest` + `icon.svg` + metadata, bisa di-install dari Chrome/Edge. Android: `apps/mobile/eas.json` dengan profil development/preview/production; build APK/AAB butuh akun EAS. |
| Rapikan & lebih bagus | Selesai | News jadi satu frame, Edukasi satu frame, dependency hook dirapikan, warning build berkurang. |
| Repo keamanan | Selesai | `OWASP/CheatSheetSeries` di-clone ke `vendor/` (399 file). Dipakai untuk header keamanan di `next.config.mjs`, validasi input, rahasia server-only, RLS, dan aturan `AGENTS.md`. Tidak ada klaim "anti-hack 100%". |

Verifikasi: typecheck lolos, 89 test lolos, build lolos (31 halaman).

## Yang perlu Anda lakukan setelah perubahan

1. Restart dev server (Ctrl+C, lalu `pnpm.cmd --filter @tradelog/web dev`) karena build menimpa folder `.next`.
2. Refresh browser (Ctrl+F5) untuk membersihkan cache.
3. Pilih bahasa lewat ikon globe di header (default: Indonesia; available: English + 52 bahasa dengan fallback EN).
4. Masukkan materi edukasi ke `apps/web/src/lib/education/content.ts` kapan saja — kartu akan otomatis berubah dari placeholder ke materi nyata.
