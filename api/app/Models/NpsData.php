<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class NpsData extends Model
{
    use HasFactory;

    protected $table = 'nps_data';

    public const UPDATED_AT = null;

    protected $fillable = [
        'survey_date',
        'nama',
        'rangka',
        'kendaraan',
        'score',
        'note',
    ];

    protected $casts = [
        'survey_date' => 'date:Y-m-d',
        'score' => 'integer',
    ];
}
