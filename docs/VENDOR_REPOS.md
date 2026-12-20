# Repo pihak ketiga yang dipakai

Tiga repo yang Anda minta sudah di-clone ke folder `vendor/`. Berikut status pemakaiannya secara jujur:

| Repo | Lokal | Jenis | Dipakai untuk |
| --- | --- | --- | --- |
| `VoltAgent/awesome-design-md` | `vendor/awesome-design-md` | Kumpulan file `DESIGN.md` | Satu file desain (Bugatti) diadaptasi menjadi `DESIGN.md` di root sebagai otoritas visual premium. |
| `affaan-m/ECC` | `vendor/ECC` | Plugin agen coding (72 agent, 328 skill), **bukan library runtime web** | Aturan rekayasa (TDD, security-first, immutability, no fake functionality) diadopsi ke `AGENTS.md` di root. Tidak dipasang sebagai dependency aplikasi karena tidak relevan untuk runtime. |
| `img2threejs/img2threejs` | `vendor/img2threejs` | Skill Python untuk rekonstruksi objek 3D prosedural dari satu gambar | Direferensikan sebagai prinsip kerja 3D (code-only, evidence-backed). Pipeline Python tidak dijalankan karena environment ini tidak punya Python; Bumi memakai tekstur nyata lokal (`apps/web/public/textures/earth.jpg`). |
| `OWASP/CheatSheetSeries` | `vendor/OWASP-CheatSheetSeries` | Referensi keamanan aplikasi (399 file) | Dipakai sebagai dasar hardening: validasi input di boundary, header keamanan di `next.config.mjs`, rahasia server-only, RLS, dan aturan `AGENTS.md`. Tidak ada kode aplikasi yang disalin. |

## Skill agen tambahan (batch kedua)

Semua di-clone ke `vendor/` pada 2026-12-15. Ini adalah **skill/plugin agen**, bukan dependency runtime — tidak di-`import` ke aplikasi.

| Repo | Lokal | Files | Fungsi | Status pemakaian |
| --- | --- | --- | --- | --- |
| `DietrichGebert/ponytail` | `vendor/ponytail` | 234 | Filosofi "lazy senior dev": perubahan terkecil yang lengkap, tanpa abstaksi berlebih | Prinsip diadopsi di `AGENTS.md` |
| `NVIDIA/SkillSpector` | `vendor/SkillSpector` | 626 | Security scanner untuk skill agen (71 pola, 17 kategori) | Tersedia untuk memindai skill sebelum dipakai. Butuh Python 3.12+ — belum dijalankan di environment ini |
| `Nutlope/hallmark` | `vendor/hallmark` | 860 | Skill desain anti-AI-slop, 50 tema + lint browser | Referensi desain; gate Floor/Reflex/Finish dipakai sebagai acuan audit UI |
| `Leonxlnx/taste-skill` | `vendor/taste-skill` | 1665 | Skill selera desain + TasteCode desktop app | Referensi desain; tidak dipasang sebagai dependency |
| `vercel-labs/web-interface-guidelines` | `vendor/web-interface-guidelines` | 5 | Panduan antarmuka (keyboard, focus ring, target 24/44px, input 16px, dll.) | Dipakai sebagai checklist aksesibilitas |
| `trailofbits/skills` | `vendor/trailofbits-skills` | 1663 | Marketplace skill keamanan untuk analisis & testing | Referensi keamanan |
| `JuliusBrussee/caveman` | `vendor/caveman` | 1950 | Harness coding agent multi-model | Referensi tooling; tidak diintegrasikan ke runtime |

**Belum diaktifkan sebagai skill OpenCode/Claude otomatis.** Folder skill belum terdaftar di `~/.claude/skills` atau konfigurasi sejenis. Jika ingin aktif sebagai slash-command, daftarkan path `vendor/<repo>/skills` ke harness masing-masing. Tidak saya lakukan otomatis karena menyentuh konfigurasi home directory di luar proyek.

## Hasil pemindaian keamanan

- SkillSpector 2.13.9 terpasang (Python 3.12.10).
- `hallmark` dipindai: skor 100/100 CRITICAL oleh static scanner, tetapi review sumber menghasilkan **CAUTION** (perilaku sensitif terdokumentasi, opt-in, localhost-only). Detail: `docs/SECURITY_REVIEW.md`.
- Skill lain belum selesai dipindai; jangan menganggapnya terverifikasi.

## Catatan

- Tidak ada kode dari repo di atas yang di-copy-butak ke dalam aplikasi tanpa atribusi.
- `DESIGN.md` mencantumkan sumber aslinya di baris pertama.
- `AGENTS.md` mencantumkan asal aturan dari ECC.
- Jika Anda ingin pipeline `img2threejs` benar-benar dijalankan untuk membuat model 3D prosedural dari gambar, diperlukan Python 3.10+ dan runtime browser showcase — itu bisa saya siapkan di sesi terpisah.
