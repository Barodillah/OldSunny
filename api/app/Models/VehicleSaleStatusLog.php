<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class VehicleSaleStatusLog extends Model
{
    use HasFactory;

    protected $table = 'vehicle_sale_status_logs';

    protected $fillable = [
        'vehicle_sale_id',
        'no_rangka',
        'jenis_status',
        'status_proses',
        'status_follow_up',
        'estimasi_nilai',
        'catatan',
        'ikut_penyerahan',
        'user_pencatat',
    ];

    public function vehicleSale()
    {
        return $this->belongsTo(VehicleSale::class, 'vehicle_sale_id');
    }
}

