# Audit berat aset tampilan (semua host) di OldSunny

## Konteks
Migrasi 6 aset terberat ke cssunmotor.com Asset Manager sudah selesai (video
hero dikompres 31 MB -> 5 MB). Audit ini memetakan SISA aset tampilan yang
masih berat atau belum dioptimasi, di host mana pun: bewhy.id,
cssunmotor.com, csdwindo.com, maupun aset lokal di `public/` dan `src/assets`.

AUDIT SAJA. Jangan mengubah kode, konfigurasi, atau berkas apa pun.

## Yang harus dipetakan
1. **Inventaris aset yang direferensikan kode.** Dari `src/` dan `public/`,
   kumpulkan semua URL/berkas gambar dan video: pola
   `https://<host>/...` berakhiran .png/.jpg/.jpeg/.webp/.gif/.mp4/.svg,
   dan impor statis dari `src/assets` atau `public/`.
2. **Ukuran aktual.** Untuk aset lokal: ukur langsung dari disk.
   Untuk aset remote: ukur dengan HTTP HEAD ke URL aktual (bukan tebakan).
   Kelompokkan: di atas 500 KB, 200-500 KB, di bawah 200 KB.
3. **Lewat HTTPS nyata.** Untuk tiap aset remote teratas, pastikan
   Content-Length benar dari HEAD; catat yang 404 (referensi mati) secara
   terpisah - itu temuan tersendiri.
4. **Format.** Sebut yang masih PNG/JPG padahal cocok jadi WebP, video yang
   belum kompres, SVG besar, dan gambar yang dipakai sebagai background-image
   di CSS/inline style.
5. **Duplikat fungsional.** Asyik dicatat: gambar yang sama dipakai untuk
   banyak konteks berbeda (misal placeholder supervisor dipakai puluhan kali)
   boleh dicatat sebagai risiko kualitas, tapi fokus audit tetap ukuran.

## Batasan
- Murni baca. Boleh HEAD/GET HTTP ke URL publik untuk ukuran.
- Jangan mengunduh file besar seluruhnya; HEAD cukup.
- Jangan menampilkan kredensial.

## Daftar cek yang WAJIB kamu jalankan sendiri dan laporkan hasil aslinya
- Daftar lengkap aset ditemukan dari grep (hitung jumlahnya per host).
- Ukuran tiap aset dari HEAD/disk, diurut terbesar.
- Daftar referensi mati (HTTP 404) dengan berkas/baris sumbernya.
- Total bobot aset per host.

## Bentuk hasil
Tulis ke `prompts/audit-07-aset-hasil.md`:
1. Tabel: URL/berkas -> ukuran -> pemakaian (berkas/baris, hitung).
2. Kandidat kompresi/migrasi urut dampak, dengan estimasi ukuran setelah
   optimasi yang wajar.
3. Daftar referensi mati jika ada.
4. Pertanyaan terbuka.
