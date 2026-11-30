# Perbaikan batch 1+2: ganti URL video/og/csdwindo + rapikan aset lokal

## Konteks
Semua berkas pengganti sudah diunggah ke Asset Manager cssunmotor.com
(folder Website) dan terverifikasi HTTP 200. Tugas ini mengganti referensi
di kode dan membersihkan aset lokal.

## A. Ganti 3 video bewhy.id (src/)
1. `https://bewhy.id/wp-content/uploads/asset_6ad1f10e16a491.82974221.mp4`
   -> `https://cssunmotor.com/wp-content/uploads/asset_6b0d3178502d59.25930493.mp4`
   (SalesList.jsx sekitar baris 375)
2. `https://bewhy.id/wp-content/uploads/url_6acb321e18d7d3.92845255.mp4`
   -> `https://cssunmotor.com/wp-content/uploads/asset_6b0d3178537378.82606263.mp4`
   (FeaturedVehiclesSection.jsx sekitar baris 111). DI BERKAS YANG SAMA,
   ubah atribut `preload="auto"` pada elemen video itu menjadi
   `preload="metadata"`.
3. `https://bewhy.id/wp-content/uploads/asset_6ad1bff9cbc285.84139036.mp4`
   -> `https://cssunmotor.com/wp-content/uploads/asset_6b0d31785473e4.54060928.mp4`
   (Vehicles.jsx sekitar baris 276)

## B. Perbaiki og:image 404 (7 referensi)
Ganti URL 404 berikut (perhatikan: HANYA yang prefix cssunmotor.com; URL
dengan nama file sama di bewhy.id masih hidup dan JANGAN disentuh):
- LAMA: `https://cssunmotor.com/wp-content/uploads/url_6ab0a0771891e7.52336063.webp`
- BARU: `https://cssunmotor.com/wp-content/uploads/asset_6b0d317856f8e3.35253896.webp`
Lokasi: `src/utils/seo.js` (baris 35, 44, 207), `public/index.php`
(47, 54, 173), `public/seo-db-provider.php` (356).

## C. Ganti 5 gambar csdwindo.com -> WebP (ekstensi berubah png->webp)
1. `https://csdwindo.com/media/mmksi/destinator.png` -> `https://cssunmotor.com/wp-content/uploads/asset_6b0d3178559f58.92034821.webp`
2. `https://csdwindo.com/wp-content/uploads/newxforcetr.png` -> `https://cssunmotor.com/wp-content/uploads/asset_6b0d317855dac3.76850218.webp`
   (jika ada varian `csdwindo.com/media/mmksi/newxforcetr.png` yang 404,
   ganti juga ke URL baru yang sama)
3. `https://csdwindo.com/media/mmksi/xpander.png` -> `https://cssunmotor.com/wp-content/uploads/asset_6b0d31785653d8.09892427.webp`
4. `https://csdwindo.com/media/mmksi/pajero.png` -> `https://cssunmotor.com/wp-content/uploads/asset_6b0d3178569535.28223536.webp`
5. `https://csdwindo.com/media/mmksi/l300.png` -> `https://cssunmotor.com/wp-content/uploads/asset_6b0d317856c580.51346814.webp`
Cari dengan grep `csdwindo.com` di `src/` dan ganti SEMUA kemunculannya
(termasuk di `src/utils/seo.js`). Jangan menyentuh URL csdwindo.com yang
sudah .webp atau endpoint api/pricelist.

## D. Rapikan aset lokal (tanpa mengubah referensi)
1. `public/media/aksesoris/` (68 berkas, 25,14 MB): kompres DI TEMPAT dengan
   NAMA FILE TIDAK BERUBAH supaya tidak ada referensi yang perlu diubah:
   - PNG: Pillow, resize maks lebar 1600px (LANCZOS), simpan PNG
     `optimize=True`; bila masih di atas 400 KB, turunkan warna jadi
     `quantize(256)` lalu simpan; jika tetap besar, boleh simpan sebagai
     `.webp` NAMA BARU + update referensinya (catat di laporan).
   - JPG: Pillow re-encode quality 80, optimasi, ukuran asli dipertahankan.
   - WebP beresolusi raksasa (>2000px): resize maks 1600px, quality 80.
   Target: total folder di bawah 6 MB.
2. Duplikat biner identik (4 grup, terverifikasi SHA-256 oleh audit
   `prompts/audit-07-aset-hasil.md`): sisakan SATU berkas per grup yang
   direferensikan kode, hapus salinan lainnya. Verifikasi referensi berkas
   yang dihapus = 0 dengan grep sebelum hapus.
3. 11 berkas yatim (2,04 MB; daftarnya di `prompts/audit-07-aset-hasil.md`
   bagian berkas yatim, termasuk `public/sales/*.jpg`, `src/assets/hero.png`,
   `src/assets/vite.svg`, `src/assets/react.svg`, `public/favicon.svg`,
   `public/icons.svg`, Dashcam duplikat): HAPUS hanya yang grep referensinya
   benar-benar 0 di `src/`, `public/`, `index.html`, dan `public/knowledge/`.
   Kalau ada yang ternyata direferensikan, biarkan dan catat.
4. Hapus berkas yatim dari `dist/` juga (dia akan ter-regenerate saat build).

## Batasan
- Jangan menyentuh: URL bewhy.id lain yang tidak terdaftar, api/ Laravel,
  konfigurasi, .env, dan berkas portal lain di luar yang terdaftar.
- Tanpa dependensi baru.

## Definisi selesai dan daftar cek yang WAJIB kamu jalankan sendiri
Laporkan hasil asli tiap cek, bukan klaim:
1. Grep lama nol: `6ad1f10e16a491|6acb321e18d7d3|6ad1bff9cbc285` di `src/`
   = 0; `cssunmotor.com/wp-content/uploads/url_6ab0a0771891e7` = 0;
   `csdwindo.com.*\.png` di `src/` = 0.
2. Grep baru: `asset_6b0d31785` ada di bundle `dist/assets/*.js`.
3. `preload="auto"` tidak ada lagi di FeaturedVehiclesSection.jsx.
4. `npm run build` lulus tanpa error; catat ukuran total `dist/`.
5. `du -sh public/media/aksesoris` setelah kompresi (target di bawah 6 MB).
6. `git diff --stat` tidak menyentuh berkas di luar cakupan; tampilkan.
7. Tabel berkas yang dihapus (duplikat + yatim) dengan bukti grep 0.
