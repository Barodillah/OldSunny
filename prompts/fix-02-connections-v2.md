# Perbaikan boros koneksi MySQL v2: 3 polling portal + persistent connection

## Konteks
Audit `prompts/audit-01-connections-hasil.md` (di atas kode 0cdc67c) menemukan
tiga polling di `src/portal/PortalLayout.jsx` yang memakan sekitar 444 koneksi
MySQL per jam per tab idle:
- `GET /api/ai/leads/counts` tiap 20 detik (interval di sekitar baris 93)
- `GET /api/portal/whatsapp/counts` tiap 25 detik (interval di sekitar baris 126)
- `GET /api/health` tiap 30 detik (interval di sekitar baris 167)
Semua polling jalan terus meski tab di background. Ditambah `api/config/database.php`
(blok mysql sekitar baris 47-65) yang tidak memakai `PDO::ATTR_PERSISTENT`,
setiap request HTTP membuka koneksi MySQL baru.

## Tugas (batasi perubahan pada dua berkas ini saja)
1. `src/portal/PortalLayout.jsx`:
   - Interval `fetchLeadCounts`: 20000 ms menjadi 120000 ms (2 menit).
   - Interval `fetchWaCounts`: 25000 ms menjadi 120000 ms (2 menit).
   - Interval `checkHealth`: 30000 ms menjadi 300000 ms (5 menit).
   - Pemanggilan pertama tiap fungsi tetap segera saat mount, jangan ditunda
     sampai interval pertama.
   - Tambahkan pemeriksaan visibilitas: bila `document.hidden`, lewati
     pemanggilan berkala (fungsi tetap dipanggil segera saat tab kembali
     terlihat, atau gunakan pendengar `visibilitychange` yang memicu satu
     pemanggilan saat kembali terlihat). Implementasi rapi, konsisten dengan
     gaya kode berkas itu.
   - Jangan ubah tampilan, warna status, penanganan error, dan perilaku lain.
2. `api/config/database.php`, blok mysql bagian `options`:
   - Tambahkan `PDO::ATTR_PERSISTENT => true` tanpa merusak pola
     `array_filter` yang sekarang dan tetap aman bila env
     `MYSQL_ATTR_SSL_CA` tidak ada.
   - Tidak ada perubahan kredensial, `.env`, atau berkas lain.
3. Jangan menyentuh endpoint, komponen lain, SEO, atau berkas apa pun di
   luar dua berkas itu.

## Definisi selesai dan daftar cek yang WAJIB kamu jalankan sendiri
Laporkan hasil asli tiap cek, bukan klaim:
1. `git diff` hanya memuat dua berkas di atas; tampilkan diff penuh.
2. `npm run build` di akar repo lulus tanpa error.
3. Pastikan string `leads/counts`, `whatsapp/counts`, dan `/health` masih ada
   di bundle `dist/assets/*.js` (fitur tidak hilang).
4. Cari bukti `visibilitychange` atau `document.hidden` ada di hasil diff.
5. `php -l api/config/database.php` lulus.
6. Hitung ulang estimasi koneksi/jam untuk 1 tab portal idle dengan interval
   baru (harus di bawah 100), tulis angkanya di laporan.
7. Catat risiko persistent connection yang perlu dipantau (wait_timeout,
   koneksi basi) dan cara memantau di Hostinger.
