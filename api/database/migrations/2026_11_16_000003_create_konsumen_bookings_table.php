<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('konsumen_bookings', function (Blueprint $table) {
            $table->id();
            $table->string('no_polisi', 30)->unique();
            $table->string('nama', 150)->nullable();
            $table->string('phone', 50)->nullable()->index();
            $table->string('kendaraan', 150)->nullable();
            $table->string('no_rangka', 100)->nullable()->index();
            $table->date('pajak_stnk')->nullable();
            $table->date('pajak_tnkb')->nullable();
            $table->string('tipe_konsumen', 30)->default('Biasa')->index();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('konsumen_bookings');
    }
};

