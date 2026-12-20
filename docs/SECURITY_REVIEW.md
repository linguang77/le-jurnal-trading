# 🛡️ Skill Inspector: `hallmark`

**Source:** `.opencode/skills/hallmark` · repo commit `04977e1` (Nutlope/hallmark)
**Verdict:** CAUTION — boleh dipakai untuk desain/audit, jangan jalankan skrip instalasi atau image generation otomatis
**Risk:** 100/100 · CRITICAL · `DO_NOT_INSTALL` (static scanner)
**Install posture:** aktif sebagai skill desain; jangan dijalankan dengan `TOGETHER_API_KEY` tanpa persetujuan.

## Ringkasan

SkillSpector memberi skor maksimal karena skill ini berisi skrip yang menjalankan `child_process`, menghubungkan ke browser via CDP, dan memiliki endpoint image generation. Setelah membaca sumbernya, semua perilaku sensitif **terdokumentasi, opt-in, dan dikendalikan pengguna**. Skor tinggi bukan bukti niat jahat; dia hanya mengukur permukaan berisiko.

## Bukti utama

| Rule / pola | Lokasi | Penilaian |
|---|---|---|
| `process.env.TOGETHER_API_KEY` | `scripts/imagegen.mjs:60` | Opt-in. Tanpa key, fallback ke CSS-art/placeholder. Tidak mengirim data diam-diam. |
| `https://api.together.xyz/v1/images/generations` | `scripts/imagegen.mjs:6` | Tujuan tercantum jelas; hanya dipakai saat image generation diminta. |
| `execSync` / `execFileSync` | `capture.mjs:43`, `picture.mjs:22`, `install.mjs:102`, `lint-hook.mjs:3` | Dipakai untuk mencari Chrome/local font dan menjalankan skrip sendiri. Tidak ada unduhan kode dari URL. |
| `puppeteer.connect http://127.0.0.1:<port>` | `capture.mjs:60` | Hanya localhost, untuk screenshot browser. |
| `spawn(process.execPath, ...)` | `capture.test.mjs:24` | Test-only. |

## Guardrails

1. Jangan jalankan `imagegen.mjs` atau set `TOGETHER_API_KEY` tanpa persetujuan eksplisit.
2. Jangan jalankan `install.mjs` / `install-hook.mjs` — skill sudah aktif di proyek ini.
3. Batasi pemakaian ke `sloplint.mjs` dan `theme.mjs` (audit/token) saja.

## Yang tidak saya periksa

Lima skill lain (`ponytail`, `ponytail-review`, `skillspector`, `taste-skill`, `caveman`) belum selesai dipindai karena pemindaian menjauh dari batas waktu. Verdict untuk `hallmark` tidak berlaku untuk skill lain.
