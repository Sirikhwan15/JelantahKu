#!/usr/bin/env node
/**
 * E2E API untuk lingkungan STAGING / PREVIEW. Tidak bergantung pada data seed.
 *
 * !!! MENULIS DATA: membuat pengguna, setoran, penarikan, voucher, titik pengumpulan, dan reward uji.
 * !!! JANGAN dijalankan ke database produksi. Pakai deployment preview dengan database/branch Neon terpisah.
 *
 *   E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=... node scripts/e2e-staging.mjs https://preview-anda.vercel.app --yes-write
 *
 * Yang diuji: aturan bisnis inti (setoran -> validasi kurir -> saldo/poin, penolakan tercampur air, tarik dana,
 * voucher), pembatasan peran, dan balapan (dua validasi bersamaan). Data uji diberi awalan "E2E" dan
 * titik/reward uji dinonaktifkan di akhir; akun uji tidak bisa dihapus lewat aplikasi.
 */
const args = process.argv.slice(2);
const base = (args.find((a) => /^https?:\/\//.test(a)) ?? '').replace(/\/+$/, '');
const adminEmail = process.env.E2E_ADMIN_EMAIL;
const adminPassword = process.env.E2E_ADMIN_PASSWORD;
if (!base || !adminEmail || !adminPassword || !args.includes('--yes-write')) {
  console.error('Pemakaian: E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=... node scripts/e2e-staging.mjs <https://staging> --yes-write');
  console.error('Skrip ini MENULIS data uji. Jangan arahkan ke produksi.');
  process.exit(2);
}

const stamp = Date.now();
let pass = 0;
let fail = 0;
const t = (name, cond, extra = '') => {
  if (cond) pass += 1;
  else { fail += 1; console.log(`  ✗ ${name} ${extra}`); }
};
const section = (n) => console.log(`\n## ${n}`);

async function api(method, path, token, body) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let data = null;
  try { data = await res.json(); } catch { /* bukan JSON */ }
  return { s: res.status, b: data, d: data?.data };
}
const cents = (x) => Math.round(x * 100);
const created = { dropPoint: null, rewards: [] };

try {
  section('Persiapan');
  const adm = await api('POST', '/api/auth/login', null, { email: adminEmail, password: adminPassword });
  if (adm.s !== 200) throw new Error(`Login admin gagal (${adm.s}): ${adm.b?.message}`);
  const admin = adm.d.token;
  const settings = (await api('GET', '/api/admin/settings', admin)).d;
  t('pengaturan terbaca', settings && settings.currentBuyPrice >= 0);
  const price = settings.currentBuyPrice;
  const ppl = settings.pointsPerLiter;

  const staff = await api('POST', '/api/users/staff', admin, { name: `E2E Kurir ${stamp}`, email: `e2e-kurir-${stamp}@example.test`, password: 'Rahasia-E2E-123', role: 'courier' });
  t('admin membuat akun kurir', staff.s === 201, `status ${staff.s}`);
  const courier = (await api('POST', '/api/auth/login', null, { email: `e2e-kurir-${stamp}@example.test`, password: 'Rahasia-E2E-123' })).d.token;

  const reg = await api('POST', '/api/auth/register', null, { accountType: 'household', name: `E2E Pelanggan ${stamp}`, email: `e2e-cust-${stamp}@example.test`, password: 'Rahasia-E2E-123' });
  t('pelanggan mendaftar', reg.s === 201, `status ${reg.s}`);
  const cust = reg.d.token;
  const wallet = async () => (await api('GET', '/api/wallet', cust)).d.wallet;
  t('dompet baru kosong', (await wallet()).cashBalance === 0 && (await wallet()).pointsBalance === 0);

  section('Pembatasan peran');
  t('pelanggan tidak boleh ke /admin (403)', (await api('GET', '/api/admin/settings', cust)).s === 403);
  t('pelanggan tidak boleh ke /courier (403)', (await api('GET', '/api/courier/tasks', cust)).s === 403);
  t('kurir tidak boleh ke /admin (403)', (await api('GET', '/api/admin/analytics/summary', courier)).s === 403);
  t('kurir tidak boleh membuat setoran (403)', (await api('POST', '/api/deposits', courier, { method: 'pickup', estimatedLiters: 1, pickupAddress: 'Jl. Uji No. 1' })).s === 403);
  t('tanpa token ditolak (401)', (await api('GET', '/api/wallet')).s === 401);
  t('akun tidak bisa mendaftar sebagai admin', (await api('POST', '/api/auth/register', null, { accountType: 'admin', name: 'X Y', email: `e2e-x-${stamp}@example.test`, password: 'Rahasia-E2E-123' })).s === 400);

  section('Setoran -> validasi kurir -> saldo dan poin');
  const mk = async (liters) => (await api('POST', '/api/deposits', cust, { method: 'pickup', estimatedLiters: liters, pickupAddress: 'Jl. E2E No. 1, Padang' })).d.deposit.id;
  const id1 = await mk(5);
  t('kurir melihat tugas di antrean', (await api('GET', '/api/courier/tasks?status=pending&limit=100', courier)).d.items.some((x) => x.id === id1));
  t('klaim berhasil', (await api('POST', `/api/courier/tasks/${id1}/claim`, courier)).s === 200);
  const done = await api('POST', `/api/courier/tasks/${id1}/complete`, courier, { actualLiters: 5, quality: 'layak' });
  t('validasi layak 200', done.s === 200 && done.d.outcome === 'completed', `status ${done.s}`);
  const expectCash = Math.round(5 * price * 100) / 100;
  t('saldo = 5 L x harga', cents(done.d.reward.cash) === cents(expectCash), `${done.d.reward.cash} vs ${expectCash}`);
  t('poin = floor(5 x poin/liter)', done.d.reward.points === Math.floor(5 * ppl));
  const w1 = await wallet();
  t('dompet pelanggan sesuai', cents(w1.cashBalance) === cents(expectCash) && w1.pointsBalance === Math.floor(5 * ppl));
  t('validasi ulang ditolak (409)', (await api('POST', `/api/courier/tasks/${id1}/complete`, courier, { actualLiters: 5, quality: 'layak' })).s === 409);
  t('dompet tidak bertambah lagi', JSON.stringify(await wallet()) === JSON.stringify(w1));

  section('Minyak tercampur air = ditolak tanpa saldo/poin');
  const id2 = await mk(3);
  await api('POST', `/api/courier/tasks/${id2}/claim`, courier);
  const rej = await api('POST', `/api/courier/tasks/${id2}/complete`, courier, { actualLiters: 3, quality: 'tercampur_air', notes: 'E2E: ada lapisan air' });
  t('hasil ditolak', rej.s === 200 && rej.d.outcome === 'rejected' && rej.d.reward === null);
  t('dompet tidak berubah', JSON.stringify(await wallet()) === JSON.stringify(w1));
  t('status setoran rejected + kualitas tercatat', (await api('GET', `/api/deposits/${id2}`, cust)).d.deposit.quality === 'tercampur_air');

  section('Balapan: dua validasi bersamaan');
  const id3 = await mk(2);
  await api('POST', `/api/courier/tasks/${id3}/claim`, courier);
  const race = await Promise.all([1, 2].map(() => api('POST', `/api/courier/tasks/${id3}/complete`, courier, { actualLiters: 2, quality: 'layak' })));
  t('tepat satu berhasil (200) dan satu ditolak (409)', race.map((r) => r.s).sort().join() === '200,409', race.map((r) => r.s).join());
  const w3 = await wallet();
  t('saldo hanya bertambah SEKALI', cents(w3.cashBalance) === cents(w1.cashBalance + Math.round(2 * price * 100) / 100), `${w3.cashBalance}`);

  section('Tarik dana (simulasi)');
  const min = (await api('GET', '/api/settings/public', cust)).d.minWithdrawalAmount;
  const wd = (amount) => api('POST', '/api/wallet/withdrawals', cust, { amount, destinationType: 'bank', destinationProvider: 'BRI', accountName: 'E2E', accountNumber: '1234567890' });
  t('di bawah minimum ditolak (400)', min > 1 ? (await wd(min - 1)).s === 400 : true);
  t('melebihi saldo ditolak (400)', (await wd(Math.ceil(w3.cashBalance) + 1000)).s === 400);
  const before = await wallet();
  const ok = await wd(min);
  t('penarikan minimum diterima', ok.s === 201, `status ${ok.s}`);
  t('saldo ditahan', cents((await wallet()).cashBalance) === cents(before.cashBalance - min));
  t('admin menolak -> saldo kembali', (await api('PATCH', `/api/admin/withdrawals/${ok.d.withdrawal.id}`, admin, { status: 'rejected' })).s === 200 && cents((await wallet()).cashBalance) === cents(before.cashBalance));
  t('proses ulang ditolak (409)', (await api('PATCH', `/api/admin/withdrawals/${ok.d.withdrawal.id}`, admin, { status: 'paid' })).s === 409);

  section('Reward dan voucher');
  const dp = await api('POST', '/api/admin/drop-points', admin, { name: `E2E Titik ${stamp}`, address: 'Jl. E2E No. 9' });
  created.dropPoint = dp.d?.id;
  t('admin membuat titik pengumpulan', dp.s === 201);
  t('titik tampil bagi pelanggan', (await api('GET', '/api/drop-points', cust)).d.items.some((x) => x.id === dp.d.id));
  const rw = await api('POST', '/api/admin/rewards', admin, { name: `E2E Reward ${stamp}`, pointsCost: 1, stock: 1 });
  created.rewards.push(rw.d?.id);
  t('admin membuat reward', rw.s === 201);
  const race2 = await Promise.all([1, 2].map(() => api('POST', `/api/rewards/${rw.d.id}/redeem`, cust)));
  t('stok 1: tepat satu penukaran berhasil', race2.map((r) => r.s).sort().join() === '201,409', race2.map((r) => r.s).join());
  const voucher = race2.find((r) => r.s === 201).d.voucher;
  t('kode voucher berformat benar', /^JLK-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(voucher.code));
  t('admin menandai voucher terpakai', (await api('POST', `/api/admin/vouchers/${voucher.code}/use`, admin)).s === 200);
  t('tanda ulang ditolak (409)', (await api('POST', `/api/admin/vouchers/${voucher.code}/use`, admin)).s === 409);
  t('pelanggan melihat status terpakai', (await api('GET', '/api/rewards/redemptions', cust)).d.items.find((v) => v.code === voucher.code)?.status === 'used');

  section('Konsistensi akhir');
  const ledger = (await api('GET', '/api/wallet/transactions?limit=100', cust)).d.items;
  const wf = await wallet();
  t('saldo tunai = jumlah mutasi tunai', cents(wf.cashBalance) === cents(ledger.filter((x) => x.asset === 'cash').reduce((a, x) => a + x.amount, 0)));
  t('poin = jumlah mutasi poin', wf.pointsBalance === ledger.filter((x) => x.asset === 'points').reduce((a, x) => a + x.amount, 0));
  const summary = await api('GET', '/api/admin/analytics/summary', admin);
  t('ringkasan admin terbaca', summary.s === 200 && summary.d.collected.totalLiters >= 7);
} catch (err) {
  fail += 1;
  console.log(`  ✗ galat tak terduga: ${err.message}`);
} finally {
  // Bersihkan yang bisa dibersihkan: nonaktifkan titik dan reward uji.
  try {
    const login = await api('POST', '/api/auth/login', null, { email: adminEmail, password: adminPassword });
    if (login.s === 200) {
      const tk = login.d.token;
      if (created.dropPoint) await api('PUT', `/api/admin/drop-points/${created.dropPoint}`, tk, { isActive: false });
      for (const id of created.rewards.filter(Boolean)) await api('PUT', `/api/admin/rewards/${id}`, tk, { isActive: false });
    }
  } catch { /* abaikan */ }
}

console.log(`\n${fail ? '✗ GAGAL' : '✓ LULUS'}: ${pass} asersi lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
