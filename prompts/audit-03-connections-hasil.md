# Audit Lanjutan Boros Koneksi MySQL (Pasca-Perbaikan Polling Portal & Persistent PDO)

> **Lingkup & Sifat Audit:** Audit ini dilakukan **murni dari analisis statis kode sumber** pada repositori lokal `C:/xampp/htdocs/OldSunny` (frontend React di akar, backend Laravel di `api/`, dan layer SEO PHP di `public/`), **tanpa mengubah kode, konfigurasi, maupun database**, serta **tanpa akses ke log/server produksi Hostinger**. Seluruh nilai variabel `.env` tidak ditampilkan (hanya nama variabel).

---

## Ringkasan Eksekutif & Status Pasca-Perbaikan Audit 1

Verifikasi kode terkini mengonfirmasi dua perbaikan dari Audit 1 (`prompts/audit-01-connections-hasil.md`) **sudah terpasang**, tetapi menyisakan celah baru dan banyak pemboros di luar polling:

1. **Polling `PortalLayout.jsx` (`src/portal/PortalLayout.jsx:91-195`):** Interval sudah dinaikkan ke 2 menit (`/ai/leads/counts`, `/portal/whatsapp/counts`) dan 5 menit (`/health`) serta mengecek `!document.hidden` → polling pasif turun dari **444** ke **72 request/jam/tab**. **Namun**, perbaikan menambahkan listener `visibilitychange` tanpa *cooldown* (`:100-102`, `:140-142`, `:185-187`) sehingga setiap staf kembali ke tab portal (mis. habis klik `wa.me` di tab baru), **3 request paralel langsung ditembak sekaligus**, dan guard `if (!isAuthenticated)` masih berada di baris `295` (setelah ketiga `useEffect`).
2. **`PDO::ATTR_PERSISTENT => true` (`api/config/database.php:63`):** Baru dipasang di blok `mysql` Laravel saja. **Seluruh 3 titik `new PDO(...)` di layer SEO PHP (`public/seo-db-provider.php:66-70`, `public/index.php:289-293`, `public/sitemap.php:96-100`) tetap non-persistent 100%**, tidak punya static file cache, dan ikut terpicu pada **setiap URL 404/bot scanner** karena `public/.htaccess:41-42` mengarahkan semua rute non-file ke `public/index.php`.
3. **Temuan Baru Berdampak Besar:**
   - **Bug tersembunyi AI Chat (`GET /api/ai/customer/sessions` dipanggil 2× per pesan):** `SunnyCustomerChatHistoryModal` selalu ter-mount di seluruh halaman publik (`src/App.jsx:106`) dan memanggil API setiap event `sunny_session_updated` **tanpa mengecek apakah modal sedang terbuka** (`src/components/SunnyCustomerChatHistoryModal.jsx:85-90,133`). Karena `AIAssistantFloating.jsx:309-320` memanggil `recordCustomerSession()` setiap `messages` berubah (saat pesan user ditambahkan di `:674` dan saat balasan AI tiba di `:733`), **1 pesan chat memicu 3 request DB (1 `POST /api/ai/chat` + 2 `GET /api/ai/customer/sessions`)**.
   - **6 halaman portal melakukan search tanpa debounce** (bukan hanya 4–5), dan **`PortalInactive.jsx:69-72` menembak 2 endpoint sekaligus per ketikan huruf** (`GET /api/inactive` + `GET /api/employees?level=supervisor&status=active`).
   - **Amplifikasi aksi di `PortalWhatsapp.jsx`:** 1 klik "Konfirmasi WA" + kembali dari tab `wa.me` memicu **7 request DB** (`guess-gender` + `action` + `whatsapp?tab=all` + `whatsapp/counts` via event + 3× `visibilitychange`).
   - **Halaman publik lain ikut membawa beban tersembunyi:** `/organization` me-render `<WarningNoticeSection />` (`GET /api/inactive?type=all` + refetch saat drawer dibuka), `/contact` me-render `<SunnyAssistantSection />` (`GET /api/dashboard/stats` dengan 8 query), dan semua halaman tidak berbagi cache klien lintas navigasi SPA.
   - **0 dari 95 route `/api/*` memiliki `throttle` (rate limit) maupun middleware autentikasi**, sementara `public/robots.txt:10-62` secara eksplisit mengizinkan semua bot dan AI crawler mengakses `/` dan `/api/`.

---

## Verifikasi Mandiri (Daftar Cek Wajib)

### Hasil Asli `php api/artisan route:list --path=api`
Dijalankan langsung di `C:/xampp/htdocs/OldSunny`:
- **`php api/artisan route:list --path=api`** → **`Showing [95] routes`** (seluruh endpoint yang diaudit di bawah valid dan terdaftar).
- **`php api/artisan route:list --path=api -v`** → mengonfirmasi **seluruh 95 route hanya memiliki middleware `api` (tanpa satu pun `throttle:*` atau `auth:*`)**, dan duplikat tanpa prefix di `api/routes/web.php:65` memiliki middleware `web` (`StartSession` aktif) — yang justru menjadi jalur yang tereksekusi di produksi karena normalisasi `SCRIPT_NAME` pada `api/public/index.php:9-14`.
- **Verifikasi pemakaian Laravel Session & Auth (`api/app/`, `api/routes/`):** Ditemukan **0** pemanggilan `$request->session()`, `session()`, `Session::`, atau `Auth::` (satu-satunya baca cookie adalah `ArticleController.php:274` `$request->cookie('sunny_session_id')` yang merupakan cookie biasa, bukan Laravel session). CSRF juga sudah dikecualikan untuk `'*'` di `api/bootstrap/app.php:15-17`.
- **Variabel konfigurasi terkait di `api/.env` (hanya nama variabel):** `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `SESSION_DRIVER`, `CACHE_STORE`, `QUEUE_CONNECTION` (tanpa variabel `SESSION_CONNECTION` atau `DB_CACHE_CONNECTION`, sehingga keduanya memakai koneksi `mysql` default di `api/config/session.php:21,76` dan `api/config/cache.php:18,44`).

> **Catatan Teknis Perhitungan Koneksi vs `PDO::ATTR_PERSISTENT`:**
> - Pada **jalur `public/*.php`** (`index.php`, `seo-db-provider.php`, `llms.php`, `seo-dynamic.php`, `sitemap.php`), **`PDO::ATTR_PERSISTENT` tidak aktif** → **1 panggilan PDO = pasti 1 koneksi MySQL baru** yang dihitung ke `max_connections_per_hour`.
> - Pada **jalur Laravel (`api/`)**, `PDO::ATTR_PERSISTENT => true` aktif di `api/config/database.php:63`. Namun pada shared hosting LiteSpeed (`lsphp`), (a) **fan-out paralel** (mis. 8 API Home sekaligus, 3 API `visibilitychange` sekaligus, atau keystroke beruntun) tetap memaksa beberapa worker membuka koneksi baru simultan, dan (b) worker `lsphp` yang idle sering di-recycle dalam 10–60 detik sehingga interval polling 2–5 menit tetap sering membuka koneksi baru. Oleh karena itu, angka di bawah menyatakan **jumlah koneksi per panggilan (basis non-reused / worst-case)** serta **estimasi koneksi baru efektif per jam** dengan mempertimbangkan reuse persistent hanya di jalur Laravel.

---

## 1. Tabel Endpoint → Koneksi per Panggilan → Pemicu Panggilan

### A. Layer SEO / Entrypoint PHP (`public/`) — **100% Non-Persistent (Tidak Memakai `ATTR_PERSISTENT`)**
| Endpoint / Rute | Koneksi / Panggilan | Bukti Berkas & Baris | Pemicu Panggilan |
| :--- | :---: | :--- | :--- |
| `GET /`, `/vehicles`, `/services`, `/promo`, `/news`, `/organization`, `/contact`, `/sales`, `/accessories`, `/booking`, `/faq`, `/service-on-road` (HTML) | **1** *(6 query)* | `public/index.php:543-546` → `public/seo-db-provider.php:66-70,113` (`new PDO` non-persistent, tanpa disk cache) + `Cache-Control: no-store` (`public/index.php:579`, `public/.htaccess:54-57`) | Setiap direct landing, hard refresh, preview link, & hit crawler HTML |
| `GET /news/{slug}` *(artikel ada)* | **2** *(non-persistent)* | `public/index.php:289-293` (`new PDO` #1) + `public/index.php:546` → `public/seo-db-provider.php:66` (`new PDO` #2; koneksi #1 tidak di-reuse) | Setiap buka langsung, share WhatsApp, & hit bot ke URL artikel valid |
| `GET /news/{slug}` *(artikel 404 / probe bot)* | **4–5** *(3–4 non-persistent + 1 Laravel)* | `public/index.php:285-307` (loop `$hostsToTry` **tanpa `break`** saat query 0 baris → 2–3 `new PDO`), `:309-336` (cURL ke `/api/articles/{slug}` → +1 Laravel), `:546` (`sunnyConnectPdo()` → +1 `new PDO`) | Setiap akses URL artikel terhapus, typo, atau scanner bot `/news/*` |
| `GET /{rute-404-acak}` *(mis. `/wp-login.php`, `/xmlrpc.php`, `/admin`)* | **1** *(6 query!)* | `public/.htaccess:41-42` me-rewrite semua path non-file non-aset ke `public/index.php`; `public/index.php:543` hanya mengecualikan `/portal`, **tidak mengecualikan 404** → memanggil `sunnyLoadDynamicDatabaseContext()` | Setiap scanner kerentanan, bot WordPress, atau 404 non-aset |
| `GET /llms.txt` & `GET /llms-full.txt` | **1** *(6 query)* | `public/.htaccess:14-15` memaksa rewrite ke `public/llms.php:29` → `sunnyConnectPdo()` (`seo-db-provider.php:66`); header `Cache-Control: public, max-age=300` di `llms.php:51` **ditimpa** `no-store` oleh `public/.htaccess:54-57` | Setiap hit AI crawler (`GPTBot`, `ClaudeBot`, `PerplexityBot`, dll.) |
| `GET /sitemap.xml` | **1** *(hingga 3 jika fallback)* | `public/.htaccess:13` → `public/sitemap.php:38-61` (cURL ke `/api/articles`), fallback loop `new PDO` di `:92-110` tanpa header cache | Setiap crawl bot mesin pencari ke sitemap |
| `GET /seo-dynamic.php` | **1** *(6 query)* | `public/seo-dynamic.php:29` → `sunnyConnectPdo()`; header cache `:13` ditimpa `no-store` oleh `public/.htaccess:54-57` | Fallback `src/utils/seo.js:425` jika `/api/seo/dynamic` gagal, atau hit bot langsung |

### B. Endpoint Halaman Publik & Global SPA (`api/` — Masuk Grup `web` di Produksi)
| Endpoint | Koneksi / Panggilan | Bukti Berkas & Baris | Pemicu Panggilan |
| :--- | :---: | :--- | :--- |
| `GET /api/seo/dynamic` | **2** *(1 Laravel + 1 non-persistent!)* | `api/routes/api.php:53` (`DB::connection()->getPdo()`) + `:58` `sunnyLoadDynamicDatabaseContext($pdo)` yang **mengabaikan argumen `$pdo`** (`public/seo-db-provider.php:106,113`) lalu membuka `new PDO` non-persistent di `:66` | Otomatis 1× saat buka `/portal/login` atau `/portal` (`src/App.jsx:48` → `RouteSeoManager.jsx:25` → `seo.js:424-430`) karena `index.php:543` tidak menginjeksi payload di `/portal*` |
| `GET /api/knowledge/price-list` | **1** | `api/app/Http/Controllers/KnowledgeController.php:34-91` (`KnowledgeItem::whereIn` `:58`) | 1× di `/` (`FeaturedVehiclesSection.jsx:59`) **DAN** 1× lagi di `/vehicles` (`Vehicles.jsx:53`) tanpa cache klien |
| `GET /api/sales?status=active` | **1** | `api/app/Http/Controllers/EmployeeController.php:323-365` | 1× di `/` (`SalesOfTheMonthSection.jsx:48`) **DAN** 1× lagi di `/sales` (`SalesList.jsx:56`) |
| `GET /api/inactive?type=all` | **1** | `api/app/Http/Controllers/EmployeeController.php:548-600` | 1× di `/` (`Home.jsx:109`), 1× di `/organization` (`Organization.jsx:629`), **+1× refetch lagi saat drawer `#security-warning` dibuka** (`WarningNoticeSection.jsx:152,191,195-197`) |
| `GET /api/dashboard/stats` | **1** *(8 query)* | `api/routes/api.php:77-139` | 1× di `/` (`Home.jsx:115`), 1× di `/contact` (`Contact.jsx:285` → `SunnyAssistantSection.jsx:99`), dan 1× di `/portal` (`PortalDashboard.jsx:31`) |
| `GET /api/articles` | **1** | `api/app/Http/Controllers/ArticleController.php:19-60` | 1× di `/` (`NewsSection.jsx:24`), 1× di `/news` (`News.jsx:33`), **1× lagi di setiap perpindahan `/news/:slug`** (`ArticleDetail.jsx:331,357`) meski sudah ada di `localStorage`/HTML hydration |
| `GET /api/articles/{idOrSlug}` | **1** | `api/app/Http/Controllers/ArticleController.php:62-97` | Fallback di `ArticleDetail.jsx:338` jika slug tidak ada di list, dan cURL fallback `public/index.php:311` |
| `POST /api/articles/{id}/view` | **1** | `api/app/Http/Controllers/ArticleController.php:260-325` | 1× per artikel per sesi browser di `ArticleDetail.jsx:471-478` (diguard `sessionStorage`) |
| `GET /api/articles/{id}/comments` | **1** | `api/app/Http/Controllers/ArticleController.php:371-395` | 1× setiap buka `/news/:slug` (`ArticleDetail.jsx:492,503`) |
| `GET /api/promos` | **1** | `api/app/Http/Controllers/PromoController.php:193-217` | 1× di `/promo` (`Promo.jsx:169`) |
| `GET /api/employees?structured=1` | **1** | `api/app/Http/Controllers/EmployeeController.php:27-81` | 1× di `/organization` (`Organization.jsx:124`) |
| `GET /api/knowledge/accessories` | **1** | `api/app/Http/Controllers/KnowledgeController.php:34-91` | 1× di `/accessories` (`Accessories.jsx:98`) |
| `GET /api/knowledge/extended_smart` | **1** | `api/app/Http/Controllers/KnowledgeController.php:34-91` | 1× di `/booking` (`BookingService.jsx:147`) |
| `GET /api/booking/check-nopol` & `/slots` & `POST /submit` | **1** / call | `api/app/Http/Controllers/BookingServiceController.php` | Interaksi form `/booking` (`BookingService.jsx:292,378,504`). Submit booking juga menembak `POST /api/ai/leads` (`:556`) → **2 koneksi per submit** |
| `GET /api/search` | **1** *(4+ query)* | `api/app/Http/Controllers/SearchController.php:24-92` | `GlobalSearchModal.jsx:76` (debounce 250ms, min 3 huruf); `SearchResults.jsx:81,99` (**refetch ulang tiap klik tab kategori** `[q, activeCategory]`) |
| `POST /api/newsletter/subscribe` & `POST /api/ai/leads` | **1** / call | `NewsletterSubscriberController@subscribe`, `AiAssistantController@storeLead` | Submit form di `/contact` (`Contact.jsx:108,162,232`), modal Test Drive (`TestDriveModal.jsx:302`), Order Aksesoris (`AccessoryOrderModal.jsx:103`) |

### C. Endpoint AI Assistant (Publik)
| Endpoint | Koneksi / Panggilan | Bukti Berkas & Baris | Pemicu Panggilan |
| :--- | :---: | :--- | :--- |
| `POST /api/ai/quick-replies` | **1** *(meski cache hit!)* | `AiAssistantController.php:712,777` (`Cache::get`/`put` ke tabel `cache` MySQL via `CACHE_STORE=database` + `web` `StartSession`) | **Otomatis tanpa klik** di mount awal **DAN setiap perpindahan rute SPA** (`[location.pathname]`) di `AIAssistantFloating.jsx:202-237` |
| `GET /api/ai/block-status` | **1** | `AiAssistantController.php:800-846` (`ChatBlock::query()` `:833`) | **Otomatis tanpa klik** saat mount halaman publik & setiap `sessionId` berubah (reset chat / switch sesi) (`AIAssistantFloating.jsx:247-264`) |
| `GET /api/ai/history` | **1** | `AiAssistantController.php:257-284` (`ChatSession::where` `:267`) | **Otomatis tanpa klik saat mount** (termasuk pengunjung baru! `AIAssistantFloating.jsx:310` menulis `sessionId` sebelum `:359-362` membacanya), + saat klik preview sesi (`SunnyCustomerChatHistoryModal.jsx:159`), **+ dipanggil ulang saat klik "Lanjutkan Chat"** (`AIAssistantFloating.jsx:330`) |
| `GET /api/ai/customer/sessions` | **1** | `AiAssistantController.php:394-418` (`ChatSession::withCount` `:409`) | **BUG DIPANGGIL 2× PER PESAN CHAT & SAAT MODAL TERTUTUP:** `SunnyCustomerChatHistoryModal.jsx:85-90,133` memanggil endpoint ini di setiap event `sunny_session_updated` tanpa guard `if (isOpen)`. Dipicu oleh `AIAssistantFloating.jsx:309-320` → `sunnySessionStorage.js:77` pada setiap `setMessages` (`:674` pesan user + `:733` balasan AI + `:375` restore history + `:496` reset chat) |
| `POST /api/ai/chat` | **1** *(banyak query + `Cache::remember` GeoIP)* | `AiAssistantController.php:27-252`, `ChatSessionTracker.php:28-96,212` | 1× per pesan yang dikirim pengunjung (`AIAssistantFloating.jsx:687`) |
| `POST /api/ai/session/close` | **1** | `AiAssistantController.php:289-307` | 1× saat klik Reset Chat (`AIAssistantFloating.jsx:479`), langsung diikuti `block-status` + `customer/sessions` (**total 3 koneksi**) |

### D. Endpoint Portal Admin (Polling, Navigasi, Search, & Aksi)
| Endpoint | Koneksi / Panggilan | Bukti Berkas & Baris | Pemicu Panggilan |
| :--- | :---: | :--- | :--- |
| `GET /api/ai/leads/counts` | **1** *(14 query)* | `AiAssistantController.php:596-623` | Mount `PortalLayout` (termasuk sesaat sebelum redirect jika `!isAuthenticated`), polling 120d (**30×/jam**), event `leads_updated`, **+ setiap `visibilitychange` kembali ke tab tanpa cooldown** (`PortalLayout.jsx:77,91-111`) |
| `GET /api/portal/whatsapp/counts` | **1** *(4+ query)* | `BookingServiceController.php:1383-1389` → `computeWhatsappData():1201-1371` | Mount `PortalLayout`, polling 120d (**30×/jam**), event `wa-followup-updated` (dipicu bahkan saat sekadar buka `PortalWhatsapp.jsx:337`!), **+ setiap `visibilitychange` tanpa cooldown** (`PortalLayout.jsx:117,131-151`) |
| `GET /api/health` | **1** | `api/routes/api.php:18-31` & `api/routes/web.php:14-62` (`DB::connection()->getPdo()`) | Mount `PortalLayout`, polling 300d (**12×/jam**), **+ setiap `visibilitychange` tanpa cooldown** (`PortalLayout.jsx:159,180-195`) |
| `GET /api/users` | **1** | `api/routes/api.php:472-512` | **2× pada alur login** (`PortalAuthContext.jsx:70,85` saat mount `/portal/login`, lalu `:121` setelah login sukses), + setiap CRUD user/OTP |
| `GET /api/ai/leads` | **1** | `AiAssistantController.php:530-591` | Mount `PortalLeads`, ganti filter, **setiap ketikan huruf search tanpa debounce** (`PortalLeads.jsx:307-333,511`), + full refetch pasca ubah tipe (`:429`) |
| `PATCH /api/ai/leads/{id}` | **1** | `AiAssistantController.php:628-675` | Simpan status/catatan (`:366` + event `leads_updated` = **2**), ubah tipe (`:407` + `leads_updated` + `fetchLeads()` = **3**) |
| `GET /api/ai/sessions` | **1** | `AiAssistantController.php:312-389` | Mount `PortalChatHistory`, ganti status, **setiap ketikan huruf search tanpa debounce** (`PortalChatHistory.jsx:46-91,395`), + **panggilan sekunder setiap buka chat drawer dari `PortalLeads.jsx:245`** (dan `PortalChatHistory.jsx:108` bila geo/IP kosong atau dari `?session_id=`) |
| `GET /api/sales` *(portal)* | **1** | `EmployeeController.php:323-365` | Mount `PortalSales`, ganti filter SPV, **setiap ketikan huruf search tanpa debounce** (`PortalSales.jsx:48-72,278`), + full refetch pasca tambah/edit/nonaktif (`:158,:184,:201`) |
| `GET /api/inactive` + `GET /api/employees?level=supervisor&status=active` | **1 + 1 = 2** | `EmployeeController.php:548-600` & `:27-81` | **BUG DOUBLE-FIRE:** Di `PortalInactive.jsx:69-72`, `fetchSupervisors()` berada dalam `useEffect` yang sama dengan `fetchInactive` (`[activeTab, searchTerm]`, tanpa debounce). **Tiap 1 ketikan huruf search atau pindah tab menembak KEDUA endpoint (2 koneksi/ketikan)!** |
| `GET /api/portal/whatsapp?tab=all` | **1** *(berat)* | `BookingServiceController.php:1373-1381` | Mount `PortalWhatsapp.jsx:325,346` + langsung dispatch `wa-followup-updated` (`:337`) yang memicu `whatsapp/counts` (**2 koneksi saat buka**). Di-refetch penuh tiap aksi WA/upload (`:368,:497,:530,:578`) |
| `POST /api/portal/whatsapp/guess-gender` | **1** *(seharusnya 0!)* | `BookingServiceController.php:1055-1060` (**0 query DB!** Koneksi hanya dibuka oleh `web` `StartSession` + `SESSION_DRIVER=database`) | Setiap klik Konfirmasi WA (`PortalWhatsapp.jsx:110,352`) atau PKT (`:185,465`). *(Bonus bug: frontend kirim key `name` di `:89`, backend baca `nama` di `:1057` sehingga selalu kembali `'Bapak/Ibu'`!)* |
| `PUT /api/portal/whatsapp/action` | **1** | `BookingServiceController.php:1392-1480` | Aksi Konfirmasi/STNK/BPKB (`PortalWhatsapp.jsx:355,485,518`, `PortalDataBooking.jsx:491`) — selalu diikuti full refetch + event `whatsapp/counts` |
| `GET /api/vehicle-sales` | **1** | `VehicleSaleController.php` | Mount `PortalSalesSurvey` & `PortalWarrantyActivation`, ganti filter/bulan, **setiap ketikan huruf search tanpa debounce** (`PortalSalesSurvey.jsx:1106-1140,1292`; `PortalWarrantyActivation.jsx:1306-1333,1385`) |
| `GET /api/vehicle-sales/{id}/logs` | **1** | `VehicleSaleController.php` | Otomatis tiap klik buka modal detail baris (`PortalSalesSurvey.jsx:690`, `PortalWarrantyActivation.jsx:350`) |
| `GET /api/portal/bookings`, `/slots`, `/bookings/{id}`, `/ai-whatsapp` | **1** / call | `BookingServiceController.php` | Buka `PortalDataBooking.jsx:357` (modal search sudah debounce 300ms di `:730`), klik detail (`:414`), buka modal tambah/edit (`:554,:577` memanggil `/booking/slots`), buka modal WA AI (`:470`), simpan/cancel/hapus (`:650,:684,:709` → refetch + `wa-followup-updated` = **3 koneksi**) |
| `GET /api/articles?caller=portal` & `/articles/comments/all` | **1 + 1 = 2** | `ArticleController.php:19-60` & `:450-485` | Keduanya ditembak saat mount `PortalArticles.jsx:108-111` |

---

### Peta Ringkas Halaman Publik Selain Home (Fokus #1)

| Halaman | Direct Load (HTML + Page API + AI Global) | Navigasi SPA (dari halaman lain) | Rincian API Otomatis & Catatan Pengulangan |
| :--- | :---: | :---: | :--- |
| **`/` (Home)** | **9** *(1 non-pers. + 8 API)* | **6** *(5 page + 1 AI)* | `price-list`, `sales`, `inactive`, `dashboard/stats`, `articles` + 3 AI (`quick-replies`, `block-status`, `history`). +1 jika returning chatter (`customer/sessions`), +1 jika buka drawer anti-penipuan |
| **`/vehicles`** | **5** *(1 non-pers. + 4 API)* | **2** *(1 page + 1 AI)* | `GET /api/knowledge/price-list` (`Vehicles.jsx:53`) — tidak memakai data yang sudah di-fetch Home |
| **`/services`** *(merender `Facilities.jsx` via `App.jsx:76`)* | **4** *(1 non-pers. + 3 API)* | **1** *(0 page + 1 AI)* | **0 page API** (`Facilities.jsx` hardcoded + `GoogleReviewsEmbed` pihak ketiga), hanya 1 HTML non-persistent + AI global (`quick-replies` tiap pindah rute) |
| **`/promo`** | **5** *(1 non-pers. + 4 API)* | **2** *(1 page + 1 AI)* | `GET /api/promos` (`Promo.jsx:169`) |
| **`/news` (daftar)** | **5** *(1 non-pers. + 4 API)* | **2** *(1 page + 1 AI)* | `GET /api/articles?` (`News.jsx:33` → `articleStorage.js:183`) — selalu refetch penuh walau `localStorage` baru diisi Home |
| **`/organization`** | **6** *(1 non-pers. + 5 API)* | **3** *(2 page + 1 AI)* | `GET /api/employees?structured=1` (`Organization.jsx:124`) **+** `GET /api/inactive?type=all` via `<WarningNoticeSection />` (`Organization.jsx:629` → `WarningNoticeSection.jsx:152,191`). +1 lagi jika drawer dibuka (`:195-197`) |
| **`/contact`** | **5** *(1 non-pers. + 4 API)* | **2** *(1 page + 1 AI)* | `GET /api/dashboard/stats` (8 query!) via `<SunnyAssistantSection />` (`Contact.jsx:285` → `SunnyAssistantSection.jsx:99,110`) hanya untuk label kecepatan respons |
| **`/news/:slug` (detail)** | **8–9** *(2 non-pers. + 6–7 API)* | **4–5** *(3–4 page + 1 AI)* | `GET /api/articles` (`ArticleDetail.jsx:331` — refetch seluruh daftar tiap ganti slug!), `POST /view` (`:473`), `GET /comments` (`:492`), + fallback `GET /api/articles/{slug}` (`:338`) |
| **StrictMode & Guard** | — | — | `<StrictMode>` di `src/main.jsx:18` hanya menggandakan `useEffect` di **mode dev**, bukan build produksi (`dist/`). Tidak ada infinite loop `useEffect`, tetapi **tidak ada client-side memory cache/TTL** antar halaman SPA. |

---

## Estimasi Total Koneksi / Jam per Skenario (Angka Eksplisit)

| Skenario | Asumsi Aktivitas | Total Request DB / Sesi atau Jam | Koneksi Pasti Non-Persistent (`public/*.php`) | Estimasi Koneksi Baru Efektif / Jam *(dengan `ATTR_PERSISTENT` hanya di Laravel, `lsphp` shared hosting)* |
| :--- | :--- | :---: | :---: | :---: |
| **1. Pengunjung Publik Normal** *(tanpa AI chat)* | 1 pengunjung mendarat di `/` (9) → SPA `/vehicles` (2) → `/promo` (2) → `/news` (2) → baca 1 artikel `/news/:slug` (4) = **19 req/kunjungan**. Skala: **20 pengunjung/jam** | **380 req/jam** *(19 × 20)* | **20 koneksi/jam** *(100% baru)* | **~164 – 236 koneksi/jam** *(burst 8 API paralel di Home memaksa beberapa worker membuka koneksi paralel baru)* |
| **2. Pengunjung Memakai AI Chat** | 1 pengunjung mendarat di `/vehicles` (5) → SPA `/promo` (2) → kirim **6 pesan AI** (`6 × [1 chat + 2 customer/sessions]` = 18) → buka modal Riwayat & klik 1 sesi (2) = **27 req/sesi** *(30 jika 1× reset)*. Skala: **10 pengunjung/jam** | **270 req/jam** *(27 × 10)* | **10 koneksi/jam** *(100% baru)* | **~120 – 170 koneksi/jam** *(setiap `POST /api/ai/chat` menahan koneksi 2–8 detik menunggu OpenRouter)* |
| **3. Staf Portal Admin (1 Jam, 1 Tab)** | Login (9) + Polling pasif baru 2m/2m/5m (72) + **15× pindah tab `visibilitychange`** (`15 × 3` = 45) + kerja operasional 1 jam: search tanpa debounce di Leads/Chat/Sales/Inactive/Survey (48), buka detail/drawer (12), 5× Konfirmasi WA + 2× WA STNK/BPKB (26), update lead & navigasi menu (20) = **232 req/jam/staf** | **232 req/jam** *(1 staf)* / **464 req/jam** *(2 staf)* | **1 koneksi** *(dari `/api/seo/dynamic` saat login)* | **~105 – 155 koneksi/jam** *(1 staf)* / **~210 – 310 koneksi/jam** *(2 staf)* |
| **4. Trafik Bot / Crawler Luar** | 1 sweep crawler HTML/AI non-JS (sitemap + 2 `llms` + 12 halaman + 10 artikel = **35**) × 2 sweep/jam + 25 hit scanner 404 (termasuk 5 probe `/news/404` @ 4 koneksi) = **110 req/jam** *(1 sweep crawler JS seperti Googlebot WRS = **145 req**)* | **110 – 255 req/jam** | **90 – 125 koneksi/jam** *(hampir seluruhnya non-persistent!)* | **~100 – 210 koneksi/jam** |
| **GABUNGAN JAM KERJA REALISTIS** | **2 staf portal** + **15 pengunjung normal** + **5 pengunjung AI chat** + **trafik bot moderat (110 req)** | **~994 req/jam** | **~112 koneksi/jam** *(pasti non-persistent)* | **~493 – 672 koneksi/jam** → **tetap berisiko tinggi menembus batas `max_connections_per_hour = 500`!** |

---

## 2. Daftar Pemboros Sisa (Urut Dampak, Dengan Bukti Berkas & Baris)

### Peringkat #1 — Layer SEO PHP (`public/*.php`) 100% Non-Persistent, Tanpa Disk Cache, dan Terpicu pada Setiap 404/Bot
- **Bukti:**
  - `public/seo-db-provider.php:66-70` (`new PDO` tanpa `PDO::ATTR_PERSISTENT`), `:108-113` (hanya `static` per-request, nol cache file di disk), menjalankan 6 query tabel penuh pada setiap hit.
  - `public/index.php:285-336` (`/news/{slug}` membuka `new PDO` non-persistent terpisah, loop `$hostsToTry` tanpa `break` jika artikel tidak ketemu → 2–3 PDO + cURL `/api/articles/{slug}` + `sunnyConnectPdo()` = **4–5 koneksi per 404 artikel**).
  - `public/.htaccess:41-42` + `public/index.php:543`: semua path 404/scanner (`/wp-login.php`, `/xmlrpc.php`, `/admin`, dll.) masuk ke `index.php` dan mengeksekusi `sunnyLoadDynamicDatabaseContext()`.
  - `public/.htaccess:13-15,54-57`: `/llms.txt` & `/llms-full.txt` dipaksa lewat PHP (`llms.php:29`), dan `<FilesMatch "\.(html|htm|php)$">` menyetel `Cache-Control: no-store` yang menimpa header cache `llms.php:51` dan `seo-dynamic.php:13`.
  - `api/routes/api.php:53,58` + `public/seo-db-provider.php:106,113`: `/api/seo/dynamic` tetap membuka **2 koneksi** (1 Laravel + 1 non-persistent PDO karena argumen `$pdo` diabaikan).
- **Dampak:** Mengabaikan sepenuhnya perbaikan `PDO::ATTR_PERSISTENT` di Laravel. Menyumbang **100% koneksi baru tak ter-reuse** pada setiap pengunjung landing, bot SEO, AI crawler, dan scanner 404 (**~100–250+ koneksi/jam** pada trafik moderat; jauh lebih besar saat terjadi *bot sweep*).

### Peringkat #2 — Fan-out Halaman Publik & 3 Auto-Fetch AI Tanpa Interaksi User + Tanpa Cache Klien
- **Bukti:**
  - `src/components/AIAssistantFloating.jsx:202-237` (`POST /api/ai/quick-replies` ditembak otomatis di setiap perubahan `location.pathname` — **bahkan saat user tidak pernah membuka chat**), `:247-264` (`GET /api/ai/block-status` saat mount), `:309-310` & `:358-362` (`GET /api/ai/history` selalu tertembak meski pengunjung baru karena `sessionId` sudah ditulis ke `localStorage` sebelumnya).
  - Home `/` menembak 5 API paralel (`FeaturedVehiclesSection.jsx:59`, `SalesOfTheMonthSection.jsx:48`, `WarningNoticeSection.jsx:152`, `SunnyAssistantSection.jsx:99`, `NewsSection.jsx:24`), sehingga total **8 API paralel + 1 HTML** = **9 koneksi** per landing Home.
  - Tidak ada cache klien lintas rute SPA: pindah dari `/` ke `/vehicles`, `/sales`, `/organization`, `/contact`, `/news`, `/news/:slug` menembak ulang endpoint identik (`price-list`, `sales`, `inactive`, `dashboard/stats`, `articles`), dan `WarningNoticeSection.jsx:195-197` refetch lagi saat drawer dibuka.
- **Dampak:** **19 request DB per 1 pengunjung normal** (burst 8 paralel di Home memaksa banyak worker `lsphp` membuka koneksi simultan baru). Pada 20–30 pengunjung/jam, menghabiskan **~164–354 koneksi/jam**.

### Peringkat #3 — Bug `SunnyCustomerChatHistoryModal`: `GET /api/ai/customer/sessions` Dipanggil 2× Per Pesan Chat Saat Modal Tertutup
- **Bukti:**
  - `src/App.jsx:106` selalu me-mount `<SunnyCustomerChatHistoryModal />` di semua halaman publik.
  - `src/components/SunnyCustomerChatHistoryModal.jsx:85-90,133`: listener `sunny_session_updated` langsung memanggil `loadSessions()` (`GET /api/ai/customer/sessions`) **tanpa mengecek `if (!isOpen)`**.
  - `src/components/AIAssistantFloating.jsx:309-320`: `useEffect([sessionId, messages])` memanggil `recordCustomerSession()` → `src/utils/sunnySessionStorage.js:77` melempar event `sunny_session_updated`.
  - Saat user mengirim 1 pesan chat: `setMessages` dipanggil di `:674` (pesan user) → **hit #1 `customer/sessions`**, lalu `POST /api/ai/chat` (`:687`), lalu `setMessages` lagi di `:733` (balasan AI) → **hit #2 `customer/sessions`**. Hal sama terjadi saat restore history (`:375`) dan reset chat (`:496`).
- **Dampak:** Menggandakan **3× lipat** beban koneksi percakapan AI (18 request untuk 6 pesan, padahal seharusnya 6). Menghabiskan **~120+ request sia-sia per 10 sesi chat/jam**.

### Peringkat #4 — `visibilitychange` Tanpa Cooldown di `PortalLayout.jsx` + Polling 3 Endpoint Terpisah + Belum Guard `!isAuthenticated`
- **Bukti:**
  - `src/portal/PortalLayout.jsx:91-195`: 3 `useEffect` terpisah menembak `/ai/leads/counts`, `/portal/whatsapp/counts`, dan `/health` pada setiap event `visibilitychange` ketika `!document.hidden` (`:100-102`, `:140-142`, `:185-187`) **tanpa batas jeda minimal (cooldown)**.
  - Setiap staf yang mengklik tombol WhatsApp di `PortalWhatsapp` / `PortalDataBooking` / `PortalLeads` otomatis membuka tab baru (`wa.me`) lalu kembali ke portal → **3 request paralel langsung ditembak setiap kali kembali**.
  - Baris `if (!isAuthenticated)` baru berada di `:295`, sehingga membuka `/portal` sebelum login masih memicu 3 fetch gagal/sia-sia.
- **Dampak:** Menambah **45–90+ request paralel/jam/staf** di atas polling pasif **72 req/jam/staf** (total **117–162 req/jam/staf** hanya dari layout).

### Peringkat #5 — 6 Halaman Portal Search Tanpa Debounce + Double-Fire `PortalInactive` + Amplifikasi Aksi `PortalWhatsapp` & `PortalLeads`
- **Bukti:**
  - **Search tanpa debounce (1 API call per huruf):**
    1. `src/portal/pages/PortalLeads.jsx:307-333,511` (`GET /api/ai/leads`)
    2. `src/portal/pages/PortalChatHistory.jsx:46-91,395` (`GET /api/ai/sessions`)
    3. `src/portal/pages/PortalSales.jsx:48-72,278` (`GET /api/sales`)
    4. `src/portal/pages/PortalInactive.jsx:35-72,260` (**DOUBLE-FIRE:** setiap 1 huruf atau ganti tab menembak `GET /api/inactive` **DAN** `GET /api/employees?level=supervisor&status=active`!)
    5. `src/portal/pages/PortalSalesSurvey.jsx:1106-1140,1292` (`GET /api/vehicle-sales?mode=survey`)
    6. `src/portal/pages/PortalWarrantyActivation.jsx:1306-1333,1385` (`GET /api/vehicle-sales?mode=warranty`)
  - **Amplifikasi aksi & refetch penuh:**
    - `PortalWhatsapp.jsx:325,337,352-368`: buka halaman menembak `whatsapp?tab=all` + langsung memicu `whatsapp/counts` (2 koneksi); 1 klik "Konfirmasi WA" memicu `guess-gender` (1) + `action` (1) + `whatsapp?tab=all` (1) + `whatsapp/counts` (1) + 3× `visibilitychange` saat balik dari `wa.me` = **7 koneksi per 1 follow-up!**
    - `PortalLeads.jsx:238,245`: buka chat drawer selalu menembak **2 endpoint** (`ai/history` + `ai/sessions?search=`) padahal `ai/history` (`AiAssistantController.php:281`) sudah mengembalikan objek `session`. Ubah tipe lead (`:407,:426,:429`) menembak **3 endpoint** (`PATCH` + `leads_updated` + full `fetchLeads()`).
    - `PortalDataBooking.jsx:491-508`: kirim WA konfirmasi dari modal menembak `action` + `wa-followup-updated` + `fetchBookings()` + `openDetailModal()` + 3× `visibilitychange` = **hingga 7 koneksi**.
- **Dampak:** **~106+ request/jam per staf aktif**, sebagian besar berupa *burst* paralel (ketikan cepat) yang langsung memaksa worker `lsphp` membuka koneksi baru.

### Peringkat #6 — `SESSION_DRIVER=database`, `CACHE_STORE=database`, dan Duplikasi Grup Middleware `web` di `/api/*`
- **Bukti:**
  - `api/public/index.php:9-14` + `api/routes/web.php:65` memaksa seluruh request produksi `/api/*` melewati grup middleware `web` (`StartSession`).
  - `api/config/session.php:21,76` (`SESSION_DRIVER` default `database`, `SESSION_CONNECTION` null) dan `api/config/cache.php:18,44` (`CACHE_STORE` default `database`, `DB_CACHE_CONNECTION` null).
  - **Analisis Koneksi Ekstra (Fokus #4):**
    - Pada endpoint yang *sudah* melakukan query MySQL, `StartSession` memakai ulang PDO Laravel yang sama (**0 koneksi ekstra**, namun +2 query `SELECT`/`UPSERT` tabel `sessions` + 2% garbage-collection `DELETE` per request).
    - **Tetapi pada endpoint yang seharusnya 0 koneksi MySQL**, `StartSession` + `SESSION_DRIVER=database` **memaksa membuka 1 koneksi MySQL baru**: (1) `GET /api/` (`web.php:6-12`), (2) `POST /api/portal/whatsapp/guess-gender` (`BookingServiceController.php:1055-1060`, 0 query DB!), (3) **seluruh error validasi 422/400/404** pada 95 route yang cocok (mis. `GET /api/search?q=ab`, `POST /api/auth/login` kosong, bot mengirim body invalid), dan (4) **mematikan manfaat file caching**: walau `CACHE_STORE` diubah ke `file`, `POST /api/ai/quick-replies` (cache hit) dan endpoint publik yang nanti di-cache **tetap akan membuka 1 koneksi MySQL** selama masih melewati `web` `StartSession` dengan driver `database`!
  - **Titik pemakaian `Cache` di kode:** hanya 2 fitur — `AiAssistantController.php:712,777` (`quick-replies`, TTL 1 jam) dan `ChatSessionTracker.php:212` (GeoIP `ip-api.com`, TTL 24 jam).
  - **Keamanan mengeluarkan endpoint dari middleware `web`:** **100% aman** untuk seluruh `/api/*` (baik publik maupun portal) karena audit kode membuktikan **0 endpoint** memakai `$request->session()`/`Auth::` dan autentikasi portal murni di `localStorage` (`PortalAuthContext.jsx:38-52`).

### Peringkat #7 — Nol Rate Limit (`throttle`) & Nol Auth pada 95 Endpoint API + `robots.txt` Terbuka Lebar
- **Bukti:**
  - `php api/artisan route:list --path=api -v` menunjukkan **0 dari 95 route** memakai `throttle:*` atau middleware autentikasi.
  - `public/robots.txt:10-62` mengizinkan `*`, `Googlebot`, `Bingbot`, `GPTBot`, `ChatGPT-User`, `OAI-SearchBot`, `PerplexityBot`, `ClaudeBot`, `Google-Extended` mengakses `/` dan `/api/`.
  - Endpoint paling rawan bot/scanner: `GET /api/seo/dynamic` (**2 koneksi/hit**, 1 non-persistent), `GET /news/{slug-acak}` (**4–5 koneksi/hit**), `POST /api/ai/quick-replies` & `POST /api/ai/chat` (1 koneksi + konsumsi kuota OpenRouter), `GET /api/search` (4+ query LIKE tanpa throttle), `GET /api/dashboard/stats` (8 query), dan seluruh endpoint portal (`/api/users`, `/api/ai/leads`, `/api/ai/sessions`, `/api/portal/whatsapp`) yang terbuka ke publik tanpa token.
- **Dampak:** 1 sweep crawler JS (Googlebot WRS) = **145 request DB**; 1 sweep crawler non-JS = **35 koneksi non-persistent**; 1 gelombang scanner 50 path 404 = **50–100+ koneksi non-persistent** dalam hitungan detik.

---

## 3. Opsi Perbaikan Urut Dampak & Estimasi Penghematan Koneksi / Jam

> Baseline perhitungan penghematan: skenario gabungan jam kerja realistis (**~994 req DB/jam**, ~**493–672 koneksi baru efektif/jam**).

### Kelompok A — Aman dan Kecil (Risiko Sangat Rendah, Perubahan Terlokalisasi)

| Prioritas | Opsi Perbaikan | Berkas Target | Estimasi Penghematan / Jam |
| :---: | :--- | :--- | :--- |
| **A1** | **Tambahkan disk cache JSON (TTL 5–15 menit) + `PDO::ATTR_PERSISTENT` pada `sunnyLoadDynamicDatabaseContext()`**, perbaiki loop `$hostsToTry` agar `break` saat koneksi berhasil (walau 0 baris), dan **jangan jalankan SEO DB lookup pada rute 404 / non-whitelist** di `public/index.php`. Perbaiki argumen `$pdo` di `seo-db-provider.php:106` & hentikan `RouteSeoManager` memanggil `/api/seo/dynamic` di `/portal*`. | `public/seo-db-provider.php`, `public/index.php`, `public/sitemap.php`, `src/components/RouteSeoManager.jsx` | **~90 – 200 koneksi/jam** *(menghilangkan 95–99% koneksi non-persistent dari HTML, `llms.txt`, `sitemap.xml`, dan seluruh bot scanner 404!)* |
| **A2** | **Tutup bug double-call `SunnyCustomerChatHistoryModal`:** cek `if (!isOpen) return` pada listener `sunny_session_updated` (cukup baca `localStorage` tanpa fetch server saat modal tertutup; fetch ke server hanya saat modal dibuka). | `src/components/SunnyCustomerChatHistoryModal.jsx:85-90` | **~60 – 120 req/jam** *(~35–75 koneksi efektif; memangkas 67% koneksi per pesan AI chat)* |
| **A3** | **Tambahkan cooldown 60–90 detik pada `visibilitychange` di `PortalLayout.jsx` + pindah guard `if (!isAuthenticated)` ke sebelum `useEffect` polling** (atau cek `if (!isAuthenticated) return` di dalam tiap `useEffect`). | `src/portal/PortalLayout.jsx:91-195` | **~45 – 90 req/jam** *(untuk 1–2 staf; ~30–60 koneksi efektif)* |
| **A4** | **Tambahkan debounce 350–400ms pada 6 halaman search portal + pisahkan `fetchSupervisors()` ke `useEffect([])` terpisah di `PortalInactive.jsx`.** | `PortalLeads.jsx`, `PortalChatHistory.jsx`, `PortalSales.jsx`, `PortalInactive.jsx`, `PortalSalesSurvey.jsx`, `PortalWarrantyActivation.jsx` | **~50 – 100 req/jam** *(untuk 1–2 staf; memangkas 80–90% burst ketikan)* |
| **A5** | **Tunda auto-fetch AI (`quick-replies`, `block-status`, `history`) sampai pengunjung benar-benar membuka widget chat** (tampilkan quick replies statis berbasis rute di client sebelum dibuka; untuk `history`, hanya panggil jika sesi memiliki flag pernah kirim pesan user). | `src/components/AIAssistantFloating.jsx:202-264,358-385` | **~90 – 150 req/jam** *(pada 20 pengunjung/jam; ~55–90 koneksi efektif)* |
| **A6** | **Pindahkan `CACHE_STORE=file` dan `SESSION_DRIVER=file` di `api/.env` produksi** + hentikan `PortalWhatsapp.jsx:337` memicu `wa-followup-updated` pada initial mount, perbaiki `PortalLeads.jsx:245` agar pakai `json.session` dari `ai/history`, dan hapus panggilan `guess-gender` yang tidak perlu/salah parameter. | `api/.env`, `PortalWhatsapp.jsx`, `PortalLeads.jsx`, `BookingServiceController.php` | **~30 – 60 req/jam** + menghilangkan 100% koneksi DB siluman pada cache hit & error 422/404 |

### Kelompok B — Sedang (Perlu Penyesuaian Frontend + Backend / Konfigurasi Server)

| Prioritas | Opsi Perbaikan | Berkas Target | Estimasi Penghematan / Jam |
| :---: | :--- | :--- | :--- |
| **B1** | **Tambahkan in-memory cache/TTL (5 menit) di frontend SPA untuk data publik bersama** (`price-list`, `sales`, `inactive`, `articles`, `promos`, `employees`) + hapus refetch dobel di `WarningNoticeSection.jsx:195` & `ArticleDetail.jsx:331` + filter tab kategori secara lokal di `SearchResults.jsx` (tidak refetch per klik tab). | `src/utils/articleStorage.js`, `Vehicles.jsx`, `News.jsx`, `ArticleDetail.jsx`, `WarningNoticeSection.jsx`, `SearchResults.jsx`, `SunnyAssistantSection.jsx` | **~60 – 120 req/jam** *(~35–70 koneksi efektif; menghapus redundansi navigasi antar halaman)* |
| **B2** | **Tambahkan file caching (`Cache::remember` 5–15 menit dengan `CACHE_STORE=file`) + cache invalidation saat admin update** pada endpoint publik read-heavy (`/knowledge/*`, `/promos`, `/sales`, `/employees`, `/inactive`, `/articles`, `/dashboard/stats`) **setelah** `/api/*` dikeluarkan dari `StartSession` database. | `KnowledgeController`, `PromoController`, `EmployeeController`, `ArticleController`, `api/routes/api.php` | **~150 – 300 koneksi/jam** *(membawa hampir seluruh trafik baca publik ke **0 koneksi MySQL** saat cache hit!)* |
| **B3** | **Keluarkan rute `/api/*` dari grup middleware `web`** (perbaiki resolusi prefix di `api/bootstrap/app.php` / `api/routes/web.php:65` agar masuk grup `api` stateless, bukan `web`) + **pasang rate limit `throttle` berbasis file cache** (`throttle:60,1` umum, `throttle:15,1` untuk `/ai/chat`, `/ai/quick-replies`, `/search`, `/auth/*`). | `api/routes/web.php`, `api/routes/api.php`, `api/bootstrap/app.php` | **~20 – 100+ koneksi/jam** *(mengamankan dari bot/flood & syarat wajib agar B2 mencapai 0 koneksi saat cache hit)* |
| **B4** | **Gabungkan 3 polling `PortalLayout.jsx` menjadi 1 endpoint ringan** `/api/portal/summary` (status DB otomatis tersirat dari HTTP 200 tanpa `/health` terpisah) + update state lokal pasca mutasi di `PortalWhatsapp`, `PortalLeads`, `PortalSales`, `PortalDataBooking` alih-alih full refetch. | `PortalLayout.jsx`, `PortalWhatsapp.jsx`, `PortalLeads.jsx`, `PortalDataBooking.jsx`, `api/routes/api.php` | **~60 – 110 req/jam** *(untuk 1–2 staf; dari 72 polling pasif turun ke **20–30 req/jam/staf**)* |
| **B5** | **Izinkan HTTP caching publik untuk `/llms.txt`, `/llms-full.txt`, `/sitemap.xml`, dan `/seo-dynamic.php`** (kecualikan dari aturan `no-store` di `public/.htaccess:54-57` atau layani file statis `llms.txt` langsung dari disk dan regenerate hanya saat data berubah di portal). | `public/.htaccess`, `public/llms.php`, `public/sitemap.php` | **~15 – 60 koneksi/jam** *(menahan seluruh bot crawler & AI bot di level web server/LiteSpeed tanpa menyentuh PHP/MySQL)* |

### Kelompok C — Perlu Keputusan Arsitektur

| Prioritas | Opsi Perbaikan | Pertimbangan Arsitektur | Estimasi Penghematan / Jam |
| :---: | :--- | :--- | :--- |
| **C1** | **Endpoint Bootstrap Tunggal `/api/public/home` (ber-cache file) & Hapus `GET /api/dashboard/stats` dari Halaman Publik (`/`, `/contact`)** | Mengganti 5 panggilan paralel Home menjadi 1 payload ter-cache (menghilangkan *burst* 8 worker `lsphp` simultan). Angka `avg_response_time` di `SunnyAssistantSection` cukup memakai nilai statis/cached harian ketimbang menjalankan 8 query `COUNT` portal pada setiap kunjungan Home & Contact. | **~80 – 160 koneksi/jam** *(terutama memutus penyebab utama pembukaan koneksi paralel serentak)* |
| **C2** | **Autentikasi API Portal yang Sebenarnya (mis. Sanctum Token / Bearer Stateless) + Pemisahan `/api/portal/*` dari `robots.txt` (`Disallow: /api/portal/`)** | Saat ini seluruh 95 endpoint (termasuk `/api/users`, `/api/ai/leads`, `/api/portal/*`) bisa ditembak publik/bot tanpa token. Menambah auth stateless menolak probe tak sah sebelum menyentuh query berat (dan jika validasi token memakai signed stateless token/JWT atau cache file, 401 = 0 koneksi DB). | Mencegah lonjakan koneksi tak terduga akibat scraping/abuse endpoint portal + perbaikan keamanan krusial |
| **C3** | **Evaluasi `PDO::ATTR_PERSISTENT` vs `max_user_connections` Hostinger & Pemisahan User MySQL / Upgrade Infrastruktur** | Di shared hosting Hostinger, `PDO::ATTR_PERSISTENT` berisiko memicu *Too many connections* jika jumlah worker `lsphp` paralel melampaui `max_user_connections`. Jika domain masih berbagi user MySQL dengan WordPress (`wp-content/`), memisahkan user MySQL atau memigrasikan `api/` ke VPS/Cloud menghilangkan limit 500/jam secara permanen setelah pemborosan A & B dibereskan. | Menentukan stabilitas jangka panjang & batas plafon koneksi |

---

## 4. Pertanyaan Terbuka (Hanya Bisa Dijawab dari Log Produksi & MySQL Hostinger)

Karena audit ini **murni analisis kode sumber**, hal-hal berikut wajib diverifikasi langsung di server/hPanel Hostinger sebelum atau bersamaan dengan implementasi:

1. **Komposisi hit aktual per jam di `access_log` LiteSpeed/Apache produksi:**
   - Berapa persentase request per jam ke: (a) rute 404/scanner (`/wp-login.php`, `/xmlrpc.php`, `/news/*` tidak valid), (b) crawler SEO & AI (`Googlebot`, `GPTBot`, `ClaudeBot`, `AhrefsBot`, `SemrushBot`), (c) halaman publik manusia (`/` vs halaman lain), dan (d) endpoint `/api/portal/*`?
2. **Efektivitas aktual `PDO::ATTR_PERSISTENT => true` pada `lsphp` Hostinger:**
   - Cek metrik MySQL `SHOW GLOBAL STATUS LIKE 'Connections';` dan `SHOW GLOBAL STATUS LIKE 'Aborted_connects';` selama 1 jam, lalu bandingkan dengan jumlah total request `/api/*` di `access_log` pada jam yang sama — berapa rasio koneksi baru vs total request (untuk mengetahui seberapa cepat worker `lsphp` di-recycle)?
   - Berapa nilai **`max_user_connections`** (koneksi konkuren simultan) pada paket Hostinger saat ini, dan apakah sejak `PDO::ATTR_PERSISTENT` diaktifkan pernah muncul error `SQLSTATE[HY000] [1203] User ... already has more than 'max_user_connections' active connections` di `api/storage/logs/laravel.log`?
3. **Nilai aktual `SESSION_DRIVER`, `CACHE_STORE`, dan `QUEUE_CONNECTION` di `public_html/api/.env` produksi** serta apakah ukuran tabel `sessions` dan `cache` di MySQL produksi terus membesar (tanda keduanya aktif memakai MySQL).
4. **Apakah ada aplikasi/cron lain yang berbagi `DB_USERNAME` MySQL yang sama di akun Hostinger:**
   - Apakah instalasi WordPress (terindikasi dari URL `/wp-content/uploads/...`) masih memiliki `wp-config.php` aktif dengan `DB_USER` yang sama, atau ada subdomain/cron job lain yang ikut memakan jatah `max_connections_per_hour = 500`?
5. **Jumlah staf portal simultan & pola pemakaian riil:**
   - Berapa banyak admin/CS yang membuka `/portal` secara bersamaan di jam sibuk (08.00–17.00 WIB), dan halaman portal mana yang paling banyak menghasilkan hit di `access_log` (`/portal/whatsapp`, `/ai/leads`, `/vehicle-sales`, atau `/portal/bookings`)?
6. **Apakah LiteSpeed Cache / Cloudflare aktif di depan `cssunmotor.com`:**
   - Cek header respons aktual di browser (`x-litespeed-cache`, `cf-cache-status`) untuk memastikan apakah `Cache-Control: no-store` di `public/.htaccess:55` saat ini memaksa seluruh trafik HTML/SEO melewati CDN/cache langsung ke PHP & MySQL.
