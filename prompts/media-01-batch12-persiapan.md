# Siapkan media batch 1+2: unduh dan kompres (TANPA mengubah kode)

## Konteks
Persiapan migrasi aset cssunmotor.com. Tahap ini HANYA unduh dan kompres ke
folder kerja lokal. Jangan menyentuh kode, config, git, atau berkas repo
apa pun. Semua hasil taruh di `C:/Users/owner/tmpaudit/assets2/` (buat folder).

## A. Tiga video dari bewhy.id -> kompres ffmpeg
Unduh lalu kompres dengan ffmpeg (tersedia di PATH bash:
`/c/Users/owner/AppData/Local/hermes/tools/ffmpeg-9.0.1-win32-x64/bin/ffmpeg`):
1. `https://bewhy.id/wp-content/uploads/asset_6ad1f10e16a491.82974221.mp4`
   (27,77 MB) -> `sales-video.webm` ATAU mp4 h.264; pilih mp4
   `-vf scale=1280:-2 -c:v libx264 -crf 28 -preset slow -an -movflags +faststart`
2. `https://bewhy.id/wp-content/uploads/url_6acb321e18d7d3.92845255.mp4`
   (14,88 MB) -> parameter sama -> `featured-video.mp4`
3. `https://bewhy.id/wp-content/uploads/asset_6ad1bff9cbc285.84139036.mp4`
   (8,42 MB) -> parameter sama -> `vehicles-video.mp4`
Catat durasi masing-masing dengan ffprobe; target ukuran: di bawah 4 MB
per video. Kalau hasil di atas 4 MB, naikkan CRF ke 30 dan coba sekali lagi.
JANGAN mengubah resolusi lebih rendah dari 1280 kecuali durasi > 60 detik.

## B. Lima gambar dari csdwindo.com -> WebP q80 maks 1600px
Python + Pillow tersedia. Unduh dari:
- `https://csdwindo.com/media/mmksi/destinator.png`
- `https://csdwindo.com/media/mmksi/newxforcetr.png`
- cari 3 URL PNG csdwindo.com lain di `src/` (grep `csdwindo.com`) dan
  unduh semuanya.
Konversi: RGB, resize ke maksimal lebar 1600px (pertahankan rasio),
simpan `.webp` quality 80 method 6. Nama hasil: `<nama-asli>.webp`.
Catat ukuran sebelum/sesudah tiap file.

## C. Satu file webp dari bewhy.id (untuk perbaikan og:image 404)
Unduh `https://bewhy.id/wp-content/uploads/url_6ab0a0771891e7.52336063.webp`
-> `og-vehicle-list.webp`. Verifikasi ukuran ~127 KB. JANGAN dikompres ulang
(sudah cukup kecil), hanya disalin ke folder hasil.

## D. Laporan
Tulis ringkasan ke `C:/Users/owner/tmpaudit/assets2/HASIL.md`:
tabel nama file hasil -> ukuran asli -> ukuran hasil -> metode.
Daftar cek yang wajib kamu jalankan dan laporkan hasil aslinya:
1. `ls -la` folder hasil, semua berkas ada dan ukurannya tercetak.
2. `ffprobe` durasi + resolusi ketiga video hasil (pastikan 1280 lebar).
3. Verifikasi tak ada perubahan di repo: `git status --porcelain` di
   `C:/xampp/htdocs/OldSunny` tidak berubah karena tugas ini.
