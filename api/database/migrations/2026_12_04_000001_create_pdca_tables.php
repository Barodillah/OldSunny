<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pdca_projects', function (Blueprint $table) {
            $table->id();
            $table->string('code', 30)->unique();
            $table->unsignedBigInteger('parent_project_id')->nullable();
            $table->unsignedSmallInteger('cycle_number')->default(1);
            $table->string('category', 60)->nullable();
            $table->text('problem');
            $table->text('context')->nullable();
            $table->boolean('is_problem_clear')->default(false);
            $table->unsignedTinyInteger('current_step')->default(1);
            $table->json('clarification_chat')->nullable();
            $table->json('why_nodes')->nullable();
            $table->longText('rca_result')->nullable();
            $table->json('parameters')->nullable();
            $table->json('suggested_params')->nullable();
            $table->json('suggested_plans')->nullable();
            $table->boolean('has_fetched_suggestions')->default(false);
            $table->json('portal_snapshot')->nullable();
            $table->string('status', 20)->default('draft')->index();
            $table->json('ai_evaluation')->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->string('created_by_name', 120)->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->foreign('parent_project_id')
                ->references('id')
                ->on('pdca_projects')
                ->nullOnDelete();
        });

        Schema::create('pdca_action_plans', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('pdca_project_id');
            $table->text('goal');
            $table->string('pic', 120)->nullable();
            $table->date('deadline')->nullable();
            $table->string('status', 20)->default('pending')->index();
            $table->text('evaluation')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();

            $table->foreign('pdca_project_id')
                ->references('id')
                ->on('pdca_projects')
                ->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pdca_action_plans');
        Schema::dropIfExists('pdca_projects');
    }
};
