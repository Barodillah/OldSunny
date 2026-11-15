<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class BookingStatusLog extends Model
{
    use HasFactory;

    protected $table = 'booking_status_logs';

    protected $fillable = [
        'data_booking_id',
        'no_polisi',
        'status',
        'status_sebelumnya',
        'tanggal_booking',
        'jam_booking',
        'jenis_service',
        'keluhan',
        'catatan',
        'user_pencatat',
    ];

    protected $casts = [
        'tanggal_booking' => 'date:Y-m-d',
    ];

    public function booking()
    {
        return $this->belongsTo(DataBooking::class, 'data_booking_id');
    }
}
