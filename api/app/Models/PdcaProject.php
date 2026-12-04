<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PdcaProject extends Model
{
    use HasFactory;

    protected $table = 'pdca_projects';

    protected $fillable = [
        'code',
        'parent_project_id',
        'cycle_number',
        'category',
        'problem',
        'context',
        'is_problem_clear',
        'current_step',
        'clarification_chat',
        'why_nodes',
        'rca_result',
        'parameters',
        'suggested_params',
        'suggested_plans',
        'has_fetched_suggestions',
        'portal_snapshot',
        'status',
        'ai_evaluation',
        'created_by',
        'created_by_name',
        'completed_at',
    ];

    protected $casts = [
        'cycle_number' => 'integer',
        'is_problem_clear' => 'boolean',
        'current_step' => 'integer',
        'clarification_chat' => 'array',
        'why_nodes' => 'array',
        'parameters' => 'array',
        'suggested_params' => 'array',
        'suggested_plans' => 'array',
        'has_fetched_suggestions' => 'boolean',
        'portal_snapshot' => 'array',
        'ai_evaluation' => 'array',
        'created_by' => 'integer',
        'completed_at' => 'datetime',
    ];

    public function actionPlans()
    {
        return $this->hasMany(PdcaActionPlan::class, 'pdca_project_id')
            ->orderBy('sort_order', 'asc')
            ->orderBy('id', 'asc');
    }

    public function parentProject()
    {
        return $this->belongsTo(self::class, 'parent_project_id');
    }
}
