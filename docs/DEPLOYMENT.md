# Panduan Deploy: Vercel Services + Neon

Dokumen ini membawa Anda dari repositori GitHub sampai situs produksi berjalan, lengkap dengan cara memeriksanya.

> **Catatan jujur tentang apa yang sudah diuji.** Konfigurasi `vercel.json` sudah dijalankan secara lokal dengan
> `vercel dev --local`: kedua layanan (`web` dan `api`) terdeteksi, routing `/api/*` ke backend dan `/*` ke frontend
> benar, tautan langsung (mis. `/customer/setoran`) memuat aplikasi, dan berkas statis tidak ikut ditulis ulang.
> Gladi bersih penuh pada database **tanpa seed** (skema, admin lewat skrip, uji asap, E2E 40 asersi) juga lulus.
> Yang **tidak** bisa saya jalankan: langkah di dasbor Vercel dan build produksi di server Vercel. Label menu bisa sedikit
> berbeda dari yang tertulis di sini. Vercel Services berstatus **Beta**.

## 0. Gambaran

```
GitHub ──► Vercel (satu proyek, vercel.json di root)
              ├── layanan "web"  → frontend/  (Vite, statis)
              └── layanan "api"  → backend/   (Express, src/app.js)  ──► Neon (PostgreSQL)
```

- Permintaan `/api/*` diarahkan ke layanan `api` dengan path asli (rute Express sudah berawalan `/api`).
- Semua yang lain ke layanan `web`. Tautan langsung ke halaman SPA dikembalikan ke `index.html`, tetapi berkas
  (jalur yang mengandung titik, mis. `/assets/*.js`, `/favicon.svg`) tidak pernah ditulis ulang.
- Frontend memakai alamat `/api` (satu asal): **tidak ada CORS dan tidak ada variabel lingkungan untuk frontend**.

## 1. Database produksi di Neon

Gunakan database **terpisah** dari pengembangan (proyek atau branch baru di Neon).

1. Neon Console → buat proyek/branch `production`.
2. Salin connection string **pooled** (host berisi `-pooler`). Ganti `sslmode=require` menjadi `sslmode=verify-full`.
   (Aplikasi menormalkan sendiri, tetapi menuliskannya eksplisit lebih jelas dan menghindari peringatan di log.)
3. Neon SQL Editor → jalankan **`backend/database/schema.sql`** saja. **Jangan** jalankan `seed.sql`: berisi akun
   berpassword publik (`Password123!`).

## 2. Buat admin pertama (tanpa seed)

Di PowerShell, folder `backend` (variabel hanya hidup di jendela ini):

```powershell
cd "C:\Html Web Dev\jelantahku\backend"
npm install
$env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST-pooler.REGION.aws.neon.tech/DBNAME?sslmode=verify-full"
npm run create-admin -- --email admin@domain-anda.id --name "Nama Admin"
Remove-Item Env:DATABASE_URL
```

Skrip akan menampilkan **host dan nama database** target lalu meminta konfirmasi (`y`), meminta password dua kali
tanpa menampilkannya (minimal 12 karakter, mengandung huruf dan angka), membuat admin, dan membuat **pengaturan awal
dengan nilai sementara** bila belum ada.

Skrip menolak (dan tidak mengubah apa pun) bila email sudah dipakai atau tabel belum ada.

## 3. Bersihkan sisa lama di repositori

Pastikan hal berikut sebelum deploy (pada Fase 1 dibuat berkas kosong sebagai tempat penampung):

| Tindakan | Alasan |
|---|---|
| Hapus `backend/vercel.json` dan `frontend/vercel.json` bila ada (0 byte) | Berkas kosong bukan JSON valid dan dapat menggagalkan build. Konfigurasi sekarang hanya di `vercel.json` **root**. |
| Hapus `backend/api/index.js` bila ada | Entry lama untuk mode fungsi. Layanan `api` memakai `backend/src/app.js`. |
| Pastikan `vercel.json` ada di **root** repositori | Berisi definisi layanan. |

```powershell
cd "C:\Html Web Dev\jelantahku"
git rm -f --ignore-unmatch backend/vercel.json frontend/vercel.json backend/api/index.js
git status --short
```

## 4. Buat proyek di Vercel

1. Vercel → **Add New… → Project** → import repositori GitHub.
2. **Root Directory:** biarkan root repositori (`./`).
3. **Framework Preset:** pilih **Services**. (Bila opsi itu tidak ada pada akun Anda, layanan tetap dibaca dari
   `vercel.json`; yang penting log build menampilkan dua layanan, lihat langkah 6.)
4. Kosongkan Build Command, Output Directory, dan Install Command: masing-masing layanan mengurusnya sendiri.

## 5. Variabel lingkungan

Settings → Environment Variables. Tambahkan untuk **Production**:

| Nama | Nilai | Catatan |
|---|---|---|
| `DATABASE_URL` | string Neon pooled dari langkah 1 | Tandai **Sensitive** |
| `JWT_SECRET` | string acak minimal 32 karakter | Tandai **Sensitive**. Buat: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `JWT_EXPIRES_IN` | `7d` | Opsional (bawaan `7d`) |
| `BCRYPT_SALT_ROUNDS` | `10` | Opsional (bawaan `10`) |
| `AUTH_RATE_LIMIT_MAX` | `20` | Opsional: batas percobaan login/registrasi per IP per 15 menit |

Tidak perlu: `NODE_ENV` (Vercel mengaturnya), `PORT`, `CORS_ORIGIN`, dan `VITE_API_BASE_URL` (satu asal).

**Environment Preview:** jangan menyalin `DATABASE_URL` produksi ke Preview. Preview sebaiknya memakai branch Neon
terpisah (lihat bagian 9), supaya pengujian tidak menyentuh data nyata.

## 6. Deploy dan periksa log build

1. Klik **Deploy** (atau push ke `main`).
2. Pada log, pastikan terdeteksi dua layanan: `web [Vite]` dan `api [Express]`.
3. Buka URL hasil deploy: halaman utama harus tampil.

## 7. Verifikasi

**Otomatis (hanya membaca):**

```powershell
cd "C:\Html Web Dev\jelantahku"
$env:SMOKE_ADMIN_EMAIL = "admin@domain-anda.id"
$env:SMOKE_ADMIN_PASSWORD = "<password admin>"
node scripts/smoke.mjs https://<domain-anda>.vercel.app
Remove-Item Env:SMOKE_ADMIN_PASSWORD
```

Yang diperiksa: HTML, JS, CSS, favicon, tautan langsung SPA, `/api/health` (termasuk koneksi database), JSON 404 untuk rute
API tak dikenal, penolakan kredensial salah/token palsu/akses tanpa token, header keamanan, CORS asal asing, login admin,
dan **akun seed tidak aktif**. Hasil `✓ LULUS` dengan peringatan "pengaturan masih nilai sementara" adalah wajar sampai
Anda menyelesaikan langkah 8.

**Manual:** ikuti [E2E-CHECKLIST.md](E2E-CHECKLIST.md) di browser (ponsel dan desktop).

## 8. Setelah situs hidup

1. Masuk sebagai admin → **Kelola › Pengaturan**: tinjau harga beli, poin per liter, ambang badge, penarikan minimal,
   harga jual pabrik. Untuk **faktor CO₂**, ganti dengan angka dari rujukan yang dapat dikutip dan dokumentasikan sumbernya.
2. **Kelola › Akun staf**: buat akun kurir.
3. **Kelola › Titik pengumpulan** dan **Reward**: isi data awal.
4. (Opsional) domain sendiri: Settings → Domains.

## 9. Staging / Preview dengan database terpisah

1. Neon: buat branch/database `staging`, jalankan `schema.sql`, lalu buat admin dengan `create-admin` (langkah 2).
2. Vercel: pada Environment Variables, isi `DATABASE_URL` dan `JWT_SECRET` khusus **Preview** (nilai berbeda dari produksi).
3. Jalankan E2E API (menulis data uji, **jangan ke produksi**):

```powershell
$env:E2E_ADMIN_EMAIL = "admin@domain-anda.id"
$env:E2E_ADMIN_PASSWORD = "<password admin staging>"
node scripts/e2e-staging.mjs https://<url-preview>.vercel.app --yes-write
```

Skrip membuat pengguna, setoran, penarikan, dan voucher uji, memeriksa aturan bisnis dan pembatasan peran, mengetes
balapan (dua validasi/penukaran bersamaan), lalu mengecek konsistensi saldo dan mutasi. Titik dan reward uji
dinonaktifkan di akhir; akun uji tidak bisa dihapus lewat aplikasi (gunakan database staging yang boleh dibuang).

## 10. Keamanan variabel lingkungan

- Tandai `DATABASE_URL` dan `JWT_SECRET` sebagai **Sensitive**.
- Vercel menerbitkan buletin insiden keamanan pada April 2026 (`vercel.com/kb/bulletin/vercel-april-2026-security-incident`).
  Praktik amannya: variabel rahasia yang tidak ditandai Sensitive dianggap berisiko, dan rotasi bila ragu.
- **Rotasi `JWT_SECRET`**: ubah nilainya lalu deploy ulang. Efek: semua pengguna harus login ulang (token lama tidak valid).
- **Rotasi password database**: Neon Console → reset password role, perbarui `DATABASE_URL` di Vercel, deploy ulang.
- Jangan commit `.env`, jangan tempel rahasia di issue/chat, dan jangan simpan password admin di riwayat shell
  (gunakan prompt skrip, bukan argumen).

## 11. Pemecahan masalah

| Gejala | Kemungkinan penyebab | Tindakan |
|---|---|---|
| Halaman putih; konsol menunjukkan JS bertipe HTML | Rewrite SPA menelan berkas statis | Pastikan `vercel.json` root tidak diubah: pola rewrite mengecualikan jalur bertitik dan `/api`. Jalankan `smoke.mjs`. |
| `/api/...` mengembalikan HTML | Routing ke layanan `api` tidak aktif | Cek `vercel.json` root dan log build (harus ada dua layanan). |
| `/api/health` → 503 `Database tidak dapat dihubungi` | `DATABASE_URL` salah, bukan string pooled, atau Neon sedang bangun | Periksa nilai. Coba lagi beberapa detik (Neon dapat suspend saat sepi, permintaan pertama lebih lambat). |
| 500 dengan pesan `Konfigurasi .env tidak valid` di log | `DATABASE_URL` atau `JWT_SECRET` belum diisi / terlalu pendek | Isi di Environment Variables untuk environment yang dipakai, lalu deploy ulang. |
| 500 `Pengaturan aplikasi belum diinisialisasi` | Tabel `app_settings` kosong | Jalankan `npm run create-admin` (membuatnya) atau `database/init-production.sql`. |
| Setelah deploy semua pengguna keluar sendiri | `JWT_SECRET` berubah | Wajar; login ulang. |
| Login 429 | Pembatas percobaan | Tunggu 15 menit atau naikkan `AUTH_RATE_LIMIT_MAX`. |
| Layanan tidak terdeteksi / build memperlakukannya sebagai satu proyek | Preset atau `vercel.json` tidak terbaca (Services masih Beta) | Pastikan `vercel.json` di root, Framework Preset **Services**, dan periksa dokumentasi Services terbaru. |
| Refresh pada `/customer/...` → 404 | Fallback SPA tidak aktif | Lihat gejala pertama. |

## 12. Rollback

Vercel menyimpan setiap deployment: Deployments → pilih yang sehat → **Promote/Instant Rollback**. Rollback **tidak**
membatalkan perubahan database. Karena itu, buat perubahan skema yang bersifat penambahan (kolom/tabel baru) dan
simpan berkasnya di `backend/database/migrations/`.

## 13. Bila Services bermasalah

Cadangan: dua proyek Vercel dari repositori yang sama (Root Directory `frontend` dan `backend`) dengan `VITE_API_BASE_URL`
menunjuk ke backend dan `CORS_ORIGIN` ke domain frontend. Itu memerlukan penyesuaian kecil (entry fungsi untuk backend
dan `vercel.json` per proyek). Bila dibutuhkan, minta saya menyiapkannya.
