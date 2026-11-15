<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('vehicle_sales', 'ikut_penyerahan')) {
            Schema::table('vehicle_sales', function (Blueprint $table) {
                $table->string('ikut_penyerahan', 20)->nullable()->default('No')->after('catatan_survey');
            });
        }

        Schema::create('vehicle_sale_status_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vehicle_sale_id')
                  ->constrained('vehicle_sales')
                  ->cascadeOnDelete();
            $table->string('no_rangka', 100)->index();
            $table->string('jenis_status', 50)->default('proses')->index(); // 'proses' | 'survey'
            $table->string('status_proses', 50)->nullable()->index();
            $table->string('status_follow_up', 50)->nullable()->index();
            $table->string('estimasi_nilai', 100)->nullable();
            $table->text('catatan')->nullable();
            $table->string('ikut_penyerahan', 20)->nullable();
            $table->string('user_pencatat', 150)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vehicle_sale_status_logs');

        if (Schema::hasColumn('vehicle_sales', 'ikut_penyerahan')) {
            Schema::table('vehicle_sales', function (Blueprint $table) {
                $table->dropColumn('ikut_penyerahan');
            });
        }
    }
};

