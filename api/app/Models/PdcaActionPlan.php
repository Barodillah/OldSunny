<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PdcaActionPlan extends Model
{
    use HasFactory;

    protected $table = 'pdca_action_plans';

    protected $fillable = [
        'pdca_project_id',
        'goal',
        'pic',
        'deadline',
        'status',
        'evaluation',
        'completed_at',
        'sort_order',
    ];

    protected $casts = [
        'pdca_project_id' => 'integer',
        'deadline' => 'date:Y-m-d',
        'completed_at' => 'datetime',
        'sort_order' => 'integer',
    ];

    public function project()
    {
        return $this->belongsTo(PdcaProject::class, 'pdca_project_id');
    }
}
