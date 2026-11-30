# NPS & SSI: ganti area paste menjadi upload berkas Excel

## Konteks
Halaman NPS & SSI (`src/portal/pages/PortalNpsSsi.jsx` + modal
`src/portal/components/npsSsi/NpsSsiUploadModal.jsx`) sekarang memakai area
tempel TSV/CSV. Pemilik TIDAK mau tempel data tabel. Yang diminta: upload
berkas Excel seperti pola yang sudah ada di
`src/portal/pages/PortalWarrantyActivation.jsx` (menu Cek Aktifasi Garansi,
tombol "Import Data Penjualan (Excel)", input berkas dengan `XLSX.read`
bertipe array dan `cellDates: true`, plus unduh template `XLSX.writeFile`).

## Tugas
Ubah `NpsSsiUploadModal.jsx` (dan helper `npsSsiHelper.js` bila perlu):
1. Hapus area paste TSV/CSV. Ganti dengan tombol pilih berkas Excel
   (.xlsx/.xls/.csv) seperti pola PortalWarrantyActivation: input berkas,
   dibaca dengan `XLSX.read(buffer, { type: 'array', cellDates: true })`,
   sheet pertama dijadikan JSON via `sheet_to_json` dengan `defval: ''`.
2. Pertahankan perilaku yang sudah berfungsi:
   - Unduh Template tetap (header persis: Nama, Rangka, Survey Date,
     Kendaraan, Score, Note; SSI dengan Faktor sebelum Score; 2 baris
     contoh berlabel CONTOH HAPUS).
   - Preview: total terbaca, duplikat, invalid (maksimal 10 dengan alasan),
     Simpan aktif hanya bila baris valid >= 1, refresh setelah simpan.
   - Mode ketat vs urutan template: baris dari Excel dipetakan BERDASAR
     NAMA HEADER (Nama, Rangka, dst), bukan posisi. Kolom tidak dikenal
     diberi peringatan dan diabaikan. Kalau sheet TANPA header sama
     sekali (kasus salinan mentah MiVision yang urutannya
     Customer Name/Chassis/Survey Date/Kendaraan/(Faktor)/Score/Note),
     tampilkan opsi "Tetap gunakan urutan template" seperti yang sudah
     ada sekarang.
3. SSI: kolom Faktor tetap dipetakan dari header `Faktor` (terima juga
     variasi huruf besar-kecil/spasi, misal "faktor").
4. Tanggal: `cellDates: true` menghasilkan Date object; konversi ke
   YYYY-MM-DD. Tetap validasi dan tandai baris tanpa tanggal.
5. Jangan mengubah backend, endpoint, halaman lain, atau fitur portal lain.

## Definisi selesai dan daftar cek yang WAJIB kamu jalankan sendiri
Laporkan hasil asli tiap cek, bukan klaim:
1. `npm run build` lulus, `npx oxlint` pada berkas yang diubah lulus.
2. Perluas `scripts/uji-nps-ssi.mjs`: verifikasi parser menerima berkas
   Excel nyata (generate workbook di node dengan xlsx, baca kembali hasil
   parse modal, bandingkan jumlah valid/duplikat/invalid) untuk kasus:
   a. template asli diisi 3 baris (1 valid, 1 duplikat, 1 score invalid),
   b. berkas tanpa header sesuai urutan MiVision,
   c. berkas dengan header berbeda total (harus ditolak/diawarkan).
3. Pastikan tidak ada lagi teks "Tempel" / area textarea di modal
   (grep bukti).
4. `git diff --stat` hanya menyentuh modal/helper/uji yang terkait.
