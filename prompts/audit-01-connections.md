# Audit boros koneksi MySQL (max_connections_per_hour 500)

## Konteks
Situs live cssunmotor.com (repo ini) sering kena limit MySQL
`max_connections_per_hour` = 500 pada user database yang dipakai backend Laravel
di `api/`. Gejala paling terasa saat login ke `/portal`, tapi tidak diketahui
pasti siapa pemborosnya: bisa dari alur portal, bisa dari halaman publik yang
dibuka pengunjung, bisa dari polling AI assistant.

MySQL menghitung "connection" per koneksi baru yang dibuka oleh user database,
bukan per query. Jadi yang dicari: siapa yang paling sering MEMBUKA koneksi baru,
dan apakah koneksi itu bisa dihindari atau digabung.

## Batasan
- AUDIT SAJA. Jangan mengubah kode, konfigurasi, atau database apa pun.
- Jangan menampilkan isi `api/.env` ke output, cukup sebut nama variabelnya.
- Kerjakan dari repo `C:/xampp/htdocs/OldSunny` (frontend React di akar,
  backend Laravel di `api/`).

## Yang harus dipetakan
1. **Koneksi per request.** Berapa kali koneksi MySQL baru dibuka untuk satu
   request pada alur berikut (hitung dari kode, bukan tebakan):
   - POST `/api/auth/login` dan alur OTP (request-otp, verify-otp).
   - GET `/api/dashboard/stats` dan endpoint portal lain yang dipanggil
     otomatis setelah login (lihat `src/portal/pages`).
   - POST `/api/ai/chat`, GET `/api/ai/block-status`, `/api/ai/quick-replies`,
     dan endpoint AI yang dipanggil frontend tanpa aksi user (polling).
   - Endpoint halaman publik yang ditembak setiap orang membuka Home
     (vehicles, promos, employees, reviews, dsb).
2. **Konfigurasi koneksi.** Baca `api/config/database.php` dan `.env`:
   apakah MySQL dipakai lewat satu user atau banyak, apakah persistent
   connection (`PDO::ATTR_PERSISTENT` / `options` sticky) dimatikan, apakah ada
   kode yang memanggil `DB::disconnect()`, atau membuat koneksi kedua
   (misal lewat DB lain, queue, atau pemanggilan `config('database...')`
   yang mengganti koneksi).
3. **Frekuensi dari sisi klien.** Cari di `src/` pemanggilan berulang:
   `setInterval`, `setTimeout` berulang, polling (terutama block-status dan
   quick-replies), dan jumlah endpoint yang ditembak sekali login portal.
   Hitung estimasi: satu sesi portal normal = berapa request = berapa koneksi.
4. **Siapa lagi penyusup.** Cek apakah user MySQL yang sama dipakai oleh
   WordPress (`/wp`, `wp-content` di hostinger) atau aplikasi lain, sehingga
   jatah 500/jam diambil bersama. Kalau bisa dipastikan dari kode/config saja,
   catat; kalau butuh akses server, catat sebagai pertanyaan terbuka.

## Daftar cek yang WAJIB kamu jalankan sendiri dan laporkan hasil aslinya
- `php -L` atau grep bukti untuk setiap klaim "endpoint X membuka koneksi N kali"
  (sertakan berkas dan baris).
- Hitungan estimasi koneksi per sesi login portal, dinyatakan sebagai angka
  dengan rincian endpoint.
- `php api/artisan route:list` (atau baca `routes/api.php`) untuk memastikan
  daftar endpoint yang kamu sebut benar ada.
- Karena tidak boleh menyentuh produksi, audit murni dari kode. Nyatakan itu.

## Bentuk hasil
Tulis hasil audit ke `prompts/audit-01-connections-hasil.md` berisi:
1. Peta: endpoint -> jumlah koneksi per panggilan -> frekuensi panggilan.
2. Urutan pemborosan terbesar dengan bukti berkas/baris.
3. Opsi penghematan, urut dampak, masing-masing dengan estimasi berapa
   koneksi/jam yang dihemat dan risikonya. Minimal pertimbangkan:
   persistent connection, mengurangi polling, menggabungkan endpoint,
   membuat user MySQL terpisah untuk aplikasi lain, dan menaikkan limit
   via Hostinger.
4. Pertanyaan terbuka yang hanya bisa dijawab dengan akses cPanel/MySQL.
