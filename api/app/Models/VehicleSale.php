<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class VehicleSale extends Model
{
    use HasFactory;

    protected $table = 'vehicle_sales';

    protected $fillable = [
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
    ];

    protected $casts = [
        'birthday' => 'date:Y-m-d',
        'pdi_date' => 'date:Y-m-d',
        'pkt_date' => 'date:Y-m-d',
    ];

    public function statusLogs()
    {
        return $this->hasMany(VehicleSaleStatusLog::class, 'vehicle_sale_id')->orderBy('created_at', 'desc')->orderBy('id', 'desc');
    }
}

