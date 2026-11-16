<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Article;

class ArticleSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $articles = [
            [
                'id' => 1,
                'slug' => 'peluncuran-new-xforce-hybrid-2026',
                'category' => 'Rilis Unit Baru',
                'category_theme' => 'red',
                'title' => 'Peluncuran New XForce Hybrid 2026: Efisiensi Maksimal Tanpa Kompromi Ketangguhan',
                'date' => '14 Oktober 2026',
                'read_time' => '3 mnt baca',
                'image_url' => 'https://bewhy.id/wp-content/uploads/url_6ab0a0771891e7.52336063.webp',
                'summary' => 'Mitsubishi Sun Margahayu secara resmi membuka pemesanan New XForce Hybrid 2026 dengan teknologi pintar 4 mode berkendara adaptif dan konsumsi bahan bakar hingga 24,5 km/liter.',
                'author' => 'Divisi Produk & Komersial',
                'author_role' => 'Product Specialist Mitsubishi Sun Star Prima Motor',
                'is_highlight' => true,
                'highlight_badge' => 'RILIS UTAMA',
                'full_content' => 'New XForce Hybrid 2026 resmi diperkenalkan sebagai jawaban atas kebutuhan mobilitas perkotaan yang tangguh, hemat bahan bakar, dan sarat fitur keselamatan mutakhir. Dilengkapi mesin hybrid generasi terbaru, sistem audio premium, serta interior mewah yang lapang, unit ini siap memberikan pengalaman berkendara kelas atas bagi keluarga Indonesia. Seluruh pemesanan unit di Mitsubishi Sun Margahayu mendapatkan prioritas alokasi unit, garansi baterai hybrid hingga 8 tahun, dan gratis biaya jasa perawatan berkala hingga 50.000 KM.',
                'paragraphs' => [
                    'Menjawab antusiasme masyarakat perkotaan terhadap kendaraan ramah lingkungan yang bertenaga, PT Sun Star Prima Motor Margahayu secara resmi memperkenalkan New Mitsubishi XForce Hybrid 2026. Kehadiran unit terbaru ini menjadi tonggak penting dalam portofolio elektrifikasi Mitsubishi di segmen compact SUV, memadukan efisiensi konsumsi bahan bakar luar biasa dengan DNA ketangguhan yang telah teruji puluhan tahun.',
                    'Jantung pacu New XForce Hybrid dibekali mesin bensin 1.5L Atkinson Cycle generasi terbaru yang dipadukan secara harmonis dengan motor listrik bertenaga tinggi dan baterai lithium-ion berkapasitas padat. Kombinasi ini menghasilkan akselerasi instan yang senyap sekaligus mencatatkan konsumsi bahan bakar impresif hingga 24,5 km/liter pada pengujian rute kombinasi.',
                    'Satu keunggulan istimewa yang membedakan XForce Hybrid adalah tersedianya 4 Mode Berkendara Adaptif: Normal, Wet, Gravel, dan Mud. Mode Wet secara spesifik dikembangkan berdasarkan riset mendalam kontur jalanan basah dan genangan air khas iklim tropis Indonesia, memberikan stabilitas kemudi dan cengkeraman roda yang presisi tanpa gejala selip.',
                    'Kenyamanan di dalam kabin semakin disempurnakan dengan kehadiran sistem audio Dynamic Sound Yamaha Premium 8-speaker, layar sentuh infotainment 12,3 inci dengan konektivitas Apple CarPlay & Android Auto nirkabel, serta dual-zone auto climate control dengan teknologi penjernih udara NanoeX.',
                    'Bagi para pelanggan setia di wilayah Bekasi dan sekitarnya, dealer kami membuka program khusus masa peluncuran mencakup DP ringan mulai 15%, bunga 0% hingga 2 tahun, gratis jasa servis berkala serta suku cadang sampai 50.000 KM atau 4 tahun, serta garansi resmi baterai hybrid selama 8 tahun atau 160.000 KM.'
                ],
                'expert_quote' => 'New XForce Hybrid membuktikan bahwa efisiensi bahan bakar ramah lingkungan tidak harus mengorbankan kenyamanan suspensi dan ketangguhan jelajah khas SUV Mitsubishi.',
                'highlights' => [
                    'Konsumsi bahan bakar efisien hingga 24,5 km/liter pada rute kombinasi',
                    '4 Mode berkendara adaptif: Normal, Wet, Gravel, dan Mud',
                    'Garansi baterai resmi pabrikan 8 tahun atau 160.000 KM',
                    'Gratis biaya jasa servis dan suku cadang orisinal hingga 50.000 KM'
                ],
                'tags' => ['New XForce Hybrid', 'SUV Hybrid', 'Mitsubishi Motors', 'Promo Mobil Baru', 'Garansi Baterai', 'Bekasi Timur'],
                'status' => 'published',
                'views_count' => 380,
                'likes_count' => 42
            ],
            [
                'id' => 2,
                'slug' => 'panduan-servis-berkala-10000-km',
                'category' => 'Tips & Perawatan',
                'category_theme' => 'yellow',
                'title' => 'Panduan Servis Berkala 10.000 KM: Komponen Wajib Dicek Agar Garansi Sah',
                'date' => '09 Oktober 2026',
                'read_time' => '4 mnt baca',
                'image_url' => 'https://bewhy.id/wp-content/uploads/url_6acf19882a3111.91793750.jpg',
                'summary' => 'Ketahui titik-titik krusial yang wajib diperiksa teknisi bersertifikat mulai dari kampas rem, rotasi ban presisi, hingga verifikasi oli berbarcode resmi pabrik.',
                'author' => 'Tim Bengkel & Purnajual',
                'author_role' => 'Chief Service Advisor Mitsubishi Sun Margahayu',
                'is_highlight' => false,
                'highlight_badge' => 'TIPS TEKNIS',
                'full_content' => 'Servis berkala pada interval 10.000 KM merupakan tahapan fundamental dalam menjaga keandalan kendaraan Anda. Tim mekanik resmi Mitsubishi Sun Margahayu menerapkan protokol 35 titik inspeksi standar internasional: pembersihan sistem pengereman, rotasi ban, pengecekan komputer diagnosa OBD-II, dan pengisian pelumas asli bergaransi pabrik. Riwayat servis resmi yang tercatat rapi di sistem kami memastikan seluruh hak klaim garansi Anda tetap terlindungi tanpa risiko penolakan.',
                'paragraphs' => [
                    'Memasuki jarak tempuh 10.000 KM atau 6 bulan pertama kepemilikan, kendaraan telah melewati masa penyesuaian awal berbagai komponen mekanikal. Servis berkala pada fase ini bukan sekadar rutinitas penggantian oli mesin, melainkan pemeriksaan preventif menyeluruh untuk memastikan seluruh sistem mekanik dan kelistrikan bekerja sinkron.',
                    'Di bengkel resmi Mitsubishi Sun Star Prima Motor Margahayu, prosedur servis berkala 10.000 KM menerapkan protokol 35 titik inspeksi berstandar APM. Teknisi bersertifikat kami memeriksa kekencangan baut sasis dengan kunci torsi presisi, membersihkan kanvas dan piringan cakram rem, memeriksa level fluida pendingin radiator, serta melakukan rotasi ban 4 roda guna mencegah keausan tapak tidak merata.',
                    'Satu aspek krusial yang sering diabaikan adalah pentingnya riwayat servis digital. Seluruh pengerjaan servis resmi di dealer kami terdata otomatis ke server nasional Mitsubishi Motors. Data servis lengkap ini menjadi syarat mutlak keabsahan garansi pabrik jika di kemudian hari dibutuhkan klaim pergantian suku cadang.',
                    'Kami mengimbau para pemilik unit untuk selalu menjadwalkan booking servis melalui aplikasi atau WhatsApp resmi dealer guna menghindari antrean dan menikmati fasilitas ruang tunggu berstandar H.O.M.E selagi kendaraan diperiksa.'
                ],
                'expert_quote' => 'Servis berkala di bengkel resmi adalah investasi terbaik menjaga nilai jual kembali kendaraan Anda dan melindungi hak klaim garansi pabrikan.',
                'highlights' => [
                    'Protokol 35 titik inspeksi keselamatan mekanik dan komputer diagnosa',
                    'Jaminan 100% suku cadang asli berbarcode resmi pabrikan',
                    'Riwayat servis otomatis tercatat di data terpadu nasional',
                    'Pembersihan sistem rem dan rotasi ban presisi 4 roda'
                ],
                'tags' => ['Servis Berkala', 'Perawatan Mobil', 'Garansi Resmi', 'Bengkel Mitsubishi', 'Tips Otomotif', '10.000 KM'],
                'status' => 'published',
                'views_count' => 295,
                'likes_count' => 31
            ],
            [
                'id' => 3,
                'slug' => 'waspada-penipuan-pembayaran-dealer',
                'category' => 'Edukasi & Keamanan',
                'category_theme' => 'red',
                'title' => 'Waspada Penipuan Pembayaran: 4 Standar Rekening Virtual Sah PT Sun Star Prima Motor',
                'date' => '03 Oktober 2026',
                'read_time' => '5 mnt baca',
                'image_url' => 'https://bewhy.id/wp-content/uploads/url_6acf48c9b8f122.20055577.webp',
                'summary' => 'Pelajari aturan keamanan transaksi resmi agar terhindar dari modus transfer ke rekening pribadi perorangan. Kenali nama rekening sah atas nama perusahaan.',
                'author' => 'Divisi Kepatuhan & Anti-Fraud',
                'author_role' => 'Compliance Officer PT Sun Star Prima Motor',
                'is_highlight' => true,
                'highlight_badge' => 'PANDUAN KEAMANAN',
                'full_content' => 'Komitmen transparansi Mitsubishi Sun Margahayu mewajibkan seluruh pembayaran transaksi unit baru, uang muka (DP), maupun perbaikan servis disalurkan hanya melalui Virtual Account atau Rekening Bank Resmi atas nama PT Sun Star Prima Motor (BCA 3425419999). Staf dan konsultan penjualan kami dilarang keras menerima transfer rekening pribadi maupun pembayaran tunai tanpa kwitansi resmi bercap basah kantor. Verifikasi selalu status staf dan rekening sah sebelum melakukan transaksi.',
                'paragraphs' => [
                    'Seiring meningkatnya volume transaksi otomotif secara daring, modus kejahatan rekayasa sosial yang mengatasnamakan konsultan sales dealer kian marak terjadi. Pelaku kerap menjanjikan diskon ekstra atau alokasi unit cepat dengan syarat calon pembeli mentransfer dana tanda jadi ke nomor rekening pribadi perorangan.',
                    'PT Sun Star Prima Motor Margahayu menegaskan dengan tegas bahwa seluruh proses penerimaan pembayaran uang muka (DP), pelunasan unit, maupun biaya perbaikan bengkel HANYA disalurkan melalui Rekening Giro Resmi dan Virtual Account atas nama entitas perusahaan: PT SUN STAR PRIMA MOTOR (Rekening BCA 3425419999).',
                    'Seluruh staf, konsultan penjualan (sales executive), dan pimpinan divisi kami dilarang keras menerima transfer dana ke rekening pribadi atas nama apapun, atau menerima pembayaran tunai di luar loket kasir resmi dealer yang menerbitkan kwitansi resmi bercap basah.',
                    'Sebelum melakukan transfer dana, calon konsumen diwajibkan memeriksa nama penerima pada layar ATM atau aplikasi mobile banking. Pastikan nama penerima tertulis jelas atas nama PT SUN STAR PRIMA MOTOR, bukan nama perorangan atau singkatan yang mencurigakan.',
                    'Jika Anda menerima instruksi transfer mencurigakan dari nomor tidak dikenal yang mengaku staf kami, segera hubungi saluran hotline verifikasi 24 jam via WhatsApp resmi dealer untuk konfirmasi instan sebelum dana dipindahkan.'
                ],
                'expert_quote' => 'Transparansi transaksi adalah fondasi rasa aman konsumen. Kami tidak pernah menoleransi pembayaran ke rekening selain atas nama sah PT Sun Star Prima Motor.',
                'highlights' => [
                    'Rekening sah penerimaan hanya atas nama PT Sun Star Prima Motor (BCA 3425419999)',
                    'Dilarang mentransfer dana ke rekening pribadi perorangan staf sales',
                    'Pembayaran tunai hanya sah di kasir resmi dengan bukti kwitansi bercap basah',
                    'Hotline verifikasi 24 jam siap mengonfirmasi status rekening dan staf sales'
                ],
                'tags' => ['Keamanan Transaksi', 'Virtual Account Resmi', 'Anti Fraud', 'Rekening Resmi Perusahaan', 'BCA 3425419999', 'Tips Konsumen'],
                'status' => 'published',
                'views_count' => 450,
                'likes_count' => 58
            ],
            [
                'id' => 4,
                'slug' => 'standar-hospitalitas-home-dealer',
                'category' => 'Standar Layanan',
                'category_theme' => 'yellow',
                'title' => 'Standar Hospitalitas H.O.M.E: Ruang Tunggu Cafe, Kids Zone, dan Transparansi Perawatan',
                'date' => '28 September 2026',
                'read_time' => '4 mnt baca',
                'image_url' => 'https://cssunmotor.com/wp-content/uploads/asset_6afa8f5d300c89.28344036.webp',
                'summary' => 'Konsep baru dealer Sun Margahayu menghadirkan pengalaman servis tanpa jenuh dengan free flow cafe, puluhan board game, arena bermain anak, dan live monitor pengerjaan.',
                'author' => 'Customer Experience Manager',
                'author_role' => 'Head of Customer Relations Mitsubishi Sun Margahayu',
                'is_highlight' => true,
                'highlight_badge' => 'FASILITAS DEALER',
                'full_content' => 'Penerapan standar keramahan H.O.M.E (Hospitality, One Service Standard, Memorable Experience, dan Empathy) di Mitsubishi Sun Margahayu mengubah total ruang tunggu bengkel konvensional. Pengunjung kini dapat menikmati racikan kopi hangat dari barista, fasilitas playground terawat untuk buah hati, ruang rileks bean bag, hingga monitor CCTV yang menayangkan tahapan perbaikan mobil secara terbuka dan jujur.',
                'paragraphs' => [
                    'Bagi sebagian besar pemilik mobil, menunggu pengerjaan servis berkala di bengkel kerap dianggap membosankan dan menyita waktu produktif. Menjawab kegelisahan tersebut, Mitsubishi Sun Star Prima Motor Margahayu meluncurkan transformasi fasilitas menyeluruh berlandaskan pilar filosofi H.O.M.E: Hospitality, One Service Standard, Memorable Experience, dan Empathy.',
                    'Area tunggu lantai satu kini bertransformasi menjadi lounge modern bernuansa cafe premium. Pelanggan dapat menikmati aneka seduhan kopi nusantara, cokelat hangat, dan teh herbal secara gratis dari barista kami, ditemani koneksi WiFi berkecepatan tinggi serta colokan pengisian daya di setiap meja sofa.',
                    'Bagi keluarga yang membawa anak-anak, fasilitas Playground Kids Zone menyediakan matras empuk peredam benturan, mandi bola berstandar food-grade higienis, serta aneka board game edukatif untuk melatih motorik si kecil di bawah pengawasan nyaman dari kursi tunggu orang tua.',
                    'Yang tidak kalah penting, transparansi pengerjaan bengkel diwujudkan melalui layar monitor CCTV terintegrasi di ruang tunggu. Anda dapat memantau setiap tahapan mekanik memeriksa dan mengganti komponen mobil Anda secara langsung tanpa keraguan.'
                ],
                'expert_quote' => 'Ruang tunggu bengkel bukan lagi tempat menghitung menit, melainkan ruang produktif dan santai yang memberi rasa tenang bagi seluruh anggota keluarga.',
                'highlights' => [
                    'Lounge cafe gratis dengan aneka seduhan barista dan koneksi internet cepat',
                    'Kids Zone aman berlantai busa higienis dan koleksi puluhan board game',
                    'Monitor CCTV langsung untuk transparansi proses pengerjaan servis',
                    'Ruang istirahat khusus bean bag untuk rehat yang tenang'
                ],
                'tags' => ['Fasilitas Dealer', 'Standar H.O.M.E', 'Cafe Dealer', 'Kids Zone', 'CCTV Bengkel', 'Sun Margahayu'],
                'status' => 'published',
                'views_count' => 312,
                'likes_count' => 39
            ],
            [
                'id' => 5,
                'slug' => 'armada-quick-emergency-service-24-jam',
                'category' => 'Tips & Perawatan',
                'category_theme' => 'red',
                'title' => 'Armada Quick Emergency Service 24 Jam: Siaga Tanggap Darurat di Wilayah Bekasi',
                'date' => '22 September 2026',
                'read_time' => '3 mnt baca',
                'image_url' => 'https://bewhy.id/wp-content/uploads/asset_6acd9f9871bb30.63851080.jpeg',
                'summary' => 'Layanan Service on Road modern dan teknisi reaksi cepat siap membantu kendala darurat aki, ban bocor, atau kendala mesin di area Bekasi dan sekitarnya.',
                'author' => 'Unit Tanggap Darurat SOS',
                'author_role' => 'Coordinator Quick Emergency Response Team',
                'is_highlight' => false,
                'highlight_badge' => 'LAYANAN DARURAT',
                'full_content' => 'Layanan darurat Mitsubishi Sun Margahayu kini diperkuat tim Service on Road tanggap darurat dan tim mekanik patroli motor. Cukup hubungi hotline darurat atau aktifkan formulir Service on Road di website, tim terdekat segera meluncur ke lokasi Anda dengan target tiba di bawah 45 menit untuk seluruh cakupan area Bekasi.',
                'paragraphs' => [
                    'Kendala darurat di tengah jalan seperti ban bocor, aki drop, atau masalah kelistrikan mendadak dapat menimpa siapa saja, terutama saat perjalanan malam hari atau di tengah cuaca ekstrem. Untuk menjamin ketenangan berkendara para pemilik kendaraan Mitsubishi, armada Quick Emergency Service kami siap bersiaga 24 jam sehari, 7 hari seminggu.',
                    'Layanan Service on Road kami didukung oleh teknisi tersertifikasi standar pabrikan Mitsubishi Motors dengan peralatan diagnostik portabel lengkap. Penanganan darurat langsung dilakukan di lokasi tanpa perlu khawatir akan risiko prosedur penanganan yang keliru.',
                    'Selain unit Service on Road, tim reaksi cepat kami mengerahkan mekanik berperlengkapan lengkap untuk mengatasi kendala ringan di lokasi, seperti jump-start aki dengan baterai booster portabel, penggantian ban cadangan, dan pengisian bahan bakar darurat di jalur padat lalu lintas.',
                    'Layanan ini dapat diakses dengan mudah cukup dengan menekan tombol SOS Darurat pada website resmi kami atau menghubungi hotline customer care 24 jam.'
                ],
                'expert_quote' => 'Kecepatan respon dan keamanan unit adalah prioritas mutlak tim siaga darurat kami di setiap panggilan bantuan.',
                'highlights' => [
                    'Layanan Service on Road resmi aman dengan teknisi bersertifikasi MMKSI',
                    'Unit reaksi cepat motor untuk jump-start aki dan ganti ban serep di tempat',
                    'Waktu respon cepat dengan estimasi tiba di bawah 45 menit di wilayah Bekasi',
                    'Siaga 24 jam setiap hari termasuk akhir pekan dan libur nasional'
                ],
                'tags' => ['Layanan Darurat', 'Service on Road', 'Aki Drop', 'Ganti Ban Serep', 'Bantuan 24 Jam', 'Bekasi'],
                'status' => 'published',
                'views_count' => 267,
                'likes_count' => 28
            ],
            [
                'id' => 6,
                'slug' => 'program-pengecekan-15-titik-gratis',
                'category' => 'Promo & Program',
                'category_theme' => 'yellow',
                'title' => 'Program Pengecekan 15 Titik Gratis Menjelang Musim Liburan Panjang',
                'date' => '16 September 2026',
                'read_time' => '3 mnt baca',
                'image_url' => 'https://bewhy.id/wp-content/uploads/asset_6acd9f987255d1.93011250.jpeg',
                'summary' => 'Pastikan mobil kesayangan Anda prima sebelum menempuh rute jarak jauh dengan general check up gratis meliputi aki, rem, pendingin kabin, dan fluida mesin.',
                'author' => 'Service Advisor Coordinator',
                'author_role' => 'Head of Aftersales Program Mitsubishi Sun Margahayu',
                'is_highlight' => false,
                'highlight_badge' => 'PROMO KHUSUS',
                'full_content' => 'Menyambut musim liburan, bengkel resmi kami membuka kuota 50 kendaraan per hari untuk inspeksi keselamatan gratis 15 titik. Program ini bertujuan memastikan kondisi sistem rem, tekanan ban, oli transmisi, serta performa pendingin AC bekerja optimal sebelum Anda memulai perjalanan jauh bersama keluarga.',
                'paragraphs' => [
                    'Perjalanan liburan jarak jauh menuntut kondisi kendaraan yang prima agar seluruh keluarga dapat menikmati momen kebersamaan tanpa cemas akan kendala mogok di jalan tol. Menyambut musim liburan mendatang, Mitsubishi Sun Margahayu menghadirkan program khusus Inspeksi Keselamatan 15 Titik Bebas Biaya.',
                    'Program ini mencakup pemeriksaan menyeluruh pada sektor krusial: ketebalan kampas rem, kondisi piringan cakram, kesehatan voltase aki, level oli mesin dan minyak rem, kondisi wiper blade, elastisitas tali kipas (v-belt), serta efisiensi hembusan pendingin udara (AC).',
                    'Setiap pelanggan yang mengikuti program ini akan menerima lembar hasil diagnosa digital yang dikirimkan langsung ke nomor WhatsApp, memuat catatan rekomendasi teknisi secara transparan dan tanpa pemaksaan penggantian suku cadang.',
                    'Khusus bagi pemilik yang memilih melakukan peremajaan komponen selama program berlangsung, dealer menyediakan diskon 10% untuk oli resmi Mitsubishi Motors Genuine Oil (MMGO) dan filter oli orisinal.'
                ],
                'expert_quote' => 'Pencegahan selalu lebih baik daripada perbaikan di tengah jalan. Pastikan kendaraan dalam kondisi puncak sebelum menempuh rute jarak jauh.',
                'highlights' => [
                    'Inspeksi keselamatan komprehensif 15 titik tanpa biaya jasa',
                    'Laporan diagnosa kondisi komponen dikirim langsung ke WhatsApp',
                    'Diskon spesial 10% untuk oli mesin orisinal MMGO dan filter',
                    'Kuota 50 kendaraan per hari dengan reservasi terlebih dahulu'
                ],
                'tags' => ['Promo Servis', 'Inspeksi 15 Titik Gratis', 'Oli MMGO', 'Liburan Aman', 'Perawatan Mesin'],
                'status' => 'published',
                'views_count' => 389,
                'likes_count' => 45
            ],
            [
                'id' => 7,
                'slug' => 'edukasi-pembelian-unit-dealer-resmi',
                'category' => 'Edukasi & Keamanan',
                'category_theme' => 'red',
                'title' => 'Edukasi Pembelian Unit: Keuntungan Memilih Dealer Resmi Mitsubishi Sun Star Prima Motor',
                'date' => '10 September 2026',
                'read_time' => '4 mnt baca',
                'image_url' => 'https://bewhy.id/wp-content/uploads/asset_6acd9f98733817.96712561.jpeg',
                'summary' => 'Simak jaminan legalitas faktur kendaraan resmi, pengurusan STNK transparan, serta kepastian unit baru bergaransi resmi langsung dari APM Mitsubishi Motors.',
                'author' => 'Divisi Legalitas & Administrasi',
                'author_role' => 'Customer Compliance Supervisor PT Sun Star Prima Motor',
                'is_highlight' => false,
                'highlight_badge' => 'EDUKASI RESMI',
                'full_content' => 'Membeli mobil baru melalui dealer resmi Sun Star Prima Motor memberikan kepastian dokumen hukum yang valid, faktur pembelian langsung dari pabrikan, dan kemudahan proses administrasi plat nomor. Pemilik juga memperoleh garansi nasional penuh yang diakui di seluruh jaringan bengkel resmi se-Indonesia.',
                'paragraphs' => [
                    'Membeli mobil baru adalah keputusan finansial penting yang membutuhkan kepastian hukum dan perlindungan purnajual jangka panjang. Memilih bertransaksi langsung melalui jaringan dealer resmi 3S (Sales, Service, Spare Parts) PT Sun Star Prima Motor memberikan perlindungan penuh sejak proses pemesanan hingga penyerahan kunci.',
                    'Setiap unit kendaraan yang keluar dari dealer kami dijamin langsung oleh APM PT Mitsubishi Motors Krama Yudha Sales Indonesia (MMKSI) dengan faktur legalitas resmi pabrik, memastikan keabsahan nomor rangka (VIN) dan nomor mesin saat pengurusan BPKB serta STNK di Samsat.',
                    'Selain jaminan administrasi, pembeli memperoleh hak buku garansi resmi dan paket Smart Package yang menggratiskan biaya jasa serta suku cadang berkala hingga 50.000 KM atau 4 tahun di seluruh bengkel resmi se-Indonesia.',
                    'Tim konsultan penjualan kami juga mendampingi pemilihan skema pembiayaan (leasing) rekanan terdaftar OJK dengan transparansi suku bunga dan proses kredit yang akuntabel.'
                ],
                'expert_quote' => 'Membeli di dealer resmi adalah jaminan rasa tenang: dokumen sah, garansi nasional terlindungi, dan perawatan purnajual terpercaya seumur hidup kendaraan.',
                'highlights' => [
                    'Jaminan keabsahan faktur kendaraan resmi dari APM',
                    'Paket servis gratis berkala dan suku cadang orisinal hingga 50.000 KM',
                    'Garansi mesin dan kelistrikan diakui di seluruh bengkel resmi se-Indonesia',
                    'Skema pembiayaan transparan bekerjasama dengan leasing terdaftar OJK'
                ],
                'tags' => ['Dealer Resmi', 'Legalitas Faktur', 'Smart Package', 'Garansi Nasional', 'Mobil Baru'],
                'status' => 'published',
                'views_count' => 278,
                'likes_count' => 34
            ],
            [
                'id' => 8,
                'slug' => 'pembaruan-fasilitas-body-paint-water-based',
                'category' => 'Tips & Perawatan',
                'category_theme' => 'yellow',
                'title' => 'Pembaruan Fasilitas Body & Paint: Ruang Oven Berstandar Ramah Lingkungan Water-Based',
                'date' => '02 September 2026',
                'read_time' => '5 mnt baca',
                'image_url' => 'https://bewhy.id/wp-content/uploads/asset_6acd9f98722822.51908344.jpeg',
                'summary' => 'Pengecatan ulang bodi mobil kini menggunakan formulasi cat water-based berkualitas tinggi dengan garansi kilap sempurna dan hasil presisi seperti baru keluar dari pabrik.',
                'author' => 'Kepala Workshop Body & Paint',
                'author_role' => 'Master Painter & Body Repair Specialist Mitsubishi Sun Margahayu',
                'is_highlight' => false,
                'highlight_badge' => 'BENGKEL BODI',
                'full_content' => 'Fasilitas bengkel bodi dan cat Mitsubishi Sun Margahayu kini telah mengadopsi bilik oven bertekanan positif dengan teknologi cat water-based ramah lingkungan. Formulasi warna ditentukan melalui computerized color matching yang menjamin akurasi 99,8% sesuai kode warna orisinal kendaraan Anda.',
                'paragraphs' => [
                    'Goresan pada bodi kendaraan akibat gesekan di jalan atau insiden kecil tidak hanya mengurangi estetika mobil, namun juga berisiko menimbulkan karat jika lapisan pelindung plat logam terbuka. Memperbaiki bodi kendaraan di bengkel non-resmi seringkali menghasilkan warna belang dan kilau cat yang cepat pudar.',
                    'Untuk memberikan hasil perbaikan sempurna seperti baru keluar dari pabrik, fasilitas Body & Paint Mitsubishi Sun Star Prima Motor Margahayu kini telah memperbarui seluruh ruang oven menggunakan teknologi pengecatan bertekanan positif dan formulasi cat water-based ramah lingkungan.',
                    'Proses pencocokan warna dilakukan menggunakan perangkat Computerized Spectrophotometer Color Matching yang membaca kode formula warna pabrikan dengan akurasi 99,8%. Ruang oven steril bebas partikel debu menjamin hasil akhir permukaan cat halus merata tanpa bintik atau gelembung udara.',
                    'Setiap hasil pengerjaan bodi dan cat di dealer kami dilindungi sertifikat garansi pengerjaan hingga 6 bulan penuh, serta didukung kerjasama klaim langsung dengan berbagai perusahaan asuransi terkemuka di Indonesia.'
                ],
                'expert_quote' => 'Dengan teknologi cat water-based dan oven bertekanan positif, kilau mobil kesayangan Anda kembali presisi seperti saat pertama kali dikirim dari pabrik.',
                'highlights' => [
                    'Computerized color matching presisi tinggi akurat 99,8%',
                    'Bilik oven steril bertekanan positif bebas partikel debu',
                    'Formulasi cat water-based ramah lingkungan berdaya kilau tahan lama',
                    'Garansi pengerjaan cat 6 bulan dan rekanan asuransi terpercaya'
                ],
                'tags' => ['Body & Paint', 'Bengkel Bodi', 'Cat Water-Based', 'Oven Steril', 'Klaim Asuransi', 'Garansi Cat'],
                'status' => 'published',
                'views_count' => 345,
                'likes_count' => 41
            ]
        ];

        foreach ($articles as $art) {
            Article::updateOrCreate(
                ['slug' => $art['slug']],
                $art
            );
        }
    }
}
