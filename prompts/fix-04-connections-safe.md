# Perbaikan boros koneksi MySQL tahap 2: kelompok aman

## Konteks
Audit `prompts/audit-03-connections-hasil.md` menemukan sisa pemboros. Tugas
ini mengerjakan HANYA kelompok "aman dan kecil". Kelompok sedang (cache SEO,
middleware session, rate limit) dan keputusan arsitektur JANGAN disentuh.

## Tugas
### A. Persistent connection di lapisan SEO (3 berkas)
Tiga berkas membuka `new PDO($dsn, $dbUser, $dbPass, [...])` non-persistent:
- `public/seo-db-provider.php` (sekitar baris 66)
- `public/index.php` (sekitar baris 289)
- `public/sitemap.php` (sekitar baris 96)
Tambahkan `PDO::ATTR_PERSISTENT => true` ke array options masing-masing,
tanpa mengubah perilaku lain. Jangan menggabungkan atau memindahkan logika.

### B. Cooldown visibilitychange di `src/portal/PortalLayout.jsx`
Handler `handleVisibilityChange` pada tiga useEffect (leads, whatsapp, health)
sekarang menembak request segera setiap kali tab kembali terlihat. Tambahkan
cooldown minimal 30 detik antar pemanggilan berkala bersama (berlaku untuk
ketiga handler, boleh satu timer bersama atau per handler, pilih yang paling
sederhana dan konsisten dengan gaya berkas). Aturannya:
- Saat tab kembali terlihat, jika sejak pemanggilan sebelumnya belum 30 detik,
  JANGAN memanggil.
- Pemanggilan pertama saat mount tetap segera.
- Jangan mengubah interval utama (2 menit, 2 menit, 5 menit) dan jangan
  mengubah tampilan atau penanganan error.

### C. Guard modal chat history di `src/components/SunnyCustomerChatHistoryModal.jsx`
Handler event `sunny_session_updated` memanggil `loadSessions()` tanpa cek
modal terbuka (sekitar baris 88-90). Ubah `handleUpdate` supaya hanya
memanggil `loadSessions()` bila `isOpen` bernilai true. Jangan mengubah
handler `open_sunny_chat_history`.

### D. Debounce pencarian portal 300 ms (6 berkas)
Pencarian di halaman portal memanggil API per ketikan tanpa debounce:
- `src/portal/pages/PortalLeads.jsx` (sekitar baris 307-333)
- `src/portal/pages/PortalChatHistory.jsx` (sekitar baris 46-91)
- `src/portal/pages/PortalSales.jsx` (sekitar baris 48-72)
- `src/portal/pages/PortalInactive.jsx` (sekitar baris 35-72; halaman ini
  menembak 2 endpoint per ketikan, kedua-duanya masuk debounce)
- `src/portal/pages/PortalSalesSurvey.jsx`
- `src/portal/pages/PortalWarrantyActivation.jsx`
Untuk tiap halaman: bungkus pemanggilan fetch pencarian dengan debounce 300 ms
(dianggap selesai mengetik). Gunakan satu pola konsisten, misal ref timer di
useEffect atau util debounce kecil di `src/utils` yang dipakai bersama.
Perilaku harus sama: hasil tampil setelah berhenti mengetik 300 ms, bukan
per huruf. Reset halaman ke 1 saat kueri berubah tetap seperti semula.
Jika satu halaman polanya berbeda dari deskripsi, ikuti pola berkas itu
dan catat di laporan.

## Batasan
- Jangan menyentuh middleware `web`, session, cache, throttle, SEO caching,
  endpoint server, atau berkas lain di luar yang terdaftar.
- Tanpa dependensi baru.

## Definisi selesai dan daftar cek yang WAJIB kamu jalankan sendiri
Laporkan hasil asli tiap cek, bukan klaim:
1. `git diff --stat` hanya memuat berkas yang terdaftar di atas.
2. `npm run build` di akar repo lulus tanpa error.
3. `php -l public/seo-db-provider.php public/index.php public/sitemap.php`
   (satu per satu) lulus.
4. Grep bukti: `PDO::ATTR_PERSISTENT` ada di tiga berkas PHP; cooldown 30
   detik ada di PortalLayout.jsx; cek `isOpen` ada di modal; debounce 300 ms
   ada di enam halaman portal.
5. Nyatakan estimasi penghematan per skenario audit (pengunjung publik,
   pengguna AI chat, staf portal) setelah perubahan ini, angka eksplisit.
