# JelantahKu

Platform pengumpulan **minyak jelantah** berbasis ekonomi sirkular. Rumah tangga dan UMKM kuliner menyetor
jelantah, lalu mendapat **dua insentif sekaligus**: **saldo Rupiah** dan **Green Points** yang bisa ditukar
dengan voucher UMKM mitra. Kurir memvalidasi volume dan kualitas minyak di lapangan, sedangkan admin mengatur
harga, katalog, dan memantau bisnis.

> Status: MVP lengkap (frontend, backend, database, uji otomatis, konfigurasi deploy Vercel).
> Batasan yang sengaja ditunda ada di bagian [Batasan MVP](#batasan-mvp).

## Daftar isi

- [Fitur](#fitur)
- [Aturan bisnis penting](#aturan-bisnis-penting)
- [Teknologi dan arsitektur](#teknologi-dan-arsitektur)
- [Struktur repositori](#struktur-repositori)
- [Menjalankan di komputer lokal](#menjalankan-di-komputer-lokal)
- [Pengujian](#pengujian)
- [Deploy ke Vercel](#deploy-ke-vercel)
- [Keamanan](#keamanan)
- [Dokumentasi lain](#dokumentasi-lain)
- [Batasan MVP](#batasan-mvp)

## Fitur

**Customer** (akun `household` Rumah Tangga dan `umkm` Mitra Kuliner)
- Mengajukan setoran: dijemput kurir atau diantar ke titik mitra, lengkap dengan estimasi volume dan perkiraan insentif.
- Memantau status setoran, membatalkan selama belum divalidasi.
- Dompet ganda: saldo Rupiah, Green Points, riwayat mutasi, dan simulasi tarik dana.
- Katalog reward: tukar poin menjadi voucher berkode unik.
- Dashboard dampak lingkungan (selalu berlabel *estimasi*).
- Khusus UMKM: **Green Merchant Badge** otomatis saat volume setoran mencapai ambang, profil usaha, dan halaman publik `/mitra/<slug>`.

**Kurir**
- Antrean tugas, ambil tugas (dua kurir tidak bisa mengambil tugas yang sama), dan validasi lapangan:
  volume aktual dan kualitas minyak `layak` atau `tercampur_air`.

**Admin**
- Beranda bisnis: *Total Jelantah Terkumpul*, saldo dibayarkan, poin diterbitkan, *Estimasi Margin Kotor*, grafik bulanan, dampak.
- Transaksi, proses penarikan dana (cairkan atau tolak), dan penandaan voucher terpakai.
- Pengaturan harga beli, poin per liter, ambang badge, penarikan minimal, dan faktor dampak.
- Kelola titik pengumpulan, katalog reward, dan akun staf (kurir/admin).

## Aturan bisnis penting

| Aturan | Perilaku |
|---|---|
| Minyak `tercampur_air` | Setoran **ditolak**: tidak ada saldo maupun poin. |
| Harga dan rasio poin | Disimpan sebagai *snapshot* pada setiap setoran. Perubahan harga hanya berlaku untuk setoran yang divalidasi sesudahnya. |
| Perhitungan uang | `NUMERIC` di database (bukan float). Saldo = volume × harga (2 desimal), poin = pembulatan ke bawah. |
| Saldo dan poin | Setiap perubahan tercatat di buku mutasi dalam satu transaksi database. Saldo tidak bisa minus. |
| Green Merchant Badge | Diberikan otomatis, permanen (tidak dicabut bila ambang dinaikkan). |
| Tarik dana | **Simulasi**: saldo ditahan sampai admin menandai dicairkan atau menolak (saldo kembali). Tidak ada transfer uang nyata. |
| Angka dampak | **Estimasi**, memakai faktor yang dapat diubah admin. Bukan hasil pengukuran. |
| "Total Jelantah Terkumpul" | Kumulatif; belum dikurangi penjualan ke pabrik. |
| "Estimasi Margin Kotor" | Simulasi: (volume × harga jual pabrik) dikurangi saldo tunai yang dibayarkan. Belum termasuk biaya operasional dan nilai poin. |

## Teknologi dan arsitektur

| Lapisan | Teknologi |
|---|---|
| Frontend | Vue 3 (Composition API), Vite, Pinia, Vue Router, Tailwind CSS 4 |
| Backend | Node.js 22, Express 4, REST API modular, Zod untuk validasi |
| Database | PostgreSQL (Neon serverless), `pg` |
| Autentikasi | JWT (HS256) + bcrypt, RBAC 4 peran |
| Deploy | Vercel **Services** (satu proyek, dua layanan) |

```
Browser
   │  https://<domain>
   ▼
Vercel (satu proyek, vercel.json di root)
   ├── /api/*  ──► layanan "api"  (Express, backend/)  ──► Neon PostgreSQL
   └── /*      ──► layanan "web"  (Vite build, frontend/)
```

Frontend dan API **satu asal** (`/api`), sehingga tidak ada CORS di produksi dan frontend tidak butuh variabel lingkungan.

## Struktur repositori

```
jelantahku/
├── vercel.json              # konfigurasi Vercel Services (web + api)
├── README.md
├── backend/                 # Express API
│   ├── src/                 # app.js, config/, middlewares/, modules/ (auth, deposits, courier, wallet, rewards, ...)
│   ├── database/            # schema.sql, seed.sql (HANYA dev), init-production.sql, migrations/
│   ├── scripts/create-admin.js   # membuat admin pertama untuk produksi
│   └── tests/               # api.e2e.js (153 asersi), dbUrl.test.js
├── frontend/                # Vue SPA
│   ├── src/                 # views/, components/, stores/, router/, services/
│   └── tests/               # uji unit/komponen + tests/integration/
├── scripts/
│   ├── smoke.mjs            # uji asap pascadeploy (hanya baca)
│   └── e2e-staging.mjs      # E2E API untuk staging (menulis data uji)
└── docs/
    ├── DEPLOYMENT.md        # panduan deploy Vercel langkah demi langkah
    ├── E2E-CHECKLIST.md     # daftar periksa manual di browser
    ├── api/endpoints.md     # referensi endpoint
    └── design-system/MASTER.md
```

## Menjalankan di komputer lokal

**Prasyarat:** Node.js 22, Git, dan sebuah database PostgreSQL (disarankan proyek Neon khusus pengembangan).

### 1. Database (sekali)

Di Neon SQL Editor (atau `psql`), jalankan berurutan pada database **pengembangan**:

1. `backend/database/schema.sql`
2. `backend/database/seed.sql` (data contoh dan akun uji; **jangan pernah dijalankan di produksi**)

### 2. Backend

```powershell
cd backend
copy .env.example .env      # lalu isi DATABASE_URL dan JWT_SECRET
npm install
npm run dev                 # http://localhost:5000/api/health
```

Membuat `JWT_SECRET` acak:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Frontend (terminal kedua)

```powershell
cd frontend
copy .env.example .env
npm install
npm run dev                 # http://localhost:5173
```

### Akun uji (hanya dari `seed.sql`)

| Peran | Email | Password |
|---|---|---|
| Rumah tangga | `budi@jelantahku.test` | `Password123!` |
| UMKM | `warung@jelantahku.test` | `Password123!` |
| Kurir | `kurir1@jelantahku.test` | `Password123!` |
| Admin | `admin@jelantahku.test` | `Password123!` |

Opsional: seluruh proyek dapat dijalankan lewat satu alamat seperti di Vercel dengan `vercel dev --local` (perlu Vercel CLI).

## Pengujian

| Perintah (folder) | Isi | Syarat |
|---|---|---|
| `npm test` (`frontend`) | 96 uji unit dan komponen | tidak perlu server |
| `npm run test:unit` (`backend`) | 4 uji unit | tidak perlu server |
| `node tests/api.e2e.js` (`backend`) | 153 asersi API, termasuk balapan (dua permintaan bersamaan) | backend hidup, database baru dari `seed.sql`, `AUTH_RATE_LIMIT_MAX` dinaikkan, `API_URL` bila bukan lokal |
| `npm run test:int` (`frontend`) | 14 uji full-stack (antarmuka, API, database) | backend hidup, database baru dari `seed.sql`, `API_INTEGRATION=1`, `VITE_API_BASE_URL` |
| `node scripts/smoke.mjs <url>` | uji asap pascadeploy, hanya membaca | situs sudah dideploy |
| `node scripts/e2e-staging.mjs <url> --yes-write` | 40 asersi E2E API, tidak bergantung seed | **staging saja**: menulis data uji |

> Uji `e2e`, `int`, dan `e2e-staging` **mengubah data**. Jangan diarahkan ke database produksi.
> Daftar periksa manual di browser ada di [docs/E2E-CHECKLIST.md](docs/E2E-CHECKLIST.md).

## Deploy ke Vercel

Proyek dideploy sebagai **satu proyek Vercel Services** dari `vercel.json` di root. Ringkasnya:

1. Buat database Neon **produksi** (terpisah dari pengembangan), jalankan `schema.sql` (tanpa `seed.sql`).
2. Buat admin pertama: `npm run create-admin` di folder `backend` dengan `DATABASE_URL` produksi.
3. Import repositori di Vercel, atur Framework Preset ke **Services**.
4. Isi variabel lingkungan `DATABASE_URL` dan `JWT_SECRET` (tandai **Sensitive**).
5. Deploy, lalu jalankan `node scripts/smoke.mjs https://<domain-anda>`.

Langkah lengkap, pemecahan masalah, dan alur staging ada di **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

## Keamanan

- Password di-hash bcrypt; JWT HS256 dengan masa berlaku dan pemeriksaan pengguna aktif pada setiap permintaan.
- RBAC di backend (sumber kebenaran) dan guard rute di frontend; batasan role dicek pada seluruh rantai rute.
- Seluruh query memakai parameter (`$1, $2`); validasi input dengan Zod; field tak dikenal dibuang.
- Helmet, CORS ketat, pembatas percobaan login/registrasi, dan pesan login yang seragam.
- Rahasia hanya lewat variabel lingkungan; `.env` tidak masuk Git.
- Akun seed berpassword publik **tidak boleh ada di produksi**: `scripts/smoke.mjs` memeriksanya.
- Token disimpan di `localStorage` (kompromi MVP). Karena itu, jangan merender konten pengguna sebagai HTML mentah.

## Dokumentasi lain

- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): panduan deploy
- [docs/E2E-CHECKLIST.md](docs/E2E-CHECKLIST.md): uji manual per peran
- [docs/api/endpoints.md](docs/api/endpoints.md): referensi endpoint
- [docs/design-system/MASTER.md](docs/design-system/MASTER.md): token desain dan aturan aksesibilitas

## Batasan MVP

Keputusan yang disadari dan ditunda:

- Belum ada riwayat tugas selesai bagi kurir (hanya antrean dan tugas aktif).
- Belum ada ubah/lupa password dan penonaktifan pengguna lewat antarmuka.
- Tarik dana hanya simulasi (tanpa integrasi pembayaran).
- Pemilih koordinat peta belum ada; lokasi memakai alamat teks dan tautan "Buka di peta".
- Faktor CO₂ pada pengaturan awal adalah **angka sementara**. Ganti dengan angka dari rujukan yang dapat dikutip
  (mis. studi LCA biodiesel dari minyak jelantah) dan cantumkan sumbernya.
- Stok jelantah bersifat kumulatif (belum ada pencatatan penjualan ke pabrik).
- Pembatas percobaan login memakai memori per instans serverless, jadi hanya perlindungan dasar.
- Vercel Services masih berstatus **Beta**; bila konfigurasinya berubah, sesuaikan `vercel.json`.
