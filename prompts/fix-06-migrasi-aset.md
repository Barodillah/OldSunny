# Migrasi 6 aset terberat: bewhy.id -> cssunmotor.com Asset Manager

## Konteks
Aset lama di bewhy.id sudah dikompres dan diunggah ke Asset Manager
cssunmotor.com (folder Website). Verifikasi HTTP 200 sudah dilakukan untuk
URL baru. Tugas ini mengganti referensi di kode sumber.

## Pemetaan (LAMA -> BARU), ganti di seluruh `src/`
1. `https://bewhy.id/wp-content/uploads/asset_6ad1ee0c638789.59406921.mp4`
   -> `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699edea30.89571169.mp4`
2. `https://bewhy.id/wp-content/uploads/asset_6ad35b160330c6.97658223.png`
   -> `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699ef5021.84514368.webp`
3. `https://bewhy.id/wp-content/uploads/url_6ab0a0964447f8.27266986.png`
   -> `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699ef7289.45802049.webp`
4. `https://bewhy.id/wp-content/uploads/url_6acf48b4e326b2.90529833.webp`
   -> `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699ef96d3.47970593.webp`
5. `https://bewhy.id/wp-content/uploads/url_6ad2dd787306e5.19436225.jpg`
   -> `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699efc3c0.80304750.webp`
6. `https://bewhy.id/wp-content/uploads/asset_6ad20f3f4c1a78.73235556.jpeg`
   -> `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699eff306.81810493.webp`

Perhatian:
- Berkas 1 adalah `HERO_BG_VIDEO_URL` di `src/components/HeroSection.jsx`,
  video latar hero. Ganti dengan URL video baru (mp4, sudah dikompres
  31 MB -> 5 MB).
- Berkas 2-6 berubah EKSTENSI (png/jpg/jpeg menjadi webp). Pastikan tidak ada
  penggabungan string yang merusak, selalu ganti URL penuh.
- Nomor 6 dipakai juga sebagai `defaultImage` di Navbar dan DealerTeamSection;
  ganti semua kemunculannya.
- JANGAN menyentuh URL bewhy.id lain (45 file sisanya) dan jangan menyentuh
  URL `csdwindo.com`.

## Definisi selesai dan daftar cek yang WAJIB kamu jalankan sendiri
Laporkan hasil asli tiap cek, bukan klaim:
1. `grep -rn "6ad1ee0c638789\|6ad35b160330c6\|6ab0a0964447f8\|6acf48b4e326b2\|6ad2dd787306e5\|6ad20f3f4c1a78" src/`
   harus kosong (0 kecocokan).
2. `grep -rc "asset_6b0d2699" src/` menunjukkan referensi baru terpasang;
   sebut jumlah per berkas.
3. `npm run build` lulus tanpa error.
4. Pastikan keenam URL baru ada di bundle `dist/assets/*.js`.
5. `git diff --stat` hanya menyentuh berkas yang memang berisi URL lama.
