-- =====================================================================
-- Pengaturan awal untuk database BARU tanpa seed (produksi/staging). Aman dijalankan ulang.
-- Jalankan setelah schema.sql. (Skrip `npm run create-admin` menjalankan berkas ini otomatis.)
--
-- PENTING: semua angka di bawah adalah NILAI SEMENTARA. Tinjau dan ganti lewat
-- Kelola > Pengaturan (admin) sebelum membuka layanan untuk pengguna sungguhan:
--   - harga beli, poin per liter, ambang badge, penarikan minimal
--   - co2_kg_per_liter: ganti dengan angka dari rujukan yang dapat dikutip (mis. studi LCA biodiesel UCO)
-- =====================================================================
INSERT INTO app_settings (id, current_buy_price, points_per_liter, co2_kg_per_liter, factory_sell_price_per_liter)
VALUES (1, 6000, 10, 2.0, 8000)
ON CONFLICT (id) DO NOTHING;
