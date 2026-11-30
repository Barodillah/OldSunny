<?php

namespace App\Http\Controllers;

use App\Models\NpsData;
use App\Models\SsiData;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class NpsSsiController extends Controller
{
    private const MAX_UPLOAD_ERRORS = 10;

    /**
     * Parse YYYY-MM query parameter into date boundaries.
     * Returns null if empty, false if invalid format, or array with start/end dates.
     */
    private function parseYearMonth(?string $value): array|false|null
    {
        $trimmed = trim((string) $value);
        if ($trimmed === '') {
            return null;
        }

        if (!preg_match('/^(\d{4})-(\d{2})$/', $trimmed, $m)) {
            return false;
        }

        $year = (int) $m[1];
        $month = (int) $m[2];
        if ($year < 1900 || $year > 2100 || !checkdate($month, 1, $year)) {
            return false;
        }

        $start = Carbon::createFromDate($year, $month, 1)->startOfMonth();
        $end = $start->copy()->endOfMonth();

        return [
            'ym' => $trimmed,
            'start' => $start->format('Y-m-d'),
            'end' => $end->format('Y-m-d'),
        ];
    }

    /**
     * Strictly parse survey_date into Y-m-d format or return null if invalid.
     */
    private function parseSurveyDate(mixed $value): ?string
    {
        if ($value === null || is_bool($value) || is_array($value) || is_object($value)) {
            return null;
        }

        if (is_int($value) || is_float($value) || (is_string($value) && preg_match('/^\d+(\.\d+)?$/', trim($value)))) {
            $num = (float) $value;
            if ($num >= 20000 && $num <= 80000) {
                $unixTimestamp = ($num - 25569) * 86400;
                return gmdate('Y-m-d', (int) round($unixTimestamp));
            }
            return null;
        }

        $str = trim((string) $value);
        if ($str === '' || $str === '-' || $str === '0000-00-00') {
            return null;
        }

        if (preg_match('/^(\d{4})[\/\-](\d{2})[\/\-](\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+\-]\d{2}:?\d{2})?)?$/', $str, $m)) {
            $y = (int) $m[1];
            $mo = (int) $m[2];
            $d = (int) $m[3];
            if ($y >= 1900 && $y <= 2100 && checkdate($mo, $d, $y)) {
                return sprintf('%04d-%02d-%02d', $y, $mo, $d);
            }
            return null;
        }

        if (preg_match('/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/', $str, $m)) {
            $d = (int) $m[1];
            $mo = (int) $m[2];
            $y = (int) $m[3];
            if ($y >= 1900 && $y <= 2100 && checkdate($mo, $d, $y)) {
                return sprintf('%04d-%02d-%02d', $y, $mo, $d);
            }
            return null;
        }

        return null;
    }

    /**
     * Validate integer score within [$min, $max] or empty/null.
     */
    private function parseScore(mixed $raw, int $min, int $max): array
    {
        if ($raw === null) {
            return ['valid' => true, 'value' => null, 'reason' => null];
        }

        if (is_string($raw) && trim($raw) === '') {
            return ['valid' => true, 'value' => null, 'reason' => null];
        }

        if (is_bool($raw) || is_array($raw) || is_object($raw)) {
            return ['valid' => false, 'value' => null, 'reason' => "Score harus berupa angka bulat {$min}-{$max}."];
        }

        $val = null;
        if (is_int($raw)) {
            $val = $raw;
        } elseif (is_float($raw)) {
            if (is_finite($raw) && floor($raw) == $raw) {
                $val = (int) $raw;
            }
        } elseif (is_string($raw)) {
            $trimmed = trim($raw);
            if (preg_match('/^-?\d+$/', $trimmed)) {
                $val = (int) $trimmed;
            }
        }

        if ($val === null) {
            return ['valid' => false, 'value' => null, 'reason' => "Score tidak valid (harus angka bulat {$min}-{$max})."];
        }

        if ($val < $min || $val > $max) {
            return ['valid' => false, 'value' => null, 'reason' => "Score di luar rentang {$min}-{$max} (diterima: {$val})."];
        }

        return ['valid' => true, 'value' => $val, 'reason' => null];
    }

    private function nullableTrimmedString(mixed $value): ?string
    {
        if ($value === null || is_array($value) || is_object($value)) {
            return null;
        }

        $trimmed = trim((string) $value);
        return $trimmed === '' ? null : $trimmed;
    }

    private function extractRowsPayload(Request $request): ?array
    {
        $rows = $request->input('rows');
        if (is_array($rows)) {
            return $rows;
        }

        $rawContent = $request->getContent();
        if (is_string($rawContent) && trim($rawContent) !== '') {
            $decoded = json_decode($rawContent, true);
            if (is_array($decoded) && isset($decoded['rows']) && is_array($decoded['rows'])) {
                return $decoded['rows'];
            }
        }

        return null;
    }

    public function npsSummary(Request $request): JsonResponse
    {
        $from = $this->parseYearMonth($request->query('from'));
        if ($from === false) {
            return response()->json([
                'success' => false,
                'message' => 'Parameter from harus berformat YYYY-MM yang valid.',
            ], 422);
        }

        $to = $this->parseYearMonth($request->query('to'));
        if ($to === false) {
            return response()->json([
                'success' => false,
                'message' => 'Parameter to harus berformat YYYY-MM yang valid.',
            ], 422);
        }

        $query = DB::table('nps_data');
        if ($from !== null) {
            $query->where('survey_date', '>=', $from['start']);
        }
        if ($to !== null) {
            $query->where('survey_date', '<=', $to['end']);
        }

        $rows = $query
            ->selectRaw("DATE_FORMAT(survey_date, '%Y-%m') AS month")
            ->selectRaw('COUNT(*) AS total')
            ->selectRaw('COUNT(score) AS scored')
            ->selectRaw('SUM(CASE WHEN score BETWEEN 9 AND 10 THEN 1 ELSE 0 END) AS promoters')
            ->selectRaw('SUM(CASE WHEN score BETWEEN 7 AND 8 THEN 1 ELSE 0 END) AS passives')
            ->selectRaw('SUM(CASE WHEN score BETWEEN 0 AND 6 THEN 1 ELSE 0 END) AS detractors')
            ->selectRaw('SUM(score) AS score_sum')
            ->selectRaw('AVG(score) AS avg_score')
            ->groupByRaw("DATE_FORMAT(survey_date, '%Y-%m')")
            ->orderByRaw("DATE_FORMAT(survey_date, '%Y-%m') ASC")
            ->get();

        $months = [];
        $overallTotal = 0;
        $overallScored = 0;
        $overallPromoters = 0;
        $overallPassives = 0;
        $overallDetractors = 0;
        $overallScoreSum = 0.0;

        foreach ($rows as $row) {
            $total = (int) $row->total;
            $scored = (int) $row->scored;
            $promoters = (int) $row->promoters;
            $passives = (int) $row->passives;
            $detractors = (int) $row->detractors;
            $scoreSum = $row->score_sum !== null ? (float) $row->score_sum : 0.0;

            $npsScore = $scored > 0
                ? round((($promoters - $detractors) / $scored) * 100, 2)
                : null;
            $avgScore = $scored > 0 && $row->avg_score !== null
                ? round((float) $row->avg_score, 2)
                : null;

            $months[] = [
                'month' => $row->month,
                'total' => $total,
                'scored' => $scored,
                'promoters' => $promoters,
                'passives' => $passives,
                'detractors' => $detractors,
                'nps_score' => $npsScore,
                'avg_score' => $avgScore,
            ];

            $overallTotal += $total;
            $overallScored += $scored;
            $overallPromoters += $promoters;
            $overallPassives += $passives;
            $overallDetractors += $detractors;
            $overallScoreSum += $scoreSum;
        }

        $overallNps = $overallScored > 0
            ? round((($overallPromoters - $overallDetractors) / $overallScored) * 100, 2)
            : null;
        $overallAvg = $overallScored > 0
            ? round($overallScoreSum / $overallScored, 2)
            : null;

        return response()->json([
            'success' => true,
            'filters' => [
                'from' => $from['ym'] ?? null,
                'to' => $to['ym'] ?? null,
            ],
            'months' => $months,
            'overall' => [
                'total' => $overallTotal,
                'scored' => $overallScored,
                'promoters' => $overallPromoters,
                'passives' => $overallPassives,
                'detractors' => $overallDetractors,
                'nps_score' => $overallNps,
                'avg_score' => $overallAvg,
            ],
        ]);
    }

    public function npsList(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $perPage = min(100, max(1, (int) $request->query('per_page', 25)));
        $search = trim((string) $request->query('search', ''));
        $month = $this->parseYearMonth($request->query('month'));

        if ($month === false) {
            return response()->json([
                'success' => false,
                'message' => 'Parameter month harus berformat YYYY-MM yang valid.',
            ], 422);
        }

        $query = NpsData::query();

        if ($month !== null) {
            $query->whereBetween('survey_date', [$month['start'], $month['end']]);
        }

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('nama', 'like', "%{$search}%")
                    ->orWhere('rangka', 'like', "%{$search}%")
                    ->orWhere('kendaraan', 'like', "%{$search}%")
                    ->orWhere('note', 'like', "%{$search}%");
            });
        }

        $paginator = $query
            ->orderBy('survey_date', 'desc')
            ->orderBy('id', 'desc')
            ->paginate($perPage, ['*'], 'page', $page);

        return response()->json([
            'success' => true,
            'data' => $paginator->items(),
            'total' => $paginator->total(),
            'per_page' => $paginator->perPage(),
            'current_page' => $paginator->currentPage(),
            'last_page' => $paginator->lastPage(),
        ]);
    }

    public function npsUpload(Request $request): JsonResponse
    {
        $rows = $this->extractRowsPayload($request);
        if ($rows === null) {
            return response()->json([
                'success' => false,
                'message' => 'Payload harus memuat array rows.',
            ], 422);
        }

        $result = DB::transaction(function () use ($rows) {
            $validRows = [];
            $skippedInvalid = 0;
            $errors = [];

            foreach ($rows as $index => $row) {
                $rowNum = $index + 1;
                if (!is_array($row)) {
                    $skippedInvalid++;
                    if (count($errors) < self::MAX_UPLOAD_ERRORS) {
                        $errors[] = ['row' => $rowNum, 'rangka' => null, 'reason' => 'Format baris tidak valid.'];
                    }
                    continue;
                }

                $nama = $this->nullableTrimmedString($row['nama'] ?? null);
                $rangka = $this->nullableTrimmedString($row['rangka'] ?? null);
                $kendaraan = $this->nullableTrimmedString($row['kendaraan'] ?? null);
                $note = $this->nullableTrimmedString($row['note'] ?? null);
                $surveyDate = $this->parseSurveyDate($row['survey_date'] ?? null);
                $scoreCheck = $this->parseScore($row['score'] ?? null, 0, 10);

                $reasons = [];
                if ($surveyDate === null) {
                    $reasons[] = 'survey_date tidak valid.';
                }
                if ($nama === null) {
                    $reasons[] = 'nama wajib diisi.';
                } elseif (mb_strlen($nama) > 100) {
                    $reasons[] = 'nama maksimal 100 karakter.';
                }
                if ($rangka === null) {
                    $reasons[] = 'rangka wajib diisi.';
                } elseif (mb_strlen($rangka) > 50) {
                    $reasons[] = 'rangka maksimal 50 karakter.';
                }
                if ($kendaraan !== null && mb_strlen($kendaraan) > 100) {
                    $reasons[] = 'kendaraan maksimal 100 karakter.';
                }
                if (!$scoreCheck['valid']) {
                    $reasons[] = $scoreCheck['reason'];
                }

                if (!empty($reasons)) {
                    $skippedInvalid++;
                    if (count($errors) < self::MAX_UPLOAD_ERRORS) {
                        $errors[] = [
                            'row' => $rowNum,
                            'rangka' => $rangka,
                            'reason' => implode(' ', $reasons),
                        ];
                    }
                    continue;
                }

                $validRows[] = [
                    'survey_date' => $surveyDate,
                    'nama' => $nama,
                    'rangka' => $rangka,
                    'kendaraan' => $kendaraan,
                    'score' => $scoreCheck['value'],
                    'note' => $note,
                ];
            }

            $seen = [];
            if (!empty($validRows)) {
                $rangkaSet = array_values(array_unique(array_column($validRows, 'rangka')));
                foreach (array_chunk($rangkaSet, 500) as $chunk) {
                    $existing = DB::table('nps_data')
                        ->whereIn('rangka', $chunk)
                        ->get(['rangka', 'survey_date']);

                    foreach ($existing as $item) {
                        $key = mb_strtoupper((string) $item->rangka) . '|' . (string) $item->survey_date;
                        $seen[$key] = true;
                    }
                }
            }

            $inserted = 0;
            $skippedDuplicate = 0;
            $now = now();

            foreach ($validRows as $item) {
                $key = mb_strtoupper($item['rangka']) . '|' . $item['survey_date'];
                if (isset($seen[$key])) {
                    $skippedDuplicate++;
                    continue;
                }

                $affected = DB::table('nps_data')->insertOrIgnore([
                    'survey_date' => $item['survey_date'],
                    'nama' => $item['nama'],
                    'rangka' => $item['rangka'],
                    'kendaraan' => $item['kendaraan'],
                    'score' => $item['score'],
                    'note' => $item['note'],
                    'created_at' => $now,
                ]);

                $seen[$key] = true;
                if ($affected > 0) {
                    $inserted++;
                } else {
                    $skippedDuplicate++;
                }
            }

            return [
                'inserted' => $inserted,
                'skipped_duplicate' => $skippedDuplicate,
                'skipped_invalid' => $skippedInvalid,
                'errors' => $errors,
            ];
        });

        return response()->json([
            'success' => true,
            'inserted' => $result['inserted'],
            'skipped_duplicate' => $result['skipped_duplicate'],
            'skipped_invalid' => $result['skipped_invalid'],
            'errors' => $result['errors'],
        ]);
    }

    public function ssiSummary(Request $request): JsonResponse
    {
        $from = $this->parseYearMonth($request->query('from'));
        if ($from === false) {
            return response()->json([
                'success' => false,
                'message' => 'Parameter from harus berformat YYYY-MM yang valid.',
            ], 422);
        }

        $to = $this->parseYearMonth($request->query('to'));
        if ($to === false) {
            return response()->json([
                'success' => false,
                'message' => 'Parameter to harus berformat YYYY-MM yang valid.',
            ], 422);
        }

        $query = DB::table('ssi_data');
        if ($from !== null) {
            $query->where('survey_date', '>=', $from['start']);
        }
        if ($to !== null) {
            $query->where('survey_date', '<=', $to['end']);
        }

        $rows = $query
            ->selectRaw("DATE_FORMAT(survey_date, '%Y-%m') AS month")
            ->selectRaw('COUNT(*) AS total')
            ->selectRaw('COUNT(score) AS scored')
            ->selectRaw('SUM(score) AS score_sum')
            ->selectRaw('AVG(score) AS avg_ssi')
            ->groupByRaw("DATE_FORMAT(survey_date, '%Y-%m')")
            ->orderByRaw("DATE_FORMAT(survey_date, '%Y-%m') ASC")
            ->get();

        $months = [];
        $overallTotal = 0;
        $overallScored = 0;
        $overallScoreSum = 0.0;

        foreach ($rows as $row) {
            $total = (int) $row->total;
            $scored = (int) $row->scored;
            $scoreSum = $row->score_sum !== null ? (float) $row->score_sum : 0.0;
            $avgSsi = $scored > 0 && $row->avg_ssi !== null
                ? round((float) $row->avg_ssi, 2)
                : null;

            $months[] = [
                'month' => $row->month,
                'total' => $total,
                'scored' => $scored,
                'avg_ssi' => $avgSsi,
            ];

            $overallTotal += $total;
            $overallScored += $scored;
            $overallScoreSum += $scoreSum;
        }

        $overallAvgSsi = $overallScored > 0
            ? round($overallScoreSum / $overallScored, 2)
            : null;

        return response()->json([
            'success' => true,
            'filters' => [
                'from' => $from['ym'] ?? null,
                'to' => $to['ym'] ?? null,
            ],
            'months' => $months,
            'overall' => [
                'total' => $overallTotal,
                'scored' => $overallScored,
                'avg_ssi' => $overallAvgSsi,
            ],
        ]);
    }

    public function ssiList(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $perPage = min(100, max(1, (int) $request->query('per_page', 25)));
        $search = trim((string) $request->query('search', ''));
        $faktor = trim((string) $request->query('faktor', ''));
        $month = $this->parseYearMonth($request->query('month'));

        if ($month === false) {
            return response()->json([
                'success' => false,
                'message' => 'Parameter month harus berformat YYYY-MM yang valid.',
            ], 422);
        }

        $query = SsiData::query();

        if ($month !== null) {
            $query->whereBetween('survey_date', [$month['start'], $month['end']]);
        }

        if ($faktor !== '' && strtolower($faktor) !== 'all') {
            $query->where('faktor', $faktor);
        }

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('nama', 'like', "%{$search}%")
                    ->orWhere('rangka', 'like', "%{$search}%")
                    ->orWhere('kendaraan', 'like', "%{$search}%")
                    ->orWhere('faktor', 'like', "%{$search}%")
                    ->orWhere('note', 'like', "%{$search}%");
            });
        }

        $paginator = $query
            ->orderBy('survey_date', 'desc')
            ->orderBy('id', 'desc')
            ->paginate($perPage, ['*'], 'page', $page);

        return response()->json([
            'success' => true,
            'data' => $paginator->items(),
            'total' => $paginator->total(),
            'per_page' => $paginator->perPage(),
            'current_page' => $paginator->currentPage(),
            'last_page' => $paginator->lastPage(),
        ]);
    }

    public function ssiUpload(Request $request): JsonResponse
    {
        $rows = $this->extractRowsPayload($request);
        if ($rows === null) {
            return response()->json([
                'success' => false,
                'message' => 'Payload harus memuat array rows.',
            ], 422);
        }

        $result = DB::transaction(function () use ($rows) {
            $validRows = [];
            $skippedInvalid = 0;
            $errors = [];

            foreach ($rows as $index => $row) {
                $rowNum = $index + 1;
                if (!is_array($row)) {
                    $skippedInvalid++;
                    if (count($errors) < self::MAX_UPLOAD_ERRORS) {
                        $errors[] = ['row' => $rowNum, 'rangka' => null, 'reason' => 'Format baris tidak valid.'];
                    }
                    continue;
                }

                $nama = $this->nullableTrimmedString($row['nama'] ?? null);
                $rangka = $this->nullableTrimmedString($row['rangka'] ?? null);
                $kendaraan = $this->nullableTrimmedString($row['kendaraan'] ?? null);
                $faktor = $this->nullableTrimmedString($row['faktor'] ?? null);
                $note = $this->nullableTrimmedString($row['note'] ?? null);
                $surveyDate = $this->parseSurveyDate($row['survey_date'] ?? null);
                $scoreCheck = $this->parseScore($row['score'] ?? null, 0, 1000);

                $reasons = [];
                if ($surveyDate === null) {
                    $reasons[] = 'survey_date tidak valid.';
                }
                if ($nama === null) {
                    $reasons[] = 'nama wajib diisi.';
                } elseif (mb_strlen($nama) > 100) {
                    $reasons[] = 'nama maksimal 100 karakter.';
                }
                if ($rangka === null) {
                    $reasons[] = 'rangka wajib diisi.';
                } elseif (mb_strlen($rangka) > 50) {
                    $reasons[] = 'rangka maksimal 50 karakter.';
                }
                if ($kendaraan !== null && mb_strlen($kendaraan) > 100) {
                    $reasons[] = 'kendaraan maksimal 100 karakter.';
                }
                if ($faktor !== null && mb_strlen($faktor) > 100) {
                    $reasons[] = 'faktor maksimal 100 karakter.';
                }
                if (!$scoreCheck['valid']) {
                    $reasons[] = $scoreCheck['reason'];
                }

                if (!empty($reasons)) {
                    $skippedInvalid++;
                    if (count($errors) < self::MAX_UPLOAD_ERRORS) {
                        $errors[] = [
                            'row' => $rowNum,
                            'rangka' => $rangka,
                            'reason' => implode(' ', $reasons),
                        ];
                    }
                    continue;
                }

                $validRows[] = [
                    'survey_date' => $surveyDate,
                    'nama' => $nama,
                    'rangka' => $rangka,
                    'kendaraan' => $kendaraan,
                    'faktor' => $faktor,
                    'score' => $scoreCheck['value'],
                    'note' => $note,
                ];
            }

            $seen = [];
            if (!empty($validRows)) {
                $rangkaSet = array_values(array_unique(array_column($validRows, 'rangka')));
                foreach (array_chunk($rangkaSet, 500) as $chunk) {
                    $existing = DB::table('ssi_data')
                        ->whereIn('rangka', $chunk)
                        ->get(['rangka', 'survey_date', 'faktor']);

                    foreach ($existing as $item) {
                        $faktorKey = $item->faktor === null ? "\0NULL" : mb_strtoupper((string) $item->faktor);
                        $key = mb_strtoupper((string) $item->rangka) . '|' . (string) $item->survey_date . '|' . $faktorKey;
                        $seen[$key] = true;
                    }
                }
            }

            $inserted = 0;
            $skippedDuplicate = 0;
            $now = now();

            foreach ($validRows as $item) {
                $faktorKey = $item['faktor'] === null ? "\0NULL" : mb_strtoupper($item['faktor']);
                $key = mb_strtoupper($item['rangka']) . '|' . $item['survey_date'] . '|' . $faktorKey;
                if (isset($seen[$key])) {
                    $skippedDuplicate++;
                    continue;
                }

                $affected = DB::table('ssi_data')->insertOrIgnore([
                    'survey_date' => $item['survey_date'],
                    'nama' => $item['nama'],
                    'rangka' => $item['rangka'],
                    'kendaraan' => $item['kendaraan'],
                    'faktor' => $item['faktor'],
                    'score' => $item['score'],
                    'note' => $item['note'],
                    'created_at' => $now,
                ]);

                $seen[$key] = true;
                if ($affected > 0) {
                    $inserted++;
                } else {
                    $skippedDuplicate++;
                }
            }

            return [
                'inserted' => $inserted,
                'skipped_duplicate' => $skippedDuplicate,
                'skipped_invalid' => $skippedInvalid,
                'errors' => $errors,
            ];
        });

        return response()->json([
            'success' => true,
            'inserted' => $result['inserted'],
            'skipped_duplicate' => $result['skipped_duplicate'],
            'skipped_invalid' => $result['skipped_invalid'],
            'errors' => $result['errors'],
        ]);
    }
}
