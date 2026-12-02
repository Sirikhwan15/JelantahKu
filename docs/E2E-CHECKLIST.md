# Daftar Periksa E2E Manual (di browser)

Lengkapi uji otomatis (`smoke.mjs`, `e2e-staging.mjs`) dengan pemeriksaan yang butuh mata dan tangan manusia.
Jalankan di **staging/preview** (bukan produksi) dengan akun uji, di **dua ukuran layar**: ponsel (±360 px) dan desktop.
Tandai `[x]` bila sesuai harapan; catat temuan beserta langkah mengulanginya.

Persiapan: admin sudah dibuat (`create-admin`), pengaturan sudah ditinjau, minimal satu titik pengumpulan dan satu
reward (stok > 0) sudah ada, dan satu akun kurir sudah dibuat oleh admin.

## A. Umum dan aksesibilitas

- [ ] Halaman utama tampil tanpa elemen terpotong; tidak ada gulir horizontal di 360 px.
- [ ] Muat ulang (F5) di `/masuk`, `/customer/dompet` (saat login), dan `/mitra/<slug>` tetap menampilkan halaman, bukan 404.
- [ ] Keyboard: `Tab` mencapai semua tombol/tautan; fokus selalu terlihat; tautan "Lewati ke konten utama" muncul saat `Tab` pertama.
- [ ] Dialog konfirmasi: `Esc` menutup, `Tab` tidak keluar dari dialog, fokus kembali ke tombol pemicu.
- [ ] Tab (Dompet, Reward, Tugas): panah kiri/kanan berpindah tab.
- [ ] Status (setoran, penarikan, voucher) selalu berikon + teks, bukan warna saja.
- [ ] Zoom 200%: tata letak tetap terbaca dan dapat dipakai.
- [ ] Tab baru ke alamat tak dikenal menampilkan halaman "Halaman tidak ditemukan".
- [ ] Setelah **Keluar**, tombol "Back" browser tidak menampilkan data akun.

## B. Pendaftaran dan masuk

- [ ] Daftar Rumah Tangga: berhasil, langsung masuk ke beranda customer.
- [ ] Daftar UMKM: field usaha muncul dan wajib; berhasil.
- [ ] Email yang sama (huruf besar/kecil berbeda) ditolak dengan pesan jelas.
- [ ] Password lemah (tanpa angka / < 8 karakter) ditolak di sisi klien dan server.
- [ ] Login salah menampilkan pesan seragam "Email atau password salah".
- [ ] Setelah beberapa percobaan salah beruntun muncul pesan terlalu banyak percobaan (jika `AUTH_RATE_LIMIT_MAX` kecil).
- [ ] Mengetik `/admin` atau `/courier` sebagai customer menampilkan halaman "tidak punya akses".
- [ ] Tamu membuka `/customer` diarahkan ke login, lalu kembali ke `/customer` setelah masuk.

## C. Customer (Rumah Tangga)

- [ ] **Ajukan setoran (jemput)**: estimasi 2,5 liter menampilkan perkiraan insentif berlabel estimasi; kirim → halaman detail "Menunggu kurir".
- [ ] **Ajukan setoran (antar)**: titik pengumpulan terdaftar muncul; wajib memilih satu.
- [ ] Input liter dengan koma (2,5) diterima; 2,555 dan 501 ditolak.
- [ ] Daftar setoran: filter status bekerja; paginasi muncul bila data > 10.
- [ ] Batalkan setoran pending lewat dialog; setoran yang sudah selesai tidak punya tombol batal.
- [ ] Setelah kurir memvalidasi **layak**: detail menampilkan insentif dan harga saat itu; Dompet bertambah sesuai; mutasi tercatat (+).
- [ ] Setelah kurir **menolak (tercampur air)**: detail menjelaskan "tidak ada saldo maupun poin" + catatan kurir; saldo tidak berubah.
- [ ] **Tarik dana**: di bawah minimum / melebihi saldo ditolak; yang valid meminta konfirmasi; saldo langsung berkurang; riwayat menampilkan nomor tersamar (`•••• 1234`).
- [ ] Setelah admin **menolak** penarikan: saldo kembali dan ada mutasi pengembalian; setelah **dicairkan**: status "Sudah dicairkan".
- [ ] **Reward**: tombol nonaktif disertai alasan ("Kurang N poin" / "Stok habis"); tukar → muncul kode `JLK-XXXX-XXXX`; tombol salin bekerja; poin berkurang.
- [ ] "Voucher saya": kode tampil, status berubah menjadi "Terpakai" setelah admin menandainya (buka ulang tab).
- [ ] Dampak lingkungan di beranda berlabel **estimasi** dan menampilkan faktor yang dipakai.

## D. Customer (UMKM)

- [ ] Menu **Usaha** tampil (5 menu di navigasi bawah ponsel); akun Rumah Tangga tidak melihatnya dan `/customer/usaha` ditolak.
- [ ] Profil usaha: simpan deskripsi, alamat, telepon, dan email usaha; peringatan "akan tampil publik" terlihat.
- [ ] Sebelum badge: progres menuju ambang tampil; `/mitra/<slug>` menampilkan "Mitra tidak ditemukan".
- [ ] Setelah total volume mencapai ambang: badge aktif, tautan publik dan tombol salin tampil.
- [ ] `/mitra/<slug>` (buka di jendela tanpa login): nama, deskripsi, alamat, kontak (tautan `tel:`/`mailto:`), dampak berlabel estimasi.
- [ ] Halaman publik **tidak** memuat email login maupun telepon akun.
- [ ] Mengosongkan kontak lalu simpan → kontak hilang dari halaman publik.

## E. Kurir

- [ ] Beranda menampilkan jumlah tugas; menu hanya Beranda dan Tugas.
- [ ] Antrean: tugas pending tampil **tanpa** nomor telepon pelanggan.
- [ ] Ambil tugas → masuk ke detail; nomor telepon (jika ada) tampil sebagai tautan `tel:`; "Buka di peta" membuka tab baru.
- [ ] Dua kurir mengambil tugas yang sama hampir bersamaan: hanya satu berhasil, yang lain mendapat pesan.
- [ ] Validasi **layak**: perkiraan insentif tampil; dialog konfirmasi menyebut tidak dapat dibatalkan; hasil menampilkan nilai yang diterima pelanggan.
- [ ] Validasi **tercampur air**: wajib alasan; dialog berwarna bahaya menyebut pelanggan tidak mendapat saldo/poin.
- [ ] Berpindah dari satu tugas ke tugas lain tidak membawa hasil/isian tugas sebelumnya.

## F. Admin

- [ ] Beranda: "Total Jelantah Terkumpul" dan "Estimasi Margin Kotor" tampil beserta penjelasan simulasi; angka sama dengan data (cek satu-dua transaksi).
- [ ] Grafik bulanan tampil; pembaca layar/tabel tersembunyi tersedia.
- [ ] Transaksi: filter status, data pelanggan, alasan penolakan.
- [ ] Penarikan: bawaan filter "menunggu"; nomor rekening lengkap terlihat; **Tolak** (saldo kembali) dan **Tandai dicairkan** lewat dialog; status tidak bisa diubah ulang.
- [ ] Voucher: cari sebagian kode (huruf kecil), tandai terpakai; kode terpakai/kedaluwarsa menolak penandaan ulang.
- [ ] Pengaturan: ubah harga → dialog menampilkan selisih "lama → baru"; setoran lama tetap memakai harga saat itu, setoran baru memakai harga baru.
- [ ] Pengaturan: "6.500" di kolom desimal ditolak (bukan dibaca 6,5); "6500,5" diterima.
- [ ] Titik pengumpulan: tambah, ubah (kosongkan jam operasional), nonaktifkan → hilang dari pilihan customer.
- [ ] Reward: tambah, ubah stok ke 0 → customer melihat "Stok habis"; nonaktifkan → hilang dari katalog.
- [ ] Akun staf: buat kurir baru lalu masuk dengan akun itu; peringatan tampil saat memilih peran Admin.
- [ ] Ponsel: tab **Kelola** menyala di semua halaman kelola; desktop: sidebar menampilkan semua halaman kelola.

## G. Keamanan (sekali, di staging)

- [ ] Login dengan `admin@jelantahku.test` / `Password123!` **gagal** (akun seed tidak ada).
- [ ] Salin token dari penyimpanan lokal akun customer, panggil `/api/admin/settings` dengan token itu: **403**.
- [ ] Setelah admin menonaktifkan/menghapus akses (mis. rotasi `JWT_SECRET`), token lama ditolak (401) dan pengguna diarahkan ke login.
- [ ] Tidak ada rahasia di respons API, di bundel JavaScript, maupun di log Vercel.
- [ ] `node scripts/smoke.mjs <url>` lulus tanpa kegagalan.
