<?php

namespace App\Http\Controllers;

use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SalesRateController extends Controller
{
    /**
     * Validate and parse YYYY-MM-DD date string.
     */
    private function parseDateParam(?string $value, string $fallback): string|false
    {
        $trimmed = trim((string) $value);
        if ($trimmed === '') {
            return $fallback;
        }

        if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $trimmed, $m)) {
            return false;
        }

        $y = (int) $m[1];
        $mo = (int) $m[2];
        $d = (int) $m[3];

        if ($y < 1900 || $y > 2100 || !checkdate($mo, $d, $y)) {
            return false;
        }

        return $trimmed;
    }

    /**
     * Compute the 4-parameter performance score (Survey Rate, NPS, SSI, Warranty Time)
     * with equal 25% weight each on a 0-100 scale.
     */
    private function computeFourParamScore(
        int $total,
        int $surveyed,
        int $promotor,
        int $passiver,
        int $detraktor,
        float $ssiScoreSum,
        int $ssiScoreRows,
        float $warrantyDaysSum,
        int $warrantyCount
    ): array {
        $ratio = $total > 0 ? (int) round(($surveyed / $total) * 100) : 0;

        $npsCount = $promotor + $passiver + $detraktor;
        $nps = $npsCount > 0
            ? (int) round((($promotor - $detraktor) / $npsCount) * 100)
            : 0;

        $ssiScore = $ssiScoreRows > 0
            ? round($ssiScoreSum / $ssiScoreRows, 1)
            : null;

        $avgWarranty = $warrantyCount > 0
            ? round($warrantyDaysSum / $warrantyCount, 1)
            : 0.0;

        $scoreSurvey = (float) max(0, min(100, $ratio));
        $scoreNps = $npsCount > 0 ? (float) max(0, min(100, $nps)) : 0.0;
        $scoreSsi = $ssiScore !== null ? (float) max(0, min(100, round($ssiScore / 10, 1))) : 0.0;
        $scoreWarranty = $warrantyCount > 0
            ? (float) max(0, min(100, (int) round(100 - max(0.0, $avgWarranty - 3.0) * 10.0)))
            : 0.0;

        $skor = (int) round(($scoreSurvey + $scoreNps + $scoreSsi + $scoreWarranty) / 4);

        return [
            'ratio' => $ratio,
            'nps' => $nps,
            'ssi_score' => $ssiScore,
            'avg_warranty' => $avgWarranty,
            'skor' => $skor,
            'score_breakdown' => [
                'survey' => round($scoreSurvey, 1),
                'nps' => round($scoreNps, 1),
                'ssi' => round($scoreSsi, 1),
                'warranty' => round($scoreWarranty, 1),
            ],
        ];
    }

    public function index(Request $request): JsonResponse
    {
        $defaultStart = Carbon::now()->startOfMonth()->format('Y-m-d');
        $defaultEnd = Carbon::now()->format('Y-m-d');

        $startDate = $this->parseDateParam($request->query('start_date'), $defaultStart);
        if ($startDate === false) {
            return response()->json([
                'success' => false,
                'status' => false,
                'message' => 'Parameter start_date harus berformat YYYY-MM-DD yang valid.',
            ], 422);
        }

        $endDate = $this->parseDateParam($request->query('end_date'), $defaultEnd);
        if ($endDate === false) {
            return response()->json([
                'success' => false,
                'status' => false,
                'message' => 'Parameter end_date harus berformat YYYY-MM-DD yang valid.',
            ], 422);
        }

        if ($startDate > $endDate) {
            [$startDate, $endDate] = [$endDate, $startDate];
        }

        $vehicleSales = DB::table('vehicle_sales')
            ->select([
                'id',
                'nama',
                'kendaraan',
                'no_rangka',
                'salesman',
                'spv',
                'status_proses',
                'status_follow_up',
                'pdi_date',
                'pkt_date',
            ])
            ->whereRaw('COALESCE(pkt_date, pdi_date) BETWEEN ? AND ?', [$startDate, $endDate])
            ->orderByRaw('COALESCE(pkt_date, pdi_date) DESC')
            ->orderBy('id', 'desc')
            ->get();

        if ($vehicleSales->isEmpty()) {
            return response()->json([
                'success' => true,
                'status' => true,
                'filters' => [
                    'start_date' => $startDate,
                    'end_date' => $endDate,
                ],
                'data' => [
                    'spv_data' => [],
                ],
            ]);
        }

        $rangkaKeys = [];
        foreach ($vehicleSales as $sale) {
            $norm = strtoupper(trim((string) ($sale->no_rangka ?? '')));
            if ($norm !== '') {
                $rangkaKeys[$norm] = true;
            }
        }
        $uniqueRangkaKeys = array_keys($rangkaKeys);

        $npsByRangka = [];
        $ssiByRangka = [];

        if (!empty($uniqueRangkaKeys)) {
            foreach (array_chunk($uniqueRangkaKeys, 500) as $chunk) {
                $npsRows = DB::table('nps_data')
                    ->select(['rangka', 'survey_date', 'score', 'note'])
                    ->whereIn(DB::raw('UPPER(TRIM(rangka))'), $chunk)
                    ->orderBy('survey_date', 'desc')
                    ->orderBy('id', 'desc')
                    ->get();

                foreach ($npsRows as $row) {
                    $key = strtoupper(trim((string) $row->rangka));
                    if (!isset($npsByRangka[$key])) {
                        $npsByRangka[$key] = $row;
                    }
                }

                $ssiRows = DB::table('ssi_data')
                    ->select(['rangka', 'survey_date', 'faktor', 'score', 'note'])
                    ->whereIn(DB::raw('UPPER(TRIM(rangka))'), $chunk)
                    ->orderBy('survey_date', 'desc')
                    ->orderBy('id', 'desc')
                    ->get();

                foreach ($ssiRows as $row) {
                    $key = strtoupper(trim((string) $row->rangka));
                    $ssiByRangka[$key][] = $row;
                }
            }
        }

        $today = Carbon::today();
        $surveyedFollowUpStatuses = [
            'PUAS',
            'BIASA SAJA',
            'TIDAK PUAS',
            'KOMPLEN',
            'SARAN',
            'BERHASIL DIHUBUNGI',
        ];

        $spvBuckets = [];

        foreach ($vehicleSales as $sale) {
            $spvName = trim((string) ($sale->spv ?? ''));
            if ($spvName === '') {
                $spvName = 'Tanpa SPV';
            }

            $salesName = trim((string) ($sale->salesman ?? ''));
            if ($salesName === '') {
                $salesName = 'Tanpa Sales';
            }

            if (!isset($spvBuckets[$spvName])) {
                $spvBuckets[$spvName] = [
                    'spv' => $spvName,
                    'total' => 0,
                    'surveyed' => 0,
                    'promotor' => 0,
                    'passiver' => 0,
                    'detraktor' => 0,
                    'ssi_count' => 0,
                    'ssi_score_sum' => 0.0,
                    'ssi_score_rows' => 0,
                    'warranty_count' => 0,
                    'warranty_days_sum' => 0.0,
                    'pdi_count' => 0,
                    'detail_warranty' => [],
                    'sales_map' => [],
                ];
            }

            if (!isset($spvBuckets[$spvName]['sales_map'][$salesName])) {
                $spvBuckets[$spvName]['sales_map'][$salesName] = [
                    'sales' => $salesName,
                    'total' => 0,
                    'surveyed' => 0,
                    'promotor' => 0,
                    'passiver' => 0,
                    'detraktor' => 0,
                    'ssi_count' => 0,
                    'ssi_score_sum' => 0.0,
                    'ssi_score_rows' => 0,
                    'warranty_count' => 0,
                    'warranty_days_sum' => 0.0,
                    'pdi_count' => 0,
                    'detail_survey' => [],
                    'detail_nps' => [],
                    'detail_ssi' => [],
                    'detail_warranty' => [],
                ];
            }

            $spvBucket = &$spvBuckets[$spvName];
            $salesBucket = &$spvBuckets[$spvName]['sales_map'][$salesName];

            $rangka = (string) ($sale->no_rangka ?? '');
            $rangkaKey = strtoupper(trim($rangka));
            $npsRow = $rangkaKey !== '' ? ($npsByRangka[$rangkaKey] ?? null) : null;
            $ssiRows = $rangkaKey !== '' ? ($ssiByRangka[$rangkaKey] ?? []) : [];

            $spvBucket['total']++;
            $salesBucket['total']++;

            // 1. Survey Status
            $statusProses = strtoupper(trim((string) ($sale->status_proses ?? 'PDI')));
            $rawFu = strtoupper(trim((string) ($sale->status_follow_up ?? '')));
            $statusDetail = $rawFu !== ''
                ? $rawFu
                : ($statusProses === 'PDI' ? 'PDI' : 'PERLU FOLLOW UP');

            $isSurveyed = ($npsRow !== null)
                || !empty($ssiRows)
                || in_array($rawFu, $surveyedFollowUpStatuses, true);

            if ($isSurveyed) {
                $spvBucket['surveyed']++;
                $salesBucket['surveyed']++;
            }

            $salesBucket['detail_survey'][] = [
                'nama' => $sale->nama,
                'kendaraan' => $sale->kendaraan ?: '-',
                'rangka' => $rangka,
                'status_survey' => $isSurveyed ? 'Sudah' : 'Belum',
                'status_detail' => $statusDetail,
            ];

            // 2. NPS
            if ($npsRow !== null && $npsRow->score !== null) {
                $npsVal = (int) $npsRow->score;
                if ($npsVal >= 9) {
                    $kategori = 'promotor';
                    $spvBucket['promotor']++;
                    $salesBucket['promotor']++;
                } elseif ($npsVal >= 7) {
                    $kategori = 'passive';
                    $spvBucket['passiver']++;
                    $salesBucket['passiver']++;
                } else {
                    $kategori = 'detraktor';
                    $spvBucket['detraktor']++;
                    $salesBucket['detraktor']++;
                }

                $salesBucket['detail_nps'][] = [
                    'nama' => $sale->nama,
                    'kendaraan' => $sale->kendaraan ?: '-',
                    'rangka' => $rangka,
                    'score' => $npsVal,
                    'kategori' => $kategori,
                    'note' => $npsRow->note,
                    'survey_date' => $npsRow->survey_date,
                ];
            }

            // 3. SSI
            if (!empty($ssiRows)) {
                $consumerScores = [];
                $factorsList = [];
                foreach ($ssiRows as $ssiItem) {
                    $scoreInt = $ssiItem->score !== null ? (int) $ssiItem->score : null;
                    if ($scoreInt !== null) {
                        $consumerScores[] = $scoreInt;
                        $spvBucket['ssi_score_sum'] += $scoreInt;
                        $spvBucket['ssi_score_rows']++;
                        $salesBucket['ssi_score_sum'] += $scoreInt;
                        $salesBucket['ssi_score_rows']++;
                    }
                    $factorsList[] = [
                        'faktor' => $ssiItem->faktor ?: 'Tanpa Faktor',
                        'score' => $scoreInt,
                        'note' => $ssiItem->note,
                        'survey_date' => $ssiItem->survey_date,
                    ];
                }

                if (!empty($consumerScores)) {
                    $spvBucket['ssi_count']++;
                    $salesBucket['ssi_count']++;
                    $avgConsumerSsi = round(array_sum($consumerScores) / count($consumerScores), 1);

                    $salesBucket['detail_ssi'][] = [
                        'nama' => $sale->nama,
                        'kendaraan' => $sale->kendaraan ?: '-',
                        'rangka' => $rangka,
                        'avg_score' => $avgConsumerSsi,
                        'factor_count' => count($consumerScores),
                        'factors' => $factorsList,
                    ];
                }
            }

            // 4. Warranty Time
            $pdiDateStr = $sale->pdi_date ? substr((string) $sale->pdi_date, 0, 10) : null;
            $pktDateStr = $sale->pkt_date ? substr((string) $sale->pkt_date, 0, 10) : null;

            if ($pktDateStr !== null && $pktDateStr !== '' && $statusProses !== 'PDI') {
                $days = ($pdiDateStr !== null && $pdiDateStr !== '')
                    ? max(0, (int) Carbon::parse($pdiDateStr)->diffInDays(Carbon::parse($pktDateStr), false))
                    : 0;
                $wStatus = 'SELESAI';
                $waDate = $pktDateStr;
            } else {
                $spvBucket['pdi_count']++;
                $salesBucket['pdi_count']++;
                $days = ($pdiDateStr !== null && $pdiDateStr !== '')
                    ? max(0, (int) Carbon::parse($pdiDateStr)->diffInDays($today, false))
                    : 0;
                $wStatus = 'PDI';
                $waDate = null;
            }

            $spvBucket['warranty_count']++;
            $spvBucket['warranty_days_sum'] += $days;
            $salesBucket['warranty_count']++;
            $salesBucket['warranty_days_sum'] += $days;

            $warrantyEntry = [
                'nama' => $sale->nama,
                'kendaraan' => $sale->kendaraan ?: '-',
                'rangka' => $rangka,
                'pdi_date' => $pdiDateStr,
                'wa_date' => $waDate,
                'days' => $days,
                'status' => $wStatus,
            ];
            $spvBucket['detail_warranty'][] = $warrantyEntry;
            $salesBucket['detail_warranty'][] = $warrantyEntry;

            unset($spvBucket, $salesBucket);
        }

        $spvList = [];
        foreach ($spvBuckets as $spvBucket) {
            $salesList = [];
            foreach ($spvBucket['sales_map'] as $salesBucket) {
                $salesMetrics = $this->computeFourParamScore(
                    $salesBucket['total'],
                    $salesBucket['surveyed'],
                    $salesBucket['promotor'],
                    $salesBucket['passiver'],
                    $salesBucket['detraktor'],
                    $salesBucket['ssi_score_sum'],
                    $salesBucket['ssi_score_rows'],
                    $salesBucket['warranty_days_sum'],
                    $salesBucket['warranty_count']
                );

                $salesList[] = [
                    'sales' => $salesBucket['sales'],
                    'total' => $salesBucket['total'],
                    'surveyed' => $salesBucket['surveyed'],
                    'ratio' => $salesMetrics['ratio'],
                    'promotor' => $salesBucket['promotor'],
                    'passiver' => $salesBucket['passiver'],
                    'detraktor' => $salesBucket['detraktor'],
                    'nps' => $salesMetrics['nps'],
                    'ssi_score' => $salesMetrics['ssi_score'],
                    'ssi_count' => $salesBucket['ssi_count'],
                    'avg_warranty' => $salesMetrics['avg_warranty'],
                    'warranty_count' => $salesBucket['warranty_count'],
                    'pdi_count' => $salesBucket['pdi_count'],
                    'skor' => $salesMetrics['skor'],
                    'score_breakdown' => $salesMetrics['score_breakdown'],
                    'detail_survey' => $salesBucket['detail_survey'],
                    'detail_nps' => $salesBucket['detail_nps'],
                    'detail_ssi' => $salesBucket['detail_ssi'],
                    'detail_warranty' => $salesBucket['detail_warranty'],
                ];
            }

            usort($salesList, function (array $a, array $b) {
                if ($b['skor'] !== $a['skor']) {
                    return $b['skor'] <=> $a['skor'];
                }
                return $b['total'] <=> $a['total'];
            });

            $spvMetrics = $this->computeFourParamScore(
                $spvBucket['total'],
                $spvBucket['surveyed'],
                $spvBucket['promotor'],
                $spvBucket['passiver'],
                $spvBucket['detraktor'],
                $spvBucket['ssi_score_sum'],
                $spvBucket['ssi_score_rows'],
                $spvBucket['warranty_days_sum'],
                $spvBucket['warranty_count']
            );

            $spvList[] = [
                'spv' => $spvBucket['spv'],
                'total' => $spvBucket['total'],
                'surveyed' => $spvBucket['surveyed'],
                'ratio' => $spvMetrics['ratio'],
                'promotor' => $spvBucket['promotor'],
                'passiver' => $spvBucket['passiver'],
                'detraktor' => $spvBucket['detraktor'],
                'nps' => $spvMetrics['nps'],
                'ssi_score' => $spvMetrics['ssi_score'],
                'ssi_count' => $spvBucket['ssi_count'],
                'ssi_score_sum' => $spvBucket['ssi_score_sum'],
                'ssi_score_rows' => $spvBucket['ssi_score_rows'],
                'avg_warranty' => $spvMetrics['avg_warranty'],
                'warranty_count' => $spvBucket['warranty_count'],
                'pdi_count' => $spvBucket['pdi_count'],
                'skor' => $spvMetrics['skor'],
                'score_breakdown' => $spvMetrics['score_breakdown'],
                'detail_warranty' => $spvBucket['detail_warranty'],
                'sales_list' => $salesList,
            ];
        }

        usort($spvList, function (array $a, array $b) {
            if ($b['skor'] !== $a['skor']) {
                return $b['skor'] <=> $a['skor'];
            }
            return $b['total'] <=> $a['total'];
        });

        return response()->json([
            'success' => true,
            'status' => true,
            'filters' => [
                'start_date' => $startDate,
                'end_date' => $endDate,
            ],
            'data' => [
                'spv_data' => $spvList,
            ],
        ]);
    }
}
