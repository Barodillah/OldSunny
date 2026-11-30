# NPS & SSI portal: UI halaman lengkap (tab, grafik, data, upload + template)

## Konteks
Backend sudah selesai dan teruji (lihat `prompts/feat-01-nps-ssi-backend.log`):
- Tabel `nps_data` dan `ssi_data` ada di DB.
- Endpoint (semua butuh auth portal seperti endpoint /portal lain):
  - `GET /api/portal/nps/summary?from=YYYY-MM&to=YYYY-MM` -> months[{month,total,promoters,passives,detractors,nps_score,avg_score}] + overall
  - `GET /api/portal/nps/list?page&search&month&per_page` -> {data,total,per_page,current_page,last_page}
  - `POST /api/portal/nps/upload` {rows:[{survey_date,nama,rangka,kendaraan,score,note}]} -> {inserted,skipped_duplicate,skipped_invalid,errors}
  - SSI identik: `/api/portal/ssi/...`, list punya filter `faktor`, summary return avg_ssi.
Tugas ini menggantikan halaman placeholder di route `/portal/sales/nps-ssi`
(`PortalSalesPlaceholder`, lihat `src/portal/PortalApp.jsx` baris 62) dengan
halaman fungsional. Pemilik sudah menyetujui desain berikut.

## Desain yang disetujui
Satu halaman, dua tab tingkat satu: NPS dan SSI. Di dalam tiap tab ada
sub-tab: Grafik dan Data. Filter bulan GLOBAL di paling atas (di luar tab),
dengan navigasi panah kiri-kanan per bulan, default bulan berjalan. Berpindah
tab/sub-tab tidak mereset bulan.

### Tab NPS > Sub-tab Grafik
- Kartu ringkas: Total Responden, Promoter (n + %), Passive, Detractor,
  NPS Score (angka besar) dengan badge panah naik-hijau/turun-merah
  dibanding bulan sebelumnya, dan teks "Target 84".
- Grafik batang bertumpuk 12 bulan terakhir (promoter hijau, passive abu,
  detractor merah), SVG buatan sendiri tanpa library. Bulan terpilih
  di-highlight. Tooltip sederhana saat hover (title/atan CSS).

### Tab NPS > Sub-tab Data
- Tabel: Survey Date, Nama, Rangka, Kendaraan, Score (badge: hijau 9-10,
  abu 7-8, merah 0-6), Note.
- Kotak pencarian (nama/rangka/kendaraan/note) dengan debounce 300 ms,
  paginasi server-side 25/halaman, urut tanggal DESC.
- Tombol "Upload Data" di kanan atas tabel.

### Tab SSI > Sub-tab Grafik
- Kartu: Total Responden, Avg SSI Score (skala 1000), Faktor terlemah
  (rata-rata terendah dari data bulan itu, jika ada), badge perbandingan
  bulan lalu.
- Grafik batang/garis avg SSI 12 bulan + garis putus target (konstan,
  berasal dari konstanta di berkas, misal 940; buat mudah diubah).

### Tab SSI > Sub-tab Data
- Tabel: Survey Date, Nama, Rangka, Kendaraan, Faktor, Score, Note.
- Dropdown filter Faktor (daftar nilai distinct dari data yang terlihat
  atau endpoint list dengan parameter), pencarian debounce 300 ms,
  paginasi 25/halaman.
- Tombol "Upload Data".

### Modal Upload (satu komponen, dipakai kedua tab)
- Tombol "Unduh Template": menghasilkan file Excel (pakai dependensi `xlsx`
  yang SUDAH ada di package.json) dengan header persis:
  - NPS: `Nama | Rangka | Survey Date | Kendaraan | Score | Note`
  - SSI: `Nama | Rangka | Survey Date | Kendaraan | Faktor | Score | Note`
  Isi baris contoh 2 baris yang jelas data contoh (misal nama "CONTOH HAPUS").
- Area paste: user paste dari Excel/Google Sheets (TSV otomatis dipisah tab;
  juga terima koma bila aman). Parse di sisi klien.
- Preview sebelum simpan: jumlah baris terbaca, jumlah duplikat (di-hitung
  dari validasi sederhana di klien: rangka+tanggal, SSI +faktor; server tetap
  penentu akhir), daftar baris invalid (tanggal tidak valid, score di luar
  rentang 0-10 / 0-1000, Nama atau Rangka kosong) maksimal 10 dengan alasan.
- Tombol "Simpan" hanya aktif setelah baris valid >= 1. Setelah sukses,
  tampilkan ringkasan (inserted/skipped) dan refresh data halaman.
- Pemetaan kolom TIDAK fleksibel: header paste harus sesuai urutan template;
  bila user paste dengan header lain, tampilkan peringatan dan tawarkan
  "Tetap gunakan urutan ini" bila jumlah kolom cocok (kasus paste langsung
  dari tabel MiVision tanpa header).

### Performa & perilaku
- Komponen tab/sub-tab dirender lazy: data hanya fetch saat sub-tab aktif
  pertama kali, hasil di-cache di state selama halaman terbuka.
- Grafik SVG tanpa dependensi baru.
- Fetch memakai util fetch portal yang sudah ada (header auth seperti
  komponen portal lain). JANGAN membuat mekanisme auth baru.
- Gaya visual konsisten dengan portal yang ada (lihat
  `src/portal/pages/PortalDataBooking.css` dan pola kelasnya).
- Mobile: tidak melanggar; tabel pakai scroll horizontal jika perlu,
  ikuti pola portal lain.

## Batasan
- Hapus/matikan placeholder NPS & SSI; jangan ubah placeholder lain
  (rute Penjualan lain yang masih placeholder dibiarkan).
- Jangan menyentuh endpoint backend yang baru dibuat, jangan menyentuh
  berkas di luar `src/portal/*`, `src/` util yang benar-benar perlu, dan
  rute PortalApp.jsx.
- Tanpa dependensi baru.

## Definisi selesai dan daftar cek yang WAJIB kamu jalankan sendiri
Laporkan hasil asli tiap cek, bukan klaim:
1. `npm run build` lulus.
2. Saat dev server berjalan, buka halaman via skrip uji yang KAMU TULIS
   sendiri ke `scripts/uji-nps-ssi.mjs` (puppeteer/playwright TIDAK boleh
   dipasang; gunakan pendekatan CDP sederhana atau curl API + render
   static check alternatif yang kamu tentukan, jelaskan pilihanmu).
   Minimal: login portal via API untuk dapat token, lalu verifikasi
   kedua endpoint summary/list dari sisi HTTP seperti dipakai UI.
3. Verifikasi template Excel yang diunduh dari UI berisi header persis
   sesuai spesifikasi (buka hasil generate di node dan cetak sheet-nya).
4. Alur upload ujinya: POST payload dari hasil parse contoh paste
   (termasuk 1 baris duplikat dan 1 invalid) ke endpoint staging lokal,
   tunjukkan responsnya, lalu bersihkan data uji seperti tugas backend.
5. `git diff --stat` hanya menyentuh berkas dalam cakupan.
