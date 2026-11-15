<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('data_bookings', function (Blueprint $table) {
            $table->id();
            $table->string('booking_code', 40)->nullable()->index();
            $table->unsignedBigInteger('konsumen_booking_id')->nullable()->index();
            $table->date('tanggal_booking')->index();
            $table->string('jam_booking', 20)->index();
            $table->string('no_polisi', 30)->index();
            $table->string('no_rangka', 100)->nullable()->index();
            $table->string('nama', 150)->nullable();
            $table->string('phone', 50)->nullable()->index();
            $table->string('kendaraan', 150)->nullable();
            $table->string('jenis_service', 255)->nullable();
            $table->text('keluhan')->nullable();
            $table->string('smart_package', 100)->nullable();
            $table->string('status', 30)->default('REQUEST')->index();
            $table->string('sumber', 50)->default('web')->index();
            $table->string('user_pencatat', 100)->nullable();
            $table->unsignedBigInteger('lead_id')->nullable()->index();
            $table->timestamps();

            $table->foreign('konsumen_booking_id')
                ->references('id')
                ->on('konsumen_bookings')
                ->onDelete('set null');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('data_bookings');
    }
};

