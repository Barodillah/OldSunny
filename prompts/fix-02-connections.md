# Perbaikan boros koneksi MySQL: polling portal + persistent connection

## Konteks
Hasil audit `prompts/audit-01-connections-hasil.md` menyimpulkan dua pemboros
terbesar:
1. `src/portal/PortalLayout.jsx` melakukan polling `GET /api/ai/leads/counts`
   tiap 20 detik (interval di sekitar baris 92) dan `GET /api/health` tiap
   30 detik (interval di sekitar baris 133), total sekitar 300 koneksi MySQL
   per jam per tab.
2. `api/config/database.php` (blok mysql, sekitar baris 47-65) tidak
   mengaktifkan `PDO::ATTR_PERSISTENT`, sehingga setiap HTTP request membuka
   koneksi MySQL baru.

## Tugas
1. Di `src/portal/PortalLayout.jsx`:
   - Ubah interval `fetchLeadCounts` dari 20000 ms menjadi 120000 ms
     (2 menit). Pertahankan pemanggilan pertama segera saat mount agar
     badge langsung terisi.
   - Ubah interval `checkHealth` dari 30000 ms menjadi 300000 ms (5 menit).
     Pemanggilan pertama juga tetap segera.
   - Jangan ubah perilaku lain: tampilan, status offline, warna, dan
     penanganan error harus tetap sama.
2. Di `api/config/database.php`, pada blok mysql bagian `options`:
   - Tambahkan `PDO::ATTR_PERSISTENT => true`, dengan cara yang tetap aman
     bila env `MYSQL_ATTR_SSL_CA` tidak ada (jangan hancurkan pola
     `array_filter` yang sekarang).
   - Tidak ada perubahan kredensial atau berkas `.env`.
3. Jangan menyentuh endpoint, frontend lain, atau berkas apa pun di luar dua
   berkas itu.

## Definisi selesai dan daftar cek yang WAJIB kamu jalankan sendiri
Laporkan hasil asli tiap cek, bukan klaim:
1. `git diff` hanya memuat dua berkas di atas; tampilkan diffnya.
2. `npm run build` di akar repo lulus tanpa error.
3. Cari di hasil build bahwa tak ada perubahan yang merusak: pastikan string
   `leads/counts` dan `/health` masih ada di bundle `dist/assets/*.js`.
4. Hitung ulang estimasi koneksi/jam untuk 1 tab portal idle dengan interval
   baru, tulis angkanya di laporan (harus turun dari 300-an ke di bawah 100).
5. Nyatakan risiko persistent connection yang perlu dipantau (misal koneksi
   basi karena wait_timeout) dan cara memantau di Hostinger.
