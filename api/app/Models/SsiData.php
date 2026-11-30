<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SsiData extends Model
{
    use HasFactory;

    protected $table = 'ssi_data';

    public const UPDATED_AT = null;

    protected $fillable = [
        'survey_date',
        'nama',
        'rangka',
        'kendaraan',
        'faktor',
        'score',
        'note',
    ];

    protected $casts = [
        'survey_date' => 'date:Y-m-d',
        'score' => 'integer',
    ];
}
