<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('booking_status_logs', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('data_booking_id')->index();
            $table->string('no_polisi', 30)->nullable()->index();
            $table->string('status', 30)->index();
            $table->string('status_sebelumnya', 30)->nullable();
            $table->date('tanggal_booking')->nullable();
            $table->string('jam_booking', 20)->nullable();
            $table->string('jenis_service', 255)->nullable();
            $table->text('keluhan')->nullable();
            $table->text('catatan')->nullable();
            $table->string('user_pencatat', 100)->nullable();
            $table->timestamps();

            $table->foreign('data_booking_id')
                ->references('id')
                ->on('data_bookings')
                ->onDelete('cascade');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('booking_status_logs');
    }
};

