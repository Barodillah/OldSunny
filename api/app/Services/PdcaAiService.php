<?php

namespace App\Services;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class PdcaAiService
{
    /**
     * Collect live operational snapshot across ALL portal modules so PDCA AI
     * understands exact conditions at PT Sun Star Prima Motor - Margahayu.
     */
    public function collectPortalDataSnapshot(string $focusArea = 'all'): array
    {
        $now = Carbon::now('Asia/Jakarta');
        $last30 = $now->copy()->subDays(30)->format('Y-m-d');
        $last60 = $now->copy()->subDays(60)->format('Y-m-d');

        // 1. NPS Data
        $npsSummary = [
            'total' => 0,
            'scored' => 0,
            'promoters' => 0,
            'passives' => 0,
            'detractors' => 0,
            'nps_score' => null,
            'monthly_trend' => [],
            'low_score_notes' => [],
        ];
        try {
            $overall = DB::table('nps_data')
                ->selectRaw('COUNT(*) AS total, COUNT(score) AS scored')
                ->selectRaw('SUM(CASE WHEN score BETWEEN 9 AND 10 THEN 1 ELSE 0 END) AS promoters')
                ->selectRaw('SUM(CASE WHEN score BETWEEN 7 AND 8 THEN 1 ELSE 0 END) AS passives')
                ->selectRaw('SUM(CASE WHEN score BETWEEN 0 AND 6 THEN 1 ELSE 0 END) AS detractors')
                ->first();

            if ($overall) {
                $scored = (int) $overall->scored;
                $pro = (int) $overall->promoters;
                $det = (int) $overall->detractors;
                $npsSummary['total'] = (int) $overall->total;
                $npsSummary['scored'] = $scored;
                $npsSummary['promoters'] = $pro;
                $npsSummary['passives'] = (int) $overall->passives;
                $npsSummary['detractors'] = $det;
                $npsSummary['nps_score'] = $scored > 0 ? round((($pro - $det) / $scored) * 100, 1) : null;
            }

            $monthlyRows = DB::table('nps_data')
                ->selectRaw("DATE_FORMAT(survey_date, '%Y-%m') AS ym, COUNT(score) AS scored")
                ->selectRaw('SUM(CASE WHEN score BETWEEN 9 AND 10 THEN 1 ELSE 0 END) AS promoters')
                ->selectRaw('SUM(CASE WHEN score BETWEEN 0 AND 6 THEN 1 ELSE 0 END) AS detractors')
                ->groupByRaw("DATE_FORMAT(survey_date, '%Y-%m')")
                ->orderByRaw("DATE_FORMAT(survey_date, '%Y-%m') DESC")
                ->limit(4)
                ->get();

            foreach ($monthlyRows->reverse() as $mr) {
                $sc = (int) $mr->scored;
                $npsSummary['monthly_trend'][] = [
                    'month' => $mr->ym,
                    'scored' => $sc,
                    'nps' => $sc > 0 ? round((((int) $mr->promoters - (int) $mr->detractors) / $sc) * 100, 1) : null,
                ];
            }

            $lowNps = DB::table('nps_data')
                ->whereNotNull('score')
                ->where('score', '<=', 8)
                ->orderBy('survey_date', 'desc')
                ->limit(6)
                ->get(['survey_date', 'kendaraan', 'score', 'note']);

            foreach ($lowNps as $ln) {
                $npsSummary['low_score_notes'][] = [
                    'date' => $ln->survey_date,
                    'kendaraan' => $ln->kendaraan,
                    'score' => (int) $ln->score,
                    'note' => $ln->note,
                ];
            }
        } catch (\Throwable $e) {
            Log::warning('PDCA snapshot nps_data error: ' . $e->getMessage());
        }

        // 2. SSI Data
        $ssiSummary = [
            'total' => 0,
            'avg_ssi' => null,
            'monthly_trend' => [],
            'weakest_factors' => [],
            'low_score_notes' => [],
        ];
        try {
            $ssiOverall = DB::table('ssi_data')
                ->selectRaw('COUNT(*) AS total, COUNT(score) AS scored, AVG(score) AS avg_ssi')
                ->first();
            if ($ssiOverall) {
                $ssiSummary['total'] = (int) $ssiOverall->total;
                $ssiSummary['avg_ssi'] = $ssiOverall->avg_ssi !== null ? round((float) $ssiOverall->avg_ssi, 1) : null;
            }

            $ssiMonthly = DB::table('ssi_data')
                ->selectRaw("DATE_FORMAT(survey_date, '%Y-%m') AS ym, COUNT(score) AS scored, AVG(score) AS avg_ssi")
                ->groupByRaw("DATE_FORMAT(survey_date, '%Y-%m')")
                ->orderByRaw("DATE_FORMAT(survey_date, '%Y-%m') DESC")
                ->limit(4)
                ->get();
            foreach ($ssiMonthly->reverse() as $sm) {
                $ssiSummary['monthly_trend'][] = [
                    'month' => $sm->ym,
                    'scored' => (int) $sm->scored,
                    'avg_ssi' => $sm->avg_ssi !== null ? round((float) $sm->avg_ssi, 1) : null,
                ];
            }

            $weakFactors = DB::table('ssi_data')
                ->whereNotNull('faktor')
                ->where('faktor', '!=', '')
                ->whereNotNull('score')
                ->selectRaw('faktor, COUNT(*) AS cnt, AVG(score) AS avg_score')
                ->groupBy('faktor')
                ->orderBy('avg_score', 'asc')
                ->limit(5)
                ->get();
            foreach ($weakFactors as $wf) {
                $ssiSummary['weakest_factors'][] = [
                    'faktor' => $wf->faktor,
                    'count' => (int) $wf->cnt,
                    'avg_score' => round((float) $wf->avg_score, 1),
                ];
            }

            $lowSsi = DB::table('ssi_data')
                ->whereNotNull('score')
                ->where('score', '<', 930)
                ->orderBy('survey_date', 'desc')
                ->limit(5)
                ->get(['survey_date', 'faktor', 'score', 'note']);
            foreach ($lowSsi as $ls) {
                $ssiSummary['low_score_notes'][] = [
                    'date' => $ls->survey_date,
                    'faktor' => $ls->faktor,
                    'score' => (int) $ls->score,
                    'note' => $ls->note,
                ];
            }
        } catch (\Throwable $e) {
            Log::warning('PDCA snapshot ssi_data error: ' . $e->getMessage());
        }

        // 3. Booking Service & Konsumen Booking
        $bookingSummary = [
            'total_bookings' => 0,
            'last_30d_bookings' => 0,
            'total_konsumen' => 0,
            'by_status' => [],
            'by_source' => [],
            'top_services' => [],
            'smart_package_count' => 0,
        ];
        try {
            $bookingSummary['total_bookings'] = (int) DB::table('data_bookings')->count();
            $bookingSummary['last_30d_bookings'] = (int) DB::table('data_bookings')
                ->where('tanggal_booking', '>=', $last30)
                ->count();
            $bookingSummary['total_konsumen'] = (int) DB::table('konsumen_bookings')->count();
            $bookingSummary['smart_package_count'] = (int) DB::table('data_bookings')
                ->whereNotNull('smart_package')
                ->where('smart_package', '!=', '')
                ->where('smart_package', '!=', 'Tidak')
                ->count();

            $statuses = DB::table('data_bookings')
                ->selectRaw('COALESCE(status, "unknown") AS st, COUNT(*) AS cnt')
                ->groupBy('status')
                ->get();
            foreach ($statuses as $s) {
                $bookingSummary['by_status'][$s->st] = (int) $s->cnt;
            }

            $sources = DB::table('data_bookings')
                ->selectRaw('COALESCE(sumber, "unknown") AS src, COUNT(*) AS cnt')
                ->groupBy('sumber')
                ->get();
            foreach ($sources as $src) {
                $bookingSummary['by_source'][$src->src] = (int) $src->cnt;
            }

            $services = DB::table('data_bookings')
                ->whereNotNull('jenis_service')
                ->where('jenis_service', '!=', '')
                ->selectRaw('jenis_service, COUNT(*) AS cnt')
                ->groupBy('jenis_service')
                ->orderByDesc('cnt')
                ->limit(4)
                ->get();
            foreach ($services as $srv) {
                $bookingSummary['top_services'][] = [
                    'jenis' => $srv->jenis_service,
                    'count' => (int) $srv->cnt,
                ];
            }
        } catch (\Throwable $e) {
            Log::warning('PDCA snapshot booking error: ' . $e->getMessage());
        }

        // 4. Penjualan Unit, Aktifasi Garansi & Follow-Up (vehicle_sales)
        $salesSummary = [
            'total_units' => 0,
            'last_60d_units' => 0,
            'by_proses' => [],
            'by_follow_up' => [],
            'avg_warranty_lag_days' => null,
            'missing_stnk' => 0,
            'missing_bpkb' => 0,
            'low_survey_est_notes' => [],
        ];
        try {
            $salesSummary['total_units'] = (int) DB::table('vehicle_sales')->count();
            $salesSummary['last_60d_units'] = (int) DB::table('vehicle_sales')
                ->where(function ($q) use ($last60) {
                    $q->where('pkt_date', '>=', $last60)->orWhere('created_at', '>=', $last60);
                })
                ->count();

            $prosesRows = DB::table('vehicle_sales')
                ->selectRaw('COALESCE(status_proses, "unknown") AS sp, COUNT(*) AS cnt')
                ->groupBy('status_proses')
                ->get();
            foreach ($prosesRows as $pr) {
                $salesSummary['by_proses'][$pr->sp] = (int) $pr->cnt;
            }

            $fuRows = DB::table('vehicle_sales')
                ->selectRaw('COALESCE(status_follow_up, "belum") AS fu, COUNT(*) AS cnt')
                ->groupBy('status_follow_up')
                ->get();
            foreach ($fuRows as $fu) {
                $salesSummary['by_follow_up'][$fu->fu] = (int) $fu->cnt;
            }

            $lag = DB::table('vehicle_sales')
                ->whereNotNull('pdi_date')
                ->whereNotNull('pkt_date')
                ->selectRaw('AVG(ABS(DATEDIFF(pkt_date, pdi_date))) AS avg_lag')
                ->first();
            if ($lag && $lag->avg_lag !== null) {
                $salesSummary['avg_warranty_lag_days'] = round((float) $lag->avg_lag, 1);
            }

            $salesSummary['missing_stnk'] = (int) DB::table('vehicle_sales')
                ->where(function ($q) {
                    $q->whereNull('stnk')->orWhere('stnk', '');
                })
                ->count();
            $salesSummary['missing_bpkb'] = (int) DB::table('vehicle_sales')
                ->where(function ($q) {
                    $q->whereNull('bpkb')->orWhere('bpkb', '');
                })
                ->count();

            $lowEst = DB::table('vehicle_sales')
                ->whereNotNull('estimasi_nilai_survey')
                ->where('estimasi_nilai_survey', '<=', 8)
                ->orderByDesc('id')
                ->limit(4)
                ->get(['kendaraan', 'salesman', 'estimasi_nilai_survey', 'catatan_survey']);
            foreach ($lowEst as $le) {
                $salesSummary['low_survey_est_notes'][] = [
                    'kendaraan' => $le->kendaraan,
                    'salesman' => $le->salesman,
                    'nilai' => $le->estimasi_nilai_survey,
                    'catatan' => $le->catatan_survey,
                ];
            }
        } catch (\Throwable $e) {
            Log::warning('PDCA snapshot vehicle_sales error: ' . $e->getMessage());
        }

        // 5. Leads & Sunny AI Chat
        $leadsChatSummary = [
            'total_leads' => 0,
            'new_leads' => 0,
            'leads_by_type' => [],
            'recent_complaints' => [],
            'total_chat_sessions' => 0,
            'recent_chat_sessions_30d' => 0,
            'total_chat_blocks' => 0,
        ];
        try {
            $leadsChatSummary['total_leads'] = (int) DB::table('leads')->count();
            $leadsChatSummary['new_leads'] = (int) DB::table('leads')->where('status', 'new')->count();

            $leadTypes = DB::table('leads')
                ->selectRaw('COALESCE(type, "other") AS t, COUNT(*) AS cnt')
                ->groupBy('type')
                ->get();
            foreach ($leadTypes as $lt) {
                $leadsChatSummary['leads_by_type'][$lt->t] = (int) $lt->cnt;
            }

            $complaints = DB::table('leads')
                ->where('type', 'complaint')
                ->orderByDesc('id')
                ->limit(4)
                ->get(['vehicle_model', 'notes', 'status']);
            foreach ($complaints as $cp) {
                $leadsChatSummary['recent_complaints'][] = [
                    'vehicle' => $cp->vehicle_model,
                    'notes' => mb_strimwidth((string) $cp->notes, 0, 120, '...'),
                    'status' => $cp->status,
                ];
            }

            $leadsChatSummary['total_chat_sessions'] = (int) DB::table('chat_sessions')->count();
            $leadsChatSummary['recent_chat_sessions_30d'] = (int) DB::table('chat_sessions')
                ->where('created_at', '>=', $last30)
                ->count();
            $leadsChatSummary['total_chat_blocks'] = (int) DB::table('chat_blocks')->count();
        } catch (\Throwable $e) {
            Log::warning('PDCA snapshot leads/chat error: ' . $e->getMessage());
        }

        // 6. SDM, Promo & Artikel Portal
        $orgContentSummary = [
            'active_employees' => 0,
            'active_sales' => 0,
            'active_promos' => 0,
            'published_articles' => 0,
            'employee_roles' => [],
        ];
        try {
            $orgContentSummary['active_employees'] = (int) DB::table('employees')->where('status', 'active')->count();
            $orgContentSummary['active_sales'] = (int) DB::table('sales')->where('status', 'active')->count();
            $orgContentSummary['active_promos'] = (int) DB::table('promos')->where('is_active', true)->count();
            $orgContentSummary['published_articles'] = (int) DB::table('articles')->where('status', 'published')->count();

            $roles = DB::table('employees')
                ->where('status', 'active')
                ->whereNotNull('role')
                ->distinct()
                ->pluck('role')
                ->take(12)
                ->values()
                ->all();
            $orgContentSummary['employee_roles'] = $roles;
        } catch (\Throwable $e) {
            Log::warning('PDCA snapshot org/content error: ' . $e->getMessage());
        }

        $summary = [
            'captured_at' => $now->toIso8601String(),
            'focus_area' => $focusArea,
            'nps' => $npsSummary,
            'ssi' => $ssiSummary,
            'booking' => $bookingSummary,
            'sales' => $salesSummary,
            'leads_chat' => $leadsChatSummary,
            'org_content' => $orgContentSummary,
        ];

        $promptText = $this->formatSnapshotForPrompt($summary);

        return [
            'summary' => $summary,
            'prompt_text' => $promptText,
        ];
    }

    private function formatSnapshotForPrompt(array $s): string
    {
        $nps = $s['nps'];
        $ssi = $s['ssi'];
        $bk = $s['booking'];
        $sl = $s['sales'];
        $lc = $s['leads_chat'];
        $oc = $s['org_content'];

        $lines = [];
        $lines[] = "PROFIL DEALER: PT Sun Star Prima Motor - Margahayu (Dealer Resmi Mitsubishi Motors 3S: Sales, Service, Sparepart + Body & Paint, Bekasi Timur).";
        $lines[] = "TARGET STANDAR DEALER: NPS >= 84%, SSI >= 930.";

        $lines[] = "\n[1. DATA NPS SURVEI]";
        $lines[] = "- Total NPS: {$nps['scored']} survei | Promoters: {$nps['promoters']}, Passives: {$nps['passives']}, Detractors: {$nps['detractors']} | Skor Overall: " . ($nps['nps_score'] !== null ? "{$nps['nps_score']}%" : 'Belum ada');
        if (!empty($nps['monthly_trend'])) {
            $trendStr = implode(', ', array_map(fn ($m) => "{$m['month']}: " . ($m['nps'] ?? '-') . "% ({$m['scored']})", $nps['monthly_trend']));
            $lines[] = "- Tren Bulanan Terakhir: {$trendStr}";
        }
        if (!empty($nps['low_score_notes'])) {
            $notesStr = implode(' | ', array_map(fn ($n) => "[{$n['date']}] {$n['kendaraan']} Skor {$n['score']}: " . ($n['note'] ?: 'tanpa catatan'), $nps['low_score_notes']));
            $lines[] = "- Catatan Skor Rendah/Passive (<=8): {$notesStr}";
        }

        $lines[] = "\n[2. DATA SSI SURVEI]";
        $lines[] = "- Total SSI Rows: {$ssi['total']} | Rata-rata Overall: " . ($ssi['avg_ssi'] ?? 'Belum ada');
        if (!empty($ssi['weakest_factors'])) {
            $wfStr = implode(', ', array_map(fn ($f) => "{$f['faktor']} (Avg {$f['avg_score']}, {$f['count']}x)", $ssi['weakest_factors']));
            $lines[] = "- Faktor SSI Terlemah: {$wfStr}";
        }
        if (!empty($ssi['low_score_notes'])) {
            $snStr = implode(' | ', array_map(fn ($n) => "[{$n['date']}] {$n['faktor']} ({$n['score']}): " . ($n['note'] ?: '-'), $ssi['low_score_notes']));
            $lines[] = "- Catatan SSI < 930: {$snStr}";
        }

        $lines[] = "\n[3. DATA BOOKING SERVICE & KONSUMEN]";
        $lines[] = "- Total Booking: {$bk['total_bookings']} (30 hari terakhir: {$bk['last_30d_bookings']}) | Konsumen Terdata: {$bk['total_konsumen']} | Extended SMART Package: {$bk['smart_package_count']}";
        if (!empty($bk['by_status'])) {
            $lines[] = "- Status Booking: " . json_encode($bk['by_status']);
        }
        if (!empty($bk['by_source'])) {
            $lines[] = "- Sumber Booking: " . json_encode($bk['by_source']);
        }

        $lines[] = "\n[4. PENJUALAN UNIT & GARANSI (VEHICLE SALES)]";
        $lines[] = "- Total Unit Terdata: {$sl['total_units']} (60 hari terakhir: {$sl['last_60d_units']}) | Avg Jeda PDI->PKT: " . ($sl['avg_warranty_lag_days'] !== null ? "{$sl['avg_warranty_lag_days']} hari" : '-') . " | Belum ada STNK: {$sl['missing_stnk']}, Belum ada BPKB: {$sl['missing_bpkb']}";
        if (!empty($sl['by_proses'])) {
            $lines[] = "- Status Proses: " . json_encode($sl['by_proses']);
        }
        if (!empty($sl['by_follow_up'])) {
            $lines[] = "- Status Follow-Up CRO: " . json_encode($sl['by_follow_up']);
        }
        if (!empty($sl['low_survey_est_notes'])) {
            $leStr = implode(' | ', array_map(fn ($x) => "{$x['kendaraan']} ({$x['salesman']}) Est {$x['nilai']}: {$x['catatan']}", $sl['low_survey_est_notes']));
            $lines[] = "- Estimasi Survei Rendah: {$leStr}";
        }

        $lines[] = "\n[5. LEADS & SUNNY AI CHAT]";
        $lines[] = "- Total Leads: {$lc['total_leads']} | Belum ditangani (status=new): {$lc['new_leads']} | Breakdown: " . json_encode($lc['leads_by_type']);
        $lines[] = "- Chat Sessions: {$lc['total_chat_sessions']} (30d: {$lc['recent_chat_sessions_30d']}) | Blocked Users: {$lc['total_chat_blocks']}";
        if (!empty($lc['recent_complaints'])) {
            $cpStr = implode(' | ', array_map(fn ($c) => ($c['vehicle'] ?: 'Umum') . " ({$c['status']}): {$c['notes']}", $lc['recent_complaints']));
            $lines[] = "- Keluhan Masuk via AI/Web: {$cpStr}";
        }

        $lines[] = "\n[6. SDM, PROMO & KONTEN PORTAL]";
        $lines[] = "- Karyawan Aktif: {$oc['active_employees']} | Sales Aktif: {$oc['active_sales']} | Promo Aktif: {$oc['active_promos']} | Artikel Terbit: {$oc['published_articles']}";
        if (!empty($oc['employee_roles'])) {
            $lines[] = "- Role/Jabatan Resmi Tersedia (PIC): " . implode(', ', $oc['employee_roles']);
        }

        return implode("\n", $lines);
    }

    /**
     * Step 1 By-Request: Analyze real portal data & suggest specific dealer problems.
     */
    public function suggestProblems(string $focusArea = 'all', string $customNote = ''): array
    {
        $snapshot = $this->collectPortalDataSnapshot($focusArea);
        $focusLabels = [
            'all' => 'Seluruh Area Operasional Dealer (NPS, SSI, Servis, Penjualan, Leads)',
            'nps_ssi' => 'Kepuasan Pelanggan (NPS & SSI Survey)',
            'booking' => 'Bengkel, Booking Service & Sparepart',
            'sales' => 'Penjualan Unit, Aktifasi Garansi, Follow-up CRO & STNK/BPKB',
            'leads' => 'Leads Pelanggan, Keluhan & Konversi Sunny AI',
        ];
        $focusLabel = $focusLabels[$focusArea] ?? $focusLabels['all'];

        $systemPrompt = <<<PROMPT
Anda adalah Konsultan Manajemen Mutu & Continuous Improvement (Kaizen / PDCA) khusus untuk dealer resmi Mitsubishi Motors "PT Sun Star Prima Motor - Margahayu (Bekasi Timur)".
Tugas Anda: membaca data operasional REAL dari portal dealer di bawah ini dan merumuskan 4 saran "Kendala Utama (Problem Statement)" yang SANGAT SPESIFIK, TERUKUR, dan BERBASIS BUKTI DATA untuk memulai siklus PDCA.

ATURAN WAJIB:
1. Jawab HANYA dengan format JSON valid tanpa markdown tambahan.
2. Semua kendala harus relevan dengan data dealer dan proses nyata di Sun Margahayu (penyerahan unit, aktifasi garansi/PKT, follow-up CRO, booking bengkel, faktor SSI, skor NPS, penanganan leads/keluhan).
3. Jangan mengarang angka yang tidak ada di data. Kutip angka nyata dari snapshot sebagai `data_evidence`.
4. Gunakan salah satu kategori: "NPS & SSI", "Booking Servis", "Penjualan & Garansi", "Leads & Sunny AI", "Operasional Dealer".
5. Severity: "high", "medium", atau "low".

Struktur JSON wajib:
{
  "suggestions": [
    {
      "title": "Judul singkat kendala (maks 8 kata)",
      "category": "NPS & SSI",
      "severity": "high",
      "problem": "Pernyataan masalah spesifik dan terukur siap pakai di PDCA Generator",
      "context": "Konteks operasional dealer, divisi terkait, dampak ke KPI, dan angka/temuan portal yang melatarbelakangi",
      "data_evidence": "Ringkasan bukti angka/catatan nyata dari data portal (1 kalimat)"
    }
  ]
}
PROMPT;

        $userMsg = "FOKUS ANALISIS: {$focusLabel}\n";
        if (trim($customNote) !== '') {
            $userMsg .= "CATATAN KHUSUS USER: {$customNote}\n";
        }
        $userMsg .= "\nDATA PORTAL REAL SAAT INI:\n" . $snapshot['prompt_text'];

        $aiResult = $this->callOpenRouterJson($systemPrompt, $userMsg);
        if (is_array($aiResult) && !empty($aiResult['suggestions']) && is_array($aiResult['suggestions'])) {
            $cleaned = [];
            foreach (array_slice($aiResult['suggestions'], 0, 5) as $item) {
                if (!is_array($item) || empty($item['problem'])) {
                    continue;
                }
                $cleaned[] = [
                    'title' => (string) ($item['title'] ?? 'Kendala Operasional Dealer'),
                    'category' => (string) ($item['category'] ?? 'Operasional Dealer'),
                    'severity' => in_array($item['severity'] ?? '', ['high', 'medium', 'low'], true) ? $item['severity'] : 'medium',
                    'problem' => (string) $item['problem'],
                    'context' => (string) ($item['context'] ?? ''),
                    'data_evidence' => (string) ($item['data_evidence'] ?? ''),
                ];
            }

            if (!empty($cleaned)) {
                return [
                    'suggestions' => $cleaned,
                    'snapshot_summary' => $snapshot['summary'],
                    'source' => 'ai',
                ];
            }
        }

        // Fallback deterministic data-grounded dealer suggestions
        return [
            'suggestions' => $this->buildFallbackProblemSuggestions($snapshot['summary'], $focusArea),
            'snapshot_summary' => $snapshot['summary'],
            'source' => 'fallback',
        ];
    }

    /**
     * Step 1: Interactive problem clarification (AI asks clarifying dealer questions or marks clear).
     */
    public function clarifyProblem(string $problem, string $context, array $chatHistory): array
    {
        $snapshot = $this->collectPortalDataSnapshot('all');

        $userTurns = count(array_filter($chatHistory, fn ($m) => ($m['sender'] ?? '') === 'user'));
        $systemPrompt = <<<PROMPT
Anda adalah Fasilitator PDCA senior di PT Sun Star Prima Motor - Margahayu (Dealer Resmi Mitsubishi Motors Bekasi Timur).
Tujuan: Memastikan pernyataan Kendala Utama sudah cukup jelas (spesifik area/divisi dealer, besaran masalah/indikator, dan kronologi/ruang lingkup) sebelum masuk ke analisis akar masalah (5 Whys).

ATURAN:
1. Jawab HANYA JSON valid.
2. Jika masalah sudah spesifik (memuat area/divisi, kondisi/angka, dan lingkup kejadian) ATAU pengguna sudah menjawab minimal 1-2 putaran klarifikasi dengan cukup detail, kembalikan:
   { "isClear": true, "message": "Kendala sudah sangat jelas dan terukur untuk dianalisis dengan 5 Whys." }
3. Jika masih ambigu/terlalu umum, kembalikan:
   {
     "isClear": false,
     "message": "Mohon lengkapi detail berikut agar akar masalah tepat sasaran:",
     "questions": [
       { "id": "q1", "label": "Pertanyaan spesifik dealer...", "type": "multiselect", "options": ["Opsi 1", "Opsi 2", "Opsi 3"] },
       { "id": "q2", "label": "Pertanyaan singkat...", "type": "text" }
     ]
   }
   Maksimal 3 pertanyaan per putaran (`type`: `text`, `textarea`, atau `multiselect`).
PROMPT;

        $historyText = '';
        foreach ($chatHistory as $msg) {
            $role = ($msg['sender'] ?? 'user') === 'user' ? 'User' : 'AI';
            $historyText .= "{$role}: " . ($msg['content'] ?? '') . "\n";
        }

        $userMsg = "KENDALA UTAMA: {$problem}\nKONTEKS TAMBAHAN: " . ($context ?: '(kosong)')
            . "\nPUTARAN KLARIFIKASI USER SEJAUH INI: {$userTurns}\n"
            . ($historyText ? "\nRIWAYAT KLARIFIKASI:\n{$historyText}\n" : '')
            . "\nRINGKASAN DATA DEALER:\n" . $snapshot['prompt_text'];

        $aiResult = $this->callOpenRouterJson($systemPrompt, $userMsg);
        if (is_array($aiResult) && array_key_exists('isClear', $aiResult)) {
            return [
                'isClear' => (bool) $aiResult['isClear'],
                'message' => (string) ($aiResult['message'] ?? ''),
                'questions' => is_array($aiResult['questions'] ?? null) ? array_slice($aiResult['questions'], 0, 3) : [],
            ];
        }

        // Smart deterministic fallback
        if ($userTurns >= 1 || mb_strlen(trim($problem . ' ' . $context)) >= 75) {
            return [
                'isClear' => true,
                'message' => 'Kendala dan konteks operasional dealer sudah cukup jelas. Anda dapat melanjutkan ke tahap Analyze (5 Whys).',
                'questions' => [],
            ];
        }

        return [
            'isClear' => false,
            'message' => 'Mohon lengkapi detail spesifik dealer berikut agar analisis 5 Whys lebih akurat:',
            'questions' => [
                [
                    'id' => 'divisi',
                    'label' => 'Divisi / titik layanan dealer mana yang paling terdampak?',
                    'type' => 'multiselect',
                    'options' => ['Sales & Penyerahan Unit', 'CRO / Follow-Up', 'Service Advisor & Bengkel', 'Body & Paint', 'Admin PDS / STNK-BPKB'],
                ],
                [
                    'id' => 'model',
                    'label' => 'Model kendaraan atau segmen pelanggan apa yang paling sering muncul?',
                    'type' => 'multiselect',
                    'options' => ['Xpander / Xpander Cross', 'Pajero Sport', 'Xforce / Destinator', 'Niaga (L300 / Triton / Fuso)', 'Semua Model'],
                ],
                [
                    'id' => 'indikator',
                    'label' => 'Bagaimana frekuensi / angka kejadian yang teramati saat ini?',
                    'type' => 'text',
                ],
            ],
        ];
    }

    /**
     * Step 2: Suggest 4 Why hypotheses for a given node in the 5-Whys tree.
     */
    public function suggestWhyAnswer(string $problem, string $context, int $level, array $pathContext): array
    {
        $snapshot = $this->collectPortalDataSnapshot('all');

        $systemPrompt = <<<PROMPT
Anda adalah Analis Root Cause (Metode 5 Whys) di Dealer Resmi Mitsubishi PT Sun Star Prima Motor - Margahayu.
Berikan 4 kemungkinan penyebab langsung (hipotesis "Mengapa") yang realistis, operasional, dan spesifik konteks dealer otomotif Mitsubishi untuk level Why berikutnya.

ATURAN:
1. Jawab HANYA JSON valid: { "suggestions": ["Penyebab 1", "Penyebab 2", "Penyebab 3", "Penyebab 4"] }.
2. Setiap saran singkat & padat (1 kalimat jelas, 6–18 kata) dan langsung merujuk proses kerja nyata dealer (SOP penyerahan, follow-up H+1/H+3, sinkronisasi booking bengkel, estimasi sparepart, admin PDS/garansi, edukasi fitur kendaraan).
PROMPT;

        $chainStr = '';
        foreach ($pathContext as $idx => $step) {
            $lvlNum = $idx + 1;
            $chainStr .= "W{$lvlNum}: {$step['question']} -> Jawaban: {$step['answer']}\n";
        }

        $userMsg = "KENDALA UTAMA: {$problem}\nKONTEKS: " . ($context ?: '-') . "\nLEVEL SAAT INI: Why ke-" . ($level + 1) . "\n"
            . ($chainStr ? "RANTAI PENYEBAB SEBELUMNYA:\n{$chainStr}\n" : '')
            . "\nDATA OPERASIONAL PORTAL TERKINI:\n" . $snapshot['prompt_text'];

        $aiResult = $this->callOpenRouterJson($systemPrompt, $userMsg);
        if (is_array($aiResult) && !empty($aiResult['suggestions']) && is_array($aiResult['suggestions'])) {
            $list = array_values(array_filter(array_map('strval', $aiResult['suggestions'])));
            if (!empty($list)) {
                return ['suggestions' => array_slice($list, 0, 4)];
            }
        }

        // Contextual dealer fallback per level
        $fallbacks = [
            0 => [
                'Belum ada checklist seragam dan reminder otomatis pada alur handoff antar tim',
                'Pencatatan data pelanggan/kendaraan masih tersebar antara spreadsheet manual dan portal',
                'Edukasi ekspektasi pelanggan (durasi proses, biaya, atau dokumen) belum disampaikan sejak awal',
                'Antrean tindak lanjut CRO / Service Advisor menumpuk di jam sibuk tanpa prioritas SLA',
            ],
            1 => [
                'PIC terkait belum menerima notifikasi real-time saat status pekerjaan berubah',
                'Beban administrasi di akhir bulan mengurangi waktu verifikasi dokumen secara detail',
                'Belum tersedia template komunikasi standar untuk menjelaskan kendala secara proaktif',
                'Koordinasi lintas divisi (Sales, Admin PDS, dan Bengkel) belum terjadwal harian',
            ],
        ];

        $chosen = $fallbacks[$level] ?? [
            'Belum ditetapkan SOP tertulis dengan standar SLA maksimal per tahapan kerja',
            'Belum ada audit mingguan oleh Supervisor/Manager terhadap konsistensi pengisian portal',
            'Kurangnya briefing rutin terkait poin kritis kepuasan pelanggan Mitsubishi (NPS & SSI)',
            'Belum adanya eskalasi otomatis ketika melewati batas waktu penyelesaian',
        ];

        return ['suggestions' => $chosen];
    }

    /**
     * Step 2 Final: Synthesize 5 Whys tree into concise Root Cause Analysis Markdown.
     */
    public function analyzeRootCause(string $problem, string $context, array $whyNodes): string
    {
        $systemPrompt = <<<PROMPT
Anda adalah Ahli Manajemen Kualitas & Root Cause Analysis Dealer Mitsubishi Motors Sun Margahayu.
Rangkum hasil penelusuran pohon 5 Whys berikut menjadi kesimpulan **Akar Masalah (Root Cause)** dalam format Markdown Bahasa Indonesia yang ringkas, terstruktur, dan siap dijadikan dasar penyusunan Action Plan PDCA:
- **Akar Masalah Utama (Core Root Cause)**
- **Pola & Titik Lemah Sistemik di Dealer** (poin singkat)
- **Prioritas Perbaikan yang Direkomendasikan** (poin singkat)
Jangan bertele-tele dan jangan mengulang seluruh JSON.
PROMPT;

        $completedNodes = array_values(array_filter($whyNodes, fn ($n) => ($n['status'] ?? '') === 'completed'));
        $treeLines = [];
        foreach ($completedNodes as $node) {
            $lvl = $node['level'] ?? '?';
            $q = $node['question'] ?? '';
            $ans = implode('; ', $node['answers'] ?? []);
            $treeLines[] = "- [W{$lvl}] {$q} => {$ans}";
        }

        $userMsg = "KENDALA UTAMA: {$problem}\nKONTEKS: " . ($context ?: '-') . "\n\nHASIL 5 WHYS:\n" . implode("\n", $treeLines);

        $text = $this->callOpenRouterText($systemPrompt, $userMsg);
        if ($text !== null && trim($text) !== '') {
            return trim($text);
        }

        $leafAnswers = [];
        foreach (array_reverse($completedNodes) as $cn) {
            foreach ($cn['answers'] ?? [] as $a) {
                $leafAnswers[] = $a;
                if (count($leafAnswers) >= 3) break 2;
            }
        }
        $leafBullets = implode("\n", array_map(fn ($x) => "- {$x}", $leafAnswers));

        return "### Akar Masalah Utama\nBerdasarkan penelusuran 5 Whys terhadap kendala **{$problem}**, akar masalah utama berpusat pada belum konsistennya mekanisme kontrol SLA dan koordinasi tindak lanjut di dealer.\n\n### Temuan Kunci Penelusuran\n" . ($leafBullets ?: "- Perlu standarisasi SOP dan pemantauan berkala.") . "\n\n### Prioritas Perbaikan\n- Tetapkan SLA tertulis dan PIC penanggung jawab yang terpantau harian melalui Sunny Portal.";
    }

    /**
     * Step 3: Suggest KPI Parameters & SMART Action Plans grounded in dealer roles.
     */
    public function suggestPlan(string $problem, string $context, string $rcaResult): array
    {
        $snapshot = $this->collectPortalDataSnapshot('all');
        $roles = $snapshot['summary']['org_content']['employee_roles'] ?? [];
        $rolesStr = !empty($roles) ? implode(', ', $roles) : 'Branch Manager, Kepala Bengkel, SPV Sales, Service Advisor, CRO / Customer Care, Admin PDS';

        $systemPrompt = <<<PROMPT
Anda adalah Perencana Strategi PDCA di Dealer Resmi Mitsubishi PT Sun Star Prima Motor - Margahayu.
Berdasarkan Kendala Utama, Konteks, dan Kesimpulan Root Cause, buatkan usulan:
1. 3–4 Parameter Kunci (KPI terukur beserta target angka/persentase/hari).
2. 3–5 Rencana Aksi SMART yang konkret untuk dealer Mitsubishi.

ATURAN:
1. Jawab HANYA JSON valid:
{
  "parameters": [
    { "name": "Nama KPI terukur", "target": "Angka/target jelas (misal: >= 88% atau <= 2 hari)" }
  ],
  "actionPlans": [
    { "goal": "Tindakan SMART spesifik operasional dealer...", "pic": "Jabatan PIC", "deadlineDays": 7 }
  ]
}
2. Gunakan jabatan PIC yang realistis sesuai dealer: {$rolesStr}.
3. `deadlineDays` berupa angka hari (integer, misal 3, 7, 14, 30).
PROMPT;

        $userMsg = "KENDALA: {$problem}\nKONTEKS: " . ($context ?: '-') . "\n\nKESIMPULAN ROOT CAUSE:\n{$rcaResult}";

        $aiResult = $this->callOpenRouterJson($systemPrompt, $userMsg);
        if (is_array($aiResult) && (!empty($aiResult['parameters']) || !empty($aiResult['actionPlans']))) {
            $params = [];
            foreach (array_slice($aiResult['parameters'] ?? [], 0, 5) as $p) {
                if (!is_array($p) || empty($p['name'])) continue;
                $params[] = [
                    'name' => (string) $p['name'],
                    'target' => (string) ($p['target'] ?? 'Tercapai 100%'),
                ];
            }

            $plans = [];
            foreach (array_slice($aiResult['actionPlans'] ?? [], 0, 6) as $pl) {
                if (!is_array($pl) || empty($pl['goal'])) continue;
                $plans[] = [
                    'goal' => (string) $pl['goal'],
                    'pic' => (string) ($pl['pic'] ?? 'CRO / PIC Terkait'),
                    'deadlineDays' => max(1, min(90, (int) ($pl['deadlineDays'] ?? 7))),
                ];
            }

            if (!empty($params) || !empty($plans)) {
                return [
                    'parameters' => $params,
                    'actionPlans' => $plans,
                ];
            }
        }

        return [
            'parameters' => [
                ['name' => 'Skor NPS Dealer Bulanan', 'target' => '>= 86%'],
                ['name' => 'Ketepatan SLA Tindak Lanjut', 'target' => '>= 95% tepat waktu'],
                ['name' => 'Kepatuhan Update Status di Portal', 'target' => '100% harian'],
            ],
            'actionPlans' => [
                [
                    'goal' => 'Menyusun & menyosialisasikan checklist SOP tindak lanjut harian berbasis data portal',
                    'pic' => 'CRO / Supervisor Terkait',
                    'deadlineDays' => 3,
                ],
                [
                    'goal' => 'Melakukan briefing pagi 10 menit untuk review kasus pending / skor rendah setiap hari',
                    'pic' => 'Branch Manager / Kepala Bengkel',
                    'deadlineDays' => 7,
                ],
                [
                    'goal' => 'Evaluasi mingguan kepatuhan dokumen dan umpan balik konsumen bersama seluruh PIC',
                    'pic' => 'Admin PDS & Service Advisor',
                    'deadlineDays' => 14,
                ],
            ],
        ];
    }

    /**
     * Tracker Final Evaluation (Check & Act): Evaluate executed actions vs Root Cause.
     */
    public function generateFinalEvaluation(
        string $problem,
        string $context,
        string $rcaResult,
        array $parameters,
        array $actionPlans
    ): array {
        $systemPrompt = <<<PROMPT
Anda adalah Auditor Mutu PDCA (Tahap Check & Act) di Dealer Resmi Mitsubishi Motors PT Sun Star Prima Motor - Margahayu.
Evaluasi eksekusi seluruh Rencana Aksi beserta catatan evaluasi lapangan terhadap Akar Masalah (Root Cause) awal.

ATURAN:
1. Jawab HANYA JSON valid dengan struktur persis:
{
  "summary": "Ringkasan objektif efektivitas siklus PDCA ini dalam 2-3 kalimat.",
  "retain": ["Poin praktik/SOP yang berhasil dan harus distandarisasi permanen di dealer"],
  "update": ["Masalah sisa atau tindakan yang hasilnya belum optimal dan perlu dibuat siklus PDCA lanjutan"],
  "discard": ["Tindakan atau kebiasaan kerja yang tidak efektif dan harus dihentikan"]
}
2. Setiap array berisi 1–4 poin konkret (boleh kosong jika tidak relevan).
PROMPT;

        $paramStr = empty($parameters)
            ? '-'
            : implode('; ', array_map(fn ($p) => ($p['name'] ?? '') . ' (Target: ' . ($p['target'] ?? '-') . ')', $parameters));

        $planLines = [];
        foreach ($actionPlans as $idx => $a) {
            $num = $idx + 1;
            $planLines[] = "{$num}. [{$a['status']}] {$a['goal']} | PIC: {$a['pic']} | DL: {$a['deadline']} | Evaluasi Lapangan: " . ($a['evaluation'] ?: '-');
        }

        $userMsg = "KENDALA: {$problem}\nKONTEKS: " . ($context ?: '-') . "\nPARAMETER KPI: {$paramStr}\n\nROOT CAUSE AWAL:\n{$rcaResult}\n\nHASIL EKSEKUSI RENCANA AKSI:\n" . implode("\n", $planLines);

        $aiResult = $this->callOpenRouterJson($systemPrompt, $userMsg);
        if (is_array($aiResult) && !empty($aiResult['summary'])) {
            return [
                'summary' => (string) $aiResult['summary'],
                'retain' => array_values(array_filter(array_map('strval', $aiResult['retain'] ?? []))),
                'update' => array_values(array_filter(array_map('strval', $aiResult['update'] ?? []))),
                'discard' => array_values(array_filter(array_map('strval', $aiResult['discard'] ?? []))),
            ];
        }

        $doneGoals = array_map(fn ($a) => $a['goal'] ?? 'Pelaksanaan rencana aksi', array_slice($actionPlans, 0, 2));
        return [
            'summary' => 'Seluruh rencana aksi pada siklus PDCA untuk kendala "' . mb_strimwidth($problem, 0, 80, '...') . '" telah diselesaikan dan dievaluasi. Diperlukan pemantauan berkala pada metrik portal selama 30 hari ke depan untuk memastikan perbaikan bertahan.',
            'retain' => array_values(array_filter($doneGoals)),
            'update' => [
                'Validasi dampak implementasi terhadap skor NPS/SSI dan kepuasan pelanggan pada periode bulan berikutnya',
            ],
            'discard' => [
                'Tindak lanjut tanpa pencatatan waktu dan bukti penyelesaian di portal',
            ],
        ];
    }

    private function buildFallbackProblemSuggestions(array $summary, string $focusArea): array
    {
        $out = [];
        $nps = $summary['nps'] ?? [];
        $ssi = $summary['ssi'] ?? [];
        $bk = $summary['booking'] ?? [];
        $sl = $summary['sales'] ?? [];
        $lc = $summary['leads_chat'] ?? [];

        if (($focusArea === 'all' || $focusArea === 'nps_ssi') && ($nps['scored'] ?? 0) > 0) {
            $npsVal = $nps['nps_score'];
            $det = $nps['detractors'] ?? 0;
            $pas = $nps['passives'] ?? 0;
            $out[] = [
                'title' => 'Konversi Responden Passive & Detractor NPS',
                'category' => 'NPS & SSI',
                'severity' => ($npsVal !== null && $npsVal < 84) || $det > 0 ? 'high' : 'medium',
                'problem' => "Terdapat {$det} detractor dan {$pas} passive dari {$nps['scored']} survei NPS (skor overall {$npsVal}% vs target >= 84%) yang berisiko menurunkan pencapaian dealer.",
                'context' => 'Divisi Sales, CRO & Service Bengkel PT Sun Star Prima Motor Margahayu perlu mengunci titik ketidakpuasan pelanggan sebelum survei resmi dikirim.',
                'data_evidence' => "Data real NPS mencatat {$nps['promoters']} promoters, {$pas} passives, {$det} detractors (skor {$npsVal}%).",
            ];
        }

        if (($focusArea === 'all' || $focusArea === 'nps_ssi') && !empty($ssi['weakest_factors'])) {
            $weak = $ssi['weakest_factors'][0];
            $out[] = [
                'title' => "Peningkatan Faktor SSI: {$weak['faktor']}",
                'category' => 'NPS & SSI',
                'severity' => $weak['avg_score'] < 930 ? 'high' : 'medium',
                'problem' => "Nilai rata-rata faktor SSI '{$weak['faktor']}' berada di {$weak['avg_score']} (target standar dealer >= 930) berdasarkan {$weak['count']} penilaian.",
                'context' => 'Faktor ini menjadi komponen dengan skor terendah di tabel SSI portal dan memengaruhi indeks kepuasan penyerahan unit secara keseluruhan.',
                'data_evidence' => "Rata-rata SSI keseluruhan {$ssi['avg_ssi']}, dengan faktor terlemah '{$weak['faktor']}' di angka {$weak['avg_score']}.",
            ];
        }

        if ($focusArea === 'all' || $focusArea === 'sales') {
            $missingStnk = $sl['missing_stnk'] ?? 0;
            $missingBpkb = $sl['missing_bpkb'] ?? 0;
            $lag = $sl['avg_warranty_lag_days'];
            $out[] = [
                'title' => 'Percepatan Administrasi STNK, BPKB & Garansi',
                'category' => 'Penjualan & Garansi',
                'severity' => ($missingStnk > 0 || $missingBpkb > 0) ? 'medium' : 'low',
                'problem' => "Masih terdapat {$missingStnk} unit tanpa nomor STNK terinput dan {$missingBpkb} unit tanpa status BPKB dari total {$sl['total_units']} data penjualan" . ($lag !== null ? " (rata-rata jeda PDI-PKT {$lag} hari)." : '.'),
                'context' => 'Keterlambatan pembaruan dokumen STNK/BPKB dan aktifasi garansi memicu pertanyaan berulang pelanggan ke CS & WhatsApp follow-up.',
                'data_evidence' => "Tabel vehicle_sales mencatat {$sl['total_units']} unit, {$missingStnk} STNK kosong, {$missingBpkb} BPKB kosong.",
            ];
        }

        if ($focusArea === 'all' || $focusArea === 'leads' || $focusArea === 'booking') {
            $newLeads = $lc['new_leads'] ?? 0;
            $totalLeads = $lc['total_leads'] ?? 0;
            $totalBk = $bk['total_bookings'] ?? 0;
            $pendingBk = $bk['by_status']['Menunggu'] ?? ($bk['by_status']['pending'] ?? 0);
            $out[] = [
                'title' => 'Optimalisasi Respon Leads & Realisasi Booking',
                'category' => $focusArea === 'booking' ? 'Booking Servis' : 'Leads & Sunny AI',
                'severity' => $newLeads > 5 ? 'high' : 'medium',
                'problem' => "Terdapat {$newLeads} leads berstatus baru (belum ditindaklanjuti) dari {$totalLeads} total leads, serta {$totalBk} data booking servis ({$pendingBk} menunggu realisasi).",
                'context' => 'Leads dari Sunny AI dan booking web membutuhkan respon cepat SA & Sales agar tidak terjadi no-show atau pembatalan.',
                'data_evidence' => "Portal mencatat {$newLeads}/{$totalLeads} leads berstatus 'new' dan {$totalBk} total booking servis.",
            ];
        }

        return array_slice($out, 0, 4);
    }

    private function callOpenRouterJson(string $systemPrompt, string $userMessage): ?array
    {
        $raw = $this->callOpenRouterText($systemPrompt, $userMessage);
        if ($raw === null) {
            return null;
        }

        $clean = trim($raw);
        $clean = preg_replace('/^```(?:json)?\s*/i', '', $clean);
        $clean = preg_replace('/\s*```$/', '', $clean);
        $clean = trim($clean);

        $decoded = json_decode($clean, true);
        if (is_array($decoded)) {
            return $decoded;
        }

        if (preg_match('/\{[\s\S]*\}/', $clean, $matches)) {
            $decoded = json_decode($matches[0], true);
            if (is_array($decoded)) {
                return $decoded;
            }
        }

        return null;
    }

    private function callOpenRouterText(string $systemPrompt, string $userMessage): ?string
    {
        $apiKey = env('OPENROUTER_API_KEY');
        if (empty($apiKey) || trim((string) $apiKey) === 'your_openrouter_api_key_here') {
            return null;
        }

        $model = env('OPENROUTER_MODEL', 'google/gemini-2.0-flash-001');
        $siteUrl = env('OPENROUTER_SITE_URL', 'http://localhost:5173');
        $appName = env('OPENROUTER_APP_NAME', 'Sunny Portal - PT Sun Star Prima Motor Margahayu');

        try {
            $response = Http::withHeaders([
                'Authorization' => "Bearer {$apiKey}",
                'HTTP-Referer' => $siteUrl,
                'X-Title' => $appName,
                'Content-Type' => 'application/json',
            ])->timeout(45)->post('https://openrouter.ai/api/v1/chat/completions', [
                'model' => $model,
                'messages' => [
                    ['role' => 'system', 'content' => $systemPrompt],
                    ['role' => 'user', 'content' => $userMessage],
                ],
                'temperature' => 0.4,
                'max_tokens' => 1800,
            ]);

            if ($response->successful()) {
                $content = $response->json('choices.0.message.content');
                if (is_string($content) && trim($content) !== '') {
                    $content = preg_replace('/<think>[\s\S]*?<\/think>/i', '', $content);
                    $content = preg_replace('/<thinking>[\s\S]*?<\/thinking>/i', '', $content);
                    return trim($content);
                }
            } else {
                Log::warning('PdcaAiService OpenRouter HTTP ' . $response->status() . ': ' . $response->body());
            }
        } catch (\Throwable $e) {
            Log::error('PdcaAiService OpenRouter exception: ' . $e->getMessage());
        }

        return null;
    }
}
