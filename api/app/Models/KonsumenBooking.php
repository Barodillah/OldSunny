<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class KonsumenBooking extends Model
{
    use HasFactory;

    protected $table = 'konsumen_bookings';

    protected $fillable = [
        'no_polisi',
        'nama',
        'phone',
        'kendaraan',
        'no_rangka',
        'pajak_stnk',
        'pajak_tnkb',
        'tipe_konsumen',
    ];

    protected $casts = [
        'pajak_stnk' => 'date:Y-m-d',
        'pajak_tnkb' => 'date:Y-m-d',
    ];

    public function bookings()
    {
        return $this->hasMany(DataBooking::class, 'konsumen_booking_id')
            ->orderBy('tanggal_booking', 'desc')
            ->orderBy('jam_booking', 'desc');
    }

    public static function formatNopol(?string $raw): string
    {
        if (!$raw) {
            return '';
        }
        return strtoupper(preg_replace('/[^A-Z0-9]/i', '', $raw));
    }

    public static function normalizeTipeKonsumen($val): string
    {
        if ($val === null || $val === '') {
            return 'Biasa';
        }
        $str = strtoupper(trim((string) $val));
        if ($str === '3' || $str === 'PRIORITAS') {
            return 'Prioritas';
        }
        if ($str === '2' || $str === 'LOYAL') {
            return 'Loyal';
        }
        return 'Biasa';
    }

    public static function tipeKonsumenLevel(?string $tipe): int
    {
        $norm = strtoupper(trim((string) $tipe));
        if ($norm === 'PRIORITAS' || $norm === '3') {
            return 3;
        }
        if ($norm === 'LOYAL' || $norm === '2') {
            return 2;
        }
        return 1;
    }

    public static function findByNopol(?string $raw): ?self
    {
        $clean = self::formatNopol($raw);
        if (!$clean) {
            return null;
        }

        return self::where('no_polisi', $clean)
            ->orWhereRaw("REPLACE(UPPER(no_polisi), ' ', '') = ?", [$clean])
            ->first();
    }
}
