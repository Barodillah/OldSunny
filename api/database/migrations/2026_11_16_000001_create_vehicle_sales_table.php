<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('vehicle_sales', function (Blueprint $table) {
            $table->id();
            $table->string('type', 50)->default('Passenger Car')->index();
            $table->string('status_proses', 50)->default('PDI')->index();
            $table->string('status_follow_up', 50)->nullable()->index();
            $table->string('nama');
            $table->string('phone', 50)->nullable()->index();
            $table->date('birthday')->nullable();
            $table->text('alamat')->nullable();
            $table->string('kendaraan')->nullable();
            $table->string('no_rangka', 100)->unique();
            $table->string('no_mesin', 100)->nullable();
            $table->string('salesman', 150)->nullable()->index();
            $table->string('spv', 150)->nullable()->index();
            $table->string('sumber', 150)->nullable();
            $table->date('pdi_date')->nullable()->index();
            $table->date('pkt_date')->nullable()->index();
            $table->string('estimasi_nilai_survey', 100)->nullable();
            $table->text('catatan_survey')->nullable();
            $table->string('stnk', 100)->nullable();
            $table->string('bpkb', 100)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vehicle_sales');
    }
};

