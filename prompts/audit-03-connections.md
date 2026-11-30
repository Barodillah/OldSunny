# Audit lanjutan boros koneksi MySQL (setelah perbaikan polling portal)

## Konteks
Audit pertama (`prompts/audit-01-connections-hasil.md`) menemukan polling
portal dan non-persistent connection sebagai pemboros utama, dan itu SUDAH
DIPERBAIKI (interval 2-5 menit, `document.hidden`, `PDO::ATTR_PERSISTENT`).
Audit ini mencari apa yang TERSISA dan pemboros BARU di luar dua hal itu.

MySQL menghitung `max_connections_per_hour` per koneksi baru yang dibuka user
database, bukan per query. Batas akar repo ini: AUDIT SAJA, jangan mengubah
kode, konfigurasi, atau database apa pun. Kerjakan dari repo
`C:/xampp/htdocs/OldSunny` (frontend React di akar, backend Laravel di `api/`,
berkas SEO di `public/`). Jangan menampilkan isi `.env`, cukup nama variabel.

## Fokus pencarian (yang belum ditelusuri tuntas audit pertama)
1. **Halaman selain Home.** Audit pertama hanya memetakan `/` dan artikel.
   Petakan juga `/vehicles`, `/services`, `/promo`, `/news` (daftar),
   `/organization`, `/contact`: berapa endpoint ditembak otomatis per buka,
   dan adakah pemanggilan berulang (useEffect bergantung data, re-render,
   double-call StrictMode, atau fetch tanpa guard).
2. **Alur AI assistant saat dipakai.** Satu percakapan pengunjung: berapa
   koneksi untuk chat (quick-replies per rute, history, session, block-status)?
   Ada endpoint yang dipanggil dua kali per pesan?
3. **Portal admin halaman berat.** Selain polling yang sudah diperbaiki:
   PortalLeads, PortalChatHistory, PortalSales, PortalInactive, PortalWhatsapp
   - pencarian tanpa debounce sudah diketahui, cek juga apakah ada fetch
     berulang saat berpindah halaman/tabel, refetch penuh setelah aksi,
     atau dropdown yang memanggil API per buka.
4. **Session dan cache.** Request `/api/*` masuk grup `web` (StartSession)
   dengan SESSION_DRIVER database: berapa koneksi ekstra per request karena
   session? Apakah ada opsi mengeluarkan endpoint publik dari middleware web
   yang aman? Cache store juga database - dipakai di mana?
5. **SEO layer.** `public/index.php` dan `seo-db-provider.php`: koneksi per
   jenis request (home, artikel ada, artikel 404, bot), static cache sudah
   dipakai atau masih tiap request ke DB?
6. **Trafik luar.** Endpoint mana yang paling terbuka untuk bot/scanner
   (bila bisa disimpulkan dari kode/route), misal tanpa rate limit, dan
   berapa biaya koneksinya per bot sweep.

## Daftar cek yang WAJIB kamu jalankan sendiri dan laporkan hasil aslinya
- `php api/artisan route:list --path=api` untuk keabsahan route yang disebut.
- Setiap klaim "endpoint X membuka koneksi N kali" disertai berkas dan baris.
- Estimasi total koneksi/jam per skenario: pengunjung publik normal, pengunjung
  yang memakai AI chat, staf portal satu jam. Nyatakan angka, bukan kata samar.
- Audit murni dari kode; nyatakan itu dan daftar pertanyaan yang hanya bisa
  dijawab dari log produksi MySQL Hostinger.

## Bentuk hasil
Tulis ke `prompts/audit-03-connections-hasil.md`:
1. Tabel endpoint -> koneksi per panggilan -> pemicu panggilan.
2. Daftar pemboros sisa, urut dampak, dengan bukti berkas/baris.
3. Opsi perbaikan urut dampak dengan estimasi koneksi/jam yang dihemat,
   dikelompokkan: aman dan kecil, sedang, perlu keputusan arsitektur.
4. Pertanyaan terbuka untuk log produksi.
