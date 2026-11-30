# NPS & SSI portal: backend database dan API endpoint

## Konteks
Halaman portal OldSunny `/portal/sales/nps-ssi` akan dibangun (tugas UI
dilakukan terpisah setelah ini). Tugas ini membuat fondasi backend:
dua tabel baru plus endpoint API untuk ringkasan grafik, daftar data, dan
upload. Semua keputusan struktur sudah final bersama pemilik.

## A. Migrasi database (2 migrasi baru)
Buat migrasi `create_nps_data_table` dan `create_ssi_data_table`:

```
nps_data
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY
  survey_date  DATE             NOT NULL
  nama         VARCHAR(100)     NOT NULL
  rangka       VARCHAR(50)      NOT NULL
  kendaraan    VARCHAR(100)     NULL
  score        SMALLINT         NULL   -- 0-10
  note         TEXT             NULL
  created_at   TIMESTAMP
  UNIQUE KEY unq_nps (rangka, survey_date)
  INDEX idx_nps_date (survey_date)

ssi_data
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY
  survey_date  DATE             NOT NULL
  nama         VARCHAR(100)     NOT NULL
  rangka       VARCHAR(50)      NOT NULL
  kendaraan    VARCHAR(100)     NULL
  faktor       VARCHAR(100)     NULL
  score        SMALLINT         NULL   -- 0-1000
  note         TEXT             NULL
  created_at   TIMESTAMP
  UNIQUE KEY unq_ssi (rangka, survey_date, faktor)
  INDEX idx_ssi_date (survey_date)
```

Catatan: UNIQUE dengan kolom NULL di MySQL memperbolehkan duplikat baris
ber-NULL; itu bisa diterima, tapi sebutkan perilakunya di laporan. Nama
kolom HARUS persis ini karena dipakai sebagai header template Excel:
Nama, Rangka, Survey Date, Kendaraan, (Faktor), Score, Note.

Jalankan `php artisan migrate --force` sendiri dan pastikan kedua tabel
terbentuk (buktikan dengan query information_schema).

## B. Endpoint API di `api/routes/api.php`
Ikuti pola route portal yang sudah ada (lihat bagian route `/portal/...`
dan cara auth portal dipasang di berkas itu; endpoint baru HARUS berada
di grup yang sama dengan proteksi auth portal, bukan publik).

### NPS
1. `GET /portal/nps/summary?from=YYYY-MM&to=YYYY-MM`
   Agregat per bulan (dari survey_date): total, promoters (score 9-10),
   passives (7-8), detractors (0-6), nps_score = (promoters-detractors)/total*100,
   avg score. Urut per bulan naik. Return juga total keseluruhan.
2. `GET /portal/nps/list?page=1&search=&month=YYYY-MM&per_page=25`
   Paginasi server-side, urut survey_date DESC, search LIKE pada
   nama/rangka/kendaraan/note. Return data + total + last_page.
3. `POST /portal/nps/upload`
   Body: `{ rows: [{ survey_date, nama, rangka, kendaraan, score, note }] }`
   Validasi per baris: survey_date format tanggal valid, score 0-10 atau
   kosong. INSERT IGNORE atau pola check-first untuk duplikat
   (rangka+survey_date). Return: `{ inserted, skipped_duplicate, skipped_invalid, errors[] }`
   di mana errors berisi maksimal 10 baris bermasalah dengan alasannya.
   Bungkus transaksi.

### SSI
Endpoint identik (`/portal/ssi/summary|list|upload`) dengan perbedaan:
- kolom faktor ikut dalam list dan dedupe (rangka+survey_date+faktor),
- filter tambahan `faktor=` di list,
- score 0-1000,
- summary: rata-rata score per bulan (avg_ssi), tanpa NPS score.

## C. Aturan teknis
- Tanpa dependensi baru.
- Ikuti gaya kode controller/route yang ada di repo ini.
- Jangan menyentuh tabel atau endpoint lain, jangan menyentuh frontend.
- Jangan menampilkan kredensial.

## Daftar cek yang WAJIB kamu jalankan sendiri dan laporkan hasil aslinya
1. `php artisan migrate --force` lulus; dua tabel terverifikasi ada dengan
   kolom persis seperti spesifikasi (bukti query information_schema).
2. `php -l` untuk setiap berkas PHP yang kamu buat/ubah.
3. `php artisan route:list --path=portal/nps` dan `--path=portal/ssi`
   menunjukkan endpoint terdaftar dengan middleware auth portal.
4. Uji endpoint secara nyata dengan `php artisan serve` di port bebas +
   curl: upload 3 baris (1 valid, 1 duplikat, 1 score invalid) lalu
   summary dan list. Tampilkan respons JSON asli. Data uji HANYA di DB
   lokal XAMPP (database sunny dari api/.env), JANGAN menyentuh produksi.
   Setelah uji, bersihkan baris data uji dari tabel (DELETE dengan WHERE
   eksplisit) supaya tabel bersih, kecuali baris yang kamu buat sebagai
   seed permanen (tidak perlu seed).
5. `git diff --stat` hanya memuat berkas migrasi, model (bila perlu), dan
   route/controller yang terkait.
