# Cara menyambungkan (paling singkat)

Buka menu **Hubungkan** di sidebar (`/connect`), login dengan akun Supabase (bukan tamu).

## TradingView
1. Klik **Buat koneksi otomatis** pada kartu TradingView.
2. Tempel **Webhook URL** yang muncul di *Create Alert → Webhook URL*.
3. Tempel **Secret** sebagai header `x-webhook-secret`.
4. Tempel **Message** ke kolom *Message*. Selesai.

> Alert adalah **sinyal**. Catat transaksi nyata di *Manual Journal*, lalu cocokkan di *Matching*.

## MT4 / MT5
1. Klik **Buat koneksi otomatis** pada kartu MT4 atau MT5.
2. Klik **Unduh EA (siap pakai)** — kunci dan alamat sudah tertanam di file, tidak perlu mengetik input.
3. Compile di MetaEditor (F7), pasang EA di chart, aktifkan Algo Trading.
4. Tools → Options → Expert Advisors → **Allow WebRequest**, tempel **Origin** yang muncul di halaman. Selesai.

Setelah yakin, ubah `InpDryRun=false`.

## Catatan
- Kunci dibuat otomatis oleh server, hanya ditampilkan sekali, dan disimpan sebagai hash.
- Untuk dipakai orang lain, website harus di **HTTPS publik** (bukan `127.0.0.1`).
- Butuh Supabase migasi `0001`–`0007` dan minimal satu trading account — keduanya dibuat otomatis oleh tombol di atas bila belum ada.
