<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ssi_data', function (Blueprint $table) {
            $table->id();
            $table->date('survey_date');
            $table->string('nama', 100);
            $table->string('rangka', 50);
            $table->string('kendaraan', 100)->nullable();
            $table->string('faktor', 100)->nullable();
            $table->smallInteger('score')->nullable();
            $table->text('note')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->unique(['rangka', 'survey_date', 'faktor'], 'unq_ssi');
            $table->index('survey_date', 'idx_ssi_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ssi_data');
    }
};
