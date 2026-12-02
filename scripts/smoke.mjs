#!/usr/bin/env node
/**
 * Uji asap pascadeploy JelantahKu. HANYA MEMBACA (tidak menulis data apa pun).
 *
 *   node scripts/smoke.mjs https://nama-proyek.vercel.app
 *   SMOKE_ADMIN_EMAIL=admin@contoh.id SMOKE_ADMIN_PASSWORD=... node scripts/smoke.mjs https://nama-proyek.vercel.app
 *
 * Kode keluar 0 = semua lulus (peringatan boleh ada), 1 = ada yang gagal, 2 = salah pemakaian.
 * Perlu Node 18+ (fetch bawaan).
 */
const base = (process.argv[2] ?? process.env.SMOKE_BASE_URL ?? '').replace(/\/+$/, '');
if (!/^https?:\/\//.test(base)) {
  console.error('Pemakaian: node scripts/smoke.mjs <https://alamat-situs> (opsional: SMOKE_ADMIN_EMAIL / SMOKE_ADMIN_PASSWORD)');
  process.exit(2);
}
const adminEmail = process.env.SMOKE_ADMIN_EMAIL;
const adminPassword = process.env.SMOKE_ADMIN_PASSWORD;

let failed = 0;
let warned = 0;
const line = (mark, name, detail = '') => console.log(`${mark} ${name}${detail ? `  (${detail})` : ''}`);
async function check(name, fn) {
  try {
    const res = await fn();
    if (res && res.warn) { warned += 1; line('!', name, res.warn); } else line('✓', name, res?.note ?? '');
  } catch (err) {
    failed += 1;
    line('✗', name, err.message);
  }
}
const must = (cond, message) => { if (!cond) throw new Error(message); };
const http = (path, init) => fetch(base + path, init);
const json = async (res) => { try { return await res.json(); } catch { return null; } };

console.log(`Menguji ${base}\n`);

// ---------- Frontend ----------
let html = '';
await check('Beranda (/) berupa HTML aplikasi', async () => {
  const res = await http('/');
  html = await res.text();
  must(res.status === 200, `status ${res.status}`);
  must((res.headers.get('content-type') ?? '').includes('text/html'), `content-type ${res.headers.get('content-type')}`);
  must(html.includes('id="app"'), 'elemen #app tidak ada di HTML');
});

await check('Aset JavaScript utama dilayani sebagai JavaScript (bukan HTML)', async () => {
  const m = html.match(/<script[^>]+src="([^"]+)"/);
  must(m, 'tag <script src> tidak ditemukan');
  const res = await http(m[1]);
  const type = res.headers.get('content-type') ?? '';
  must(res.status === 200 && /javascript/.test(type), `${m[1]} -> ${res.status} ${type} (jika "text/html", rewrite SPA menelan berkas statis)`);
  return { note: m[1] };
});

await check('Aset CSS dilayani sebagai CSS', async () => {
  const m = html.match(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/) ?? html.match(/<link[^>]+href="([^"]+\.css)"/);
  if (!m) return { warn: 'tidak ada <link stylesheet> (normal pada mode dev, tidak normal pada build produksi)' };
  const res = await http(m[1]);
  must(res.status === 200 && /css/.test(res.headers.get('content-type') ?? ''), `${m[1]} -> ${res.status} ${res.headers.get('content-type')}`);
});

await check('Favicon dilayani sebagai SVG (berkas statis tidak ditimpa fallback SPA)', async () => {
  const res = await http('/favicon.svg');
  must(res.status === 200 && (res.headers.get('content-type') ?? '').includes('svg'), `status ${res.status}, ${res.headers.get('content-type')}`);
});

for (const path of ['/customer/setoran', '/masuk', '/mitra/contoh-slug']) {
  await check(`Tautan langsung ${path} memuat aplikasi (fallback SPA)`, async () => {
    const res = await http(path);
    const body = await res.text();
    must(res.status === 200 && body.includes('id="app"'), `status ${res.status}`);
  });
}

// ---------- API ----------
await check('GET /api/health: server hidup dan database terhubung', async () => {
  const res = await http('/api/health');
  const body = await json(res);
  must(res.status === 200, `status ${res.status}${res.status === 503 ? ' (database tidak terjangkau: cek DATABASE_URL)' : ''}`);
  must(body?.data?.database === 'connected', 'database tidak "connected"');
});

await check('Rute API tidak dikenal mengembalikan JSON 404 (bukan HTML aplikasi)', async () => {
  const res = await http('/api/rute-yang-tidak-ada');
  const body = await json(res);
  must(res.status === 404 && body && body.success === false, `status ${res.status}, bukan JSON (routing /api ke backend salah?)`);
});

await check('Login dengan kredensial salah ditolak (401, pesan seragam)', async () => {
  const res = await http('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'tidak.ada@contoh.id', password: 'salah-sekali-123' }) });
  must(res.status === 401 || res.status === 429, `status ${res.status}`);
  if (res.status === 429) return { warn: 'terkena pembatas percobaan (429); hasil login tidak teruji' };
});

await check('Rute admin tanpa token ditolak (401)', async () => {
  const res = await http('/api/admin/settings');
  must(res.status === 401, `status ${res.status}`);
});

await check('Token palsu ditolak (401)', async () => {
  const res = await http('/api/auth/me', { headers: { Authorization: 'Bearer token.palsu.sekali' } });
  must(res.status === 401, `status ${res.status}`);
});

await check('Header keamanan pada API (nosniff, tanpa X-Powered-By)', async () => {
  const res = await http('/api/health');
  must((res.headers.get('x-content-type-options') ?? '') === 'nosniff', 'X-Content-Type-Options: nosniff tidak ada');
  must(!res.headers.get('x-powered-by'), 'X-Powered-By masih terkirim');
  if (base.startsWith('https://') && !res.headers.get('strict-transport-security')) return { warn: 'HSTS tidak terkirim' };
});

await check('CORS: asal asing tidak diizinkan', async () => {
  const res = await http('/api/auth/login', { method: 'OPTIONS', headers: { Origin: 'https://situs-jahat.example', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' } });
  const allow = res.headers.get('access-control-allow-origin');
  must(!allow || (allow !== '*' && allow !== 'https://situs-jahat.example'), `Access-Control-Allow-Origin: ${allow}`);
});

await check('AKUN SEED TIDAK AKTIF (admin@jelantahku.test / Password123!)', async () => {
  const res = await http('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@jelantahku.test', password: 'Password123!' }) });
  must(res.status !== 200, 'AKUN SEED BERHASIL LOGIN: database produksi memuat seed.sql! Buat ulang database tanpa seed.');
  if (res.status === 429) return { warn: 'terkena pembatas percobaan (429); keberadaan akun seed tidak teruji' };
});

// ---------- Admin (opsional) ----------
if (adminEmail && adminPassword) {
  let token = '';
  await check('Login admin', async () => {
    const res = await http('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: adminEmail, password: adminPassword }) });
    const body = await json(res);
    must(res.status === 200, `status ${res.status}: ${body?.message ?? ''}`);
    token = body.data.token;
  });
  if (token) {
    const auth = { Authorization: `Bearer ${token}` };
    await check('/api/auth/me: peran admin', async () => {
      const body = await json(await http('/api/auth/me', { headers: auth }));
      must(body?.data?.user?.role === 'admin', `peran ${body?.data?.user?.role}`);
    });
    await check('Ringkasan admin dapat dibaca', async () => {
      const res = await http('/api/admin/analytics/summary', { headers: auth });
      must(res.status === 200, `status ${res.status}`);
    });
    await check('Pengaturan sudah ditinjau (bukan nilai awal sementara)', async () => {
      const s = await json(await http('/api/admin/settings', { headers: auth }));
      const d = s?.data;
      must(d, 'pengaturan tidak terbaca (apakah init-production.sql / create-admin sudah dijalankan?)');
      if (d.currentBuyPrice === 6000 && d.pointsPerLiter === 10 && d.co2KgPerLiter === 2) {
        return { warn: 'masih NILAI SEMENTARA (6000 / 10 / 2,0). Tinjau di Kelola > Pengaturan, terutama faktor CO2' };
      }
    });
  }
} else {
  console.log('\n(Lewati pemeriksaan admin: isi SMOKE_ADMIN_EMAIL dan SMOKE_ADMIN_PASSWORD untuk menjalankannya.)');
}

console.log(`\n${failed ? '✗ GAGAL' : '✓ LULUS'}: ${failed} gagal, ${warned} peringatan`);
process.exit(failed ? 1 : 0);
