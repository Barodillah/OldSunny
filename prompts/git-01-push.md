# Push ke GitHub sesuai PUSH_TO_GITHUB.md

## Konteks
Pemilik meminta commit dan push seluruh pekerjaan sesi ini, dengan label
lokasi: `PC KANTOR - AGENT`. Ikuti aturan `PUSH_TO_GITHUB.md` di akar repo
secara persis: judul commit format `[LOKASI] DD/MM/YYYY HH:MM` dengan
tanggal dan jam saat ini, deskripsi bahasa Indonesia berbentuk bullet
points yang menyebut nama berkas yang diubah, lalu `git add .`, `git commit`,
`git push`.

## Ringkasan pekerjaan sesi ini (bahan deskripsi commit, rapikan jadi bullet)
1. Perbaikan boros koneksi MySQL (limit 500/jam): interval polling
   `src/portal/PortalLayout.jsx` dijarangkan (leads/whatsapp 2 menit,
   health 5 menit) plus pemeriksaan `document.hidden` dengan cooldown
   30 detik; `PDO::ATTR_PERSISTENT` di `api/config/database.php`;
   persistent connection untuk 3 PDO di `public/seo-db-provider.php`,
   `public/index.php`, `public/sitemap.php`.
2. Guard modal chat: `src/components/SunnyCustomerChatHistoryModal.jsx`
   hanya memuat sesi saat modal terbuka; debounce 300 ms pencarian di
   6 halaman portal (`PortalLeads`, `PortalChatHistory`, `PortalSales`,
   `PortalInactive`, `PortalSalesSurvey`, `PortalWarrantyActivation`).
3. Menghapus tab "H+2 PKT" beserta kode yang hanya dipakai tab itu dari
   `src/portal/pages/PortalWhatsapp.jsx`.
4. Migrasi aset: 6 aset terberat beserta 3 video, 5 gambar csdwindo.com,
   dan 1 og:image dikompres lalu dipindah ke Asset Manager cssunmotor.com
   dengan URL baru di `src/` dan `public/` (HeroSection, Navbar,
   DealerTeamSection, ServicesSection, Facilities, Organization,
   SalesList, FeaturedVehiclesSection, Vehicles, seo.js, index.php,
   seo-db-provider.php); perbaikan og:image 404 di 7 lokasi;
   `preload="auto"` menjadi `preload="metadata"`; katalog aksesoris
   `public/media/aksesoris/` dikompres di tempat (25 MB -> 5,7 MB);
   11 berkas yatim dan duplikat biner dihapus.
5. Fitur baru NPS & SSI: 2 migrasi tabel baru (`nps_data`, `ssi_data`),
   `NpsSsiController.php`, model `NpsData.php`/`SsiData.php`, endpoint
   portal summary/list/upload di `api/routes/api.php`; halaman
   `src/portal/pages/PortalNpsSsi.jsx` + CSS, grafik SVG
   `NpsStackedChart.jsx`/`SsiTrendChart.jsx`, modal upload Excel
   `NpsSsiUploadModal.jsx` dengan unduh template dan preview,
   util `npsSsiHelper.js`, dan skrip uji `scripts/uji-nps-ssi.mjs`.
6. Berkas prompt dan log kerja di `prompts/` dan `work/` ikut tersimpan
   sebagai dokumentasi proses.

## Aturan
- Jangan mengubah kode apa pun; tugas ini murni commit dan push.
- Jika push terhalang (remote berubah atau Push Protection), lakukan
  `git pull --rebase` bila aman, dan laporkan apa adanya bila butuh
  keputusan pemilik.
- Laporkan hasil: hash commit, ukuran push (commit yang terkirim), dan
  hasil `git status` setelah push.

## Daftar cek yang WAJIB kamu jalankan sendiri dan laporkan hasil aslinya
1. `git status` sebelum add (jumlah berkas modified/deleted/untracked).
2. Teks judul commit yang terpasang (`git log -1 --format=%s`) memenuhi
   format `[PC KANTOR - AGENT] DD/MM/YYYY HH:MM`.
3. `git push` berhasil (bukti baris output push, misal `main -> main`).
4. `git status` setelah push bersih (kecuali berkas yang sengaja tidak
   dilacak seperti node_modules).
