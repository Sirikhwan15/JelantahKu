'use strict';

/**
 * Neon menyalin string koneksi dengan "sslmode=require". Pada pg v8 itu diperlakukan sebagai "verify-full"
 * (verifikasi sertifikat penuh) dan memunculkan peringatan keamanan; pada pg v9 artinya akan MELEMAH.
 * Kita tulis eksplisit "verify-full" agar perilakunya tetap sama dan aman. Mode lain dibiarkan apa adanya
 * (mis. koneksi lokal tanpa SSL).
 */
function normalizeDatabaseUrl(url) {
  return url.replace(/([?&])sslmode=require(?=&|$)/i, '$1sslmode=verify-full');
}

module.exports = { normalizeDatabaseUrl };
