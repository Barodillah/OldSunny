<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DataBooking extends Model
{
    use HasFactory;

    protected $table = 'data_bookings';

    protected $fillable = [
        'booking_code',
        'konsumen_booking_id',
        'tanggal_booking',
        'jam_booking',
        'no_polisi',
        'no_rangka',
        'nama',
        'phone',
        'kendaraan',
        'jenis_service',
        'keluhan',
        'smart_package',
        'status',
        'sumber',
        'user_pencatat',
        'lead_id',
    ];

    protected $casts = [
        'tanggal_booking' => 'date:Y-m-d',
    ];

    public function konsumen()
    {
        return $this->belongsTo(KonsumenBooking::class, 'konsumen_booking_id');
    }

    public function logs()
    {
        return $this->hasMany(BookingStatusLog::class, 'data_booking_id')
            ->orderBy('created_at', 'desc')
            ->orderBy('id', 'desc');
    }
}
