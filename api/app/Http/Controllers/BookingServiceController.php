<?php

namespace App\Http\Controllers;

use App\Models\BookingStatusLog;
use App\Models\DataBooking;
use App\Models\KonsumenBooking;
use App\Models\VehicleSale;
use App\Models\VehicleSaleStatusLog;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class BookingServiceController extends Controller
{
    public const VALID_SLOTS = ['08:00', '09:00', '10:00', '11:00', '13:00'];

    public static function normalizeHour($jam = null): string
    {
        if ($jam === null || trim((string) $jam) === '') {
            return '08:00';
        }
        if (is_numeric($jam)) {
            $num = (float) $jam;
            if ($num >= 0 && $num < 1) {
                $totalMinutes = (int) round($num * 24 * 60);
                $hh = str_pad((string) (intdiv($totalMinutes, 60) % 24), 2, '0', STR_PAD_LEFT);
                $mm = str_pad((string) ($totalMinutes % 60), 2, '0', STR_PAD_LEFT);
                return "{$hh}:{$mm}";
            }
        }
        $clean = trim(str_replace('.', ':', (string) $jam));
        if (preg_match('/^(\d{1,2}):(\d{2})/', $clean, $m)) {
            $h = str_pad($m[1], 2, '0', STR_PAD_LEFT);
            $slot = $h . ':00';
            if (in_array($slot, self::VALID_SLOTS, true)) {
                return $slot;
            }
            return $h . ':' . $m[2];
        }
        if (preg_match('/^(\d{1,2})$/', $clean, $m)) {
            $h = str_pad($m[1], 2, '0', STR_PAD_LEFT);
            return $h . ':00';
        }
        return '08:00';
    }

    private static function normalizeBookingDate($rawDate, string $fallbackDate): string
    {
        if ($rawDate === null) {
            return $fallbackDate;
        }

        if (is_numeric($rawDate)) {
            $num = (float) $rawDate;
            if ($num > 20000 && $num < 80000) {
                return Carbon::create(1899, 12, 30)->addDays((int) floor($num))->format('Y-m-d');
            }
        }

        $str = trim((string) $rawDate);
        if ($str === '') {
            return $fallbackDate;
        }

        if (preg_match('/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/', $str, $m)) {
            try {
                return Carbon::createFromFormat('d-m-Y', "{$m[1]}-{$m[2]}-{$m[3]}")->format('Y-m-d');
            } catch (\Throwable $e) {
                return $fallbackDate;
            }
        }

        try {
            return Carbon::parse($str)->format('Y-m-d');
        } catch (\Throwable $e) {
            return $fallbackDate;
        }
    }

    public static function getSlotQuotasForDate(string $tanggal): array
    {
        try {
            $dt = Carbon::parse($tanggal);
        } catch (\Throwable $e) {
            $dt = Carbon::today();
        }

        $isSunday = $dt->dayOfWeek === Carbon::SUNDAY;

        $counts = DataBooking::whereDate('tanggal_booking', $dt->format('Y-m-d'))
            ->whereNotIn('status', ['CANCEL', 'BATAL'])
            ->select('jam_booking', DB::raw('count(*) as total'))
            ->groupBy('jam_booking')
            ->get();

        $hourMap = [];
        foreach ($counts as $row) {
            $norm = substr(trim((string) $row->jam_booking), 0, 5);
            $hourMap[$norm] = ($hourMap[$norm] ?? 0) + (int) $row->total;
        }

        $slots = [];
        foreach (self::VALID_SLOTS as $jam) {
            if ($isSunday && $jam === '13:00') {
                continue;
            }
            $max = $isSunday ? 3 : ($jam === '13:00' ? 3 : 6);
            $total = $hourMap[$jam] ?? 0;
            $slots[] = [
                'jam' => $jam,
                'total' => $total,
                'max' => $max,
                'remaining' => max(0, $max - $total),
                'available' => $total < $max,
                'minor_only' => $jam === '13:00',
            ];
        }

        return [
            'tanggal' => $dt->format('Y-m-d'),
            'is_sunday' => $isSunday,
            'slots' => $slots,
        ];
    }

    public static function syncKonsumenAndPromote(array $attrs): ?KonsumenBooking
    {
        $rawNopol = $attrs['no_polisi'] ?? ($attrs['nopol'] ?? '');
        $formattedNopol = KonsumenBooking::formatNopol($rawNopol);
        if (!$formattedNopol) {
            return null;
        }

        $konsumen = KonsumenBooking::findByNopol($formattedNopol);
        $inputPhone = $attrs['phone'] ?? ($attrs['telp'] ?? null);
        $inputRangka = $attrs['no_rangka'] ?? ($attrs['rangka'] ?? null);

        if (!$konsumen) {
            $sale = VehicleSale::whereRaw("REPLACE(UPPER(stnk), ' ', '') = ?", [$formattedNopol])->first();
            if (!$sale && !empty($inputRangka)) {
                $sale = VehicleSale::whereRaw('UPPER(TRIM(no_rangka)) = ?', [strtoupper(trim((string) $inputRangka))])->first();
            }

            $konsumen = KonsumenBooking::create([
                'no_polisi' => $formattedNopol,
                'nama' => !empty($attrs['nama']) ? strtoupper(trim((string) $attrs['nama'])) : ($sale ? strtoupper($sale->nama) : null),
                'phone' => !empty($inputPhone) ? trim((string) $inputPhone) : ($sale ? $sale->phone : null),
                'kendaraan' => !empty($attrs['kendaraan']) ? strtoupper(trim((string) $attrs['kendaraan'])) : ($sale ? strtoupper($sale->kendaraan) : null),
                'no_rangka' => !empty($inputRangka) ? strtoupper(trim((string) $inputRangka)) : ($sale ? strtoupper($sale->no_rangka) : null),
                'tipe_konsumen' => 'Biasa',
            ]);
        } else {
            $updates = [];
            if ($konsumen->no_polisi !== $formattedNopol) {
                $updates['no_polisi'] = $formattedNopol;
            }
            if (!empty($attrs['nama']) && (empty($konsumen->nama) || $konsumen->nama === '-' || !empty($attrs['overwrite_customer']))) {
                $updates['nama'] = strtoupper(trim((string) $attrs['nama']));
            }
            if (!empty($inputPhone) && (empty($konsumen->phone) || $konsumen->phone === '-' || !empty($attrs['overwrite_customer']))) {
                $updates['phone'] = trim((string) $inputPhone);
            }
            if (!empty($attrs['kendaraan']) && (empty($konsumen->kendaraan) || $konsumen->kendaraan === '-' || !empty($attrs['overwrite_customer']))) {
                $updates['kendaraan'] = strtoupper(trim((string) $attrs['kendaraan']));
            }
            if (!empty($inputRangka) && (empty($konsumen->no_rangka) || !empty($attrs['overwrite_customer']))) {
                $updates['no_rangka'] = strtoupper(trim((string) $inputRangka));
            }

            if (!empty($updates)) {
                $konsumen->update($updates);
            }
        }

        $totalBookings = DataBooking::where(function ($q) use ($konsumen, $formattedNopol) {
            $q->where('konsumen_booking_id', $konsumen->id)
                ->orWhereRaw("REPLACE(UPPER(no_polisi), ' ', '') = ?", [$formattedNopol]);
        })->whereNotIn('status', ['CANCEL', 'BATAL'])->count();

        if ($totalBookings >= 4 && KonsumenBooking::tipeKonsumenLevel($konsumen->tipe_konsumen) < 2) {
            $konsumen->update(['tipe_konsumen' => 'Loyal']);
        }

        return $konsumen;
    }

    public function checkNopol(Request $request)
    {
        $rawNopol = trim((string) $request->query('nopol', $request->query('no_polisi', '')));
        if (!$rawNopol) {
            return response()->json([
                'status' => 'not_found',
                'message' => 'Nomor polisi belum diisi.',
            ]);
        }

        $formattedNopol = KonsumenBooking::formatNopol($rawNopol);
        $konsumen = KonsumenBooking::findByNopol($formattedNopol);

        if (!$konsumen) {
            $sale = VehicleSale::whereRaw("REPLACE(UPPER(stnk), ' ', '') = ?", [$formattedNopol])->first();
            if ($sale) {
                $konsumen = KonsumenBooking::create([
                    'no_polisi' => $formattedNopol,
                    'nama' => strtoupper(trim($sale->nama ?? '')),
                    'phone' => trim($sale->phone ?? ''),
                    'kendaraan' => strtoupper(trim($sale->kendaraan ?? '')),
                    'no_rangka' => strtoupper(trim($sale->no_rangka ?? '')),
                    'tipe_konsumen' => 'Biasa',
                ]);
            }
        }

        $activeBookings = DataBooking::whereRaw("REPLACE(UPPER(no_polisi), ' ', '') = ?", [$formattedNopol])
            ->whereDate('tanggal_booking', '>=', Carbon::today()->format('Y-m-d'))
            ->whereNotIn('status', ['CANCEL', 'BATAL'])
            ->orderBy('tanggal_booking', 'asc')
            ->get()
            ->map(function (DataBooking $b) {
                return [
                    'id' => $b->id,
                    'booking_code' => $b->booking_code,
                    'tanggal_booking' => $b->tanggal_booking ? $b->tanggal_booking->format('Y-m-d') : null,
                    'tanggal' => $b->tanggal_booking ? $b->tanggal_booking->format('Y-m-d') : null,
                    'jam_booking' => substr((string) $b->jam_booking, 0, 5),
                    'jam' => substr((string) $b->jam_booking, 0, 5),
                    'jenis_service' => $b->jenis_service,
                    'jenis' => $b->jenis_service,
                    'status' => $b->status,
                ];
            });

        if ($konsumen) {
            return response()->json([
                'status' => 'found',
                'data' => $this->formatKonsumenItem($konsumen),
                'active_bookings' => $activeBookings,
            ]);
        }

        return response()->json([
            'status' => 'not_found',
            'no_polisi' => $formattedNopol,
            'nopol' => $formattedNopol,
            'active_bookings' => $activeBookings,
        ]);
    }

    public function getSlots(Request $request)
    {
        $tanggal = $request->query('tanggal', $request->query('tanggal_booking', Carbon::today()->format('Y-m-d')));
        $rawNopol = $request->query('nopol', $request->query('no_polisi'));

        $quotaInfo = self::getSlotQuotasForDate($tanggal);

        $alreadyBooked = false;
        $existingBooking = null;
        if ($rawNopol) {
            $spaceless = KonsumenBooking::formatNopol($rawNopol);
            $existingBooking = DataBooking::whereDate('tanggal_booking', $quotaInfo['tanggal'])
                ->whereRaw("REPLACE(UPPER(no_polisi), ' ', '') = ?", [$spaceless])
                ->whereNotIn('status', ['CANCEL', 'BATAL'])
                ->first();
            $alreadyBooked = (bool) $existingBooking;
        }

        return response()->json([
            'success' => true,
            'tanggal' => $quotaInfo['tanggal'],
            'is_sunday' => $quotaInfo['is_sunday'],
            'already_booked' => $alreadyBooked,
            'existing_booking' => $existingBooking ? $this->formatBookingItem($existingBooking) : null,
            'data' => $quotaInfo['slots'],
        ]);
    }

    public function submitPublicBooking(Request $request)
    {
        $rawNopol = trim((string) $request->input('no_polisi', $request->input('nopol', '')));
        $tanggal = trim((string) $request->input('tanggal_booking', $request->input('tanggal', '')));
        $jam = self::normalizeHour($request->input('jam_booking', $request->input('jam', '08:00')));
        $nama = strtoupper(trim((string) $request->input('nama', '')));
        $phone = trim((string) $request->input('phone', $request->input('telp', $request->input('whatsapp', ''))));
        $kendaraan = strtoupper(trim((string) $request->input('kendaraan', $request->input('model', ''))));
        $noRangka = strtoupper(trim((string) $request->input('no_rangka', $request->input('nomor_rangka', $request->input('rangka', ''))))) ?: null;
        $jenisService = trim((string) $request->input('jenis_service', $request->input('jenis', $request->input('service_interval', 'Servis Berkala'))));
        $keluhan = trim((string) $request->input('keluhan', ''));
        $smartPackage = trim((string) $request->input('smart_package', '')) ?: null;
        $sumber = trim((string) $request->input('sumber', $request->input('source', 'web')));

        if (!$rawNopol || !$tanggal || !$nama || !$phone) {
            return response()->json([
                'success' => false,
                'message' => 'Mohon lengkapi Nomor Polisi, Tanggal, Nama, dan Nomor WhatsApp.',
            ], 422);
        }

        $formattedNopol = KonsumenBooking::formatNopol($rawNopol);

        $duplicate = DataBooking::whereDate('tanggal_booking', $tanggal)
            ->whereRaw("REPLACE(UPPER(no_polisi), ' ', '') = ?", [$formattedNopol])
            ->whereNotIn('status', ['CANCEL', 'BATAL'])
            ->first();

        if ($duplicate) {
            return response()->json([
                'success' => false,
                'message' => "Kendaraan dengan Nopol {$formattedNopol} sudah terdaftar booking pada tanggal {$tanggal} pukul {$duplicate->jam_booking} WIB.",
                'existing_booking' => $this->formatBookingItem($duplicate),
            ], 409);
        }

        $quotaInfo = self::getSlotQuotasForDate($tanggal);
        $slotMatch = collect($quotaInfo['slots'])->firstWhere('jam', $jam);
        if (!$slotMatch || !$slotMatch['available']) {
            return response()->json([
                'success' => false,
                'message' => "Mohon maaf, kuota booking pada tanggal {$tanggal} pukul {$jam} WIB sudah penuh. Silakan pilih jam atau tanggal lainnya.",
            ], 422);
        }

        return DB::transaction(function () use (
            $formattedNopol,
            $tanggal,
            $jam,
            $nama,
            $phone,
            $kendaraan,
            $noRangka,
            $jenisService,
            $keluhan,
            $smartPackage,
            $sumber
        ) {
            $konsumen = self::syncKonsumenAndPromote([
                'no_polisi' => $formattedNopol,
                'nama' => $nama,
                'phone' => $phone,
                'kendaraan' => $kendaraan,
                'no_rangka' => $noRangka,
                'overwrite_customer' => true,
            ]);

            $bookingCode = 'SUN-' . Carbon::now()->format('ymd') . '-' . random_int(100, 999);
            $finalRangka = $noRangka ?: ($konsumen->no_rangka ?? null);
            $userPencatat = $sumber === 'ai_sunny' ? 'AI Sunny' : 'Web Booking';

            $booking = DataBooking::create([
                'booking_code' => $bookingCode,
                'konsumen_booking_id' => $konsumen ? $konsumen->id : null,
                'tanggal_booking' => $tanggal,
                'jam_booking' => $jam,
                'no_polisi' => $formattedNopol,
                'no_rangka' => $finalRangka,
                'nama' => $nama,
                'phone' => $phone,
                'kendaraan' => $kendaraan ?: ($konsumen->kendaraan ?? '-'),
                'jenis_service' => $jenisService ?: 'Servis Berkala',
                'keluhan' => $keluhan ?: '-',
                'smart_package' => $smartPackage,
                'status' => 'REQUEST',
                'sumber' => $sumber,
                'user_pencatat' => $userPencatat,
            ]);

            self::syncKonsumenAndPromote(['no_polisi' => $formattedNopol]);

            BookingStatusLog::create([
                'data_booking_id' => $booking->id,
                'no_polisi' => $formattedNopol,
                'status' => 'REQUEST',
                'status_sebelumnya' => null,
                'tanggal_booking' => $tanggal,
                'jam_booking' => $jam,
                'jenis_service' => $booking->jenis_service,
                'keluhan' => $booking->keluhan,
                'catatan' => $sumber === 'ai_sunny'
                    ? 'Booking masuk otomatis melalui Asisten Virtual AI Sunny (Status: REQUEST)'
                    : 'Booking masuk melalui formulir Booking Service Website (Status: REQUEST)',
                'user_pencatat' => $userPencatat,
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Jadwal booking servis berhasil terdaftar.',
                'data' => $this->formatBookingItem($booking->load(['konsumen', 'logs'])),
            ], 201);
        });
    }

    public function indexBookings(Request $request)
    {
        $tanggal = $request->query('tanggal', $request->query('tanggal_booking'));
        $search = trim((string) $request->query('search', ''));
        $status = trim((string) $request->query('status', ''));
        $rawNopol = trim((string) $request->query('no_polisi', $request->query('nopol', '')));

        $query = DataBooking::with(['konsumen', 'logs']);

        if ($rawNopol !== '') {
            $spaceless = KonsumenBooking::formatNopol($rawNopol);
            $query->whereRaw("REPLACE(UPPER(no_polisi), ' ', '') = ?", [$spaceless]);
        } elseif ($search !== '') {
            $like = '%' . $search . '%';
            $spacelessSearch = '%' . KonsumenBooking::formatNopol($search) . '%';
            $query->where(function ($q) use ($like, $spacelessSearch) {
                $q->where('no_polisi', 'like', $like)
                    ->orWhereRaw("REPLACE(UPPER(no_polisi), ' ', '') LIKE ?", [$spacelessSearch])
                    ->orWhere('no_rangka', 'like', $like)
                    ->orWhere('nama', 'like', $like)
                    ->orWhere('phone', 'like', $like)
                    ->orWhere('kendaraan', 'like', $like)
                    ->orWhere('jenis_service', 'like', $like)
                    ->orWhere('keluhan', 'like', $like)
                    ->orWhere('booking_code', 'like', $like);
            });
        } elseif ($tanggal) {
            $query->whereDate('tanggal_booking', $tanggal);
        }

        if ($status !== '' && $status !== 'ALL') {
            $query->where('status', strtoupper($status));
        }

        $bookings = $query
            ->orderBy('tanggal_booking', 'desc')
            ->orderBy('jam_booking', 'asc')
            ->orderBy('id', 'desc')
            ->limit($search !== '' ? 250 : 500)
            ->get();

        $formatted = $bookings->map(function (DataBooking $b) {
            return $this->formatBookingItem($b);
        });

        return response()->json([
            'success' => true,
            'data' => $formatted,
        ]);
    }

    public function showBooking($id)
    {
        $booking = DataBooking::with(['konsumen', 'logs'])->find($id);
        if (!$booking) {
            return response()->json([
                'success' => false,
                'message' => 'Data booking tidak ditemukan.',
            ], 404);
        }

        $spaceless = KonsumenBooking::formatNopol($booking->no_polisi);
        $customerHistory = DataBooking::whereRaw("REPLACE(UPPER(no_polisi), ' ', '') = ?", [$spaceless])
            ->orderBy('tanggal_booking', 'desc')
            ->orderBy('jam_booking', 'desc')
            ->get()
            ->map(function (DataBooking $item) {
                return [
                    'id' => $item->id,
                    'booking_code' => $item->booking_code,
                    'tanggal_booking' => $item->tanggal_booking ? $item->tanggal_booking->format('Y-m-d') : null,
                    'tanggal' => $item->tanggal_booking ? $item->tanggal_booking->format('Y-m-d') : null,
                    'jam_booking' => substr((string) $item->jam_booking, 0, 5),
                    'jam' => substr((string) $item->jam_booking, 0, 5),
                    'jenis_service' => $item->jenis_service,
                    'jenis' => $item->jenis_service,
                    'keluhan' => $item->keluhan,
                    'status' => $item->status,
                    'user_pencatat' => $item->user_pencatat,
                    'user' => $item->user_pencatat,
                    'created_at' => $item->created_at ? $item->created_at->toIso8601String() : null,
                ];
            });

        return response()->json([
            'success' => true,
            'data' => $this->formatBookingItem($booking),
            'customer_history' => $customerHistory,
        ]);
    }

    public function storeBooking(Request $request)
    {
        $rawNopol = trim((string) $request->input('no_polisi', $request->input('nopol', '')));
        $tanggal = trim((string) $request->input('tanggal_booking', $request->input('tanggal', Carbon::today()->format('Y-m-d'))));
        $jam = self::normalizeHour($request->input('jam_booking', $request->input('jam', '08:00')));
        $nama = strtoupper(trim((string) $request->input('nama', '')));
        $phone = trim((string) $request->input('phone', $request->input('telp', '')));
        $kendaraan = strtoupper(trim((string) $request->input('kendaraan', '')));
        $noRangka = strtoupper(trim((string) $request->input('no_rangka', $request->input('rangka', '')))) ?: null;
        $jenisService = trim((string) $request->input('jenis_service', $request->input('jenis', 'Servis Berkala')));
        $keluhan = trim((string) $request->input('keluhan', '-'));
        $userPencatat = trim((string) $request->input('user_pencatat', $request->input('user', 'Admin Portal')));
        $catatan = trim((string) $request->input('catatan', 'Input manual melalui Portal Data Booking (Status awal: REQUEST)'));

        if (!$rawNopol || !$tanggal || !$nama) {
            return response()->json([
                'success' => false,
                'message' => 'Nomor Polisi, Tanggal, dan Nama Pelanggan wajib diisi.',
            ], 422);
        }

        $formattedNopol = KonsumenBooking::formatNopol($rawNopol);
        $tanggal = self::normalizeBookingDate($tanggal, Carbon::today()->format('Y-m-d'));

        $duplicate = DataBooking::whereDate('tanggal_booking', $tanggal)
            ->whereRaw("REPLACE(UPPER(no_polisi), ' ', '') = ?", [$formattedNopol])
            ->whereNotIn('status', ['CANCEL', 'BATAL'])
            ->first();

        if ($duplicate) {
            return response()->json([
                'success' => false,
                'message' => "Kendaraan dengan Nopol {$formattedNopol} sudah terdaftar booking pada tanggal {$tanggal}.",
                'existing_booking' => $this->formatBookingItem($duplicate),
            ], 409);
        }

        return DB::transaction(function () use (
            $formattedNopol,
            $tanggal,
            $jam,
            $nama,
            $phone,
            $kendaraan,
            $noRangka,
            $jenisService,
            $keluhan,
            $userPencatat,
            $catatan
        ) {
            $konsumen = self::syncKonsumenAndPromote([
                'no_polisi' => $formattedNopol,
                'nama' => $nama,
                'phone' => $phone,
                'kendaraan' => $kendaraan,
                'no_rangka' => $noRangka,
                'overwrite_customer' => true,
            ]);

            $bookingCode = 'SUN-' . Carbon::now()->format('ymd') . '-' . random_int(100, 999);
            $finalRangka = $noRangka ?: ($konsumen->no_rangka ?? null);

            $booking = DataBooking::create([
                'booking_code' => $bookingCode,
                'konsumen_booking_id' => $konsumen ? $konsumen->id : null,
                'tanggal_booking' => $tanggal,
                'jam_booking' => $jam,
                'no_polisi' => $formattedNopol,
                'no_rangka' => $finalRangka,
                'nama' => $nama,
                'phone' => $phone ?: '-',
                'kendaraan' => $kendaraan ?: '-',
                'jenis_service' => $jenisService ?: 'Servis Berkala',
                'keluhan' => $keluhan ?: '-',
                'status' => 'REQUEST',
                'sumber' => 'portal',
                'user_pencatat' => $userPencatat,
            ]);

            self::syncKonsumenAndPromote(['no_polisi' => $formattedNopol]);

            BookingStatusLog::create([
                'data_booking_id' => $booking->id,
                'no_polisi' => $formattedNopol,
                'status' => 'REQUEST',
                'status_sebelumnya' => null,
                'tanggal_booking' => $tanggal,
                'jam_booking' => $jam,
                'jenis_service' => $booking->jenis_service,
                'keluhan' => $booking->keluhan,
                'catatan' => $catatan,
                'user_pencatat' => $userPencatat,
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Data booking berhasil ditambahkan dengan status REQUEST (menunggu konfirmasi WhatsApp).',
                'data' => $this->formatBookingItem($booking->load(['konsumen', 'logs'])),
            ], 201);
        });
    }

    public function updateBooking(Request $request, $id)
    {
        $booking = DataBooking::find($id);
        if (!$booking) {
            return response()->json([
                'success' => false,
                'message' => 'Data booking tidak ditemukan.',
            ], 404);
        }

        return DB::transaction(function () use ($request, $booking) {
            $prevStatus = $booking->status;
            $prevTanggal = $booking->tanggal_booking ? $booking->tanggal_booking->format('Y-m-d') : null;
            $prevJam = substr((string) $booking->jam_booking, 0, 5);

            $rawNopol = $request->has('no_polisi') || $request->has('nopol')
                ? trim((string) $request->input('no_polisi', $request->input('nopol')))
                : $booking->no_polisi;
            $formattedNopol = KonsumenBooking::formatNopol($rawNopol);

            $tanggal = $request->has('tanggal_booking') || $request->has('tanggal')
                ? trim((string) $request->input('tanggal_booking', $request->input('tanggal')))
                : $prevTanggal;
            $jam = $request->has('jam_booking') || $request->has('jam')
                ? self::normalizeHour($request->input('jam_booking', $request->input('jam')))
                : $prevJam;
            $nama = $request->has('nama') ? strtoupper(trim((string) $request->input('nama'))) : $booking->nama;
            $phone = $request->has('phone') || $request->has('telp')
                ? trim((string) $request->input('phone', $request->input('telp')))
                : $booking->phone;
            $kendaraan = $request->has('kendaraan') ? strtoupper(trim((string) $request->input('kendaraan'))) : $booking->kendaraan;
            $noRangka = $request->has('no_rangka') || $request->has('rangka')
                ? (strtoupper(trim((string) $request->input('no_rangka', $request->input('rangka')))) ?: null)
                : $booking->no_rangka;
            $jenisService = $request->has('jenis_service') || $request->has('jenis')
                ? trim((string) $request->input('jenis_service', $request->input('jenis')))
                : $booking->jenis_service;
            $keluhan = $request->has('keluhan') ? trim((string) $request->input('keluhan')) : $booking->keluhan;
            $userPencatat = trim((string) $request->input('user_pencatat', $request->input('user', $booking->user_pencatat ?: 'Admin Portal')));
            $catatan = trim((string) $request->input('catatan', ''));

            $status = $prevStatus;
            if ($request->filled('force_status') || $request->filled('status')) {
                $status = strtoupper(trim((string) $request->input('force_status', $request->input('status'))));
            } elseif ($request->boolean('ubah_status') || $tanggal !== $prevTanggal || $jam !== $prevJam) {
                if (in_array($prevStatus, ['REQUEST', 'BOOKING', 'UBAH'], true)) {
                    $status = 'UBAH';
                }
            }

            if (!in_array($status, ['CANCEL', 'BATAL'], true) && $tanggal && $formattedNopol) {
                $duplicate = DataBooking::where('id', '!=', $booking->id)
                    ->whereDate('tanggal_booking', $tanggal)
                    ->whereRaw("REPLACE(UPPER(no_polisi), ' ', '') = ?", [$formattedNopol])
                    ->whereNotIn('status', ['CANCEL', 'BATAL'])
                    ->first();

                if ($duplicate) {
                    return response()->json([
                        'success' => false,
                        'message' => "Kendaraan dengan Nopol {$formattedNopol} sudah terdaftar booking pada tanggal {$tanggal}.",
                    ], 409);
                }
            }

            $konsumen = self::syncKonsumenAndPromote([
                'no_polisi' => $formattedNopol,
                'nama' => $nama,
                'phone' => $phone,
                'kendaraan' => $kendaraan,
                'no_rangka' => $noRangka,
                'overwrite_customer' => true,
            ]);

            $booking->update([
                'konsumen_booking_id' => $konsumen ? $konsumen->id : $booking->konsumen_booking_id,
                'tanggal_booking' => $tanggal,
                'jam_booking' => $jam,
                'no_polisi' => $formattedNopol,
                'no_rangka' => $noRangka ?: ($konsumen->no_rangka ?? $booking->no_rangka),
                'nama' => $nama,
                'phone' => $phone,
                'kendaraan' => $kendaraan,
                'jenis_service' => $jenisService,
                'keluhan' => $keluhan,
                'status' => $status,
                'user_pencatat' => $userPencatat,
            ]);

            self::syncKonsumenAndPromote(['no_polisi' => $formattedNopol]);

            if (!$catatan) {
                $notes = [];
                if ($prevStatus !== $status) {
                    $notes[] = "Status proses berubah dari {$prevStatus} menjadi {$status}";
                }
                if ($prevTanggal !== $tanggal || $prevJam !== $jam) {
                    $notes[] = "Jadwal diubah dari {$prevTanggal} ({$prevJam}) ke {$tanggal} ({$jam})";
                }
                if (empty($notes)) {
                    $notes[] = "Data booking diperbarui oleh {$userPencatat}";
                }
                $catatan = implode(' | ', $notes);
            }

            BookingStatusLog::create([
                'data_booking_id' => $booking->id,
                'no_polisi' => $formattedNopol,
                'status' => $status,
                'status_sebelumnya' => $prevStatus,
                'tanggal_booking' => $tanggal,
                'jam_booking' => $jam,
                'jenis_service' => $jenisService,
                'keluhan' => $keluhan,
                'catatan' => $catatan,
                'user_pencatat' => $userPencatat,
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Data booking berhasil diperbarui.',
                'data' => $this->formatBookingItem($booking->fresh(['konsumen', 'logs'])),
            ]);
        });
    }

    public function destroyBooking($id)
    {
        $booking = DataBooking::find($id);
        if (!$booking) {
            return response()->json([
                'success' => false,
                'message' => 'Data booking tidak ditemukan.',
            ], 404);
        }

        $booking->delete();

        return response()->json([
            'success' => true,
            'message' => 'Data booking berhasil dihapus.',
        ]);
    }

    private static function extractExplicitUploadedFields($row): array
    {
        if (!is_array($row)) {
            return [];
        }

        $cleanStr = static function ($val): ?string {
            if ($val === null) {
                return null;
            }
            $s = trim((string) $val);
            return ($s !== '' && $s !== '-') ? $s : null;
        };

        $rawJam = $row['jam_booking'] ?? $row['jam'] ?? null;
        $rawNama = $cleanStr($row['nama'] ?? null);
        $rawPhone = $cleanStr($row['phone'] ?? $row['telp'] ?? null);
        $rawKendaraan = $cleanStr($row['kendaraan'] ?? null);
        $rawRangka = $cleanStr($row['no_rangka'] ?? $row['rangka'] ?? null);
        $rawJenis = $cleanStr($row['jenis_service'] ?? $row['jenis'] ?? null);
        $rawKeluhan = $cleanStr($row['keluhan'] ?? $row['catatan'] ?? null);

        $jam = null;
        if ($rawJam !== null && trim((string) $rawJam) !== '') {
            $jam = self::normalizeHour($rawJam);
        }

        return [
            'jam_booking' => $jam,
            'nama' => $rawNama !== null ? mb_substr(strtoupper($rawNama), 0, 150) : null,
            'phone' => $rawPhone !== null ? mb_substr($rawPhone, 0, 50) : null,
            'kendaraan' => $rawKendaraan !== null ? mb_substr(strtoupper($rawKendaraan), 0, 150) : null,
            'no_rangka' => $rawRangka !== null ? mb_substr(strtoupper($rawRangka), 0, 100) : null,
            'jenis_service' => $rawJenis !== null ? mb_substr($rawJenis, 0, 255) : null,
            'keluhan' => $rawKeluhan,
        ];
    }

    private static function resolveUploadedBookingFields($row, string $spaceless): array
    {
        $explicit = self::extractExplicitUploadedFields($row);

        $existingKonsumen = KonsumenBooking::findByNopol($spaceless);
        $sale = VehicleSale::whereRaw("REPLACE(UPPER(stnk), ' ', '') = ?", [$spaceless])->first();

        $jam = $explicit['jam_booking'] ?? '08:00';
        $nama = mb_substr(
            ($explicit['nama'] ?? null)
                ?: ($existingKonsumen && $existingKonsumen->nama && $existingKonsumen->nama !== '-' ? strtoupper(trim((string) $existingKonsumen->nama)) : null)
                ?: ($sale && $sale->nama ? strtoupper(trim((string) $sale->nama)) : '-'),
            0,
            150
        );
        $phone = mb_substr(
            ($explicit['phone'] ?? null)
                ?: ($existingKonsumen && $existingKonsumen->phone && $existingKonsumen->phone !== '-' ? trim((string) $existingKonsumen->phone) : null)
                ?: ($sale && $sale->phone ? trim((string) $sale->phone) : '-'),
            0,
            50
        );
        $kendaraan = mb_substr(
            ($explicit['kendaraan'] ?? null)
                ?: ($existingKonsumen && $existingKonsumen->kendaraan && $existingKonsumen->kendaraan !== '-' ? strtoupper(trim((string) $existingKonsumen->kendaraan)) : null)
                ?: ($sale && $sale->kendaraan ? strtoupper(trim((string) $sale->kendaraan)) : '-'),
            0,
            150
        );
        $noRangka = ($explicit['no_rangka'] ?? null) ?: ($existingKonsumen->no_rangka ?? ($sale->no_rangka ?? null));
        $noRangka = $noRangka ? mb_substr(strtoupper(trim((string) $noRangka)), 0, 100) : null;
        $jenisService = mb_substr(($explicit['jenis_service'] ?? null) ?: '-', 0, 255);
        $keluhan = ($explicit['keluhan'] ?? null) ?: '-';

        return [
            'jam_booking' => $jam,
            'nama' => $nama,
            'phone' => $phone,
            'kendaraan' => $kendaraan,
            'no_rangka' => $noRangka,
            'jenis_service' => $jenisService,
            'keluhan' => $keluhan,
        ];
    }

    public function uploadKedatangan(Request $request)
    {
        $items = $request->input('data', []);
        $targetDate = self::normalizeBookingDate(
            $request->input('tanggal_booking', $request->input('tanggal')),
            Carbon::today()->format('Y-m-d')
        );
        $rawRecorder = trim((string) $request->input('user_pencatat', $request->input('user', 'Upload Kedatangan')));
        $recordedBy = mb_substr($rawRecorder !== '' ? $rawRecorder : 'Upload Kedatangan', 0, 100);

        if (!is_array($items) || empty($items)) {
            return response()->json([
                'success' => false,
                'message' => 'Data kedatangan kosong atau format tidak valid.',
            ], 422);
        }

        $updatedCount = 0;
        $walkInCount = 0;
        $alreadyDatangCount = 0;
        $seenKeys = [];

        DB::transaction(function () use ($items, $targetDate, $recordedBy, &$updatedCount, &$walkInCount, &$alreadyDatangCount, &$seenKeys) {
            foreach ($items as $row) {
                $rawNopol = is_array($row) ? ($row['no_polisi'] ?? ($row['nopol'] ?? '')) : (string) $row;
                $rawRowDate = is_array($row) ? ($row['tanggal_booking'] ?? $row['tanggal'] ?? null) : null;
                $rowDate = self::normalizeBookingDate($rawRowDate, $targetDate);
                $spaceless = mb_substr(KonsumenBooking::formatNopol((string) $rawNopol), 0, 30);

                if (!$spaceless) {
                    continue;
                }

                $explicit = self::extractExplicitUploadedFields($row);

                $booking = DataBooking::whereDate('tanggal_booking', $rowDate)
                    ->whereRaw("REPLACE(UPPER(no_polisi), ' ', '') = ?", [$spaceless])
                    ->whereNotIn('status', ['CANCEL', 'BATAL'])
                    ->first();

                if (!$booking) {
                    $booking = DataBooking::whereBetween('tanggal_booking', [
                        Carbon::parse($rowDate)->subDays(3)->format('Y-m-d'),
                        Carbon::parse($rowDate)->addDays(3)->format('Y-m-d'),
                    ])
                        ->whereRaw("REPLACE(UPPER(no_polisi), ' ', '') = ?", [$spaceless])
                        ->whereNotIn('status', ['CANCEL', 'BATAL'])
                        ->latest('tanggal_booking')
                        ->first();
                }

                if ($booking) {
                    $dataUpdates = [];
                    foreach (['jam_booking', 'nama', 'phone', 'kendaraan', 'no_rangka', 'jenis_service', 'keluhan'] as $fieldKey) {
                        if (isset($explicit[$fieldKey]) && $explicit[$fieldKey] !== null) {
                            $dataUpdates[$fieldKey] = $explicit[$fieldKey];
                        }
                    }

                    $konsumen = self::syncKonsumenAndPromote([
                        'no_polisi' => $spaceless,
                        'nama' => $explicit['nama'] ?? null,
                        'phone' => $explicit['phone'] ?? null,
                        'kendaraan' => $explicit['kendaraan'] ?? null,
                        'no_rangka' => $explicit['no_rangka'] ?? null,
                        'overwrite_customer' => true,
                    ]);
                    if ($konsumen && $booking->konsumen_booking_id !== $konsumen->id) {
                        $dataUpdates['konsumen_booking_id'] = $konsumen->id;
                    }

                    if (in_array($booking->status, ['DATANG', 'WALK IN'], true)) {
                        $changedFields = [];
                        foreach ($dataUpdates as $k => $v) {
                            $currentVal = $k === 'jam_booking'
                                ? substr((string) $booking->jam_booking, 0, 5)
                                : $booking->{$k};
                            if ((string) $currentVal !== (string) $v) {
                                $changedFields[$k] = $v;
                            }
                        }

                        if (empty($changedFields)) {
                            $alreadyDatangCount++;
                            continue;
                        }

                        $booking->update(array_merge($changedFields, [
                            'user_pencatat' => $recordedBy,
                        ]));

                        BookingStatusLog::create([
                            'data_booking_id' => $booking->id,
                            'no_polisi' => $booking->no_polisi,
                            'status' => $booking->status,
                            'status_sebelumnya' => $booking->status,
                            'tanggal_booking' => $booking->tanggal_booking ? $booking->tanggal_booking->format('Y-m-d') : $rowDate,
                            'jam_booking' => $booking->jam_booking,
                            'jenis_service' => $booking->jenis_service,
                            'keluhan' => $booking->keluhan,
                            'catatan' => 'Data booking diperbarui otomatis melalui Upload Kedatangan',
                            'user_pencatat' => $recordedBy,
                        ]);

                        $updatedCount++;
                        continue;
                    }

                    $prevStatus = $booking->status;
                    $booking->update(array_merge($dataUpdates, [
                        'status' => 'DATANG',
                        'user_pencatat' => $recordedBy,
                    ]));

                    BookingStatusLog::create([
                        'data_booking_id' => $booking->id,
                        'no_polisi' => $booking->no_polisi,
                        'status' => 'DATANG',
                        'status_sebelumnya' => $prevStatus,
                        'tanggal_booking' => $booking->tanggal_booking ? $booking->tanggal_booking->format('Y-m-d') : $rowDate,
                        'jam_booking' => $booking->jam_booking,
                        'jenis_service' => $booking->jenis_service,
                        'keluhan' => $booking->keluhan,
                        'catatan' => !empty($dataUpdates)
                            ? 'Status kedatangan & data booking diupdate otomatis melalui Upload Kedatangan'
                            : 'Status kedatangan diupdate otomatis melalui Upload File Kedatangan',
                        'user_pencatat' => $recordedBy,
                    ]);

                    $updatedCount++;
                    continue;
                }

                $dedupKey = "{$rowDate}|{$spaceless}";
                if (isset($seenKeys[$dedupKey])) {
                    $alreadyDatangCount++;
                    continue;
                }
                $seenKeys[$dedupKey] = true;

                $fields = self::resolveUploadedBookingFields($row, $spaceless);

                $konsumen = self::syncKonsumenAndPromote([
                    'no_polisi' => $spaceless,
                    'nama' => $fields['nama'] !== '-' ? $fields['nama'] : null,
                    'phone' => $fields['phone'] !== '-' ? $fields['phone'] : null,
                    'kendaraan' => $fields['kendaraan'] !== '-' ? $fields['kendaraan'] : null,
                    'no_rangka' => $fields['no_rangka'],
                    'overwrite_customer' => !empty($explicit['nama']) || !empty($explicit['phone']) || !empty($explicit['kendaraan']) || !empty($explicit['no_rangka']),
                ]);

                $bookingCode = 'SUN-' . Carbon::now()->format('ymd') . '-' . random_int(100, 999);

                $walkInBooking = DataBooking::create([
                    'booking_code' => $bookingCode,
                    'konsumen_booking_id' => $konsumen ? $konsumen->id : null,
                    'tanggal_booking' => $rowDate,
                    'jam_booking' => $fields['jam_booking'],
                    'no_polisi' => $spaceless,
                    'no_rangka' => $fields['no_rangka'] ?: ($konsumen->no_rangka ?? null),
                    'nama' => $fields['nama'],
                    'phone' => $fields['phone'],
                    'kendaraan' => $fields['kendaraan'],
                    'jenis_service' => $fields['jenis_service'],
                    'keluhan' => $fields['keluhan'],
                    'status' => 'WALK IN',
                    'sumber' => 'upload_kedatangan',
                    'user_pencatat' => $recordedBy,
                ]);

                self::syncKonsumenAndPromote(['no_polisi' => $spaceless]);

                BookingStatusLog::create([
                    'data_booking_id' => $walkInBooking->id,
                    'no_polisi' => $spaceless,
                    'status' => 'WALK IN',
                    'status_sebelumnya' => null,
                    'tanggal_booking' => $rowDate,
                    'jam_booking' => $fields['jam_booking'],
                    'jenis_service' => $walkInBooking->jenis_service,
                    'keluhan' => $walkInBooking->keluhan,
                    'catatan' => 'Kedatangan tanpa booking ditambahkan otomatis melalui Upload Kedatangan (Status: WALK IN)',
                    'user_pencatat' => $recordedBy,
                ]);

                $walkInCount++;
            }
        });

        if ($updatedCount > 0 && $walkInCount > 0) {
            $message = "Proses selesai: {$updatedCount} booking diupdate menjadi DATANG, {$walkInCount} data baru ditambahkan sebagai WALK IN.";
        } elseif ($walkInCount > 0) {
            $message = "Proses selesai: {$walkInCount} data kedatangan baru ditambahkan dengan status WALK IN.";
        } else {
            $message = "Proses selesai: {$updatedCount} booking diupdate menjadi DATANG.";
        }

        return response()->json([
            'success' => true,
            'message' => $message,
            'summary' => [
                'updated' => $updatedCount,
                'walk_in' => $walkInCount,
                'already_datang' => $alreadyDatangCount,
            ],
        ]);
    }

    public function uploadBooking(Request $request)
    {
        $items = $request->input('data', []);
        $targetDate = self::normalizeBookingDate(
            $request->input('tanggal_booking', $request->input('tanggal')),
            Carbon::today()->format('Y-m-d')
        );
        $rawRecorder = trim((string) $request->input('user_pencatat', $request->input('user', 'Upload Booking')));
        $recordedBy = mb_substr($rawRecorder !== '' ? $rawRecorder : 'Upload Booking', 0, 100);

        if (!is_array($items) || empty($items)) {
            return response()->json([
                'success' => false,
                'message' => 'Data booking kosong atau format tidak valid.',
            ], 422);
        }

        $createdCount = 0;
        $skippedDuplicateCount = 0;
        $duplicateNopols = [];
        $seenKeys = [];

        DB::transaction(function () use ($items, $targetDate, $recordedBy, &$createdCount, &$skippedDuplicateCount, &$duplicateNopols, &$seenKeys) {
            foreach ($items as $row) {
                $rawNopol = is_array($row) ? ($row['no_polisi'] ?? ($row['nopol'] ?? '')) : (string) $row;
                $spaceless = mb_substr(KonsumenBooking::formatNopol((string) $rawNopol), 0, 30);

                if (!$spaceless) {
                    continue;
                }

                $rawRowDate = is_array($row) ? ($row['tanggal_booking'] ?? $row['tanggal'] ?? null) : null;
                $rowDate = self::normalizeBookingDate($rawRowDate, $targetDate);

                $dedupKey = "{$rowDate}|{$spaceless}";
                $existsInDb = DataBooking::whereDate('tanggal_booking', $rowDate)
                    ->whereRaw("REPLACE(UPPER(no_polisi), ' ', '') = ?", [$spaceless])
                    ->whereNotIn('status', ['CANCEL', 'BATAL'])
                    ->exists();

                if (isset($seenKeys[$dedupKey]) || $existsInDb) {
                    $skippedDuplicateCount++;
                    $duplicateNopols[] = "{$spaceless} ({$rowDate})";
                    continue;
                }
                $seenKeys[$dedupKey] = true;

                $fields = self::resolveUploadedBookingFields($row, $spaceless);

                $konsumen = self::syncKonsumenAndPromote([
                    'no_polisi' => $spaceless,
                    'nama' => $fields['nama'] !== '-' ? $fields['nama'] : null,
                    'phone' => $fields['phone'] !== '-' ? $fields['phone'] : null,
                    'kendaraan' => $fields['kendaraan'] !== '-' ? $fields['kendaraan'] : null,
                    'no_rangka' => $fields['no_rangka'],
                ]);

                $bookingCode = 'SUN-' . Carbon::now()->format('ymd') . '-' . random_int(100, 999);

                $booking = DataBooking::create([
                    'booking_code' => $bookingCode,
                    'konsumen_booking_id' => $konsumen ? $konsumen->id : null,
                    'tanggal_booking' => $rowDate,
                    'jam_booking' => $fields['jam_booking'],
                    'no_polisi' => $spaceless,
                    'no_rangka' => $fields['no_rangka'] ?: ($konsumen->no_rangka ?? null),
                    'nama' => $fields['nama'],
                    'phone' => $fields['phone'],
                    'kendaraan' => $fields['kendaraan'],
                    'jenis_service' => $fields['jenis_service'],
                    'keluhan' => $fields['keluhan'],
                    'status' => 'REQUEST',
                    'sumber' => 'upload_booking',
                    'user_pencatat' => $recordedBy,
                ]);

                self::syncKonsumenAndPromote(['no_polisi' => $spaceless]);

                BookingStatusLog::create([
                    'data_booking_id' => $booking->id,
                    'no_polisi' => $spaceless,
                    'status' => 'REQUEST',
                    'status_sebelumnya' => null,
                    'tanggal_booking' => $rowDate,
                    'jam_booking' => $fields['jam_booking'],
                    'jenis_service' => $booking->jenis_service,
                    'keluhan' => $booking->keluhan,
                    'catatan' => 'Booking ditambahkan melalui Upload Booking (Status: REQUEST)',
                    'user_pencatat' => $recordedBy,
                ]);

                $createdCount++;
            }
        });

        $message = $skippedDuplicateCount > 0
            ? "Proses selesai: {$createdCount} booking ditambahkan (status REQUEST), {$skippedDuplicateCount} dilewati karena duplikat nopol di tanggal yang sama."
            : "Proses selesai: {$createdCount} booking ditambahkan dengan status REQUEST.";

        return response()->json([
            'success' => true,
            'message' => $message,
            'summary' => [
                'created' => $createdCount,
                'skipped_duplicate' => $skippedDuplicateCount,
                'duplicate_nopols' => array_slice($duplicateNopols, 0, 30),
            ],
        ]);
    }

    public function indexKonsumen(Request $request)
    {
        $search = trim((string) $request->query('search', ''));

        $query = KonsumenBooking::query();

        if ($search !== '') {
            $like = '%' . $search . '%';
            $spaceless = '%' . KonsumenBooking::formatNopol($search) . '%';
            $query->where(function ($q) use ($like, $spaceless) {
                $q->where('no_polisi', 'like', $like)
                    ->orWhereRaw("REPLACE(UPPER(no_polisi), ' ', '') LIKE ?", [$spaceless])
                    ->orWhere('nama', 'like', $like)
                    ->orWhere('phone', 'like', $like)
                    ->orWhere('kendaraan', 'like', $like)
                    ->orWhere('no_rangka', 'like', $like);
            });
        }

        $items = $query->orderBy('updated_at', 'desc')->orderBy('id', 'desc')->get();

        $bookingCounts = DataBooking::whereNotIn('status', ['CANCEL', 'BATAL'])
            ->select(
                DB::raw("REPLACE(UPPER(no_polisi), ' ', '') as clean_nopol"),
                DB::raw('count(*) as total_bookings'),
                DB::raw('max(tanggal_booking) as last_booking_date')
            )
            ->groupBy('clean_nopol')
            ->get()
            ->keyBy('clean_nopol');

        $formatted = $items->map(function (KonsumenBooking $k) use ($bookingCounts) {
            $cleanNopol = KonsumenBooking::formatNopol($k->no_polisi);
            $bStat = $bookingCounts->get($cleanNopol);

            return $this->formatKonsumenItem(
                $k,
                $bStat ? (int) $bStat->total_bookings : 0,
                $bStat ? $bStat->last_booking_date : null
            );
        });

        return response()->json([
            'success' => true,
            'data' => $formatted,
        ]);
    }

    public function showKonsumen($id)
    {
        $konsumen = KonsumenBooking::find($id);
        if (!$konsumen) {
            return response()->json([
                'success' => false,
                'message' => 'Data konsumen tidak ditemukan.',
            ], 404);
        }

        $spaceless = KonsumenBooking::formatNopol($konsumen->no_polisi);
        $bookings = DataBooking::with('logs')
            ->where(function ($q) use ($konsumen, $spaceless) {
                $q->where('konsumen_booking_id', $konsumen->id)
                    ->orWhereRaw("REPLACE(UPPER(no_polisi), ' ', '') = ?", [$spaceless]);
            })
            ->orderBy('tanggal_booking', 'desc')
            ->orderBy('jam_booking', 'desc')
            ->get()
            ->map(function (DataBooking $b) {
                return $this->formatBookingItem($b);
            });

        return response()->json([
            'success' => true,
            'data' => $this->formatKonsumenItem($konsumen, $bookings->count()),
            'bookings' => $bookings,
        ]);
    }

    public function storeKonsumen(Request $request)
    {
        $rawNopol = trim((string) $request->input('no_polisi', $request->input('nopol', '')));
        if (!$rawNopol) {
            return response()->json([
                'success' => false,
                'message' => 'Nomor Polisi wajib diisi.',
            ], 422);
        }

        $formattedNopol = KonsumenBooking::formatNopol($rawNopol);
        $existing = KonsumenBooking::findByNopol($formattedNopol);

        $pajakStnk = $request->input('pajak_stnk', $request->input('one_year'));
        $pajakTnkb = $request->input('pajak_tnkb', $request->input('five_year'));
        $tipeInput = $request->input('tipe_konsumen', $request->input('prioritas'));

        $payload = [
            'no_polisi' => $formattedNopol,
            'nama' => strtoupper(trim((string) $request->input('nama', $existing->nama ?? ''))),
            'phone' => trim((string) $request->input('phone', $request->input('telp', $existing->phone ?? ''))),
            'kendaraan' => strtoupper(trim((string) $request->input('kendaraan', $existing->kendaraan ?? ''))),
            'no_rangka' => strtoupper(trim((string) $request->input('no_rangka', $existing->no_rangka ?? ''))) ?: null,
            'pajak_stnk' => $pajakStnk ?: ($existing && $existing->pajak_stnk ? $existing->pajak_stnk->format('Y-m-d') : null),
            'pajak_tnkb' => $pajakTnkb ?: ($existing && $existing->pajak_tnkb ? $existing->pajak_tnkb->format('Y-m-d') : null),
            'tipe_konsumen' => KonsumenBooking::normalizeTipeKonsumen($tipeInput ?? ($existing->tipe_konsumen ?? 'Biasa')),
        ];

        if ($existing) {
            $existing->update($payload);
            $konsumen = $existing->fresh();
        } else {
            $konsumen = KonsumenBooking::create($payload);
        }

        return response()->json([
            'success' => true,
            'message' => 'Data konsumen berhasil disimpan.',
            'data' => $this->formatKonsumenItem($konsumen),
        ]);
    }

    public function updateKonsumen(Request $request, $id)
    {
        $konsumen = KonsumenBooking::find($id);
        if (!$konsumen) {
            return response()->json([
                'success' => false,
                'message' => 'Data konsumen tidak ditemukan.',
            ], 404);
        }

        $updates = [];
        if (($request->has('no_polisi') || $request->has('nopol')) && trim((string) $request->input('no_polisi', $request->input('nopol'))) !== '') {
            $updates['no_polisi'] = KonsumenBooking::formatNopol($request->input('no_polisi', $request->input('nopol')));
        }
        if ($request->has('nama')) {
            $updates['nama'] = strtoupper(trim((string) $request->input('nama')));
        }
        if ($request->has('phone') || $request->has('telp')) {
            $updates['phone'] = trim((string) $request->input('phone', $request->input('telp')));
        }
        if ($request->has('kendaraan')) {
            $updates['kendaraan'] = strtoupper(trim((string) $request->input('kendaraan')));
        }
        if ($request->has('no_rangka')) {
            $updates['no_rangka'] = strtoupper(trim((string) $request->input('no_rangka'))) ?: null;
        }
        if ($request->has('pajak_stnk') || $request->has('one_year')) {
            $updates['pajak_stnk'] = $request->input('pajak_stnk', $request->input('one_year')) ?: null;
        }
        if ($request->has('pajak_tnkb') || $request->has('five_year')) {
            $updates['pajak_tnkb'] = $request->input('pajak_tnkb', $request->input('five_year')) ?: null;
        }
        if ($request->has('tipe_konsumen') || $request->has('prioritas')) {
            $updates['tipe_konsumen'] = KonsumenBooking::normalizeTipeKonsumen(
                $request->input('tipe_konsumen', $request->input('prioritas'))
            );
        }

        $konsumen->update($updates);

        return response()->json([
            'success' => true,
            'message' => 'Data konsumen berhasil diperbarui.',
            'data' => $this->formatKonsumenItem($konsumen),
        ]);
    }

    public function uploadStnk(Request $request)
    {
        $rows = $request->input('data', []);
        if (!is_array($rows) || empty($rows)) {
            return response()->json([
                'success' => false,
                'message' => 'Data upload kosong atau tidak valid.',
            ], 422);
        }

        $matchedSalesCount = 0;
        $konsumenUpsertedCount = 0;

        DB::transaction(function () use ($rows, &$matchedSalesCount, &$konsumenUpsertedCount) {
            foreach ($rows as $row) {
                if (!is_array($row)) {
                    continue;
                }

                $rangka = strtoupper(trim((string) ($row['no_rangka'] ?? $row['rangka'] ?? '')));
                $rawNopol = trim((string) ($row['no_polisi'] ?? $row['nopol'] ?? $row['stnk'] ?? ''));

                if (!$rangka || !$rawNopol) {
                    continue;
                }

                $formattedNopol = KonsumenBooking::formatNopol($rawNopol);
                if (!$formattedNopol) {
                    continue;
                }

                $rangka = mb_substr($rangka, 0, 100);
                $formattedNopol = mb_substr($formattedNopol, 0, 30);

                $sale = VehicleSale::whereRaw('UPPER(TRIM(no_rangka)) = ?', [$rangka])->first();

                $rawNama = $row['nama'] ?? null;
                $nama = ($rawNama !== null && trim((string) $rawNama) !== '') ? strtoupper(trim((string) $rawNama)) : null;

                $rawPhone = $row['phone'] ?? $row['telp'] ?? null;
                $phone = ($rawPhone !== null && trim((string) $rawPhone) !== '') ? trim((string) $rawPhone) : null;

                $rawKendaraan = $row['kendaraan'] ?? null;
                $kendaraan = ($rawKendaraan !== null && trim((string) $rawKendaraan) !== '') ? strtoupper(trim((string) $rawKendaraan)) : null;

                if ($sale) {
                    $sale->update(['stnk' => $formattedNopol]);
                    $matchedSalesCount++;

                    $nama = $nama ?: (trim((string) $sale->nama) !== '' ? strtoupper(trim((string) $sale->nama)) : null);
                    $phone = $phone ?: (trim((string) $sale->phone) !== '' ? trim((string) $sale->phone) : null);
                    $kendaraan = $kendaraan ?: (trim((string) $sale->kendaraan) !== '' ? strtoupper(trim((string) $sale->kendaraan)) : null);
                }

                $nama = $nama !== null ? mb_substr($nama, 0, 150) : null;
                $phone = $phone !== null ? mb_substr($phone, 0, 50) : null;
                $kendaraan = $kendaraan !== null ? mb_substr($kendaraan, 0, 150) : null;

                $existing = KonsumenBooking::findByNopol($formattedNopol)
                    ?: KonsumenBooking::whereRaw('UPPER(TRIM(no_rangka)) = ?', [$rangka])->first();

                if ($existing) {
                    $existing->update([
                        'no_polisi' => $formattedNopol,
                        'no_rangka' => $rangka,
                        'nama' => $nama ?: $existing->nama,
                        'phone' => $phone ?: $existing->phone,
                        'kendaraan' => $kendaraan ?: $existing->kendaraan,
                    ]);
                } else {
                    KonsumenBooking::create([
                        'no_polisi' => $formattedNopol,
                        'no_rangka' => $rangka,
                        'nama' => $nama ?: '-',
                        'phone' => $phone ?: '-',
                        'kendaraan' => $kendaraan ?: '-',
                        'tipe_konsumen' => 'Biasa',
                    ]);
                }

                $konsumenUpsertedCount++;
            }
        });

        return response()->json([
            'success' => true,
            'message' => "Berhasil memproses {$konsumenUpsertedCount} data STNK ({$matchedSalesCount} cocok dengan tabel Penjualan/Garansi).",
            'summary' => [
                'konsumen_upserted' => $konsumenUpsertedCount,
                'matched_vehicle_sales' => $matchedSalesCount,
            ],
        ]);
    }

    /* ==========================================================================
       AI WHATSAPP GENERATOR & GENDER DETECTION
       ========================================================================== */

    public static function resolveGenderByAi(?string $name): string
    {
        $cleanName = trim((string) $name);
        if ($cleanName === '' || $cleanName === '-') {
            return 'Bapak/Ibu';
        }

        $upper = strtoupper($cleanName);
        if (preg_match('/\b(IBU|NY|NYONYA|HJ|SITI|SRI|DEWI|PUTRI|AYU|RATNA|NURUL|FITRI|WULAN|INDAH|RINA| YUNI|LINA|DIAN|ANI|NINA|MEGA| RINI)\b/', $upper)) {
            return 'Ibu';
        }
        if (preg_match('/\b(BAPAK|BPK|TN|TUAN|H\.|HAJI|AGUS|BUDI|BAMBANG|HENDRA|ANDI|DEDY|DEDI|EKO|WAHYU|RIZKY|MUHAMMAD|MOHAMMAD|AHMAD|ABDUL|IRWAN|HERU|JOKO| YANTO|TONO)\b/', $upper)) {
            return 'Bapak';
        }

        $apiKey = env('OPENROUTER_API_KEY');
        if (!$apiKey) {
            return 'Bapak/Ibu';
        }

        try {
            $model = env('OPENROUTER_MODEL', 'google/gemini-3.1-flash-lite');
            $response = Http::withHeaders([
                'Authorization' => 'Bearer ' . $apiKey,
                'Content-Type' => 'application/json',
            ])->timeout(8)->post('https://openrouter.ai/api/v1/chat/completions', [
                'model' => $model,
                'messages' => [
                    [
                        'role' => 'system',
                        'content' => 'Tebak sapaan gender dari nama pelanggan Indonesia berikut. Balas HANYA dengan satu kata: Bapak atau Ibu. Jika nama perusahaan atau tidak yakin, balas Bapak/Ibu.',
                    ],
                    [
                        'role' => 'user',
                        'content' => $cleanName,
                    ],
                ],
                'temperature' => 0,
                'max_tokens' => 20,
            ]);

            if ($response->successful()) {
                $reply = trim((string) ($response->json('choices.0.message.content') ?? ''));
                if (stripos($reply, 'Bapak') !== false && stripos($reply, 'Ibu') === false) {
                    return 'Bapak';
                }
                if (stripos($reply, 'Ibu') !== false && stripos($reply, 'Bapak') === false) {
                    return 'Ibu';
                }
            }
        } catch (\Throwable $e) {
            // Fallback to Bapak/Ibu
        }

        return 'Bapak/Ibu';
    }

    public function guessGenderApi(Request $request)
    {
        $nama = trim((string) $request->input('nama', $request->query('nama', '')));
        $sapaan = self::resolveGenderByAi($nama);

        return response()->json([
            'success' => true,
            'nama' => $nama,
            'sapaan' => $sapaan,
        ]);
    }

    public function generateBookingAiWhatsapp(Request $request, $id)
    {
        $booking = DataBooking::with('konsumen')->find($id);
        if (!$booking) {
            return response()->json([
                'success' => false,
                'message' => 'Data booking tidak ditemukan.',
            ], 404);
        }

        $templateType = strtolower(trim((string) $request->input('template_type', 'konfirmasi')));
        $customInstruction = trim((string) $request->input('instruction', ''));

        $sapaan = self::resolveGenderByAi($booking->nama);
        $hour = (int) Carbon::now('Asia/Jakarta')->format('H');
        $salam = $hour < 11 ? 'Selamat Pagi' : ($hour < 15 ? 'Selamat Siang' : ($hour < 18 ? 'Selamat Sore' : 'Selamat Malam'));

        $tglObj = $booking->tanggal_booking ? Carbon::parse($booking->tanggal_booking) : Carbon::today();
        $hariMap = [
            0 => 'MINGGU',
            1 => 'SENIN',
            2 => 'SELASA',
            3 => 'RABU',
            4 => 'KAMIS',
            5 => "JUM'AT",
            6 => 'SABTU',
        ];
        $hari = $hariMap[$tglObj->dayOfWeek] ?? 'HARI INI';
        $tglFormatted = $tglObj->format('d-m-Y');
        $jam = substr((string) $booking->jam_booking, 0, 5);
        $keluhanText = ($booking->keluhan && $booking->keluhan !== '-') ? " ({$booking->keluhan})" : '';

        if ($templateType === 'h1') {
            $baseDraft = "*REMINDER BOOKING SERVICE*\n\n"
                . "{$salam} {$sapaan} *{$booking->nama}*,\n\n"
                . "Kami dari *Mitsubishi Sun Star Prima Motor Margahayu Bekasi* mengingatkan bahwa *besok* {$sapaan} memiliki jadwal booking service:\n\n"
                . "Waktu : *{$hari} {$tglFormatted}, {$jam} WIB*\n"
                . "Kendaraan : *{$booking->kendaraan}, {$booking->no_polisi}*\n"
                . "Jenis Service : *{$booking->jenis_service}*{$keluhanText}\n\n"
                . "Mohon datang *tepat waktu* sesuai jadwal karena stall & mekanik sudah kami siapkan.\n\n"
                . "*Disclaimer:* Pencucian kendaraan mencakup body luar & vacuum interior.\n\n"
                . "Untuk kemudahan layanan 24/7, {$sapaan} juga dapat menggunakan *SUNNY Assistant Virtual* melalui website resmi kami di https://cssunmotor.com.\n\n"
                . "Mohon konfirmasi *kedatangan / reschedule / pembatalan* dengan membalas pesan ini ya. Terima kasih.";
        } elseif ($templateType === 'h30') {
            $baseDraft = "{$salam}, mengingatkan kembali bahwa hari ini *{$hari} {$tglFormatted}*, Pukul *{$jam} WIB*, ada jadwal booking service untuk kendaraan {$sapaan} *{$booking->nama}*:\n\n"
                . "Kendaraan : *{$booking->kendaraan}, {$booking->no_polisi}*\n"
                . "Jenis Service : *{$booking->jenis_service}*\n\n"
                . "_Demi kenyamanan {$sapaan} {$booking->nama}, kami ingatkan untuk datang *tepat waktu* dikarenakan Stall dan Mekanik sudah kami siapkan sesuai Jam Booking._\n\n"
                . "_*Note* : Mohon konfirmasi kedatangan, Reschedule, atau Pembatalan dengan membalas pesan ini._";
        } elseif ($templateType === 'reschedule') {
            $baseDraft = "{$salam} {$sapaan} *{$booking->nama}*,\n\n"
                . "Kami dari *Mitsubishi Sun Star Prima Motor Margahayu Bekasi* ingin mengonfirmasi ketidakhadiran {$sapaan} untuk jadwal Booking Service kendaraan *{$booking->kendaraan} ({$booking->no_polisi})* pada tanggal *{$tglFormatted}* pukul *{$jam} WIB*.\n\n"
                . "Apakah ada rencana *Reschedule (Jadwal Ulang)* ke hari lain? Silakan balas pesan ini dengan tanggal dan jam yang {$sapaan} inginkan agar segera kami siapkan kembali stall & mekaniknya.\n\n"
                . "Terima kasih!";
        } else {
            $isUpdate = strtoupper((string) $booking->status) === 'UBAH';
            $headerBlock = $isUpdate
                ? "*KONFIRMASI PERUBAHAN JADWAL*\nBooking Service {$sapaan} telah kami perbarui.\n\n"
                : "Berikut adalah *Konfirmasi Booking Service* kendaraan {$sapaan}:\n\n";

            $baseDraft = "{$salam} {$sapaan} *{$booking->nama}*, kami dari *Mitsubishi Sun Star Prima Motor Margahayu Bekasi*.\n\n"
                . $headerBlock
                . "Waktu : *{$hari} {$tglFormatted}, {$jam} WIB*\n"
                . "Kendaraan : *{$booking->kendaraan}, {$booking->no_polisi}*\n"
                . ($booking->no_rangka ? "No. Rangka : *{$booking->no_rangka}*\n" : '')
                . "Jenis Service : *{$booking->jenis_service}*{$keluhanText}\n\n"
                . "Mohon datang *tepat waktu* sesuai jadwal ya {$sapaan}, karena stall & mekanik sudah kami siapkan.\n\n"
                . "*Disclaimer:* Cuci kendaraan mencakup body luar & vacuum.\n\n"
                . "Perkenalkan layanan 24/7 kami *SUNNY* Virtual Assistant Mitsubishi Sun Margahayu:\n"
                . "• Booking Service\n"
                . "• Info Service & Estimasi Biaya\n"
                . "• Sparepart & Aksesoris\n"
                . "• Promo & Harga Kendaraan\n"
                . "• Emergency Service 24 Jam\n"
                . "Kunjungi: https://cssunmotor.com\n\n"
                . "Jika ada perubahan jadwal atau koreksi data, silakan balas pesan ini. Terima kasih.";
        }

        if ($customInstruction !== '' || $request->boolean('use_ai_polish')) {
            $apiKey = env('OPENROUTER_API_KEY');
            if ($apiKey) {
                try {
                    $model = env('OPENROUTER_MODEL', 'google/gemini-3.1-flash-lite');
                    $sys = "Anda adalah asisten Customer Relation / Service Advisor resmi di dealer Mitsubishi Sun Star Prima Motor Margahayu Bekasi.\n"
                        . "Tugas Anda adalah menyusun pesan WhatsApp ke pelanggan berdasarkan draf dan data booking berikut.\n"
                        . "Gunakan format tebal WhatsApp (*teks*) dengan rapi, ramah, sopan, dan langsung siap dikirim tanpa pengantar tambahan.";

                    $usr = "Data Booking:\n"
                        . "- Sapaan & Nama: {$sapaan} {$booking->nama}\n"
                        . "- No. Polisi: {$booking->no_polisi}\n"
                        . "- Kendaraan: {$booking->kendaraan}\n"
                        . "- No. Rangka: " . ($booking->no_rangka ?: '-') . "\n"
                        . "- Jadwal: {$hari}, {$tglFormatted} pukul {$jam} WIB\n"
                        . "- Jenis Service: {$booking->jenis_service}\n"
                        . "- Keluhan/Catatan: " . ($booking->keluhan ?: '-') . "\n"
                        . "- Status Saat Ini: {$booking->status}\n\n"
                        . "Draf Standar:\n{$baseDraft}\n\n"
                        . ($customInstruction ? "Instruksi Tambahan: {$customInstruction}" : "Perhalus bahasa pesan di atas terutama bagian sapaan dan tanggapan terhadap keluhan teknis pelanggan (jika ada keluhan), sambil tetap mempertahankan detail jadwal dan poin penting.");

                    $res = Http::withHeaders([
                        'Authorization' => 'Bearer ' . $apiKey,
                        'Content-Type' => 'application/json',
                    ])->timeout(20)->post('https://openrouter.ai/api/v1/chat/completions', [
                        'model' => $model,
                        'messages' => [
                            ['role' => 'system', 'content' => $sys],
                            ['role' => 'user', 'content' => $usr],
                        ],
                        'temperature' => 0.4,
                    ]);

                    if ($res->successful()) {
                        $aiText = trim((string) ($res->json('choices.0.message.content') ?? ''));
                        $aiText = trim(preg_replace('/<think>[\s\S]*?<\/think>/i', '', $aiText));
                        if ($aiText !== '') {
                            $baseDraft = $aiText;
                        }
                    }
                } catch (\Throwable $e) {
                    // Keep baseDraft if AI fails
                }
            }
        }

        return response()->json([
            'success' => true,
            'sapaan' => $sapaan,
            'message' => $baseDraft,
        ]);
    }

    /* ==========================================================================
       PANEL WHATSAPP ENDPOINTS
       ========================================================================== */

    public static function computeWhatsappData(): array
    {
        $nowJakarta = Carbon::now('Asia/Jakarta');
        $todayStr = $nowJakarta->format('Y-m-d');
        $tomorrowStr = $nowJakarta->copy()->addDay()->format('Y-m-d');

        // 1. Konfirmasi: status REQUEST atau UBAH
        $konfirmasi = DataBooking::whereIn('status', ['REQUEST', 'UBAH'])
            ->orderBy('tanggal_booking', 'asc')
            ->orderBy('jam_booking', 'asc')
            ->orderBy('id', 'desc')
            ->get()
            ->map(fn (DataBooking $b) => self::mapBookingForWa($b))
            ->values();

        // 2. H-1: tanggal besok & status BOOKING
        $h1 = DataBooking::whereDate('tanggal_booking', $tomorrowStr)
            ->where('status', 'BOOKING')
            ->orderBy('jam_booking', 'asc')
            ->get()
            ->map(fn (DataBooking $b) => self::mapBookingForWa($b))
            ->values();

        // 3. H-30 Menit: tanggal hari ini & status BOOKING
        $h30 = DataBooking::whereDate('tanggal_booking', $todayStr)
            ->where('status', 'BOOKING')
            ->orderBy('jam_booking', 'asc')
            ->get()
            ->map(fn (DataBooking $b) => self::mapBookingForWa($b))
            ->values();

        // 4. H+2 PKT: vehicle_sales dengan status_proses PKT, status_follow_up PERLU FOLLOW UP (atau kosong), umur pkt_date 0..2 hari
        $threeDaysAgoStr = $nowJakarta->copy()->subDays(2)->format('Y-m-d');
        $pktSales = VehicleSale::where('status_proses', 'PKT')
            ->where(function ($q) {
                $q->whereNull('status_follow_up')
                    ->orWhereIn('status_follow_up', ['PERLU FOLLOW UP', 'PKT']);
            })
            ->whereNotNull('pkt_date')
            ->whereDate('pkt_date', '>=', $threeDaysAgoStr)
            ->whereDate('pkt_date', '<=', $todayStr)
            ->orderBy('pkt_date', 'desc')
            ->get()
            ->map(function (VehicleSale $s) {
                $pktStr = $s->pkt_date ? $s->pkt_date->format('Y-m-d') : null;
                return [
                    'id' => $s->id,
                    'nama' => $s->nama,
                    'phone' => $s->phone,
                    'telp' => $s->phone,
                    'kendaraan' => $s->kendaraan,
                    'no_rangka' => $s->no_rangka,
                    'rangka' => $s->no_rangka,
                    'salesman' => $s->salesman,
                    'sales' => $s->salesman,
                    'spv' => $s->spv,
                    'pkt_date' => $pktStr,
                    'wa_date' => $pktStr,
                    'status' => $s->status_follow_up ?: 'PERLU FOLLOW UP',
                ];
            })
            ->values();

        // 5. Pajak STNK: konsumen_bookings dengan pajak_stnk jatuh tempo <= 30 hari ke depan
        $maxStnkDate = $nowJakarta->copy()->addDays(30)->format('Y-m-d');
        $minStnkDate = $nowJakarta->copy()->subDays(7)->format('Y-m-d');
        $pajakStnk = KonsumenBooking::whereNotNull('pajak_stnk')
            ->whereDate('pajak_stnk', '>=', $minStnkDate)
            ->whereDate('pajak_stnk', '<=', $maxStnkDate)
            ->orderBy('pajak_stnk', 'asc')
            ->get()
            ->map(function (KonsumenBooking $k) {
                $stnkStr = $k->pajak_stnk ? $k->pajak_stnk->format('Y-m-d') : null;
                $tnkbStr = $k->pajak_tnkb ? $k->pajak_tnkb->format('Y-m-d') : null;
                return [
                    'id' => $k->id,
                    'no_polisi' => $k->no_polisi,
                    'nopol' => $k->no_polisi,
                    'nama' => $k->nama,
                    'phone' => $k->phone,
                    'telp' => $k->phone,
                    'kendaraan' => $k->kendaraan,
                    'no_rangka' => $k->no_rangka,
                    'pajak_stnk' => $stnkStr,
                    'one_year' => $stnkStr,
                    'pajak_tnkb' => $tnkbStr,
                    'five_year' => $tnkbStr,
                    'tipe_konsumen' => $k->tipe_konsumen,
                ];
            })
            ->values();

        // 6. BPKB Ready: vehicle_sales dengan bpkb = 'READY'
        $bpkbReady = VehicleSale::whereRaw("UPPER(TRIM(COALESCE(bpkb, ''))) = 'READY'")
            ->orderBy('updated_at', 'desc')
            ->get()
            ->map(function (VehicleSale $s) {
                $tglStr = $s->pkt_date ? $s->pkt_date->format('Y-m-d') : ($s->pdi_date ? $s->pdi_date->format('Y-m-d') : null);
                return [
                    'id' => $s->id,
                    'nama' => $s->nama,
                    'phone' => $s->phone,
                    'telp' => $s->phone,
                    'kendaraan' => $s->kendaraan,
                    'no_rangka' => $s->no_rangka,
                    'rangka' => $s->no_rangka,
                    'no_polisi' => $s->stnk,
                    'nopol' => $s->stnk,
                    'salesman' => $s->salesman,
                    'sales' => $s->salesman,
                    'spv' => $s->spv,
                    'tanggal' => $tglStr,
                    'wa_date' => $tglStr,
                    'bpkb' => $s->bpkb,
                    'status' => $s->bpkb,
                ];
            })
            ->values();

        $counts = [
            'konfirmasi' => $konfirmasi->count(),
            'h1' => $h1->count(),
            'h30' => $h30->count(),
            'pkt' => $pktSales->count(),
            'pajak_stnk' => $pajakStnk->count(),
            'bpkb_ready' => $bpkbReady->count(),
        ];
        $counts['total'] = $counts['konfirmasi']
            + $counts['h1']
            + $counts['h30']
            + $counts['pkt']
            + $counts['pajak_stnk']
            + $counts['bpkb_ready'];

        return [
            'konfirmasi' => $konfirmasi,
            'h1' => $h1,
            'h30' => $h30,
            'pkt' => $pktSales,
            'pajak_stnk' => $pajakStnk,
            'bpkb_ready' => $bpkbReady,
            'counts' => $counts,
        ];
    }

    private static function mapBookingForWa(DataBooking $b): array
    {
        $tgl = $b->tanggal_booking ? $b->tanggal_booking->format('Y-m-d') : null;
        $jam = substr((string) $b->jam_booking, 0, 5);
        return [
            'id' => $b->id,
            'booking_code' => $b->booking_code,
            'tanggal_booking' => $tgl,
            'tanggal' => $tgl,
            'jam_booking' => $jam,
            'jam' => $jam,
            'no_polisi' => $b->no_polisi,
            'nopol' => $b->no_polisi,
            'no_rangka' => $b->no_rangka,
            'nama' => $b->nama,
            'phone' => $b->phone,
            'telp' => $b->phone,
            'kendaraan' => $b->kendaraan,
            'jenis_service' => $b->jenis_service,
            'jenis' => $b->jenis_service,
            'keluhan' => $b->keluhan,
            'status' => $b->status,
            'user_pencatat' => $b->user_pencatat,
            'updated_at' => $b->updated_at ? $b->updated_at->toIso8601String() : null,
        ];
    }

    public function whatsappIndex()
    {
        $data = self::computeWhatsappData();
        return response()->json([
            'success' => true,
            'data' => $data,
            'counts' => $data['counts'],
        ]);
    }

    public function whatsappCounts()
    {
        $data = self::computeWhatsappData();
        return response()->json([
            'success' => true,
            'counts' => $data['counts'],
        ]);
    }

    public function whatsappAction(Request $request)
    {
        $id = $request->input('id');
        $action = strtolower(trim((string) $request->input('action', 'konfirmasi')));
        $userPencatat = trim((string) $request->input('user_pencatat', $request->input('user', 'Admin Portal')));

        if (in_array($action, ['konfirmasi', 'whatsapp konfirmasi', 'wa_booking', 'wa_h1', 'wa_h30', 'wa_reschedule'], true)) {
            $booking = DataBooking::find($id);
            if (!$booking) {
                return response()->json([
                    'success' => false,
                    'message' => 'Data booking tidak ditemukan.',
                ], 404);
            }

            $prevStatus = $booking->status;
            $newStatus = $prevStatus;
            $catatan = trim((string) $request->input('catatan', ''));

            if (in_array($action, ['konfirmasi', 'whatsapp konfirmasi'], true) || $request->boolean('confirm_booking')) {
                $newStatus = 'BOOKING';
                $booking->update([
                    'status' => 'BOOKING',
                    'user_pencatat' => $userPencatat,
                ]);
                if (!$catatan) {
                    $catatan = "Dikonfirmasi melalui WhatsApp (Status {$prevStatus} -> BOOKING)";
                }
            } else {
                if (!$catatan) {
                    $labelMap = [
                        'wa_h1' => 'Kirim WhatsApp Reminder H-1',
                        'wa_h30' => 'Kirim WhatsApp Reminder H-30 Menit',
                        'wa_reschedule' => 'Kirim WhatsApp Konfirmasi Reschedule',
                        'wa_booking' => 'Kirim Pesan WhatsApp Pelanggan',
                    ];
                    $catatan = $labelMap[$action] ?? 'Kirim Pesan WhatsApp';
                }
            }

            BookingStatusLog::create([
                'data_booking_id' => $booking->id,
                'no_polisi' => $booking->no_polisi,
                'status' => $newStatus,
                'status_sebelumnya' => $prevStatus,
                'tanggal_booking' => $booking->tanggal_booking ? $booking->tanggal_booking->format('Y-m-d') : null,
                'jam_booking' => $booking->jam_booking,
                'jenis_service' => $booking->jenis_service,
                'keluhan' => $booking->keluhan,
                'catatan' => $catatan,
                'user_pencatat' => $userPencatat,
            ]);

            return response()->json([
                'success' => true,
                'status' => true,
                'message' => $newStatus === 'BOOKING' && $prevStatus !== 'BOOKING'
                    ? "Status {$booking->nama} diubah ke BOOKING"
                    : "Riwayat WhatsApp {$booking->nama} berhasil dicatat",
                'data' => $this->formatBookingItem($booking->fresh(['konsumen', 'logs'])),
            ]);
        }

        if (in_array($action, ['wa_stnk', 'wa stnk'], true)) {
            $konsumen = KonsumenBooking::find($id);
            if (!$konsumen) {
                return response()->json([
                    'success' => false,
                    'status' => false,
                    'message' => 'Data konsumen tidak ditemukan.',
                ], 404);
            }

            $nextStnk = $konsumen->pajak_stnk
                ? Carbon::parse($konsumen->pajak_stnk)->addYear()->format('Y-m-d')
                : Carbon::today()->addYear()->format('Y-m-d');

            $konsumen->update(['pajak_stnk' => $nextStnk]);

            return response()->json([
                'success' => true,
                'status' => true,
                'message' => "Masa berlaku STNK {$konsumen->nama} diperbarui ke {$nextStnk}.",
            ]);
        }

        if (in_array($action, ['wa_bpkb', 'wa bpkb'], true)) {
            $sale = VehicleSale::find($id);
            if (!$sale) {
                return response()->json([
                    'success' => false,
                    'status' => false,
                    'message' => 'Data penjualan tidak ditemukan.',
                ], 404);
            }

            $sale->update(['bpkb' => 'SUDAH DIINFOKAN']);

            VehicleSaleStatusLog::create([
                'vehicle_sale_id' => $sale->id,
                'no_rangka' => $sale->no_rangka,
                'jenis_status' => 'proses',
                'status_proses' => $sale->status_proses,
                'status_follow_up' => $sale->status_follow_up,
                'estimasi_nilai' => $sale->estimasi_nilai_survey,
                'catatan' => 'Kirim WhatsApp Pengambilan BPKB Ready',
                'ikut_penyerahan' => $sale->ikut_penyerahan ?: 'No',
                'user_pencatat' => $userPencatat,
            ]);

            return response()->json([
                'success' => true,
                'status' => true,
                'message' => "Status BPKB {$sale->nama} diperbarui.",
            ]);
        }

        if (in_array($action, ['wa_pkt', 'wa pkt'], true)) {
            $sale = VehicleSale::find($id);
            if ($sale) {
                if (!$sale->status_follow_up || $sale->status_follow_up === 'PERLU FOLLOW UP') {
                    $sale->update(['status_follow_up' => 'SURVEY WA']);
                }
                VehicleSaleStatusLog::create([
                    'vehicle_sale_id' => $sale->id,
                    'no_rangka' => $sale->no_rangka,
                    'jenis_status' => 'survey',
                    'status_proses' => $sale->status_proses,
                    'status_follow_up' => $sale->status_follow_up,
                    'estimasi_nilai' => $sale->estimasi_nilai_survey,
                    'catatan' => 'Kirim WhatsApp H+2 PKT melalui Panel Whatsapp',
                    'ikut_penyerahan' => $sale->ikut_penyerahan ?: 'No',
                    'user_pencatat' => $userPencatat,
                ]);
            }

            return response()->json([
                'success' => true,
                'status' => true,
                'message' => 'Follow up WhatsApp H+2 PKT berhasil dicatat.',
            ]);
        }

        return response()->json([
            'success' => false,
            'status' => false,
            'message' => 'Aksi tidak dikenali.',
        ], 422);
    }

    public function uploadBpkbReady(Request $request)
    {
        $rangkas = $request->input('data', []);
        $userPencatat = trim((string) $request->input('user_pencatat', 'Upload BPKB'));

        if (!is_array($rangkas) || empty($rangkas)) {
            return response()->json([
                'success' => false,
                'status' => false,
                'message' => 'Data nomor rangka kosong atau format tidak valid.',
            ], 422);
        }

        $updatedCount = 0;
        DB::transaction(function () use ($rangkas, $userPencatat, &$updatedCount) {
            foreach ($rangkas as $raw) {
                $rangka = strtoupper(trim((string) $raw));
                if (!$rangka || strtolower($rangka) === 'rangka' || strtolower($rangka) === 'no rangka') {
                    continue;
                }

                $sale = VehicleSale::whereRaw('UPPER(TRIM(no_rangka)) = ?', [$rangka])->first();
                if ($sale) {
                    $sale->update(['bpkb' => 'READY']);
                    VehicleSaleStatusLog::create([
                        'vehicle_sale_id' => $sale->id,
                        'no_rangka' => $sale->no_rangka,
                        'jenis_status' => 'proses',
                        'status_proses' => $sale->status_proses,
                        'status_follow_up' => $sale->status_follow_up,
                        'estimasi_nilai' => $sale->estimasi_nilai_survey,
                        'catatan' => 'Status BPKB diupdate menjadi READY melalui Upload Excel Panel Whatsapp',
                        'ikut_penyerahan' => $sale->ikut_penyerahan ?: 'No',
                        'user_pencatat' => $userPencatat,
                    ]);
                    $updatedCount++;
                }
            }
        });

        return response()->json([
            'success' => true,
            'status' => true,
            'message' => "Berhasil memperbarui {$updatedCount} kendaraan menjadi BPKB READY.",
            'updated_count' => $updatedCount,
        ]);
    }

    public static function syncFromAiLead(\App\Models\Lead $lead, array $leadData = []): ?DataBooking
    {
        if ($lead->type !== 'booking') {
            return null;
        }

        $payload = is_array($lead->data) ? array_merge($lead->data, $leadData) : $leadData;
        $rawNopol = $lead->customer_nopol
            ?: ($payload['customer_nopol'] ?? ($payload['no_polisi'] ?? ($payload['nopol'] ?? '')));

        if (!$rawNopol && !empty($lead->notes)) {
            if (preg_match('/\b([A-Z]{1,2}\s?\d{1,4}\s?[A-Z]{1,3})\b/i', $lead->notes, $m)) {
                $rawNopol = $m[1];
            }
        }

        $formattedNopol = $rawNopol ? KonsumenBooking::formatNopol($rawNopol) : 'BELUMDIISI';
        $nama = strtoupper(trim((string) ($lead->customer_name ?: ($payload['customer_name'] ?? 'PELANGGAN SUNNY AI'))));
        $phone = trim((string) ($lead->customer_phone ?: ($payload['customer_phone'] ?? '-')));
        $kendaraan = strtoupper(trim((string) ($lead->vehicle_model ?: ($payload['vehicle_model'] ?? 'MITSUBISHI'))));
        $noRangka = strtoupper(trim((string) ($payload['no_rangka'] ?? ($payload['nomor_rangka'] ?? '')))) ?: null;

        $rawDate = $payload['tanggal_booking'] ?? ($payload['tanggal'] ?? ($payload['booking_date'] ?? null));
        $tanggal = Carbon::tomorrow()->format('Y-m-d');
        if ($rawDate) {
            try {
                $parsed = Carbon::parse($rawDate);
                if ($parsed->year >= 2025) {
                    $tanggal = $parsed->format('Y-m-d');
                }
            } catch (\Throwable $e) {
                $tanggal = Carbon::tomorrow()->format('Y-m-d');
            }
        } elseif (!empty($lead->notes) && preg_match('/\b(202\d-\d{2}-\d{2})\b/', $lead->notes, $dm)) {
            $tanggal = $dm[1];
        }

        $rawJam = $payload['jam_booking'] ?? ($payload['jam'] ?? ($payload['booking_time'] ?? null));
        if (!$rawJam && !empty($lead->notes) && preg_match('/\b(08|09|10|11|13)[:.]00\b/', $lead->notes, $jm)) {
            $rawJam = $jm[1] . ':00';
        }
        $jam = self::normalizeHour($rawJam ?: '09:00');

        $jenisService = trim((string) ($payload['jenis_service'] ?? ($payload['jenis'] ?? ($payload['service_type'] ?? 'Servis Berkala'))));
        $keluhan = trim((string) ($payload['keluhan'] ?? ($lead->notes ?: '-')));

        $konsumen = null;
        if ($formattedNopol !== 'BELUMDIISI') {
            $konsumen = self::syncKonsumenAndPromote([
                'no_polisi' => $formattedNopol,
                'nama' => $nama,
                'phone' => $phone,
                'kendaraan' => $kendaraan,
                'no_rangka' => $noRangka,
            ]);
        }

        $existing = DataBooking::where('lead_id', $lead->id)->first();
        if (!$existing && $formattedNopol !== 'BELUMDIISI') {
            $existing = DataBooking::whereDate('tanggal_booking', $tanggal)
                ->whereRaw("REPLACE(UPPER(no_polisi), ' ', '') = ?", [$formattedNopol])
                ->whereNotIn('status', ['CANCEL', 'BATAL'])
                ->first();
        }

        if ($existing) {
            $prevTanggal = $existing->tanggal_booking ? $existing->tanggal_booking->format('Y-m-d') : null;
            $prevJam = substr((string) $existing->jam_booking, 0, 5);
            $existing->update([
                'konsumen_booking_id' => $konsumen ? $konsumen->id : $existing->konsumen_booking_id,
                'tanggal_booking' => $tanggal,
                'jam_booking' => $jam,
                'no_polisi' => $formattedNopol !== 'BELUMDIISI' ? $formattedNopol : $existing->no_polisi,
                'no_rangka' => $noRangka ?: $existing->no_rangka,
                'nama' => $nama ?: $existing->nama,
                'phone' => $phone ?: $existing->phone,
                'kendaraan' => $kendaraan ?: $existing->kendaraan,
                'jenis_service' => $jenisService ?: $existing->jenis_service,
                'keluhan' => $keluhan ?: $existing->keluhan,
                'lead_id' => $lead->id,
            ]);

            if ($prevTanggal !== $tanggal || $prevJam !== $jam) {
                BookingStatusLog::create([
                    'data_booking_id' => $existing->id,
                    'no_polisi' => $existing->no_polisi,
                    'status' => $existing->status,
                    'status_sebelumnya' => $existing->status,
                    'tanggal_booking' => $tanggal,
                    'jam_booking' => $jam,
                    'jenis_service' => $existing->jenis_service,
                    'keluhan' => $existing->keluhan,
                    'catatan' => 'Pembaruan data booking otomatis dari percakapan AI Sunny',
                    'user_pencatat' => 'AI Sunny',
                ]);
            }

            return $existing;
        }

        $bookingCode = 'SUN-' . Carbon::now()->format('ymd') . '-' . random_int(100, 999);
        $booking = DataBooking::create([
            'booking_code' => $bookingCode,
            'konsumen_booking_id' => $konsumen ? $konsumen->id : null,
            'tanggal_booking' => $tanggal,
            'jam_booking' => $jam,
            'no_polisi' => $formattedNopol,
            'no_rangka' => $noRangka ?: ($konsumen->no_rangka ?? null),
            'nama' => $nama,
            'phone' => $phone,
            'kendaraan' => $kendaraan,
            'jenis_service' => $jenisService,
            'keluhan' => $keluhan,
            'status' => 'REQUEST',
            'sumber' => 'ai_sunny',
            'user_pencatat' => 'AI Sunny',
            'lead_id' => $lead->id,
        ]);

        if ($formattedNopol !== 'BELUMDIISI') {
            self::syncKonsumenAndPromote(['no_polisi' => $formattedNopol]);
        }

        BookingStatusLog::create([
            'data_booking_id' => $booking->id,
            'no_polisi' => $formattedNopol,
            'status' => 'REQUEST',
            'status_sebelumnya' => null,
            'tanggal_booking' => $tanggal,
            'jam_booking' => $jam,
            'jenis_service' => $jenisService,
            'keluhan' => $keluhan,
            'catatan' => 'Booking dibuat otomatis melalui percakapan Asisten Virtual AI Sunny (Status: REQUEST)',
            'user_pencatat' => 'AI Sunny',
        ]);

        return $booking;
    }

    private function formatKonsumenItem(KonsumenBooking $k, int $totalBookings = 0, ?string $lastBookingDate = null): array
    {
        $stnkStr = $k->pajak_stnk ? $k->pajak_stnk->format('Y-m-d') : null;
        $tnkbStr = $k->pajak_tnkb ? $k->pajak_tnkb->format('Y-m-d') : null;
        $tipe = KonsumenBooking::normalizeTipeKonsumen($k->tipe_konsumen);
        $prioLevel = KonsumenBooking::tipeKonsumenLevel($tipe);

        return [
            'id' => $k->id,
            'no_polisi' => $k->no_polisi,
            'nopol' => $k->no_polisi,
            'nama' => $k->nama,
            'phone' => $k->phone,
            'telp' => $k->phone,
            'kendaraan' => $k->kendaraan,
            'no_rangka' => $k->no_rangka,
            'pajak_stnk' => $stnkStr,
            'one_year' => $stnkStr,
            'pajak_tnkb' => $tnkbStr,
            'five_year' => $tnkbStr,
            'tipe_konsumen' => $tipe,
            'prioritas' => $prioLevel,
            'total_bookings' => $totalBookings,
            'last_booking_date' => $lastBookingDate,
            'updated_at' => $k->updated_at ? $k->updated_at->toIso8601String() : null,
        ];
    }

    private function formatBookingItem(DataBooking $b): array
    {
        $konsumen = $b->konsumen;
        if (!$konsumen && $b->no_polisi) {
            $konsumen = KonsumenBooking::findByNopol($b->no_polisi);
        }

        $tgl = $b->tanggal_booking ? $b->tanggal_booking->format('Y-m-d') : null;
        $jam = substr((string) $b->jam_booking, 0, 5);
        $stnkStr = $konsumen && $konsumen->pajak_stnk ? $konsumen->pajak_stnk->format('Y-m-d') : null;
        $tnkbStr = $konsumen && $konsumen->pajak_tnkb ? $konsumen->pajak_tnkb->format('Y-m-d') : null;
        $tipe = $konsumen ? KonsumenBooking::normalizeTipeKonsumen($konsumen->tipe_konsumen) : 'Biasa';
        $prioLevel = KonsumenBooking::tipeKonsumenLevel($tipe);

        return [
            'id' => $b->id,
            'booking_code' => $b->booking_code,
            'konsumen_booking_id' => $b->konsumen_booking_id ?: ($konsumen ? $konsumen->id : null),
            'tanggal_booking' => $tgl,
            'tanggal' => $tgl,
            'jam_booking' => $jam,
            'jam' => $jam,
            'no_polisi' => $b->no_polisi,
            'nopol' => $b->no_polisi,
            'no_rangka' => $b->no_rangka ?: ($konsumen ? $konsumen->no_rangka : null),
            'nama' => $b->nama,
            'phone' => $b->phone,
            'telp' => $b->phone,
            'kendaraan' => $b->kendaraan,
            'jenis_service' => $b->jenis_service,
            'jenis' => $b->jenis_service,
            'keluhan' => $b->keluhan,
            'smart_package' => $b->smart_package,
            'status' => $b->status,
            'sumber' => $b->sumber,
            'source' => $b->sumber,
            'user_pencatat' => $b->user_pencatat,
            'user' => $b->user_pencatat,
            'lead_id' => $b->lead_id,
            'tipe_konsumen' => $tipe,
            'prioritas' => $prioLevel,
            'pajak_stnk' => $stnkStr,
            'one_year' => $stnkStr,
            'pajak_tnkb' => $tnkbStr,
            'five_year' => $tnkbStr,
            'created_at' => $b->created_at ? $b->created_at->toIso8601String() : null,
            'updated_at' => $b->updated_at ? $b->updated_at->toIso8601String() : null,
            'logs' => $b->relationLoaded('logs') ? $b->logs->map(function (BookingStatusLog $log) {
                $logTgl = $log->tanggal_booking ? $log->tanggal_booking->format('Y-m-d') : null;
                $logJam = $log->jam_booking ? substr((string) $log->jam_booking, 0, 5) : null;
                return [
                    'id' => $log->id,
                    'no_polisi' => $log->no_polisi,
                    'status' => $log->status,
                    'status_sebelumnya' => $log->status_sebelumnya,
                    'previous_status' => $log->status_sebelumnya,
                    'tanggal_booking' => $logTgl,
                    'tanggal' => $logTgl,
                    'jam_booking' => $logJam,
                    'jam' => $logJam,
                    'jenis_service' => $log->jenis_service,
                    'jenis' => $log->jenis_service,
                    'keluhan' => $log->keluhan,
                    'catatan' => $log->catatan,
                    'user_pencatat' => $log->user_pencatat,
                    'recorded_by' => $log->user_pencatat,
                    'created_at' => $log->created_at ? $log->created_at->toIso8601String() : null,
                ];
            })->values() : [],
        ];
    }
}
