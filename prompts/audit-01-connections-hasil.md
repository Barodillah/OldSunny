# Audit Boros Koneksi MySQL (`max_connections_per_hour = 500`) — `cssunmotor.com`

> **Lingkup & Batasan Audit:** Audit ini dilakukan **murni dari analisis statis kode sumber** pada repositori lokal `C:/xampp/htdocs/OldSunny` (frontend React di akar, backend Laravel di `api/`, serta entry-point PHP SEO di `public/`), **tanpa menyentuh server produksi, konfigurasi, maupun database live**. Seluruh isi/nilai berkas `api/.env` tidak ditampilkan; hanya nama variabel konfigurasi yang disebutkan.

---

## Ringkasan Eksekutif

Penyebab utama jatah **`max_connections_per_hour = 500`** di Hostinger sangat cepat habis (dan paling terasa saat membuka/login ke `/portal`) adalah **kombinasi tiga sumber pemborosan kode yang saling bertumpuk di atas koneksi PDO non-persistent**:

1. **Pemboros #1 (Terbesar): Polling 3 endpoint tanpa henti di `src/portal/PortalLayout.jsx` (`444 koneksi/jam` per 1 tab portal idle).**
   - `GET /api/ai/leads/counts` tiap **20 detik** (`180 koneksi/jam`)
   - `GET /api/portal/whatsapp/counts` tiap **25 detik** (`144 koneksi/jam`)
   - `GET /api/health` tiap **30 detik** (`120 koneksi/jam`)
   - Tidak ada pengecekan `document.hidden` (tetap polling meski tab di background). **1 admin membuka 1 tab `/portal` selama 1 jam = 444 koneksi (88,8% kuota).** Begitu 2 admin membuka portal bersamaan (atau 1 admin membuka 2 tab), kuota 500/jam habis dalam **~32 menit**.
2. **Pemboros #2: Setiap 1 kunjungan halaman publik Home (`/`) otomatis membuka `9 koneksi MySQL` tanpa satu klik pun**, ditambah **`1–5 koneksi`** per hit HTML/crawler via `public/index.php`, `public/seo-db-provider.php`, `public/sitemap.php`, dan `public/llms.php` (dengan `Cache-Control: no-store` yang mematikan cache browser/CDN). Hanya **~56 pengunjung/bot per jam** ke Home sudah menyentuh 500 koneksi/jam bahkan tanpa satu pun admin login.
3. **Pemboros #3 (Pengganda Sistemik):**
   - `PDO::ATTR_PERSISTENT` **tidak diaktifkan** di `api/config/database.php:62-64` maupun di `public/seo-db-provider.php:66-70` & `public/index.php:289-293` → **setiap request HTTP = 1+ koneksi MySQL baru**.
   - `GET /api/seo/dynamic` (`api/routes/api.php:33-70`) membuka **2 koneksi MySQL dalam 1 request** dan dipanggil otomatis saat membuka `/portal/login` oleh `RouteSeoManager.jsx:25`!
   - `api/public/index.php:9-14` + `api/routes/web.php:65` membuat request produksi `/api/*` jatuh ke grup middleware **`web`** (`StartSession`), yang dengan `SESSION_DRIVER` berbasis database memaksa koneksi MySQL bahkan pada respons yang seharusnya tidak menyentuh DB; sementara `CACHE_STORE` berbasis database membuat `POST /api/ai/quick-replies` tetap membuka koneksi MySQL **meskipun cache hit**.

---

## Bukti Verifikasi Mandiri (Daftar Cek Wajib)

### 1. Verifikasi Route Backend (`php api/artisan route:list`)
Perintah dijalankan langsung di repositori:
- `php api/artisan route:list --path=api` → **`Showing [95] routes`** (seluruh endpoint yang diaudit di bawah terkonfirmasi terdaftar di `api/routes/api.php` dan `api/routes/web.php`).
- `php api/artisan route:list` (keseluruhan) → **`Showing [194] routes`** (95 route berawalan `api/*` dengan middleware `api` + 95 route duplikat tanpa awalan `api/` yang di-`require` di `api/routes/web.php:65` dengan middleware `web` + 4 route root/health).
- Verifikasi middleware duplikat (`php api/artisan route:list -v --path=auth/login`):
  ```text
  POST       api/auth/login ....................................... routes/api.php:142
             ⇂ api
  POST       auth/login ........................................... routes/api.php:142
             ⇂ web
  ```
  Karena `.env.production` menetapkan `VITE_API_URL=https://cssunmotor.com/api`, `api/.htaccess:4` me-rewrite ke `public/$1`, dan `api/public/index.php:9-14` mengubah `SCRIPT_NAME` dari `/api/public/index.php` menjadi `/api/index.php`, maka Symfony memotong base URL `/api` sehingga request produksi `https://cssunmotor.com/api/auth/login` diproses sebagai path `/auth/login` yang **cocok dengan route `web` (`StartSession` aktif)**.

### 2. Verifikasi Sintaks PHP (`php -l`)
```text
No syntax errors detected in C:/xampp/htdocs/OldSunny/api/routes/api.php
No syntax errors detected in C:/xampp/htdocs/OldSunny/api/config/database.php
No syntax errors detected in C:/xampp/htdocs/OldSunny/public/index.php
No syntax errors detected in C:/xampp/htdocs/OldSunny/public/seo-db-provider.php
```

### 3. Grep Bukti Konfigurasi & Pembuatan Koneksi DB
Hasil pencarian `DB::disconnect|DB::purge|DB::reconnect|DB::connection|new PDO|mysqli|ATTR_PERSISTENT|config('database|Cache::|cache(` di `api/app/`, `api/routes/`, `api/config/`, dan `public/`:
- **Tidak ditemukan satu pun** panggilan `DB::disconnect()`, `DB::purge()`, `DB::reconnect()`, `->on()`, `setConnection()`, `$connection =`, `mysqli`, `PDO::ATTR_PERSISTENT`, atau `config('database...')`.
- **Ditemukan 3 titik `new PDO(...)` manual non-persistent di luar Laravel** yang semuanya membaca kredensial dari `api/.env`:
  1. `public/index.php:289` (lookup artikel `/news/{slug}` dalam loop `$hostsToTry`)
  2. `public/seo-db-provider.php:66` (`sunnyConnectPdo()`, dipanggil di setiap hit HTML publik, `llms.php`, `seo-dynamic.php`, dan `/api/seo/dynamic`)
  3. `public/sitemap.php:96` (fallback PDO jika cURL ke `/api/articles` kosong/gagal)
- **Ditemukan 4 titik `DB::connection()->getPdo()`**:
  - `api/routes/api.php:21` (`/api/health`)
  - `api/routes/api.php:53` (`/api/seo/dynamic`)
  - `api/routes/web.php:20` (`/health`)
  - `api/routes/web.php:46` (`/api/health`)
- **Ditemukan 3 titik pemakaian Laravel `Cache` (memakai tabel MySQL saat `CACHE_STORE` memakai driver database)**:
  - `api/app/Http/Controllers/AiAssistantController.php:712` (`Cache::get`)
  - `api/app/Http/Controllers/AiAssistantController.php:777` (`Cache::put`)
  - `api/app/Services/ChatSessionTracker.php:212` (`Cache::remember`)

### 4. Analisis Konfigurasi Koneksi (`api/config/database.php` & `api/.env`)
- **Jumlah user MySQL:** **Satu user saja.** `api/config/database.php:47-65` hanya mendefinisikan satu blok koneksi `mysql` dengan variabel `DB_CONNECTION`, `DB_URL`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `DB_SOCKET`, `DB_CHARSET`, `DB_COLLATION`, `MYSQL_ATTR_SSL_CA`. Di `api/.env` juga hanya terdapat satu set variabel `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` (tidak ada koneksi kedua seperti `SESSION_CONNECTION`, `DB_CACHE_CONNECTION`, `DB_QUEUE_CONNECTION`, atau konfigurasi read/write split).
- **Persistent connection (`PDO::ATTR_PERSISTENT`) & `sticky`:** **Dimatikan / tidak dikonfigurasi.** Di `api/config/database.php:62-64`, array `options` hanya berisi `PDO::MYSQL_ATTR_SSL_CA` (dan `array_filter` mengosongkannya jika `MYSQL_ATTR_SSL_CA` tidak diset). Opsi `sticky` tidak ada. Hal yang sama berlaku di `public/seo-db-provider.php:66-70`, `public/index.php:289-293`, dan `public/sitemap.php:96-100`.
- **Session, Cache, Queue:**
  - `api/config/session.php:21` memakai `SESSION_DRIVER` dengan default `'database'` (`SESSION_CONNECTION` di baris 76 tidak diset → ikut koneksi `mysql` default).
  - `api/config/cache.php:18` memakai `CACHE_STORE` dengan default `'database'` (`DB_CACHE_CONNECTION` di baris 44 tidak diset → ikut koneksi `mysql` default).
  - `api/config/queue.php:16` memakai `QUEUE_CONNECTION` dengan default `'database'` (`DB_QUEUE_CONNECTION` di baris 40 tidak diset). Di kode tidak ada `dispatch()` job queue aktif, dan `api/routes/console.php` tidak mendaftarkan scheduler cron.
  - Variabel `SESSION_DRIVER`, `CACHE_STORE`, dan `QUEUE_CONNECTION` tercantum di `api/.env` (pada environment lokal repo ini ketiganya mengarah ke driver database; nilai aktual di produksi perlu dikonfirmasi di server).

---

## 1. Peta Lengkap: Endpoint → Koneksi per Panggilan → Frekuensi Panggilan

> **Catatan teknis MySQL:** Di Laravel tanpa `PDO::ATTR_PERSISTENT`, satu HTTP request yang menjalankan 1 query maupun 15 query pada koneksi `mysql` default membuka **tepat 1 koneksi MySQL baru** (PDO dibuat lazy saat query pertama dan dipakai ulang hingga akhir request). Koneksi menjadi **>1 per request** hanya jika ada `new PDO(...)` terpisah atau panggilan cURL loopback ke diri sendiri.

### A. Alur Autentikasi & OTP Portal
| Endpoint / Entrypoint | Koneksi / Panggilan | Bukti Berkas & Baris | Frekuensi Panggilan dari Klien (`src/`) |
| :--- | :---: | :--- | :--- |
| `POST /api/auth/login` | **1** | `api/routes/api.php:142-229` (`User::where` baris 155, `$user->save()` baris 210) | 1x saat klik tombol Masuk (`src/portal/context/PortalAuthContext.jsx:101`) |
| `POST /api/auth/request-otp` | **1** | `api/routes/api.php:232-330` (`User::where` baris 243, `Otp::create` baris 260; SMTP tidak membuka MySQL) | 1x saat klik Kirim OTP (`src/portal/context/PortalAuthContext.jsx:151`) |
| `POST /api/auth/verify-otp` | **1** | `api/routes/api.php:333-389` (`User::where` baris 353, `Otp::where` baris 363, `$otp->save()` baris 380, `$user->save()` baris 383) | 1x saat submit OTP baru (`src/portal/context/PortalAuthContext.jsx:185`), lalu langsung memicu `GET /api/users` (baris 201) |

### B. Alur Portal (Otomatis Saat Login, Mount & Polling)
| Endpoint / Entrypoint | Koneksi / Panggilan | Bukti Berkas & Baris | Frekuensi Panggilan dari Klien (`src/`) |
| :--- | :---: | :--- | :--- |
| `GET /api/ai/leads/counts` | **1** *(14 query `COUNT`)* | `api/app/Http/Controllers/AiAssistantController.php:596-623` | **POLLING tiap 20 detik** (`180x/jam` per tab) + 1x saat mount + setiap event `leads_updated` (`src/portal/PortalLayout.jsx:77,92-98`) |
| `GET /api/portal/whatsapp/counts` | **1** *(4+ query berat)* | `api/app/Http/Controllers/BookingServiceController.php:1383-1389` → `computeWhatsappData():1201-1371` | **POLLING tiap 25 detik** (`144x/jam` per tab) + 1x saat mount + setiap event `wa-followup-updated` (`src/portal/PortalLayout.jsx:110,125-131`) |
| `GET /api/health` | **1** | `api/routes/api.php:18-31` & `api/routes/web.php:14-37` (`DB::connection()->getPdo()` baris 21 / 20) | **POLLING tiap 30 detik** (`120x/jam` per tab) + 1x saat mount (`src/portal/PortalLayout.jsx:145,166-167`) |
| `GET /api/dashboard/stats` | **1** *(8 query)* | `api/routes/api.php:77-139` (`DB::table(...)` baris 79-99) | 1x setiap mount `/portal` (`src/portal/pages/PortalDashboard.jsx:31,46`) + manual klik refresh. **Juga dipanggil publik di Home!** (`src/components/SunnyAssistantSection.jsx:99`) |
| `GET /api/users` | **1** | `api/routes/api.php:472-512` (`User::orderBy` baris 474, `->get()` baris 492) | **2x saat login:** 1x otomatis saat buka `/portal/login` (`PortalAuthContext.jsx:70,85`), 1x lagi tepat setelah login sukses (`:121`); juga setiap CRUD user/profil/verify-otp |
| `GET /api/seo/dynamic` | **2** *(dobel PDO!)* | `api/routes/api.php:53` (`DB::connection()->getPdo()` = #1) + baris 58 `sunnyLoadDynamicDatabaseContext($pdo)` yang **mengabaikan argumen `$pdo`** di `public/seo-db-provider.php:106,113` lalu membuka `new PDO` di baris 66 (= #2) | **1x otomatis saat membuka `/portal/login` atau `/portal`** (`src/App.jsx:48` → `src/components/RouteSeoManager.jsx:25` → `src/utils/seo.js:424-430`), karena `public/index.php:543` sengaja tidak menginjeksi payload SEO di rute `/portal*` |

### C. Endpoint AI Assistant (Otomatis Tanpa Aksi User vs Interaksi Chat)
| Endpoint / Entrypoint | Koneksi / Panggilan | Bukti Berkas & Baris | Frekuensi Panggilan dari Klien (`src/`) |
| :--- | :---: | :--- | :--- |
| `POST /api/ai/quick-replies` | **1** *(meski cache hit!)* | `api/app/Http/Controllers/AiAssistantController.php:712,777` (`Cache::get`/`put` ke tabel `cache` karena `CACHE_STORE` database + middleware `web` `StartSession`) | **Otomatis tanpa aksi user** pada setiap mount halaman publik **DAN setiap perpindahan rute SPA** (`[location.pathname]`) di `src/components/AIAssistantFloating.jsx:202-237` (bukan `setInterval`, melainkan event-driven per navigasi) |
| `GET /api/ai/block-status` | **1** | `api/app/Http/Controllers/AiAssistantController.php:800-846` (`ChatBlock::query()` baris 833) | **Otomatis tanpa aksi user** 1x pada setiap mount halaman publik & saat `sessionId` berubah (`src/components/AIAssistantFloating.jsx:247-264`) |
| `GET /api/ai/history` | **1** | `api/app/Http/Controllers/AiAssistantController.php:257-284` (`ChatSession::where` baris 267) | **Otomatis tanpa aksi user** 1x pada setiap mount halaman publik — **bahkan untuk pengunjung baru!** Karena `useEffect` di `AIAssistantFloating.jsx:309-310` sudah menyimpan `sessionId` baru ke `localStorage` tepat sebelum `useEffect` baris 358-362 membacanya |
| `POST /api/ai/chat` | **1** *(banyak query + `Cache::remember` GeoIP)* | `api/app/Http/Controllers/AiAssistantController.php:27-252`, `ChatSessionTracker.php:28-96,212`, `SunnyAiService.php:39` | Hanya saat pengunjung mengirim pesan chat (`AIAssistantFloating.jsx:687`) |

### D. Halaman Publik (Home `/` dan Halaman Publik Lain + SEO/Crawler PHP)
| Endpoint / Entrypoint | Koneksi / Panggilan | Bukti Berkas & Baris | Frekuensi Panggilan |
| :--- | :---: | :--- | :--- |
| `GET /` (HTML Home via `public/index.php`) | **1** | `public/index.php:543-546` → `public/seo-db-provider.php:66,113` (`new PDO` non-persistent) + `Cache-Control: no-store` (`public/index.php:579`, `public/.htaccess:54-57`) | Setiap kunjungan awal / refresh halaman publik & setiap hit bot/crawler |
| `GET /api/knowledge/price-list` | **1** | `api/app/Http/Controllers/KnowledgeController.php:34-91` (`KnowledgeItem::whereIn` baris 58) | 1x otomatis di Home (`src/components/FeaturedVehiclesSection.jsx:59`) & 1x di `/vehicles` (`src/pages/Vehicles.jsx:53`) |
| `GET /api/sales?status=active` | **1** | `api/app/Http/Controllers/EmployeeController.php:323-365` (`Sales::with` baris 329, `Employee::where` baris 354) | 1x otomatis di Home (`src/components/SalesOfTheMonthSection.jsx:48`) & 1x di `/sales` (`src/pages/SalesList.jsx:56`) |
| `GET /api/inactive?type=all` | **1** | `api/app/Http/Controllers/EmployeeController.php:548-600` (`Employee::inactive`, `Sales::inactive`) | 1x otomatis di Home (`src/components/WarningNoticeSection.jsx:152,191`) + 1x lagi jika drawer anti-penipuan dibuka (`:195-197`) |
| `GET /api/dashboard/stats` *(di Home!)* | **1** | `api/routes/api.php:77-139` | 1x otomatis di Home hanya untuk menampilkan `~1.5 Detik` (`src/components/SunnyAssistantSection.jsx:99,110`) |
| `GET /api/articles?` | **1** | `api/app/Http/Controllers/ArticleController.php:19-60` | 1x otomatis di Home (`src/components/NewsSection.jsx:24` → `src/utils/articleStorage.js:182`), juga di `/news` & `/news/{slug}` |
| `GET /api/promos` | **1** | `api/app/Http/Controllers/PromoController.php:193-217` | Tidak dipanggil di Home; 1x di `/promo` (`src/pages/Promo.jsx:169`) |
| `GET /api/employees?structured=1` | **1** | `api/app/Http/Controllers/EmployeeController.php:27-81` | Tidak dipanggil di Home (`DealerTeamSection.jsx` memakai array statis); 1x di `/organization` (`src/pages/Organization.jsx:124`) |
| Google Reviews (`GoogleReviewsEmbed.jsx`) | **0** | `src/components/GoogleReviewsEmbed.jsx:5` (script pihak ketiga SociableKIT) | Tidak menyentuh MySQL |
| `GET /news/{slug}` (HTML via `public/index.php`) | **2** *(artikel ada)* / **4–5** *(404/bot)* | `public/index.php:285-307` (`new PDO` #1 — tidak `break` jika artikel tidak ketemu sehingga mencoba semua host di `$hostsToTry`), baris 310-335 (cURL fallback ke `/api/articles/{slug}`), lalu baris 546 (`sunnyConnectPdo()` `new PDO` baru, tidak reuse PDO baris 289) | Setiap buka langsung / share preview WhatsApp / crawl bot ke URL artikel. Plus di sisi React: `GET /api/articles`, `POST /api/articles/{id}/view`, `GET /api/articles/{id}/comments` + 3 call AI = total **8–9 koneksi** |
| `GET /sitemap.xml` | **1** *(hingga 3 jika fallback)* | `public/.htaccess:13` → `public/sitemap.php:38-61` (cURL ke `/api/articles`), fallback PDO loop baris 92-110 | Setiap hit bot mesin pencari ke sitemap (tanpa header cache) |
| `GET /llms.txt` & `/llms-full.txt` | **1** | `public/.htaccess:14-15` me-rewrite file statis ke `public/llms.php:29` → `sunnyConnectPdo()` | Setiap hit AI crawler (`GPTBot`, `ClaudeBot`, `PerplexityBot`, dll. yang secara eksplisit diizinkan di `public/robots.txt:34-62`) |

> **Catatan `setInterval` lain di `src/`:** Semua `setInterval` selain `PortalLayout.jsx` telah diperiksa dan **bukan polling API** (hanya animasi UI/slider/jam/countdown: `AIAssistantFloating.jsx:197,397,409`, `DealerTeamSection.jsx:184`, `Navbar.jsx:163`, `SunnyAssistantSection.jsx:152`, `ErrorPage.jsx:154`, `Facilities.jsx:195,204`, `News.jsx:80`, `Organization.jsx:289`, `PortalLayout.jsx:60`).

---

## Hitungan Estimasi Koneksi per Sesi

### 1. Estimasi 1 Sesi Login Portal Normal (1 Admin, 1 Tab)

| Tahap | Rincian Endpoint | Jumlah Request | Koneksi MySQL |
| :--- | :--- | :---: | :---: |
| **A. Buka `/portal/login`** | `GET /portal/login` (HTML: 0), `GET /api/seo/dynamic` (**2**), `GET /api/users` (1) | 2 API | **3** *(+3 jika diawali buka `/portal` sebelum redirect karena bug `PortalLayout.jsx:91-173` yang menjalankan `useEffect` sebelum `if (!isAuthenticated)` di baris 273)* |
| **B. Login & Masuk Dashboard** | `POST /api/auth/login` (1), `GET /api/users` ulang (1), `GET /api/ai/leads/counts` (1), `GET /api/portal/whatsapp/counts` (1), `GET /api/health` (1), `GET /api/dashboard/stats` (1) | 6 API | **6** |
| **Subtotal Momen Login** | *(Fase A + Fase B)* | **8 API** | **9 koneksi** *(atau **12** via `/portal`)* |
| **C. Polling Idle `PortalLayout.jsx`** | `/ai/leads/counts` (tiap 20d = 3/mnt) + `/portal/whatsapp/counts` (tiap 25d = 2,4/mnt) + `/health` (tiap 30d = 2/mnt) = **7,4 req/menit** | 111 (15 mnt) / 222 (30 mnt) / **444 (60 mnt)** | **111** (15 mnt) / **222** (30 mnt) / **444** (60 mnt) |
| **D. Navigasi Ringan (5 menu)** | Leads (1) + Chat History & buka 2 sesi (5) + Data Booking (1) + Panel WA (1) + Artikel & Komentar (2) | ~10 API | **~10** |
| **TOTAL 1 Sesi 15 Menit** | A + B + C(15m) + D | **~129 request** | **~130 koneksi** |
| **TOTAL 1 Sesi 30 Menit** | A + B + C(30m) + D | **~240 request** | **~241 koneksi** |
| **TOTAL 1 Sesi 60 Menit (1 Jam)** | A + B + C(60m) + D | **~462 request** | **~463 koneksi (92,6% dari limit 500/jam!)** |

*(Jika admin lupa sandi dan memakai OTP: tambah `POST /api/auth/request-otp` [1] + `POST /api/auth/verify-otp` [1] + `GET /api/users` [1] = **+3 koneksi**).*

### 2. Estimasi 1 Kunjungan Halaman Publik Home (`/`)
- `GET /` (`public/index.php` → `seo-db-provider.php`): **1 koneksi**
- 5 fetch komponen Home (`/knowledge/price-list`, `/sales?status=active`, `/inactive?type=all`, `/dashboard/stats`, `/articles`): **5 koneksi**
- 3 fetch otomatis `AIAssistantFloating.jsx` (`/ai/quick-replies`, `/ai/block-status`, `/ai/history`): **3 koneksi**
- **Total 1 pengunjung buka Home (tanpa klik apa pun) = `9 koneksi MySQL`.**
  - Jika pengunjung lanjut klik 3 halaman publik (mis. `/vehicles`, `/promo`, `/news`): +3× `/ai/quick-replies` + 3 endpoint halaman = **+6 koneksi** → **15 koneksi/pengunjung**.
  - **Skenario gabungan realistis:** 1 tab portal terbuka 1 jam (**444 koneksi**) + hanya **7 pengunjung** membuka Home (**63 koneksi**) = **507 koneksi/jam → langsung kena error `max_connections_per_hour`!**

---

## 2. Urutan Pemborosan Terbesar (Dengan Bukti Berkas & Baris)

1. **#1 — 3 Interval Polling Paralel di `PortalLayout.jsx` (`444 koneksi/jam/tab`)**
   - **Bukti:** `src/portal/PortalLayout.jsx:91-93` (`setInterval(fetchLeadCounts, 20000)` → `/ai/leads/counts`), `src/portal/PortalLayout.jsx:124-126` (`setInterval(fetchWaCounts, 25000)` → `/portal/whatsapp/counts`), `src/portal/PortalLayout.jsx:166-167` (`setInterval(checkHealth, 30000)` → `/health`).
   - **Keperparahan:** Berjalan terus-menerus walau tab tidak aktif (`visibilityState === 'hidden'`), dan bahkan sempat berjalan sesaat sebelum redirect login karena `if (!isAuthenticated)` baru diletakkan di baris 273.
2. **#2 — Fan-out 9 Koneksi per 1 Kunjungan Publik Home (`/`) + Tanpa HTTP Caching**
   - **Bukti:**
     - `public/index.php:543-546` & `public/seo-db-provider.php:66,113` (1 PDO tiap hit HTML) + `Cache-Control: no-store` di `public/index.php:579` & `public/.htaccess:54-57`.
     - `src/components/FeaturedVehiclesSection.jsx:59`, `SalesOfTheMonthSection.jsx:48`, `WarningNoticeSection.jsx:152,191`, `SunnyAssistantSection.jsx:99`, `NewsSection.jsx:24` (5 API).
     - `src/components/AIAssistantFloating.jsx:202-237` (`/ai/quick-replies` tiap pindah rute), `:247-264` (`/ai/block-status`), `:309-310` & `:358-362` (`/ai/history` selalu tertembak meski pengunjung baru).
   - **Keperparahan:** `public/robots.txt:10-62` secara eksplisit mengizinkan Googlebot, Bingbot, GPTBot, ClaudeBot, PerplexityBot mengakses `/` dan `/api/`. Setiap crawl bot ikut membakar koneksi MySQL secara langsung.
3. **#3 — Koneksi Non-Persistent + `CACHE_STORE`/`SESSION_DRIVER` Berbasis Database + Route `web` Duplikat**
   - **Bukti:**
     - `api/config/database.php:62-64` (tanpa `PDO::ATTR_PERSISTENT`).
     - `api/config/cache.php:18` & `api/app/Http/Controllers/AiAssistantController.php:712,777` (cache disimpan di MySQL sehingga cache hit tetap membuka koneksi MySQL).
     - `api/public/index.php:9-14`, `api/routes/web.php:65`, `api/config/session.php:21` (request produksi `/api/*` mengeksekusi middleware `web` → `StartSession` ke tabel `sessions` di MySQL).
4. **#4 — Bug Koneksi Ganda (2–5 PDO dalam 1 Request) di Jalur SEO & Artikel**
   - **Bukti:**
     - `api/routes/api.php:53,58` + `public/seo-db-provider.php:106,113`: `/api/seo/dynamic` membuka 2 PDO (1 Laravel, 1 `sunnyConnectPdo()` karena parameter `$pdo` diabaikan) dan dipanggil otomatis saat buka `/portal/login` (`RouteSeoManager.jsx:25`).
     - `public/index.php:285-336` + `:546`: hit `/news/{slug}` membuka 2 PDO untuk artikel valid, dan **4–5 koneksi** jika slug tidak ditemukan (loop `$hostsToTry` tanpa `break` + cURL ke `/api/articles/{slug}` + `sunnyConnectPdo()`).
     - `public/.htaccess:14-15` + `public/llms.php:29`: memaksa `/llms.txt` & `/llms-full.txt` selalu menjalankan PHP + `new PDO` alih-alih melayani file statis.
5. **#5 — Potensi Penyusup Aplikasi Lain di User MySQL yang Sama (Belum Terverifikasi dari Kode)**
   - **Bukti di repo:** `PANDUAN_REDEPLOY.md:33` secara eksplisit menulis: *"Jangan hapus folder `api/` atau `wp-content/` yang sudah ada di server produksi"*, dan banyak URL gambar menunjuk ke `https://cssunmotor.com/wp-content/uploads/...` (`public/index.php:31`, `knowledge/price_list.json:19`, dll.). Di `PortalLayout.jsx:681` juga ada tautan `https://csm-sunmargahayu.com/`, dan di aset ada domain `bewhy.id` & `csdwindo.com`.
   - Tidak ada `wp-config.php` di repositori ini sehingga **tidak bisa dipastikan dari kode saja** apakah WordPress (atau subdomain lain di akun Hostinger yang sama) memakai `DB_USERNAME` MySQL yang sama dengan `api/.env` produksi. Jika ya, setiap kunjungan/cron `wp-cron.php`/XML-RPC/serangan bot ke WordPress akan langsung memotong jatah 500/jam yang sama.

---

## 3. Opsi Penghematan (Diurutkan Berdasarkan Dampak)

> Asumsi skenario baseline untuk estimasi penghematan: **1 tab portal aktif 1 jam (444 koneksi polling) + 20 pengunjung/bot ke halaman publik per jam (~180 koneksi) = ~624 koneksi/jam** (melebihi limit 500/jam).

| Peringkat | Opsi Penghematan | Estimasi Penghematan Koneksi/Jam | Risiko & Catatan Teknis |
| :---: | :--- | :--- | :--- |
| **1** | **Kurangi & Gabungkan Polling Portal (`PortalLayout.jsx`)**:<br>- Hapus polling `/api/health` 30d (status DB cukup diinfer dari sukses/gagal request normal, atau cek hanya saat error).<br>- Gabungkan `/api/ai/leads/counts` + `/api/portal/whatsapp/counts` menjadi **1 endpoint** `/api/portal/badges` (atau `/dashboard/summary`).<br>- Naikkan interval polling dari 20–25d menjadi **120–180 detik** + **pause saat `document.hidden === true`** + jangan jalankan efek polling jika `!isAuthenticated`. | **~414 – 432 koneksi/jam per tab portal**<br>*(dari 444/jam turun ke **12–30 koneksi/jam/tab**, penghematan **93–97%** beban portal!)* | **Risiko sangat rendah.** Badge notifikasi leads/WA delay maksimal 2–3 menit (tetap instan saat admin melakukan aksi karena sudah ada `window` event `leads_updated` & `wa-followup-updated`). |
| **2** | **Kurangi Fan-out Halaman Publik & Hentikan Auto-Fetch AI Tanpa Interaksi**:<br>- Gabungkan 5 endpoint Home (`/knowledge/price-list`, `/sales?status=active`, `/inactive?type=all`, `/dashboard/stats`, `/articles`) menjadi **1 endpoint bootstrap** `/api/public/home` (plus cache file/JSON 5–10 menit).<br>- Tunda `GET /api/ai/block-status`, `GET /api/ai/history`, dan `POST /api/ai/quick-replies` **sampai user benar-benar membuka widget chat** (atau untuk `history`, hanya panggil jika sesi memang punya pesan user sebelumnya; untuk `quick-replies`, gunakan fallback statis per rute atau file cache).<br>- Cache output `public/seo-db-provider.php` ke file JSON di disk (TTL 5–15 menit) agar `public/index.php`, `llms.php`, `sitemap.php` tidak membuka PDO di setiap hit HTML/bot.<br>- Hentikan `RouteSeoManager` memanggil `/api/seo/dynamic` di rute `/portal*` & perbaiki bug parameter `$pdo` di `seo-db-provider.php:106` + `break` pada loop host di `public/index.php:297`. | **~140 – 170 koneksi/jam** *(pada 20 kunjungan/jam: dari 9 koneksi/kunjungan turun menjadi **0–1 koneksi/kunjungan**; pada 50 kunjungan/jam menghemat **~400–450 koneksi/jam**)* | **Risiko rendah–sedang.** Data publik (harga OTR, promo, artikel, SEO FAQ) punya jeda cache 5–15 menit kecuali di-invalidate otomatis saat admin menyimpan perubahan di Portal (`PromoController`, `KnowledgeController`, `ArticleController`, `EmployeeController`). |
| **3** | **Pindahkan `CACHE_STORE` & `SESSION_DRIVER` ke `file` + Hilangkan Duplikasi Middleware `web` di API**:<br>- Ubah `CACHE_STORE=file` dan `SESSION_DRIVER=file` di `api/.env` produksi.<br>- Pisahkan routing `/api/*` agar tidak jatuh ke middleware `web` (`StartSession`) di `api/routes/web.php:65`. | **Menghilangkan 100% koneksi DB "siluman"** pada endpoint yang bisa dilayani dari cache file (`quick-replies`, `/public/home` cached, `/portal/badges` cached, validasi 422/403). Menghemat **~50–150+ koneksi/jam** secara langsung dan membuka syarat agar caching file efektif. | **Risiko rendah** karena portal auth saat ini stateless memakai `localStorage` (`PortalAuthContext.jsx:38-44`), bukan Laravel session cookie. Pastikan folder `api/storage/framework/cache` dan `sessions` writable di Hostinger. |
| **4** | **Aktifkan Persistent Connection (`PDO::ATTR_PERSISTENT => true`)** di `api/config/database.php` (dan `seo-db-provider.php`):<br>- Setiap worker PHP-FPM/LSAPI memakai ulang koneksi TCP/socket MySQL antar-request sehingga MySQL tidak menghitung ulang sebagai koneksi baru. | **Berpotensi memangkas 60–90% hitungan `max_connections_per_hour`** *(misal 600 req/jam hanya membuka beberapa koneksi per jumlah worker PHP-FPM/LSAPI yang aktif).* | **Risiko sedang–tinggi di shared hosting (Hostinger):**<br>1. Shared hosting sering membatasi **`max_user_connections`** (koneksi *konkuren* simultan, biasanya 15–25). Jika jumlah worker PHP melebihi batas itu, persistent connection bisa menimbulkan error *Too many connections*.<br>2. Di Hostinger (LiteSpeed `lsphp`), proses worker cepat di-recycle saat idle sehingga efektivitas persistent bisa fluktuatif.<br>3. Harus diuji hati-hati atau dikombinasikan dengan pengurangan request (Opsi 1–3) terlebih dulu, jangan dijadikan satu-satunya solusi. |
| **5** | **Pisahkan User MySQL untuk WordPress / Aplikasi Lain** (jika hasil cek server membuktikan berbagi user):<br>- Buat user MySQL khusus untuk `api/` (dan user terpisah untuk WordPress atau aplikasi lain di cPanel/hPanel). | **Tergantung beban WordPress/bot** — di shared hosting dengan WordPress aktif (serangan `wp-login.php`, `xmlrpc.php`, `wp-cron.php`), bisa menghemat **50–300+ koneksi/jam** dari jatah user Laravel. | **Risiko sangat rendah.** Perlu memastikan `GRANT` hak akses user baru ke database yang benar, lalu update `DB_USERNAME`/`DB_PASSWORD` di `api/.env` atau `wp-config.php`. *(Catatan: beberapa paket shared hosting menghitung `max_connections_per_hour` per user MySQL — sehingga memisah user langsung menggandakan total jatah per aplikasi).* |
| **6** | **Naikkan Limit / Upgrade Paket via Hostinger** (mis. dari Shared Web Hosting ke Cloud / VPS):<br>- Limit `max_connections_per_hour = 500` adalah kebijakan keras paket shared hosting Hostinger (tidak bisa dinaikkan lewat `SET GLOBAL` oleh user biasa). | **Tidak mengurangi pemborosan**, melainkan menaikkan plafon limit (mis. Cloud Hosting / VPS tanpa batas 500/jam). | **Risiko biaya & menutupi masalah.** Jika Opsi 1 & 2 tidak diperbaiki, beban CPU/I/O tetap tinggi dan bisa mentok lagi saat traffic atau jumlah staf portal bertambah. Sebaiknya dilakukan **setelah** Opsi 1–3, atau hanya jika traffic riil memang sudah tinggi. |

---

## 4. Pertanyaan Terbuka (Hanya Bisa Dijawab Dengan Akses cPanel / hPanel / MySQL Produksi)

1. **Apakah WordPress masih aktif di `cssunmotor.com` dan memakai user MySQL yang sama?**
   - Periksa di File Manager `public_html/` (dan subfolder seperti `/wp` jika ada) apakah masih ada `wp-config.php`, `wp-login.php`, `xmlrpc.php`, atau `wp-cron.php` — lalu bandingkan `DB_USER` di `wp-config.php` dengan `DB_USERNAME` di `public_html/api/.env`.
   - Periksa apakah folder `wp-content/` hanya sisa aset gambar statis atau bagian dari instalasi WordPress yang masih bisa ditembak bot.
2. **Apakah ada aplikasi/subdomain lain (mis. `csm-sunmargahayu.com` atau cron job) yang memakai `DB_USERNAME` yang sama?**
   - Cek daftar database & user di **hPanel Hostinger → Databases → Management** serta menu **Cron Jobs** di hPanel.
3. **Nilai aktual `SESSION_DRIVER`, `CACHE_STORE`, `QUEUE_CONNECTION` di `public_html/api/.env` produksi:**
   - Di repo lokal ketiganya mengarah ke driver `database`. Pastikan nilai yang benar-benar terpasang di server produksi.
4. **Distribusi request riil per jam di Access Log server (`access_log` Hostinger/LiteSpeed):**
   - Berapa persentase hit per jam yang berasal dari: (a) `/api/ai/leads/counts`, `/api/portal/whatsapp/counts`, `/api/health`; (b) traffic pengunjung manusia ke `/`; (c) crawler/bot (`Googlebot`, `GPTBot`, `AhrefsBot`, scanner `/news/*`, `wp-login.php`); (d) jumlah staf portal yang login bersamaan pada jam kerja.
5. **Konfigurasi PHP SAPI & batas MySQL aktual di Hostinger:**
   - Jalankan query `SHOW VARIABLES LIKE 'max_%connections%';` dan `SELECT User, max_connections, max_user_connections FROM mysql.user WHERE User = CURRENT_USER();` (jika diizinkan) atau cek info paket Hostinger untuk mengetahui nilai **`max_user_connections`** (batas koneksi simultan) sebelum mempertimbangkan `PDO::ATTR_PERSISTENT`.
   - Cek apakah Hostinger memakai **LiteSpeed (`lsphp`)** dengan LiteSpeed Cache yang bisa dimanfaatkan untuk caching halaman publik / endpoint read-only.
6. **Apakah ada `php artisan queue:work` atau script eksternal lain yang berjalan di background?**
   - Cek proses aktif / SSH / Cron Jobs di hPanel untuk memastikan tidak ada worker polling tabel `jobs` tiap 1–3 detik.
