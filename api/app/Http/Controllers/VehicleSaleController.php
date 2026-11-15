<?php

namespace App\Http\Controllers;

use App\Models\VehicleSale;
use App\Models\VehicleSaleStatusLog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Carbon\Carbon;

class VehicleSaleController extends Controller
{
    private function parseFlexibleDate($val): ?string
    {
        if ($val === null || $val === '' || $val === '-') {
            return null;
        }

        if (is_numeric($val)) {
            $num = (float) $val;
            if ($num > 10000 && $num < 100000) {
                $unixTimestamp = ($num - 25569) * 86400;
                return gmdate('Y-m-d', (int) round($unixTimestamp));
            }
        }

        $str = trim((string) $val);
        if ($str === '' || $str === '-' || $str === '0000-00-00') {
            return null;
        }

        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $str)) {
            return $str;
        }

        if (preg_match('/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/', $str, $m)) {
            $d = (int) $m[1];
            $mo = (int) $m[2];
            $y = (int) $m[3];
            if ($mo > 12 && $d <= 12) {
                [$d, $mo] = [$mo, $d];
            }
            if (checkdate($mo, $d, $y)) {
                return sprintf('%04d-%02d-%02d', $y, $mo, $d);
            }
        }

        try {
            return Carbon::parse($str)->format('Y-m-d');
        } catch (\Throwable $e) {
            return null;
        }
    }

    public static function resolveVehicleType(string $noRangka): string
    {
        $clean = strtoupper(trim($noRangka));
        if (str_starts_with($clean, 'MH')) {
            return 'Commercial Vehicle';
        }
        return 'Passenger Car';
    }

    public function index(Request $request)
    {
        $mode = strtolower(trim((string) $request->query('mode', 'warranty')));
        $statusProses = $request->query('status_proses', $mode === 'survey' ? 'PKT' : 'PDI');
        $type = $request->query('type', 'all');
        $search = trim((string) $request->query('search', ''));
        $spv = trim((string) $request->query('spv', ''));
        $month = trim((string) $request->query('month', ''));
        $filterBelum = $request->query('filter_belum', '0') === '1';

        $query = VehicleSale::query();

        if ($mode === 'survey') {
            // Di halaman Sales Survey hanya tampilkan data yang sudah PKT
            $query->where('status_proses', 'PKT');

            if ($search !== '') {
                $query->where(function ($q) use ($search) {
                    $q->where('nama', 'like', "%{$search}%")
                      ->orWhere('no_rangka', 'like', "%{$search}%")
                      ->orWhere('no_mesin', 'like', "%{$search}%")
                      ->orWhere('phone', 'like', "%{$search}%")
                      ->orWhere('kendaraan', 'like', "%{$search}%")
                      ->orWhere('salesman', 'like', "%{$search}%")
                      ->orWhere('spv', 'like', "%{$search}%")
                      ->orWhere('stnk', 'like', "%{$search}%");
                });
            } elseif ($filterBelum) {
                $query->where(function ($q) {
                    $q->whereNull('status_follow_up')
                      ->orWhereIn('status_follow_up', [
                          'PERLU FOLLOW UP',
                          'SURVEY WA',
                          'SURVEY_WA',
                          'TIDAK DIANGKAT',
                          'PERJANJIAN',
                          'DITOLAK/REJECT',
                      ]);
                });
            } elseif ($month !== '' && preg_match('/^\d{4}-\d{2}$/', $month)) {
                $query->where(function ($q) use ($month) {
                    $q->where('pkt_date', 'like', "{$month}%")
                      ->orWhere(function ($q2) use ($month) {
                          $q2->whereNull('pkt_date')->where('pdi_date', 'like', "{$month}%");
                      });
                });
            }
        } else {
            // Mode Cek Aktifasi Garansi:
            // Saat tidak mencari data -> hanya tampilkan PDI (PKT disembunyikan).
            // Saat mencari data -> tampilkan PDI maupun PKT yang cocok!
            if ($search === '' && $statusProses !== '' && strtolower($statusProses) !== 'all') {
                $query->where('status_proses', $statusProses);
            }

            if ($search !== '') {
                $query->where(function ($q) use ($search) {
                    $q->where('nama', 'like', "%{$search}%")
                      ->orWhere('no_rangka', 'like', "%{$search}%")
                      ->orWhere('no_mesin', 'like', "%{$search}%")
                      ->orWhere('phone', 'like', "%{$search}%")
                      ->orWhere('kendaraan', 'like', "%{$search}%")
                      ->orWhere('salesman', 'like', "%{$search}%")
                      ->orWhere('spv', 'like', "%{$search}%")
                      ->orWhere('stnk', 'like', "%{$search}%");
                });
            }
        }

        if ($type !== '' && strtolower($type) !== 'all') {
            $query->where('type', $type);
        }

        if ($spv !== '' && strtolower($spv) !== 'all') {
            $query->where('spv', $spv);
        }

        if ($mode === 'survey') {
            // Urutkan yang PERLU FOLLOW UP / SURVEY WA ke atas, lalu berdasarkan pkt_date terbaru
            $items = $query
                ->orderByRaw("CASE WHEN status_follow_up IS NULL OR status_follow_up IN ('PERLU FOLLOW UP', 'SURVEY WA', 'SURVEY_WA') THEN 0 ELSE 1 END ASC")
                ->orderByRaw('CASE WHEN pkt_date IS NULL THEN 1 ELSE 0 END ASC')
                ->orderBy('pkt_date', 'desc')
                ->orderBy('id', 'desc')
                ->get();
        } else {
            $items = $query
                ->orderByRaw("CASE WHEN status_proses = 'PDI' THEN 0 ELSE 1 END ASC")
                ->orderByRaw('CASE WHEN pdi_date IS NULL THEN 1 ELSE 0 END ASC')
                ->orderBy('pdi_date', 'asc')
                ->orderBy('id', 'asc')
                ->get();
        }

        $totalCount = VehicleSale::count();
        $pdiCount = VehicleSale::where('status_proses', 'PDI')->count();
        $pktCount = VehicleSale::where('status_proses', 'PKT')->count();
        $pcCount = VehicleSale::where('type', 'Passenger Car')->count();
        $cvCount = VehicleSale::where('type', 'Commercial Vehicle')->count();
        $pcPdiCount = VehicleSale::where('status_proses', 'PDI')->where('type', 'Passenger Car')->count();
        $cvPdiCount = VehicleSale::where('status_proses', 'PDI')->where('type', 'Commercial Vehicle')->count();

        // Hitung statistik untuk Sales Survey
        $surveyBaseQuery = VehicleSale::where('status_proses', 'PKT');
        if ($mode === 'survey' && $search === '' && !$filterBelum && $month !== '' && preg_match('/^\d{4}-\d{2}$/', $month)) {
            $surveyMonthPc = (clone $surveyBaseQuery)->where('type', 'Passenger Car')->where(function ($q) use ($month) {
                $q->where('pkt_date', 'like', "{$month}%")
                  ->orWhere(function ($q2) use ($month) {
                      $q2->whereNull('pkt_date')->where('pdi_date', 'like', "{$month}%");
                  });
            })->count();
            $surveyMonthCv = (clone $surveyBaseQuery)->where('type', 'Commercial Vehicle')->where(function ($q) use ($month) {
                $q->where('pkt_date', 'like', "{$month}%")
                  ->orWhere(function ($q2) use ($month) {
                      $q2->whereNull('pkt_date')->where('pdi_date', 'like', "{$month}%");
                  });
            })->count();
        } else {
            $surveyMonthPc = (clone $surveyBaseQuery)->where('type', 'Passenger Car')->count();
            $surveyMonthCv = (clone $surveyBaseQuery)->where('type', 'Commercial Vehicle')->count();
        }

        $belumFuQuery = VehicleSale::where('status_proses', 'PKT')->where(function ($q) {
            $q->whereNull('status_follow_up')
              ->orWhereIn('status_follow_up', [
                  'PERLU FOLLOW UP',
                  'SURVEY WA',
                  'SURVEY_WA',
                  'TIDAK DIANGKAT',
                  'PERJANJIAN',
                  'DITOLAK/REJECT',
              ]);
        });
        $belumFuCount = (clone $belumFuQuery)->count();
        $pcBelumFuCount = (clone $belumFuQuery)->where('type', 'Passenger Car')->count();
        $cvBelumFuCount = (clone $belumFuQuery)->where('type', 'Commercial Vehicle')->count();

        $pdiItemsForReminder = VehicleSale::where('status_proses', 'PDI')
            ->orderByRaw('CASE WHEN pdi_date IS NULL THEN 1 ELSE 0 END ASC')
            ->orderBy('pdi_date', 'asc')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $items,
            'pdi_list' => $pdiItemsForReminder,
            'counts' => [
                'all' => $totalCount,
                'pdi' => $pdiCount,
                'pkt' => $pktCount,
                'passenger_car' => $pcCount,
                'commercial_vehicle' => $cvCount,
                'pc_pdi' => $pcPdiCount,
                'cv_pdi' => $cvPdiCount,
                'pc_survey' => $filterBelum ? $pcBelumFuCount : $surveyMonthPc,
                'cv_survey' => $filterBelum ? $cvBelumFuCount : $surveyMonthCv,
                'belum_fu' => $belumFuCount,
                'pc_belum_fu' => $pcBelumFuCount,
                'cv_belum_fu' => $cvBelumFuCount,
            ],
        ]);
    }

    public function checkDuplicates(Request $request)
    {
        $rangkaList = $request->input('no_rangka_list', []);
        if (!is_array($rangkaList) || empty($rangkaList)) {
            return response()->json([
                'success' => true,
                'existing' => [],
            ]);
        }

        $cleaned = array_values(array_unique(array_filter(array_map(function ($r) {
            return strtoupper(trim((string) $r));
        }, $rangkaList))));

        $existing = VehicleSale::whereIn('no_rangka', $cleaned)
            ->pluck('no_rangka')
            ->map(fn ($r) => strtoupper(trim($r)))
            ->values()
            ->toArray();

        return response()->json([
            'success' => true,
            'existing' => $existing,
        ]);
    }

    public function importBatch(Request $request)
    {
        $rows = $request->input('rows', []);
        $userPencatat = trim((string) $request->input('user_pencatat', 'Import Excel'));

        if (!is_array($rows) || empty($rows)) {
            return response()->json([
                'success' => false,
                'message' => 'Tidak ada data untuk diimport.',
            ], 422);
        }

        $existingRangka = VehicleSale::pluck('no_rangka')
            ->mapWithKeys(fn ($r) => [strtoupper(trim($r)) => true])
            ->toArray();

        $insertedCount = 0;
        $skippedCount = 0;
        $skippedRangka = [];
        $now = now();

        foreach ($rows as $row) {
            $noRangka = strtoupper(trim((string) ($row['no_rangka'] ?? '')));
            $nama = trim((string) ($row['nama'] ?? ''));

            if ($noRangka === '' || $nama === '') {
                $skippedCount++;
                continue;
            }

            if (isset($existingRangka[$noRangka])) {
                $skippedCount++;
                $skippedRangka[] = $noRangka;
                continue;
            }

            $existingRangka[$noRangka] = true;

            $pdiDate = $this->parseFlexibleDate($row['pdi_date'] ?? null);
            $pktDate = $this->parseFlexibleDate($row['pkt_date'] ?? null);
            $birthday = $this->parseFlexibleDate($row['birthday'] ?? null);

            $statusProses = $pktDate ? 'PKT' : 'PDI';
            $statusFollowUp = $statusProses === 'PKT' ? 'PERLU FOLLOW UP' : null;
            $type = self::resolveVehicleType($noRangka);

            $phone = trim((string) ($row['phone'] ?? ''));
            $phone = preg_replace('/[^0-9+]/', '', $phone);
            if ($phone !== '' && str_starts_with($phone, '62')) {
                $phone = '0' . substr($phone, 2);
            } elseif ($phone !== '' && !str_starts_with($phone, '0') && !str_starts_with($phone, '+')) {
                $phone = '0' . $phone;
            }

            $sale = VehicleSale::create([
                'type' => $type,
                'status_proses' => $statusProses,
                'status_follow_up' => $statusFollowUp,
                'nama' => $nama,
                'phone' => $phone ?: null,
                'birthday' => $birthday,
                'alamat' => trim((string) ($row['alamat'] ?? '')) ?: null,
                'kendaraan' => trim((string) ($row['kendaraan'] ?? '')) ?: null,
                'no_rangka' => $noRangka,
                'no_mesin' => strtoupper(trim((string) ($row['no_mesin'] ?? ''))) ?: null,
                'salesman' => trim((string) ($row['salesman'] ?? '')) ?: null,
                'spv' => trim((string) ($row['spv'] ?? '')) ?: null,
                'sumber' => trim((string) ($row['sumber'] ?? '')) ?: null,
                'pdi_date' => $pdiDate,
                'pkt_date' => $pktDate,
                'estimasi_nilai_survey' => isset($row['estimasi_nilai_survey']) ? trim((string) $row['estimasi_nilai_survey']) ?: null : null,
                'catatan_survey' => isset($row['catatan_survey']) ? trim((string) $row['catatan_survey']) ?: null : null,
                'ikut_penyerahan' => 'No',
                'stnk' => isset($row['stnk']) ? trim((string) $row['stnk']) ?: null : null,
                'bpkb' => isset($row['bpkb']) ? trim((string) $row['bpkb']) ?: null : null,
            ]);

            // Catat log awal di vehicle_sale_status_logs
            VehicleSaleStatusLog::create([
                'vehicle_sale_id' => $sale->id,
                'no_rangka' => $sale->no_rangka,
                'jenis_status' => 'proses',
                'status_proses' => $sale->status_proses,
                'status_follow_up' => $sale->status_follow_up,
                'estimasi_nilai' => $sale->estimasi_nilai_survey,
                'catatan' => $statusProses === 'PKT'
                    ? 'Import Excel: Status awal PKT (Garansi Aktif & Masuk Antrean Survey)'
                    : 'Import Excel: Status awal PDI (Garansi Belum Aktif)',
                'ikut_penyerahan' => 'No',
                'user_pencatat' => $userPencatat ?: 'Import Excel',
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $insertedCount++;
        }

        return response()->json([
            'success' => true,
            'message' => "Import selesai: {$insertedCount} data baru berhasil disimpan" . ($skippedCount > 0 ? ", {$skippedCount} data duplikat/tidak valid dilewati." : "."),
            'inserted_count' => $insertedCount,
            'skipped_count' => $skippedCount,
            'skipped_rangka' => $skippedRangka,
        ]);
    }

    public function update(Request $request, $id)
    {
        $sale = VehicleSale::find($id);
        if (!$sale) {
            return response()->json([
                'success' => false,
                'message' => 'Data penjualan tidak ditemukan.',
            ], 404);
        }

        $oldStatusProses = $sale->status_proses;
        $oldStatusFollowUp = $sale->status_follow_up;

        $data = $request->only([
            'type',
            'status_proses',
            'status_follow_up',
            'nama',
            'phone',
            'birthday',
            'alamat',
            'kendaraan',
            'no_rangka',
            'no_mesin',
            'salesman',
            'spv',
            'sumber',
            'pdi_date',
            'pkt_date',
            'estimasi_nilai_survey',
            'catatan_survey',
            'ikut_penyerahan',
            'stnk',
            'bpkb',
        ]);

        if (array_key_exists('pkt_date', $data)) {
            $data['pkt_date'] = $this->parseFlexibleDate($data['pkt_date']);
        }
        if (array_key_exists('pdi_date', $data)) {
            $data['pdi_date'] = $this->parseFlexibleDate($data['pdi_date']);
        }
        if (array_key_exists('birthday', $data)) {
            $data['birthday'] = $this->parseFlexibleDate($data['birthday']);
        }

        // Jika status_proses diubah menjadi PKT dan status_follow_up masih kosong, otomatis set PERLU FOLLOW UP
        if (($data['status_proses'] ?? null) === 'PKT' && empty($sale->status_follow_up) && !isset($data['status_follow_up'])) {
            $data['status_follow_up'] = 'PERLU FOLLOW UP';
        }

        if (isset($data['no_rangka'])) {
            $data['no_rangka'] = strtoupper(trim((string) $data['no_rangka']));
            $data['type'] = self::resolveVehicleType($data['no_rangka']);
        }

        $sale->update($data);
        $sale->refresh();

        $userPencatat = trim((string) $request->input('user_pencatat', 'Admin Portal'));
        $logWa = trim((string) $request->input('log_wa', ''));
        $jenisStatus = $request->input('jenis_status');

        if (!$jenisStatus) {
            if (isset($data['status_proses']) && $data['status_proses'] !== $oldStatusProses) {
                $jenisStatus = 'proses';
            } else {
                $jenisStatus = 'survey';
            }
        }

        $catatanLog = $sale->catatan_survey;
        if ($logWa !== '') {
            $catatanLog = "Kirim WhatsApp ({$logWa})" . ($catatanLog ? " - {$catatanLog}" : '');
        } elseif ($jenisStatus === 'proses' && $sale->status_proses === 'PKT' && $oldStatusProses !== 'PKT') {
            $pktStr = $sale->pkt_date ? $sale->pkt_date->format('Y-m-d') : date('Y-m-d');
            $catatanLog = "Update status PDI menjadi PKT (Tanggal Warranty: {$pktStr})";
        }

        // Catat ke tabel vehicle_sale_status_logs
        VehicleSaleStatusLog::create([
            'vehicle_sale_id' => $sale->id,
            'no_rangka' => $sale->no_rangka,
            'jenis_status' => $jenisStatus,
            'status_proses' => $sale->status_proses,
            'status_follow_up' => $sale->status_follow_up,
            'estimasi_nilai' => $sale->estimasi_nilai_survey,
            'catatan' => $catatanLog,
            'ikut_penyerahan' => $sale->ikut_penyerahan ?: 'No',
            'user_pencatat' => $userPencatat ?: 'Admin Portal',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Data dan riwayat status berhasil disimpan.',
            'data' => $sale,
        ]);
    }

    public function getLogs($id)
    {
        $sale = VehicleSale::find($id);
        if (!$sale) {
            return response()->json([
                'success' => false,
                'message' => 'Data penjualan tidak ditemukan.',
            ], 404);
        }

        $logs = VehicleSaleStatusLog::where('vehicle_sale_id', $sale->id)
            ->orderBy('created_at', 'desc')
            ->orderBy('id', 'desc')
            ->get();

        // Jika data lama belum punya log sama sekali, buatkan log awal secara otomatis
        if ($logs->isEmpty()) {
            $initialLog = VehicleSaleStatusLog::create([
                'vehicle_sale_id' => $sale->id,
                'no_rangka' => $sale->no_rangka,
                'jenis_status' => 'proses',
                'status_proses' => $sale->status_proses,
                'status_follow_up' => $sale->status_follow_up,
                'estimasi_nilai' => $sale->estimasi_nilai_survey,
                'catatan' => $sale->status_proses === 'PKT'
                    ? 'Data awal tercatat dengan status PKT'
                    : 'Data awal tercatat dengan status PDI',
                'ikut_penyerahan' => $sale->ikut_penyerahan ?: 'No',
                'user_pencatat' => 'Sistem',
                'created_at' => $sale->created_at ?? now(),
                'updated_at' => $sale->created_at ?? now(),
            ]);
            $logs = collect([$initialLog]);
        }

        return response()->json([
            'success' => true,
            'data' => $logs,
        ]);
    }

    public function generateAiInsight(Request $request, $id)
    {
        $sale = VehicleSale::find($id);
        if (!$sale) {
            return response()->json([
                'success' => false,
                'message' => 'Data konsumen tidak ditemukan.',
            ], 404);
        }

        $apiKey = env('OPENROUTER_API_KEY');
        if (!$apiKey) {
            return response()->json([
                'success' => false,
                'message' => 'OPENROUTER_API_KEY belum dikonfigurasikan di server.',
            ], 500);
        }

        $model = env('OPENROUTER_MODEL', 'google/gemini-3.1-flash-lite');
        $siteUrl = env('OPENROUTER_SITE_URL', 'http://localhost:5173');
        $appName = env('OPENROUTER_APP_NAME', 'Sunny AI - PT Sun Star Prima Motor Margahayu');
        $extraContext = trim((string) $request->input('context', ''));

        $systemPrompt = "Anda adalah AI Asisten Customer Satisfaction Manager (CSM) di dealer resmi Mitsubishi Sun Star Prima Motor Margahayu Bekasi.\n"
            . "Tugas Anda adalah memberikan 'Rekomendasi Tindak Lanjut', langkah penanganan keluhan/masukan pelanggan, koordinasi dengan SPV/Sales, dan draf pesan pemulihan layanan (service recovery) berdasarkan data survey pelanggan berikut.\n"
            . "Berikan jawaban yang terstruktur, singkat, praktis, dan profesional dalam Bahasa Indonesia.";

        $userPrompt = "Data Pelanggan:\n"
            . "- Nama: {$sale->nama}\n"
            . "- Telepon: " . ($sale->phone ?: '-') . "\n"
            . "- Tipe / Kendaraan: {$sale->type} - " . ($sale->kendaraan ?: '-') . "\n"
            . "- No. Rangka: {$sale->no_rangka}\n"
            . "- Salesman / SPV: " . ($sale->salesman ?: '-') . " / " . ($sale->spv ?: '-') . "\n\n"
            . "Hasil Survey:\n"
            . "- Status Follow Up: " . ($sale->status_follow_up ?: 'PERLU FOLLOW UP') . "\n"
            . "- Sales Ikut Penyerahan (PKT): " . ($sale->ikut_penyerahan ?: 'No') . "\n"
            . "- Estimasi Nilai (1-10): " . ($sale->estimasi_nilai_survey ?: '-') . "\n"
            . "- Catatan / Masukan Konsumen: " . ($sale->catatan_survey ?: '-');

        if ($extraContext !== '') {
            $userPrompt .= "\n\nKonteks Tambahan dari Tim CS/CSM: {$extraContext}";
        }

        try {
            $response = Http::withHeaders([
                'Authorization' => 'Bearer ' . $apiKey,
                'HTTP-Referer' => $siteUrl,
                'X-Title' => $appName,
                'Content-Type' => 'application/json',
            ])->timeout(35)->post('https://openrouter.ai/api/v1/chat/completions', [
                'model' => $model,
                'messages' => [
                    ['role' => 'system', 'content' => $systemPrompt],
                    ['role' => 'user', 'content' => $userPrompt],
                ],
                'temperature' => 0.4,
            ]);

            if ($response->successful()) {
                $json = $response->json();
                $content = $json['choices'][0]['message']['content'] ?? '';
                $content = trim(preg_replace('/<think>[\s\S]*?<\/think>/i', '', $content));
                if ($content !== '') {
                    return response()->json([
                        'success' => true,
                        'insight' => $content,
                    ]);
                }
            }

            return response()->json([
                'success' => false,
                'message' => 'Gagal mendapatkan respons dari AI OpenRouter.',
            ], 502);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Gagal menghubungi layanan AI: ' . $e->getMessage(),
            ], 500);
        }
    }

    public function destroy($id)
    {
        $sale = VehicleSale::find($id);
        if (!$sale) {
            return response()->json([
                'success' => false,
                'message' => 'Data tidak ditemukan.',
            ], 404);
        }

        $sale->delete();

        return response()->json([
            'success' => true,
            'message' => 'Data berhasil dihapus.',
        ]);
    }
}
