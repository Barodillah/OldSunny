# Audit Berat Aset Tampilan (Semua Host) — OldSunny

**Tanggal audit:** 30 November 2026  
**Mode:** Murni baca (tanpa mengubah kode/konfigurasi; ukuran lokal dibaca langsung dari disk, ukuran remote diukur lewat `HTTPS HEAD` aktual ke tiap URL).  
**Konvensi satuan:** `1 KB = 1.024 byte`, `1 MB = 1.048.576 byte` (KiB/MiB). Pengelompokan ukuran: **> 500 KB** (`> 512.000 B`), **200–500 KB** (`204.800–512.000 B`), **< 200 KB** (`< 204.800 B`).

---

## Ringkasan Eksekutif & Checklist Wajib

- **Total aset yang dipetakan (`src/`, `public/`, `index.html`):** **156 aset unik** terdiri dari **79 URL remote** (78 HTTP 200 + **1 HTTP 404**) dan **77 berkas lokal di disk** (66 direferensikan kode + **11 berkas yatim**). Impor statis ES (`import ... from './assets/...'`) berjumlah **0**.
- **Total bobot aktual (seluruh host, 155 aset hidup):** **96.35 MB** (`101,032,256 byte`) — terdiri dari **69.34 MB** aset remote dan **27.02 MB** aset lokal. *(Catatan: `https://cssunmotor.com/logo-brand.webp` dan `public/logo-brand.webp` adalah berkas yang sama berukuran `7.604 B`, sehingga bobot bersih tanpa hitung ganda adalah **96.34 MB**).*
- **Temuan paling berdampak pasca migrasi 6 aset batch-06:**
  1. **3 video MP4 raksasa masih berada di `bewhy.id` (total 51,07 MB)** dan ketiganya `autoPlay loop muted playsInline` — termasuk video **14,88 MB** di `FeaturedVehiclesSection.jsx:111` dengan `preload="auto"` yang ikut terunduh otomatis di **halaman beranda** tepat di bawah Hero!
  2. **1 referensi mati (HTTP 404) aktif di 7 lokasi SEO/Open Graph:** `https://cssunmotor.com/wp-content/uploads/url_6ab0a0771891e7.52336063.webp` (`src/utils/seo.js`, `public/index.php`, `public/seo-db-provider.php`), padahal file aslinya masih hidup (`HTTP 200`, 127,2 KB) di `bewhy.id`.
  3. **25,14 MB katalog aksesoris lokal di `public/media/aksesoris/`** (68 berkas, didominasi PNG 1–1,56 MB, JPG 300–962 KB, 3 WebP berdimensi raksasa 4K–5K seperti `5168×2912`, serta 4 grup duplikat biner SHA-256).
  4. **3,90 MB aset produk di `csdwindo.com`**, dengan 5 foto PNG mobil berukuran **411–845 KB** (`newxforcetr.png` 845,5 KB dipakai 10 kali termasuk sebagai `poster` video `/vehicles`).
  5. **11 berkas lokal yatim (2,04 MB)** ikut ter-copy ke `dist/` setiap build, termasuk 3 foto sales (`public/sales/*.jpg`, total **1,83 MB**) dan 3 file Dashcam duplikat yang sudah diganti URL `cssunmotor.com`.

### Ringkasan Jumlah & Total Bobot Aset per Host

| Host / Sumber | Aset Unik | Referensi Kode | HTTP 200 / Disk | HTTP 404 | > 500 KB | 200–500 KB | < 200 KB | Total Bobot |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `bewhy.id` | 44 | 118 | 44 | 0 | 3 | 19 | 22 | **57.99 MB** (`60,808,974 B`) |
| `cssunmotor.com` | 17 | 78 | 16 | 1 | 1 | 2 | 13 | **6.39 MB** (`6,705,249 B`) |
| `csdwindo.com` | 11 | 32 | 11 | 0 | 3 | 4 | 4 | **3.90 MB** (`4,085,353 B`) |
| `images.unsplash.com` | 7 | 7 | 7 | 0 | 1 | 1 | 5 | **1.05 MB** (`1,104,020 B`) |
| Lokal — `public/` | 74 | 76 | 74 | 0 | 13 | 38 | 23 | **26.99 MB** (`28,302,768 B`) |
| Lokal — `src/assets/` | 3 | 0 | 3 | 0 | 0 | 0 | 3 | **0.02 MB** (`25,892 B`) |
| **TOTAL** | **156** | **311** | **155** | **1** | **21** | **64** | **70** | **96.35 MB** (`101,032,256 B`) |

> **Catatan filter grep:** 3 string pola/contoh placeholder di kode tidak dimasukkan ke daftar aset aktual: `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` (template tile peta Leaflet di `src/components/AIAssistantFloating.jsx:597,650`), `https://.../gambar.webp` (contoh placeholder input di `src/portal/pages/PortalArticleEditor.jsx:1396`), dan `https://link-gambar.com/foto.webp` (`src/portal/pages/PortalArticleEditor.jsx:1820`).  
> **Catatan `images.unsplash.com`:** 7 URL Unsplash di `Organization.jsx` (fallback `onError`) dan `PortalArticleEditor.jsx` (preset gambar) tidak berakhiran ekstensi file, tetapi tetap terdeteksi dan diukur via `HTTPS HEAD` (seluruhnya `image/jpeg`, HTTP 200, total 1,05 MB).

### Ringkasan Pengelompokan Ukuran (155 Aset Aktif)

| Kelompok Ukuran | Jumlah Aset | Total Bobot | Proporsi Bobot | Komposisi Utama |
|---|---:|---:|---:|---|
| **> 500 KB** (`> 512.000 B`) | 21 | **71.04 MB** | 73.7% | 4 video MP4 (55,95 MB), 13 aset lokal `public/` (12,47 MB), 3 PNG `csdwindo.com` (2,14 MB), 1 Unsplash (0,49 MB) |
| **200–500 KB** (`204.800–512.000 B`) | 64 | **19.38 MB** | 20.1% | 38 aset lokal aksesoris (12,39 MB), 19 gambar `bewhy.id` (4,67 MB), 4 gambar `csdwindo.com` (1,41 MB), 2 WebP `cssunmotor.com` (0,59 MB), 1 Unsplash (0,32 MB) |
| **< 200 KB** (`< 204.800 B`) | 70 | **5.93 MB** | 6.2% | 26 lokal (2,16 MB), 22 `bewhy.id` (2,25 MB), 13 `cssunmotor.com` (0,93 MB), 4 `csdwindo.com` (0,35 MB), 5 Unsplash (0,24 MB) |

> **Catatan batas desimal vs biner:** `https://csdwindo.com/media/mmksi/pajero.png` berukuran tepat `500.553 B` (`488,8 KiB` / `500,6 KB desimal`), masuk kategori 200–500 KB dalam konvensi 1 KB = 1.024 B. Demikian pula `asset_6acf3655e233d6.99842531.jpeg` (`200.247 B` = `195,6 KiB`).

### Status 6 Aset yang Sudah Dimigrasi (`batch-06`, `asset_6b0d2699*` di `cssunmotor.com`)

Seluruh 6 URL baru hasil migrasi sebelumnya terverifikasi **HTTP 200** dan referensi URL lama di `src/` sudah 0:

| URL `cssunmotor.com` (Batch-06) | Ukuran HEAD | Format | Pemakaian |
|---|---:|---|---|
| `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699edea30.89571169.mp4` | **4.88 MB** (4,995.2 KB) | MP4 | **1x** — `src/components/HeroSection.jsx:15` |
| `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699efc3c0.80304750.webp` | 341.0 KB | WEBP | **1x** — `src/pages/Facilities.jsx:119` |
| `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699ef96d3.47970593.webp` | 158.5 KB | WEBP | **1x** — `src/components/Navbar.jsx:51` |
| `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699eff306.81810493.webp` | 73.2 KB | WEBP | **4x** — `src/components/DealerTeamSection.jsx:14`; `src/components/Navbar.jsx:60,65`; `src/pages/Organization.jsx:203` |
| `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699ef5021.84514368.webp` | 63.9 KB | WEBP | **2x** — `src/components/HeroSection.jsx:68`; `src/components/Navbar.jsx:137` |
| `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699ef7289.45802049.webp` | 48.3 KB | WEBP | **3x** — `src/components/HeroSection.jsx:101`; `src/components/Navbar.jsx:70`; `src/components/ServicesSection.jsx:111` |

---

## 1. Inventaris Lengkap Aset (Diurutkan dari Terbesar)

### 1A. Kelompok > 500 KB (21 Aset — 71,04 MB)

| # | URL / Berkas | Host | Ukuran Aktual | Format / Dimensi | Status | Pemakaian (Berkas:Baris, Hitung) |
|---:|---|---|---:|---|---|---|
| 1 | `https://bewhy.id/wp-content/uploads/asset_6ad1f10e16a491.82974221.mp4` | bewhy.id | **27.77 MB** (28,434.4 KB) | MP4 | HTTP 200 | **1x** — `src/pages/SalesList.jsx:375` |
| 2 | `https://bewhy.id/wp-content/uploads/url_6acb321e18d7d3.92845255.mp4` | bewhy.id | **14.88 MB** (15,238.5 KB) | MP4 | HTTP 200 | **1x** — `src/components/FeaturedVehiclesSection.jsx:111` |
| 3 | `https://bewhy.id/wp-content/uploads/asset_6ad1bff9cbc285.84139036.mp4` | bewhy.id | **8.42 MB** (8,622.4 KB) | MP4 | HTTP 200 | **1x** — `src/pages/Vehicles.jsx:276` |
| 4 | `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699edea30.89571169.mp4` *(sudah migrasi batch-06)* | cssunmotor.com | **4.88 MB** (4,995.2 KB) | MP4 | HTTP 200 | **1x** — `src/components/HeroSection.jsx:15` |
| 5 | `public/media/aksesoris/Xforce/PAKET-PLATINUM.png` | lokal (`public/`) | **1.53 MB** (1,564.0 KB) | PNG (1440x897) | Disk | **1x** — `public/knowledge/aksesoris.json:442` |
| 6 | `public/media/aksesoris/Xforce/PAKET-STYLISH.png` | lokal (`public/`) | **1.43 MB** (1,462.7 KB) | PNG (1440x897) | Disk | **1x** — `public/knowledge/aksesoris.json:456` |
| 7 | `public/media/aksesoris/Pajero-Sport/Aero-Plus-Package.png` | lokal (`public/`) | **1.22 MB** (1,248.5 KB) | PNG (1440x897) | Disk | **1x** — `public/knowledge/aksesoris.json:346` |
| 8 | `public/media/aksesoris/Pajero-Sport/Aero-Package.png` | lokal (`public/`) | **1.09 MB** (1,113.5 KB) | PNG (1440x897) | Disk | **1x** — `public/knowledge/aksesoris.json:369` |
| 9 | `public/media/aksesoris/Xforce/PAKET-ULTIMATE-DS.png` | lokal (`public/`) | **1.07 MB** (1,096.8 KB) | PNG (1440x897) | Disk | **1x** — `public/knowledge/aksesoris.json:490` |
| 10 | `public/media/aksesoris/Xpander/Interior-Package.jpg` | lokal (`public/`) | 961.7 KB | JPG (1920x933) | Disk | **1x** — `public/knowledge/aksesoris.json:215` |
| 11 | `public/media/aksesoris/Pajero-Sport/Basic-Package.png` | lokal (`public/`) | 913.4 KB | PNG (1440x897) | Disk | **1x** — `public/knowledge/aksesoris.json:359` |
| 12 | `public/media/aksesoris/Destinator/Console-Box-Multitray-Storage.webp` | lokal (`public/`) | 888.7 KB | WEBP (5168x2912) | Disk | **1x** — `public/knowledge/aksesoris.json:55` |
| 13 | `public/media/aksesoris/Xpander/Basic-Package.jpg` | lokal (`public/`) | 874.8 KB | JPG (1920x933) | Disk | **1x** — `public/knowledge/aksesoris.json:204` |
| 14 | `https://csdwindo.com/wp-content/uploads/newxforcetr.png` | csdwindo.com | 845.5 KB | PNG | HTTP 200 | **10x** — `public/index.php:218`; `public/knowledge/price_list.json:43`; `src/components/FeaturedVehiclesSection.jsx:37,81`; `src/components/Navbar.jsx:101` (+4 berkas lain) |
| 15 | `public/media/aksesoris/Xpander-Cross/Urban-Package.jpg` | lokal (`public/`) | 764.4 KB | JPG (1920x933) | Disk | **1x** — `public/knowledge/aksesoris.json:287` |
| 16 | `https://csdwindo.com/media/mmksi/xpander.png` | csdwindo.com | 748.3 KB | PNG | HTTP 200 | **3x** — `public/index.php:223`; `public/knowledge/price_list.json:66`; `src/utils/seo.js:812` |
| 17 | `public/sales/sales_bronze_bambang.jpg` *(yatim/tidak direferensikan)* | lokal (`public/`) | 631.7 KB | JPG (1024x1024) | Disk (yatim) | *(tidak direferensikan di kode — 0x)* |
| 18 | `public/sales/sales_champion_rian.jpg` *(yatim/tidak direferensikan)* | lokal (`public/`) | 628.0 KB | JPG (1024x1024) | Disk (yatim) | *(tidak direferensikan di kode — 0x)* |
| 19 | `public/sales/sales_silver_dewi.jpg` *(yatim/tidak direferensikan)* | lokal (`public/`) | 617.2 KB | JPG (1024x1024) | Disk (yatim) | *(tidak direferensikan di kode — 0x)* |
| 20 | `https://csdwindo.com/media/mmksi/destinator.png` | csdwindo.com | 596.5 KB | PNG | HTTP 200 | **2x** — `src/components/FeaturedVehiclesSection.jsx:43`; `src/components/TestDriveModal.jsx:270` |
| 21 | `https://images.unsplash.com/photo-1549399542-7e3f8b79c341?w=1200&auto=format&fit=crop&q=80` | images.unsplash.com | 501.5 KB | JPEG | HTTP 200 | **1x** — `src/portal/pages/PortalArticleEditor.jsx:1691` |

### 1B. Kelompok 200–500 KB (64 Aset — 19,38 MB)

| # | URL / Berkas | Host | Ukuran Aktual | Format / Dimensi | Status | Pemakaian (Berkas:Baris, Hitung) |
|---:|---|---|---:|---|---|---|
| 1 | `https://csdwindo.com/media/mmksi/pajero.png` | csdwindo.com | 488.8 KB | PNG | HTTP 200 | **3x** — `public/index.php:233`; `public/knowledge/price_list.json:115`; `src/utils/seo.js:826` |
| 2 | `public/media/aksesoris/Destinator/Basic-Package.png` | lokal (`public/`) | 481.8 KB | PNG (1266x512) | Disk | **1x** — `public/knowledge/aksesoris.json:109` |
| 3 | `public/media/aksesoris/Destinator/Basic-Plus-Package.png` | lokal (`public/`) | 481.8 KB | PNG (1266x512) | Disk | **1x** — `public/knowledge/aksesoris.json:85` |
| 4 | `public/media/aksesoris/Xpander/Fuel-Lid-Garnish.png` | lokal (`public/`) | 478.7 KB | PNG (800x600) | Disk | **1x** — `public/knowledge/aksesoris.json:151` |
| 5 | `public/media/aksesoris/Destinator/Aero-Plus-Package.png` | lokal (`public/`) | 474.6 KB | PNG (1266x510) | Disk | **1x** — `public/knowledge/aksesoris.json:72` |
| 6 | `public/media/aksesoris/Xpander/Rubber-Mat.jpg` | lokal (`public/`) | 465.0 KB | JPG (1080x810) | Disk | **1x** — `public/knowledge/aksesoris.json:178` |
| 7 | `public/media/aksesoris/Destinator/Platinum-Package-Set.png` | lokal (`public/`) | 436.6 KB | PNG (1266x510) | Disk | **1x** — `public/knowledge/aksesoris.json:119` |
| 8 | `public/media/aksesoris/Destinator/Platinum-Plus-Package.png` | lokal (`public/`) | 436.6 KB | PNG (1266x510) | Disk | **1x** — `public/knowledge/aksesoris.json:95` |
| 9 | `https://csdwindo.com/media/mmksi/l300.png` | csdwindo.com | 411.7 KB | PNG | HTTP 200 | **3x** — `public/index.php:243`; `public/knowledge/price_list.json:176`; `src/utils/seo.js:840` |
| 10 | `public/media/aksesoris/Destinator/Engine-Hood-Emblem.png` | lokal (`public/`) | 392.1 KB | PNG (800x560) | Disk | **1x** — `public/knowledge/aksesoris.json:8` |
| 11 | `public/media/aksesoris/Xpander-Cross/Scuff-Plate.jpg` | lokal (`public/`) | 379.1 KB | JPG (1080x809) | Disk | **1x** — `public/knowledge/aksesoris.json:266` |
| 12 | `public/media/aksesoris/Destinator/Aero-Package.png` | lokal (`public/`) | 378.6 KB | PNG (1266x510) | Disk | **1x** — `public/knowledge/aksesoris.json:62` |
| 13 | `public/media/aksesoris/Destinator/Front-Corner-Extension-Set.png` | lokal (`public/`) | 364.6 KB | PNG (800x560) | Disk | **1x** — `public/knowledge/aksesoris.json:13` |
| 14 | `public/media/aksesoris/Destinator/Tailgate-Spoiler-Set.png` | lokal (`public/`) | 359.1 KB | PNG (800x560) | Disk | **1x** — `public/knowledge/aksesoris.json:23` |
| 15 | `public/media/aksesoris/Pajero-Sport/Front-Airdam.png` | lokal (`public/`) | 355.0 KB | PNG (720x540) | Disk | **1x** — `public/knowledge/aksesoris.json:327` |
| 16 | `public/media/aksesoris/Xpander/Luggage-Mat.jpg` | lokal (`public/`) | 346.1 KB | JPG (1080x810) | Disk | **1x** — `public/knowledge/aksesoris.json:173` |
| 17 | `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699efc3c0.80304750.webp` *(sudah migrasi batch-06)* | cssunmotor.com | 341.0 KB | WEBP | HTTP 200 | **1x** — `src/pages/Facilities.jsx:119` |
| 18 | `public/media/aksesoris/Xpander/Muffler-Cutter-Stainless.png` | lokal (`public/`) | 333.1 KB | PNG (800x600) | Disk | **1x** — `public/knowledge/aksesoris.json:141` |
| 19 | `public/media/aksesoris/Destinator/Scuff-Plate-with-Illumination-Light.jpg` | lokal (`public/`) | 332.8 KB | JPG (1080x810) | Disk | **1x** — `public/knowledge/aksesoris.json:28` |
| 20 | `https://images.unsplash.com/photo-1617814076367-b759c7d7e738?w=1200&auto=format&fit=crop&q=80` | images.unsplash.com | 332.8 KB | JPEG | HTTP 200 | **1x** — `src/portal/pages/PortalArticleEditor.jsx:1686` |
| 21 | `public/media/aksesoris/Xpander-Cross/Fuel-Lid-Garnish.jpg` | lokal (`public/`) | 330.8 KB | JPG (1080x809) | Disk | **1x** — `public/knowledge/aksesoris.json:244` |
| 22 | `public/media/aksesoris/Destinator/Rear-Corner-Extension-Set.png` | lokal (`public/`) | 322.4 KB | PNG (800x560) | Disk | **1x** — `public/knowledge/aksesoris.json:18` |
| 23 | `public/media/aksesoris/Pajero-Sport/Side-Step-Garnish.png` | lokal (`public/`) | 322.1 KB | PNG (720x540) | Disk | **1x** — `public/knowledge/aksesoris.json:312` |
| 24 | `public/media/aksesoris/Xpander-Cross/Mud-Guard.jpg` | lokal (`public/`) | 322.1 KB | JPG (1080x810) | Disk | **1x** — `public/knowledge/aksesoris.json:234` |
| 25 | `public/media/aksesoris/Xpander/Side-Body-Moulding.jpg` | lokal (`public/`) | 319.0 KB | JPG (1080x720) | Disk | **1x** — `public/knowledge/aksesoris.json:146` |
| 26 | `public/media/aksesoris/Xpander/Engine-Hood-Emblem.jpg` | lokal (`public/`) | 314.6 KB | JPG (1080x731) | Disk | **1x** — `public/knowledge/aksesoris.json:156` |
| 27 | `https://csdwindo.com/wp-content/uploads/xpanderxtended.webp` | csdwindo.com | 313.7 KB | WEBP | HTTP 200 | **2x** — `src/pages/BookingService.jsx:29,189` |
| 28 | `https://bewhy.id/wp-content/uploads/asset_6acd9f987280e1.14368522.jpeg` | bewhy.id | 310.1 KB | JPEG | HTTP 200 | **2x** — `src/components/DealerTeamSection.jsx:28`; `src/pages/Organization.jsx:217` |
| 29 | `public/media/aksesoris/Xpander/Side-Visor.jpg` | lokal (`public/`) | 307.5 KB | JPG (1080x720) | Disk | **1x** — `public/knowledge/aksesoris.json:136` |
| 30 | `https://bewhy.id/wp-content/uploads/asset_6acd9f9872f194.23454309.jpeg` | bewhy.id | 307.3 KB | JPEG | HTTP 200 | **1x** — `src/pages/Facilities.jsx:42` |
| 31 | `public/media/aksesoris/Pajero-Sport/Side-Window-Deflector.png` | lokal (`public/`) | 304.3 KB | PNG (720x540) | Disk | **1x** — `public/knowledge/aksesoris.json:307` |
| 32 | `public/media/aksesoris/Xpander-Cross/Tailgate-Spoiler.jpg` | lokal (`public/`) | 298.9 KB | JPG (1080x655) | Disk | **1x** — `public/knowledge/aksesoris.json:254` |
| 33 | `public/media/aksesoris/Xpander/Tailgate-Spoiler.jpg` | lokal (`public/`) | 298.0 KB | JPG (1080x720) | Disk | **1x** — `public/knowledge/aksesoris.json:161` |
| 34 | `https://bewhy.id/wp-content/uploads/url_6aca3f0eba26a5.94130516.webp` | bewhy.id | 296.5 KB | WEBP | HTTP 200 | **1x** — `src/components/ServicesSection.jsx:149` |
| 35 | `public/media/aksesoris/Xpander-Cross/Engine-Hood-Emblem.jpg` | lokal (`public/`) | 295.6 KB | JPG (1080x809) | Disk | **1x** — `public/knowledge/aksesoris.json:229` |
| 36 | `https://bewhy.id/wp-content/uploads/url_6acf19882a3111.91793750.jpg` | bewhy.id | 291.0 KB | JPG | HTTP 200 | **14x** — `public/index.php:75,82,89,96`; `src/components/HeroSection.jsx:79`; `src/components/Navbar.jsx:45`; `src/components/ServicesSection.jsx:73` (+3 berkas lain) |
| 37 | `public/media/aksesoris/Pajero-Sport/Hood-Emblem.png` | lokal (`public/`) | 290.9 KB | PNG (720x540) | Disk | **1x** — `public/knowledge/aksesoris.json:302` |
| 38 | `https://bewhy.id/wp-content/uploads/asset_6ad09424ada3f7.54954850.png` | bewhy.id | 286.5 KB | PNG | HTTP 200 | **5x** — `src/components/AIAssistantFloating.jsx:32,1036,1056`; `src/components/SunnyCustomerChatHistoryModal.jsx:255`; `src/pages/Accessories.jsx:730` |
| 39 | `public/media/aksesoris/Xpander-Cross/Muffler-Cutter-Stainless.jpg` | lokal (`public/`) | 284.5 KB | JPG (1080x811) | Disk | **1x** — `public/knowledge/aksesoris.json:249` |
| 40 | `https://bewhy.id/wp-content/uploads/asset_6ad09424ad3533.63395686.png` | bewhy.id | 276.7 KB | PNG | HTTP 200 | **1x** — `src/components/AIAssistantFloating.jsx:53` |
| 41 | `public/media/aksesoris/Destinator/Luggage-Scuff-Plate.webp` | lokal (`public/`) | 276.5 KB | WEBP (4853x2912) | Disk | **1x** — `public/knowledge/aksesoris.json:50` |
| 42 | `https://bewhy.id/wp-content/uploads/asset_6ad09424ad6a97.03373791.png` | bewhy.id | 272.7 KB | PNG | HTTP 200 | **1x** — `src/components/AIAssistantFloating.jsx:46` |
| 43 | `https://bewhy.id/wp-content/uploads/asset_6acd9f987255d1.93011250.jpeg` | bewhy.id | 271.0 KB | JPEG | HTTP 200 | **1x** — `src/pages/Facilities.jsx:62` |
| 44 | `public/media/aksesoris/Xforce/Console-Box-Multitray-Storage.webp` | lokal (`public/`) | 269.4 KB | WEBP (4096x2308) | Disk | **1x** — `public/knowledge/aksesoris.json:435` |
| 45 | `https://bewhy.id/wp-content/uploads/asset_6ad09424acedb0.44157863.png` | bewhy.id | 269.3 KB | PNG | HTTP 200 | **2x** — `src/components/AIAssistantFloating.jsx:39`; `src/components/Navbar.jsx:143` |
| 46 | `public/media/aksesoris/Pajero-Sport/Rear-Airdam.png` | lokal (`public/`) | 266.0 KB | PNG (720x540) | Disk | **1x** — `public/knowledge/aksesoris.json:332` |
| 47 | `https://cssunmotor.com/wp-content/uploads/asset_6afa8f5d300c89.28344036.webp` | cssunmotor.com | 263.1 KB | WEBP | HTTP 200 | **5x** — `src/components/Navbar.jsx:40,120,125`; `src/pages/Facilities.jsx:249`; `src/portal/pages/PortalArticleEditor.jsx:267` |
| 48 | `public/media/aksesoris/Xforce/PAKET-ACTIVE.png` | lokal (`public/`) | 250.5 KB | PNG (578x360) | Disk | **1x** — `public/knowledge/aksesoris.json:479` |
| 49 | `https://bewhy.id/wp-content/uploads/asset_6acffcd78c6424.40233068.png` | bewhy.id | 247.8 KB | PNG | HTTP 200 | **1x** — `src/components/SunnyAssistantSection.jsx:31` |
| 50 | `public/media/aksesoris/Xpander-Cross/Side-Visor.jpg` | lokal (`public/`) | 241.9 KB | JPG (1080x725) | Disk | **1x** — `public/knowledge/aksesoris.json:239` |
| 51 | `https://bewhy.id/wp-content/uploads/asset_6acffcd78bbb23.46001204.png` | bewhy.id | 232.7 KB | PNG | HTTP 200 | **1x** — `src/components/SunnyAssistantSection.jsx:73` |
| 52 | `https://bewhy.id/wp-content/uploads/asset_6acd9f98722822.51908344.jpeg` | bewhy.id | 228.2 KB | JPEG | HTTP 200 | **2x** — `src/pages/Facilities.jsx:72`; `src/portal/pages/PortalArticleEditor.jsx:268` |
| 53 | `https://bewhy.id/wp-content/uploads/asset_6acffcd78c0434.75758336.png` | bewhy.id | 226.8 KB | PNG | HTTP 200 | **1x** — `src/components/SunnyAssistantSection.jsx:59` |
| 54 | `https://csdwindo.com/wp-content/uploads/1625123782-mmksi-press-release-mmksi-luncurkan-program-perpanjangan-paket-smart-untuk-pajero-sportjpg-optimized.webp` | csdwindo.com | 225.8 KB | WEBP | HTTP 200 | **2x** — `src/pages/BookingService.jsx:42,198` |
| 55 | `public/media/aksesoris/Xpander/Scuff-Plate.png` | lokal (`public/`) | 225.4 KB | PNG (587x391) | Disk | **1x** — `public/knowledge/aksesoris.json:183` |
| 56 | `https://bewhy.id/wp-content/uploads/asset_6acf36411453a6.71487944.jpeg` | bewhy.id | 221.3 KB | JPEG | HTTP 200 | **1x** — `src/pages/Facilities.jsx:175` |
| 57 | `public/media/aksesoris/Xpander-Cross/Wheel-Lock-Nut.jpg` | lokal (`public/`) | 217.4 KB | JPG (1080x720) | Disk | **1x** — `public/knowledge/aksesoris.json:259` |
| 58 | `public/media/aksesoris/Xpander/Wheel-Lock-Nut.jpg` | lokal (`public/`) | 217.4 KB | JPG (1080x720) | Disk | **1x** — `public/knowledge/aksesoris.json:166` |
| 59 | `public/media/aksesoris/Xforce/PAKET-SAFETY.png` | lokal (`public/`) | 217.2 KB | PNG (578x360) | Disk | **1x** — `public/knowledge/aksesoris.json:468` |
| 60 | `https://bewhy.id/wp-content/uploads/asset_6acffcd78c33d4.03984600.png` | bewhy.id | 216.4 KB | PNG | HTTP 200 | **1x** — `src/components/SunnyAssistantSection.jsx:45` |
| 61 | `https://bewhy.id/wp-content/uploads/asset_6acf43d623b969.40085281.jpeg` | bewhy.id | 214.9 KB | JPEG | HTTP 200 | **1x** — `src/pages/Facilities.jsx:460` |
| 62 | `https://bewhy.id/wp-content/uploads/asset_6acd9f9872ce45.99931321.jpeg` | bewhy.id | 206.6 KB | JPEG | HTTP 200 | **1x** — `src/pages/Facilities.jsx:52` |
| 63 | `https://bewhy.id/wp-content/uploads/url_6ab0a082701b82.14262272.webp` | bewhy.id | 203.9 KB | WEBP | HTTP 200 | **1x** — `src/components/ServicesSection.jsx:187` |
| 64 | `https://bewhy.id/wp-content/uploads/asset_6acd9f98738024.77395649.jpeg` | bewhy.id | 202.4 KB | JPEG | HTTP 200 | **1x** — `src/pages/Facilities.jsx:22` |

### 1C. Kelompok < 200 KB (70 Aset — 5,93 MB)

| # | URL / Berkas | Host | Ukuran Aktual | Format / Dimensi | Status | Pemakaian (Berkas:Baris, Hitung) |
|---:|---|---|---:|---|---|---|
| 1 | `https://bewhy.id/wp-content/uploads/asset_6acf3655e233d6.99842531.jpeg` | bewhy.id | 195.6 KB | JPEG | HTTP 200 | **1x** — `src/pages/Facilities.jsx:537` |
| 2 | `https://bewhy.id/wp-content/uploads/asset_6acf3655e157b3.09182578.jpeg` | bewhy.id | 194.5 KB | JPEG | HTTP 200 | **1x** — `src/pages/Facilities.jsx:147` |
| 3 | `public/media/aksesoris/Xforce/Wheel-Lock-Nut.jpg` | lokal (`public/`) | 188.6 KB | JPG (1440x1079) | Disk | **1x** — `public/knowledge/aksesoris.json:408` |
| 4 | `public/media/aksesoris/Xforce/Luggage-Tray.jpg` | lokal (`public/`) | 183.8 KB | JPG (1440x897) | Disk | **1x** — `public/knowledge/aksesoris.json:425` |
| 5 | `https://cssunmotor.com/wp-content/uploads/asset_6adf19096f23f3.46940972.webp` | cssunmotor.com | 176.3 KB | WEBP | HTTP 200 | **2x** — `src/portal/pages/PortalArticleEditor.jsx:1681,1820` |
| 6 | `public/media/aksesoris/Xforce/Engine-Hood-Emblem.jpg` | lokal (`public/`) | 173.6 KB | JPG (1440x897) | Disk | **1x** — `public/knowledge/aksesoris.json:383` |
| 7 | `public/media/aksesoris/Xforce/Tailgate-Spoiler.jpg` | lokal (`public/`) | 165.4 KB | JPG (1440x960) | Disk | **1x** — `public/knowledge/aksesoris.json:403` |
| 8 | `public/media/aksesoris/Xforce/Rear-Under-Garnish.jpg` | lokal (`public/`) | 163.7 KB | JPG (1440x960) | Disk | **1x** — `public/knowledge/aksesoris.json:393` |
| 9 | `https://csdwindo.com/media/mmksi/xpander_cross.webp` | csdwindo.com | 161.1 KB | WEBP | HTTP 200 | **4x** — `public/index.php:228`; `public/knowledge/price_list.json:98`; `src/components/FeaturedVehiclesSection.jsx:49`; `src/utils/seo.js:819` |
| 10 | `https://cssunmotor.com/wp-content/uploads/url_6ae06595127852.82425066.webp` | cssunmotor.com | 159.4 KB | WEBP | HTTP 200 | **2x** — `src/components/HeroSection.jsx:112`; `src/components/ServicesSection.jsx:168` |
| 11 | `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699ef96d3.47970593.webp` *(sudah migrasi batch-06)* | cssunmotor.com | 158.5 KB | WEBP | HTTP 200 | **1x** — `src/components/Navbar.jsx:51` |
| 12 | `public/media/aksesoris/Xforce/Front-Under-Garnish.jpg` | lokal (`public/`) | 158.0 KB | JPG (1440x960) | Disk | **1x** — `public/knowledge/aksesoris.json:388` |
| 13 | `public/media/aksesoris/Destinator/Side-Visor.webp` | lokal (`public/`) | 150.0 KB | WEBP (5168x2912) | Disk | **1x** — `public/knowledge/aksesoris.json:33` |
| 14 | `public/media/aksesoris/Xforce/Side-Door-Garnish.jpg` | lokal (`public/`) | 142.1 KB | JPG (1440x960) | Disk | **1x** — `public/knowledge/aksesoris.json:398` |
| 15 | `https://bewhy.id/wp-content/uploads/url_6ad36ecc0b0961.94264127.webp` | bewhy.id | 139.8 KB | WEBP | HTTP 200 | **2x** — `src/components/Navbar.jsx:106`; `src/components/ServicesSection.jsx:225` |
| 16 | `https://bewhy.id/wp-content/uploads/url_6ab0a091597dd8.89523512.webp` | bewhy.id | 133.8 KB | WEBP | HTTP 200 | **7x** — `src/components/AccessoryOrderModal.jsx:79,188`; `src/components/Navbar.jsx:111`; `src/pages/Accessories.jsx:471,660,828,983` |
| 17 | `https://bewhy.id/wp-content/uploads/asset_6acd9f98716e00.14755433.jpeg` | bewhy.id | 133.2 KB | JPEG | HTTP 200 | **1x** — `src/pages/Facilities.jsx:133` |
| 18 | `https://bewhy.id/wp-content/uploads/url_6ad2ddca853af5.69356084.jpg` | bewhy.id | 131.1 KB | JPG | HTTP 200 | **1x** — `src/pages/Facilities.jsx:105` |
| 19 | `public/media/aksesoris/Xforce/Side-Visor.jpg` | lokal (`public/`) | 128.2 KB | JPG (1440x1079) | Disk | **1x** — `public/knowledge/aksesoris.json:413` |
| 20 | `https://bewhy.id/wp-content/uploads/url_6ab0a0771891e7.52336063.webp` | bewhy.id | 127.2 KB | WEBP | HTTP 200 | **4x** — `src/components/Navbar.jsx:148`; `src/components/ServicesSection.jsx:54`; `src/portal/pages/PortalArticleEditor.jsx:264`; `src/portal/pages/PortalArticles.jsx:554` |
| 21 | `https://bewhy.id/wp-content/uploads/asset_6acfe735e4a127.45708367.jpeg` | bewhy.id | 127.0 KB | JPEG | HTTP 200 | **4x** — `src/components/DealerTeamSection.jsx:21`; `src/components/Navbar.jsx:35`; `src/pages/Facilities.jsx:161`; `src/pages/Organization.jsx:210` |
| 22 | `https://bewhy.id/wp-content/uploads/asset_6acd9f98731b62.64802432.jpeg` | bewhy.id | 125.6 KB | JPEG | HTTP 200 | **1x** — `src/pages/Facilities.jsx:32` |
| 23 | `https://bewhy.id/wp-content/uploads/asset_6acd9f9872a8a7.97772027.jpeg` | bewhy.id | 124.6 KB | JPEG | HTTP 200 | **3x** — `src/components/Navbar.jsx:131`; `src/components/ServicesSection.jsx:244`; `src/pages/Facilities.jsx:92` |
| 24 | `public/media/aksesoris/Destinator/Luggage-Tray.jpg` | lokal (`public/`) | 120.4 KB | JPG (1080x810) | Disk | **1x** — `public/knowledge/aksesoris.json:40` |
| 25 | `https://csdwindo.com/media/ktb/CANTER-FE-73.webp` | csdwindo.com | 117.6 KB | WEBP | HTTP 200 | **1x** — `public/knowledge/price_list.json:191` |
| 26 | `https://bewhy.id/wp-content/uploads/asset_6ad4722c138b93.90082080.png` | bewhy.id | 110.3 KB | PNG | HTTP 200 | **1x** — `src/pages/Organization.jsx:65` |
| 27 | `public/media/aksesoris/Xforce/Mud-Guard-Set.jpg` | lokal (`public/`) | 108.2 KB | JPG (1440x897) | Disk | **1x** — `public/knowledge/aksesoris.json:418` |
| 28 | `https://bewhy.id/wp-content/uploads/asset_6acd9f98713da4.51834350.jpeg` | bewhy.id | 107.6 KB | JPEG | HTTP 200 | **1x** — `src/pages/Facilities.jsx:320` |
| 29 | `https://bewhy.id/wp-content/uploads/url_6ab0a0870ef816.72351873.webp` | bewhy.id | 101.4 KB | WEBP | HTTP 200 | **3x** — `src/components/HeroSection.jsx:90`; `src/components/Navbar.jsx:81`; `src/components/ServicesSection.jsx:92` |
| 30 | `public/media/aksesoris/Pajero-Sport/Exhaust-Finisher.png` | lokal (`public/`) | 100.3 KB | PNG (720x540) | Disk | **1x** — `public/knowledge/aksesoris.json:317` |
| 31 | `https://bewhy.id/wp-content/uploads/url_6acf48c9b8f122.20055577.webp` | bewhy.id | 99.6 KB | WEBP | HTTP 200 | **4x** — `src/components/Navbar.jsx:90,95`; `src/components/ServicesSection.jsx:206`; `src/portal/pages/PortalArticleEditor.jsx:266` |
| 32 | `https://bewhy.id/wp-content/uploads/asset_6acf43d62380a8.00133085.png` | bewhy.id | 94.2 KB | PNG | HTTP 200 | **1x** — `src/pages/Organization.jsx:25` |
| 33 | `https://bewhy.id/wp-content/uploads/url_6acf19f5415295.43153383.webp` | bewhy.id | 88.7 KB | WEBP | HTTP 200 | **1x** — `src/components/ServicesSection.jsx:130` |
| 34 | `https://bewhy.id/wp-content/uploads/asset_6acd9f98733817.96712561.jpeg` | bewhy.id | 87.1 KB | JPEG | HTTP 200 | **1x** — `src/pages/Facilities.jsx:82` |
| 35 | `https://bewhy.id/wp-content/uploads/url_6acf1a837771d8.78886143.jpeg` | bewhy.id | 86.6 KB | JPEG | HTTP 200 | **3x** — `src/components/DealerTeamSection.jsx:226`; `src/components/HeroSection.jsx:123`; `src/pages/Accessories.jsx:74` |
| 36 | `https://cssunmotor.com/wp-content/uploads/asset_6ad4f2fde1e349.91841935.jpeg` | cssunmotor.com | 84.9 KB | JPEG | HTTP 200 | **1x** — `src/pages/Organization.jsx:53` |
| 37 | `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699eff306.81810493.webp` *(sudah migrasi batch-06)* | cssunmotor.com | 73.2 KB | WEBP | HTTP 200 | **4x** — `src/components/DealerTeamSection.jsx:14`; `src/components/Navbar.jsx:60,65`; `src/pages/Organization.jsx:203` |
| 38 | `https://images.unsplash.com/photo-1549399542-7e3f8b79c341?w=400&auto=format&fit=crop&q=80` | images.unsplash.com | 71.8 KB | JPEG | HTTP 200 | **1x** — `src/portal/pages/PortalArticleEditor.jsx:989` |
| 39 | `https://cssunmotor.com/wp-content/uploads/url_6ae054f30fe950.18048876.webp` | cssunmotor.com | 66.2 KB | WEBP | HTTP 200 | **3x** — `public/index.php:213`; `public/knowledge/price_list.json:19`; `src/utils/seo.js:798` |
| 40 | `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699ef5021.84514368.webp` *(sudah migrasi batch-06)* | cssunmotor.com | 63.9 KB | WEBP | HTTP 200 | **2x** — `src/components/HeroSection.jsx:68`; `src/components/Navbar.jsx:137` |
| 41 | `https://cssunmotor.com/wp-content/uploads/url_6ae05932608fd2.01144573.webp` | cssunmotor.com | 59.7 KB | WEBP | HTTP 200 | **3x** — `public/index.php:238`; `public/knowledge/price_list.json:147`; `src/utils/seo.js:833` |
| 42 | `https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=600&q=80` | images.unsplash.com | 58.4 KB | JPEG | HTTP 200 | **1x** — `src/pages/Organization.jsx:441` |
| 43 | `public/media/aksesoris/Pajero-Sport/Wheel-Lock-Nut.jpg` | lokal (`public/`) | 58.2 KB | JPG (1440x1081) | Disk | **1x** — `public/knowledge/aksesoris.json:322` |
| 44 | `https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80` | images.unsplash.com | 56.9 KB | JPEG | HTTP 200 | **1x** — `src/pages/Organization.jsx:554` |
| 45 | `public/media/aksesoris/Pajero-Sport/Dashboard-Camera.jpg` | lokal (`public/`) | 56.8 KB | JPG (1440x1080) | Disk | **1x** — `public/knowledge/aksesoris.json:339` |
| 46 | `public/media/aksesoris/Destinator/Dashcam.jpg` *(yatim/tidak direferensikan)* | lokal (`public/`) | 55.9 KB | JPG (1080x720) | Disk (yatim) | *(tidak direferensikan di kode — 0x)* |
| 47 | `public/media/aksesoris/Xforce/Dashcam-Blackvue-1-Channel-(Parking Mode).jpg` *(yatim/tidak direferensikan)* | lokal (`public/`) | 55.9 KB | JPG (1080x720) | Disk (yatim) | *(tidak direferensikan di kode — 0x)* |
| 48 | `public/media/aksesoris/Xpander-Cross/Dashcam-Blackvue-1-Channel-(Parking Mode).jpg` *(yatim/tidak direferensikan)* | lokal (`public/`) | 55.9 KB | JPG (1080x720) | Disk (yatim) | *(tidak direferensikan di kode — 0x)* |
| 49 | `public/media/aksesoris/Xpander/Dashcam-Blackvue-1-Channel-Parking-Mode.jpg` | lokal (`public/`) | 55.9 KB | JPG (1080x720) | Disk | **1x** — `public/knowledge/aksesoris.json:188` |
| 50 | `https://bewhy.id/wp-content/uploads/asset_6acf43d623df40.72416869.jpeg` | bewhy.id | 52.9 KB | JPEG | HTTP 200 | **1x** — `src/pages/Organization.jsx:39` |
| 51 | `https://cssunmotor.com/wp-content/uploads/asset_6b0d2699ef7289.45802049.webp` *(sudah migrasi batch-06)* | cssunmotor.com | 48.3 KB | WEBP | HTTP 200 | **3x** — `src/components/HeroSection.jsx:101`; `src/components/Navbar.jsx:70`; `src/components/ServicesSection.jsx:111` |
| 52 | `https://csdwindo.com/media/ktb/fighterX.webp` | csdwindo.com | 41.8 KB | WEBP | HTTP 200 | **1x** — `public/knowledge/price_list.json:291` |
| 53 | `https://csdwindo.com/media/ktb/tractor-head.webp` | csdwindo.com | 38.8 KB | WEBP | HTTP 200 | **1x** — `public/knowledge/price_list.json:397` |
| 54 | `https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=600&q=80` | images.unsplash.com | 36.2 KB | JPEG | HTTP 200 | **1x** — `src/pages/Organization.jsx:497` |
| 55 | `https://bewhy.id/wp-content/uploads/url_6ad348dc577e51.43814009.jpg` | bewhy.id | 24.1 KB | JPG | HTTP 200 | **1x** — `src/components/Navbar.jsx:76` |
| 56 | `https://cssunmotor.com/wp-content/uploads/url_6ae065ede21ad1.97322130.jpg` | cssunmotor.com | 22.9 KB | JPG | HTTP 200 | **3x** — `public/knowledge/aksesoris.json:45,271,430` |
| 57 | `public/media/aksesoris/Xpander-Cross/Safety-Package.webp` | lokal (`public/`) | 21.8 KB | WEBP (1266x510) | Disk | **1x** — `public/knowledge/aksesoris.json:278` |
| 58 | `public/media/aksesoris/Xpander/Safety-Package.webp` | lokal (`public/`) | 21.8 KB | WEBP (1266x510) | Disk | **1x** — `public/knowledge/aksesoris.json:195` |
| 59 | `https://cssunmotor.com/wp-content/uploads/asset_6afa20db696939.35076412.png` | cssunmotor.com | 20.6 KB | PNG | HTTP 200 | **1x** — `src/components/Navbar.jsx:20` |
| 60 | `https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=600&q=80` | images.unsplash.com | 20.5 KB | JPEG | HTTP 200 | **1x** — `src/pages/Organization.jsx:611` |
| 61 | `https://bewhy.id/wp-content/uploads/asset_6ad4722c11cc89.85094896.png` | bewhy.id | 18.3 KB | PNG | HTTP 200 | **1x** — `src/pages/Organization.jsx:77` |
| 62 | `src/assets/hero.png` *(yatim/tidak direferensikan)* | lokal (`src/assets/`) | 12.8 KB | PNG (343x361) | Disk (yatim) | *(tidak direferensikan di kode — 0x)* |
| 63 | `public/favicon.svg` *(yatim/tidak direferensikan)* | lokal (`public/`) | 9.3 KB | SVG | Disk (yatim) | *(tidak direferensikan di kode — 0x)* |
| 64 | `src/assets/vite.svg` *(yatim/tidak direferensikan)* | lokal (`src/assets/`) | 8.5 KB | SVG | Disk (yatim) | *(tidak direferensikan di kode — 0x)* |
| 65 | `https://cssunmotor.com/logo-brand.webp` | cssunmotor.com | 7.4 KB | WEBP | HTTP 200 | **1x** — `index.html:63` |
| 66 | `https://cssunmotor.com/wp-content/uploads/url_6ae03aca9c4102.54906789.webp` | cssunmotor.com | 7.4 KB | WEBP | HTTP 200 | **38x** — `index.html:40,48,64`; `public/index.php:31,61,68,…` (15x); `src/components/Footer.jsx:53`; `src/components/Navbar.jsx:14` (+3 berkas lain) |
| 67 | `public/logo-brand.webp` | lokal (`public/`) | 7.4 KB | WEBP (512x512) | Disk | **11x** — `index.html:6,7,63`; `public/index.php:397`; `src/components/Footer.jsx:55`; `src/components/Navbar.jsx:15,21` (+3 berkas lain) |
| 68 | `public/icons.svg` *(yatim/tidak direferensikan)* | lokal (`public/`) | 4.9 KB | SVG | Disk (yatim) | *(tidak direferensikan di kode — 0x)* |
| 69 | `src/assets/react.svg` *(yatim/tidak direferensikan)* | lokal (`src/assets/`) | 4.0 KB | SVG | Disk (yatim) | *(tidak direferensikan di kode — 0x)* |
| 70 | `https://bewhy.id/wp-content/uploads/asset_6ad472d88f4b22.95376401.jpg` | bewhy.id | 3.3 KB | JPG | HTTP 200 | **33x** — `public/index.php:138,145`; `src/components/WarningNoticeSection.jsx:164,176,407`; `src/data/salesData.js:4`; `src/pages/Organization.jsx:91,103,144` (+7 berkas lain) |

---

## 2. Analisis Format, `background-image`, dan Duplikat Fungsional

### 2A. Distribusi Format (155 Aset Aktif)

| Lokasi | Format | Jumlah Aset | Total Bobot | Catatan Optimasi |
|---|---|---:|---:|---|
| Remote | `MP4` | 4 | **55.95 MB** (`58,665,506 B`) | 3 video di `bewhy.id` (51,07 MB) belum dikompres; 1 video Hero di `cssunmotor.com` (4,88 MB) sudah dikompres. |
| Lokal | `PNG` | 28 | **14.34 MB** (`15,035,791 B`) | 27 aksesoris di `public/media/aksesoris/` (14,33 MB, puncak 1,56 MB) + 1 yatim `src/assets/hero.png` (12,8 KB). Kandidat utama konversi ke WebP. |
| Lokal | `JPG` | 38 | **11.05 MB** (`11,590,545 B`) | 35 aksesoris di `public/media/aksesoris/` (9,22 MB) + 3 yatim `public/sales/*.jpg` (1,83 MB). Kandidat konversi ke WebP + hapus yatim. |
| Remote | `PNG` | 17 | **5.24 MB** (`5,491,728 B`) | 5 PNG besar di `csdwindo.com` (3,02 MB, puncak 845,5 KB), 11 PNG di `bewhy.id` (2,20 MB, termasuk avatar Sunny AI 200–287 KB), dan 1 PNG kecil di `cssunmotor.com` (20,6 KB). |
| Remote | `JPEG` | 26 | **4.26 MB** (`4,464,113 B`) | 18 foto `.jpeg` di `bewhy.id` (3,12 MB) + 1 `.jpeg` di `cssunmotor.com` (84,9 KB) + 7 URL `images.unsplash.com` (`image/jpeg`, 1,05 MB). Sangat cocok dikonversi ke WebP (`&fm=webp` untuk Unsplash). |
| Remote | `WEBP` | 26 | **3.43 MB** (`3,598,482 B`) | Sudah format modern (26 aset: 12 `cssunmotor.com` 1,39 MB, 8 `bewhy.id` 1,16 MB, 6 `csdwindo.com` 0,88 MB). Sebagian masih 263–341 KB dan bisa diturunkan kualitas/dimensinya. |
| Lokal | `WEBP` | 7 | **1.60 MB** (`1,674,936 B`) | 7 berkas lokal; **3 berkas aksesoris beresolusi 4K–5K** (`5168×2912` = 888,7 KB, `4853×2912` = 276,5 KB, `4096×2308` = 269,4 KB) perlu resize ke maks 1200 px. |
| Remote | `JPG` | 5 | **0.46 MB** (`483,767 B`) | 4 `.jpg` di `bewhy.id` (449,5 KB, termasuk `url_6acf19882a3111.91793750.jpg` 291 KB dipakai 14x) + 1 `.jpg` di `cssunmotor.com` (22,9 KB). |
| Lokal | `SVG` | 4 | **0.03 MB** (`27,388 B`) | **Tidak ada SVG besar.** Seluruh 4 SVG berukuran 4,0–9,3 KB dan **tidak satu pun direferensikan kode** (sisa template Vite & favicon lama). |

### 2B. Aset yang Dipakai sebagai `background-image` (CSS / Inline Style)

Gambar yang dirender lewat CSS `backgroundImage` tidak mendukung atribut HTML native `loading="lazy"`, `fetchpriority`, maupun `srcset`/`sizes`, sehingga seluruh gambar berpotensi diunduh segera oleh browser:

| Berkas & Baris | Mekanisme | Aset yang Dimuat & Bobot Total |
|---|---|---|
| `src/components/HeroSection.jsx:172, 223` | Inline `style={{ backgroundImage: url(card.imageUrl) }}` (desktop fan + mobile deck) | **6 kartu** (termasuk `url_6acf19882a3111.91793750.jpg` **291,0 KB** di `bewhy.id`, `url_6ab0a0870ef816.72351873.webp` 101,4 KB, `url_6acf1a837771d8.78886143.jpeg` 86,6 KB, plus 3 WebP `cssunmotor.com` 48–103 KB). Total 6 gambar = **~694 KB** di halaman beranda. |
| `src/components/ServicesSection.jsx:419` | Inline `style={{ backgroundImage: url(item.imageUrl) }}` (11 kartu scroll horizontal) | **11 kartu** (9 dari `bewhy.id` + 2 dari `cssunmotor.com`), termasuk `url_6aca3f0eba26a5.94130516.webp` (**296,5 KB**), `url_6acf19882a3111.91793750.jpg` (**291,0 KB**), `url_6ab0a082701b82.14262272.webp` (203,9 KB), `url_6ab0a0771891e7.52336063.webp` (127,2 KB), dll. Total 11 kartu = **~1,57 MB** di halaman beranda (3 kartu berbagi URL dengan Hero). |
| `src/components/DealerTeamSection.jsx:226` | Inline `backgroundImage: "url('https://bewhy.id/wp-content/uploads/url_6acf1a837771d8.78886143.jpeg')"` | 1 foto latar JPEG **86,6 KB** (`bewhy.id`), sudah dipakai juga di Hero & Accessories. |
| `src/pages/Facilities.jsx:249` | Inline `backgroundImage: url('https://cssunmotor.com/wp-content/uploads/asset_6afa8f5d300c89.28344036.webp')` | 1 foto latar WebP **263,1 KB** (`cssunmotor.com`) untuk banner fasilitas. |
| `src/pages/ServiceOnRoad.css:191` | CSS `background-image: url("data:image/svg+xml,...")` | Ikon panah dropdown SVG inline (< 0,3 KB — aman, bukan masalah ukuran). |

### 2C. Duplikat Fungsional & Duplikat Biner (SHA-256)

#### 1) Duplikat Fungsional (1 URL Dipakai di Banyak Konteks Berbeda)

| URL | Ukuran | Hitung | Konteks Pemakaian & Risiko Kualitas |
|---|---:|---:|---|
| `https://bewhy.id/wp-content/uploads/asset_6ad472d88f4b22.95376401.jpg` | 3,3 KB | **33x** (11 berkas) | **Placeholder foto orang/supervisor/sales.** Dipakai untuk 2 Supervisor berbeda di `Organization.jsx:91,103`, `DEFAULT_SALES_PHOTO` di `salesData.js:4`, fallback `PortalOrganization.jsx` (10x), `PortalInactive.jsx` (4x), `PortalSales.jsx` (3x), `WarningNoticeSection.jsx` (3x), `PortalLayout.jsx` (2x), `PortalUsers.jsx` (2x), `PortalProfile.jsx`, serta OG/SEO `public/index.php` & `seo.js`. Ukuran kecil (3,3 KB), tetapi berisiko kualitas visual (banyak profil berbeda tampil dengan foto yang sama) dan masih bergantung pada host `bewhy.id`. |
| `https://cssunmotor.com/wp-content/uploads/url_6ae03aca9c4102.54906789.webp` | 7,4 KB | **38x** (7 berkas) | Logo/ikon merek yang dipakai ulang sebagai `og:image` & `twitter:image` default untuk belasan route di `index.html`, `seo.js` (16x), dan `public/index.php` (15x). Risiko kualitas share media sosial (preview link menampilkan logo kecil, bukan banner 1200×630). |
| `https://bewhy.id/wp-content/uploads/url_6acf19882a3111.91793750.jpg` | **291,0 KB** | **14x** (7 berkas) | Foto yang sama dipakai sebagai kartu Hero (`Katalog Mobil`), Navbar, ServicesSection, 2 kategori Accessories, preset PortalArticleEditor, serta `og:image` untuk 4 route berbeda di `seo.js` & `public/index.php`. Berat (JPG 291 KB) dan masih di `bewhy.id`. |
| `https://csdwindo.com/wp-content/uploads/newxforcetr.png` | **845,5 KB** | **10x** (8 berkas) | Dipakai untuk katalog Xforce, fallback universal `FeaturedVehiclesSection.jsx:81`, Navbar, 2 slot Accessories, `poster` video `/vehicles` (`Vehicles.jsx:273`), `PortalPriceList`, `price_list.json`, dan SEO. Setiap halaman yang memicu fallback ini menarik PNG 845 KB. |
| `https://bewhy.id/wp-content/uploads/url_6ab0a091597dd8.89523512.webp` | 133,8 KB | **7x** (3 berkas) | Dipakai berulang sebagai gambar fallback/banner di `Accessories.jsx` (4x), `AccessoryOrderModal.jsx` (2x), dan `Navbar.jsx`. |
| `https://bewhy.id/wp-content/uploads/asset_6ad09424ada3f7.54954850.png` | **286,5 KB** | **5x** (3 berkas) | Maskot/avatar Sunny AI dan fallback `onError` (`AIAssistantFloating.jsx` 3x, `SunnyCustomerChatHistoryModal.jsx`, `Accessories.jsx`). Masih PNG 286 KB padahal tampil di ukuran avatar kecil. |
| `https://cssunmotor.com/wp-content/uploads/asset_6afa8f5d300c89.28344036.webp` | **263,1 KB** | **5x** (3 berkas) | Dipakai 3x di `Navbar.jsx` (beberapa submenu berbeda), banner `Facilities.jsx` (`backgroundImage`), dan `PortalArticleEditor.jsx`. |

#### 2) Duplikat Biner Identik (SHA-256 Persis Sama) di Disk `public/media/aksesoris/`

| SHA-256 (16 char) | Ukuran/Berkas | Jumlah Salinan | Pemborosan | Daftar Berkas Identik |
|---|---:|---:|---:|---|
| `c16062cd86045ff3` | 481,8 KB | 2 | 481,8 KB | `Destinator/Basic-Package.png`, `Destinator/Basic-Plus-Package.png` |
| `566428851d04c041` | 436,6 KB | 2 | 436,6 KB | `Destinator/Platinum-Package-Set.png`, `Destinator/Platinum-Plus-Package.png` |
| `a7ec7f297e3758bb` | 55,9 KB | 4 | 167,6 KB | `Xpander/Dashcam-Blackvue-1-Channel-Parking-Mode.jpg` *(dipakai)* + 3 berkas **yatim** (`Destinator/Dashcam.jpg`, `Xforce/Dashcam-Blackvue-1-Channel-(Parking Mode).jpg`, `Xpander-Cross/Dashcam-Blackvue-1-Channel-(Parking Mode).jpg`) |
| `dc2cc1604911b593` | 21,8 KB | 2 | 21,8 KB | `Xpander/Safety-Package.webp`, `Xpander-Cross/Safety-Package.webp` |

Total pemborosan langsung dari salinan biner identik di disk: **1.107,8 KB (1,08 MB)**.

---

## 3. Kandidat Kompresi & Migrasi (Diurutkan Berdasarkan Dampak)

Estimasi pasca-optimasi menggunakan target wajar produksi web: video ambient 720p H.264 CRF 26–28 tanpa audio (target 2–4 MB, sebanding dengan Hero 4,88 MB yang sudah berhasil dikompres 31 MB → 5 MB), PNG foto/produk → WebP kualitas 78–82 maks lebar 1200 px (hemat 75–85%), JPG → WebP kualitas 78–82 (hemat 55–70%), WebP 4K–5K di-resize ke maks 1200 px (hemat 85–92%), dan penghapusan berkas yatim (hemat 100%).

| Prioritas | Kandidat / Kelompok Aset | Lokasi / Host | Bobot Saat Ini | Estimasi Pasca-Optimasi | Estimasi Hemat | Dampak & Rekomendasi Tindakan |
|---:|---|---|---:|---:|---:|---|
| **P0-1** | **Video latar `FeaturedVehiclesSection.jsx:111`** (`url_6acb321e18d7d3.92845255.mp4`) | `bewhy.id` | **14,88 MB** (`15.238,5 KB`) | **~2,5–3,5 MB** | **~11,4–12,4 MB (~78%)** | **Dampak halaman beranda tertinggi!** Memakai `autoPlay` + `preload="auto"` tepat di bawah Hero. Kompres ke H.264 720p muted, migrasikan ke `cssunmotor.com`, ubah ke `preload="metadata"` atau lazy-load saat mendekati viewport + beri `poster` WebP ringan. |
| **P0-2** | **Video latar `SalesList.jsx:375`** (`asset_6ad1f10e16a491.82974221.mp4`) | `bewhy.id` | **27,77 MB** (`28.434,4 KB`) | **~3,5–5,0 MB** | **~22,8–24,3 MB (~85%)** | **Berkas tunggal terberat di seluruh aplikasi.** `autoPlay` di `/sales`. Kompres ke H.264 720p/CRF 27 muted dan migrasikan ke `cssunmotor.com`. |
| **P0-3** | **Video hero `Vehicles.jsx:276`** (`asset_6ad1bff9cbc285.84139036.mp4`) | `bewhy.id` | **8,42 MB** (`8.622,4 KB`) | **~2,0–3,0 MB** | **~5,4–6,4 MB (~70%)** | `autoPlay` di hero `/vehicles`. Kompres ke H.264 720p muted dan migrasikan ke `cssunmotor.com`. |
| **P1-1** | **65 berkas katalog aksesoris aktif** di `public/media/aksesoris/` (27 PNG 14,33 MB + 32 JPG 9,06 MB + 3 WebP 4K–5K 1,40 MB + 3 WebP lain 0,20 MB) | Lokal (`public/media/`) | **24,98 MB** | **~4,5–6,0 MB** | **~19,0–20,5 MB (~78%)** | Konversi seluruh PNG/JPG ke WebP (`max-width: 1200px`, q=80), resize 3 WebP 4K–5K (`Console-Box-Multitray-Storage.webp` 5168×2912 dari 889 KB → ~55 KB), dan deduplikasi 2 pasangan PNG identik (`Basic-Package` & `Platinum-Package`). Opsi: tetap lokal (setelah ringan) atau pindah ke `cssunmotor.com` Asset Manager. |
| **P1-2** | **5 PNG kendaraan berat di `csdwindo.com`** (`newxforcetr.png` 845,5 KB, `xpander.png` 748,3 KB, `destinator.png` 596,5 KB, `pajero.png` 488,8 KB, `l300.png` 411,7 KB) | `csdwindo.com` | **3,02 MB** (`3.090,8 KB`) | **~0,45–0,65 MB** | **~2,4–2,6 MB (~82%)** | Dipakai di beranda (`FeaturedVehiclesSection`), `poster` `/vehicles`, Navbar, katalog, dan SEO. Konversi ke WebP transparan (maks 1000–1200 px) → rata-rata 70–130 KB per unit; pindahkan ke `cssunmotor.com` agar tidak bergantung host eksternal `csdwindo.com`. |
| **P1-3** | **41 gambar tersisa di `bewhy.id`** (11 PNG 2,20 MB + 18 JPEG 3,12 MB + 4 JPG 0,44 MB + 8 WebP 1,16 MB; termasuk 19 gambar 200–310 KB) | `bewhy.id` | **6,92 MB** | **~1,8–2,4 MB** | **~4,5–5,1 MB (~70%)** | Prioritaskan yang tampil di beranda/widget global: `url_6acf19882a3111.91793750.jpg` (291 KB, 14x), 4 PNG maskot/tombol Sunny AI (`asset_6ad09424*`, 269–287 KB tiap file, tampil kecil → bisa jadi WebP ~20–35 KB!), dan 9 gambar `ServicesSection` (`backgroundImage`). Sekaligus menuntaskan dekomisioning host `bewhy.id`. |
| **P2-1** | **11 berkas lokal yatim (tidak direferensikan)** (`public/sales/*.jpg` 1,83 MB + 3 `Dashcam*.jpg` 168 KB + 5 sisa template Vite/favicon 39 KB) | Lokal (`public/` & `src/assets/`) | **2,04 MB** | **0 MB** | **2,04 MB (100%)** | Hapus dari repositori agar tidak ikut ter-bundle/ter-copy ke `dist/` dan mengurangi beban deploy. |
| **P2-2** | **7 URL `images.unsplash.com`** (terutama 2 preset `w=1200` sebesar 501,5 KB & 332,8 KB di `PortalArticleEditor.jsx` + 4 fallback `w=600` di `Organization.jsx`) | `images.unsplash.com` | **1,05 MB** | **~0,25–0,35 MB** | **~0,70–0,80 MB (~70%)** | Tambahkan parameter `&fm=webp&q=75` (dan turunkan `w=900` untuk preset artikel, `w=300` untuk avatar fallback), atau ganti ke aset lokal/`cssunmotor.com` agar bebas ketergantungan pihak ketiga. |
| **P3-1** | **2 WebP besar di `cssunmotor.com` & 6 WebP sisa `csdwindo.com`** (`asset_6b0d2699efc3c0.80304750.webp` 341 KB, `asset_6afa8f5d300c89.28344036.webp` 263 KB, `xpanderxtended.webp` 314 KB, `xpander_cross.webp` 161 KB, dll.) | `cssunmotor.com` / `csdwindo.com` | **1,47 MB** (8 aset) | **~0,65–0,85 MB** | **~0,6–0,8 MB (~48%)** | Re-encode WebP di atas 250 KB dengan `max-width: 1280px` & q=78; untuk 6 WebP kendaraan/promo di `csdwindo.com` (0,88 MB total), pertimbangkan konsolidasi ke `cssunmotor.com`. |

**Ringkasan potensi penghematan total:** Dari **96,35 MB** bobot aset hidup lintas host saat ini, optimasi P0–P3 diperkirakan mampu menurunkan total bobot menjadi sekitar **~21–28 MB** (**penghematan ~69–75 MB atau ~72–78%**), dengan dampak terbesar langsung terasa pada **Halaman Beranda** (video `FeaturedVehiclesSection` 14,88 MB + `HeroSection`/`ServicesSection` `backgroundImage` + PNG `csdwindo.com`).

---

## 4. Daftar Referensi Mati (HTTP 404)

### 4A. Referensi Mati di Ruang Lingkup Audit (`src/`, `public/`, `index.html`)

Ditemukan **1 URL remote HTTP 404** (dan **0 referensi path lokal mati** di disk):

| URL (HTTP 404) | Jumlah Ref | Berkas & Baris Sumber | Analisis Penyebab & Keterangan |
|---|---:|---|---|
| `https://cssunmotor.com/wp-content/uploads/url_6ab0a0771891e7.52336063.webp` | **7x** | `src/utils/seo.js:35` (`/vehicles`), `src/utils/seo.js:44` (`/vehicle-list`), `src/utils/seo.js:207` (`DEFAULT_SEO` fallback), `public/index.php:47`, `public/index.php:54`, `public/index.php:173`, `public/seo-db-provider.php:356` | **Kemungkinan sisa find-and-replace domain.** Berkas dengan nama persis sama masih ada dan mengembalikan **HTTP 200 (127,2 KB)** di `https://bewhy.id/wp-content/uploads/url_6ab0a0771891e7.52336063.webp` (masih dipakai 4x di `Navbar.jsx`, `ServicesSection.jsx`, `PortalArticleEditor.jsx`, `PortalArticles.jsx`), namun belum pernah diunggah ke `cssunmotor.com`. Akibatnya, `og:image` / `twitter:image` / JSON-LD untuk `/vehicles`, `/vehicle-list`, dan fallback SEO saat ini rusak (404). |

### 4B. Temuan Tambahan di Luar `src/` & `public/` (Bonus Pemeriksaan `api/`)

Saat memverifikasi konsistensi repositori di luar ruang lingkup utama (`api/` non-vendor), ditemukan **1 URL mati tambahan**:

- `https://bewhy.id/wp-content/uploads/asset_6acd9f9871bb30.63851080.jpeg` -> **HTTP 404 Not Found**, direferensikan di `api/database/seeders/ArticleSeeder.php:158` (tidak dihitung ke total `src/` & `public/`).

---

## 5. Pertanyaan Terbuka

1. **Apakah 3 video di `bewhy.id` (`SalesList`, `FeaturedVehiclesSection`, `Vehicles`) semuanya masih perlu tetap berupa video `autoPlay`?** Khususnya `FeaturedVehiclesSection.jsx` di halaman beranda (14,88 MB `preload="auto"`): apakah cukup diganti video terkompres ~2–3 MB dengan `preload="metadata"` + IntersectionObserver, atau di perangkat mobile sebaiknya diganti gambar statis WebP agar hemat kuota?
2. **Apakah target akhir migrasi adalah mematikan ketergantungan total ke `bewhy.id` dan `csdwindo.com`?** Saat ini masih tersisa **44 URL aktif di `bewhy.id` (57,99 MB)** dan **11 URL di `csdwindo.com` (3,90 MB)**. Mengonsolidasikan semuanya ke `cssunmotor.com` Asset Manager akan mengurangi DNS/TLS handshake lintas 3 domain sekaligus mengamankan aset jika host eksternal suatu saat berubah.
3. **Aset katalog `public/media/aksesoris/` (25,14 MB lokal): mau tetap di-hosting lokal (setelah konversi ke WebP ~5 MB) atau ikut dipindah ke `cssunmotor.com` Asset Manager?** Perhatikan bahwa `public/knowledge/aksesoris.json` saat ini sudah mencampur path lokal `/media/aksesoris/...` dengan 3 referensi remote `https://cssunmotor.com/wp-content/uploads/url_6ae065ede21ad1.97322130.jpg` (Dashcam).
4. **Konfirmasi penghapusan 11 berkas lokal yatim (2,04 MB):** Apakah 3 foto `public/sales/sales_*.jpg` (1,83 MB), 3 `Dashcam*.jpg` duplikat, `public/favicon.svg`, `public/icons.svg`, dan 3 file boilerplate `src/assets/*` memang sudah tidak dibutuhkan oleh sistem eksternal/URL lama yang mungkin masih mengaksesnya langsung?
5. **Perbaikan cepat HTTP 404 SEO (`url_6ab0a0771891e7.52336063.webp`):** Apakah file tersebut akan diunggah ke `cssunmotor.com` dengan nama/URL yang sama, atau 7 referensi di `seo.js`, `public/index.php`, dan `public/seo-db-provider.php` lebih baik diarahkan ke banner `og:image` khusus `1200×630` WebP baru di `cssunmotor.com` (sekaligus menggantikan 38x pemakaian logo kecil 7,4 KB untuk Open Graph)?
6. **Apakah ada aset berat tambahan yang tersimpan dinamis di database MySQL produksi** (misalnya kolom `photo_url` tabel `employees`/`sales`, `image` tabel `articles`/`promo_events`/`vehicles`) yang tidak hardcoded di `src/` & `public/`? Karena audit ini murni baca repositori kode, ukuran gambar yang hanya ada di DB produksi belum termasuk dalam angka 96,35 MB di atas.
