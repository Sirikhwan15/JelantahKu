// Uji full-stack 5C: antarmuka KURIR dan ADMIN (jsdom) -> API nyata -> database nyata. Dilewati kecuali API_INTEGRATION=1.
// PERHATIAN: MENGUBAH DATA. Memakai pelanggan baru (didaftarkan di sini) sehingga tidak bergantung pada saldo seed,
// tetapi tetap hanya untuk database lokal/dev. Jalankan: npm run test:int (file integrasi dijalankan berurutan).
// Butuh: API_INTEGRATION=1, VITE_API_BASE_URL=http://localhost:5000/api, AUTH_RATE_LIMIT_MAX dinaikkan di backend/.env.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createApp } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory } from 'vue-router';
import { configureApi } from '@/services/api';
import { createAppRouter } from '@/router';
import { useAuthStore } from '@/stores/auth';
import { formatLiters } from '@/utils/format';
import App from '@/App.vue';
import { text, tick, type } from '../helpers';

const run = process.env.API_INTEGRATION === '1';
const API = (process.env.VITE_API_BASE_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const norm = (s) => s.replace(/\s/g, ' ');
const stamp = Date.now();

async function raw(method, path, token, body) {
  const res = await fetch(API + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}
const tokenFor = async (email, pw = 'Password123!') => (await raw('POST', '/auth/login', null, { email, password: pw })).body.data.token;

let current = null;
async function open(path) {
  current?.unmount();
  localStorage.clear();
  const pinia = createPinia();
  setActivePinia(pinia);
  const auth = useAuthStore();
  configureApi({ getToken: () => auth.token, onUnauthorized: () => auth.clearSession() });
  const router = createAppRouter(createMemoryHistory());
  await router.push(path);
  await router.isReady();
  const root = document.createElement('div');
  document.body.appendChild(root);
  const app = createApp(App).use(pinia).use(router);
  app.mount(root);
  await tick();
  const ui = {
    root, router, auth,
    page: () => norm(text(root)),
    field: (label) => root.querySelector(`#${[...root.querySelectorAll('label')].find((l) => l.textContent.trim().startsWith(label)).getAttribute('for')}`),
    btn: (label, scope = root) => [...scope.querySelectorAll('button, a')].find((b) => b.textContent.replace(/\s+/g, ' ').trim().includes(label)),
    submit: () => root.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true })),
    waitText: (t) => vi.waitFor(() => expect(ui.page()).toContain(t), { timeout: 6000 }),
    waitFor: (fn) => vi.waitFor(fn, { timeout: 6000 }),
    go: async (p) => { await router.push(p); await tick(); },
    dialog: () => document.querySelector('[role=dialog]'),
    // Klik tombol konfirmasi di dialog, lalu tunggu dialog TERTUTUP: aplikasi menutupnya hanya setelah aksi selesai.
    // (Jangan mengandalkan teks, sebab teks dialog yang masih terbuka bisa memuat kata yang sama dengan hasilnya.)
    confirm: async (label) => {
      const d = document.querySelector('[role=dialog]');
      [...d.querySelectorAll('button')].find((b) => b.textContent.replace(/\s+/g, ' ').trim().includes(label)).click();
      await vi.waitFor(() => expect(document.querySelector('[role=dialog]')).toBeNull(), { timeout: 6000 });
    },
    // Setelah aksi yang memuat ulang daftar: beri waktu skeleton muncul, lalu tunggu sampai selesai.
    settle: async () => { await tick(2); await vi.waitFor(() => expect(root.querySelector('[aria-busy="true"]')).toBeNull(), { timeout: 6000 }); },
    unmount() { app.unmount(); root.remove(); },
  };
  current = ui;
  return ui;
}
afterAll(() => current?.unmount());

async function loginUi(ui, email, password = 'Password123!') {
  await ui.go('/masuk');
  type(ui.field('Email'), email);
  type(ui.field('Password'), password);
  ui.submit();
  await vi.waitFor(() => expect(ui.auth.isAuthenticated).toBe(true), { timeout: 6000 });
}

async function newCustomer(tag) {
  const email = `c5c-${tag}-${stamp}@x.com`;
  const reg = await raw('POST', '/auth/register', null, { accountType: 'household', name: `Pelanggan ${tag}`, email, password: 'rahasia123' });
  expect(reg.status).toBe(201);
  return { email, token: reg.body.data.token, name: `Pelanggan ${tag}` };
}
const newDeposit = async (token, liters) => (await raw('POST', '/deposits', token, { method: 'pickup', estimatedLiters: liters, pickupAddress: 'Jl. Uji 5C No. 1, Padang' })).body.data.deposit.id;
const walletOf = async (token) => (await raw('GET', '/wallet', token)).body.data.wallet;

describe.skipIf(!run)('full-stack 5C: kurir dan admin', () => {
  it('KURIR: ambil tugas, validasi layak (saldo masuk), lalu tolak tercampur air (saldo tidak berubah)', { timeout: 90_000 }, async () => {
    const cust = await newCustomer('kurir');
    const price = (await raw('GET', '/settings/public', cust.token)).body.data;
    const idOk = await newDeposit(cust.token, 4);
    const idBad = await newDeposit(cust.token, 3);

    const ui = await open('/masuk');
    await loginUi(ui, 'kurir1@jelantahku.test');
    await ui.go('/courier/tugas');
    await ui.waitText(`Setoran #${idOk}`);
    expect(ui.page()).not.toContain('081'); // telepon pelanggan belum terlihat sebelum tugas diambil

    ui.root.querySelector(`button[aria-label="Ambil tugas setoran ${idOk}"]`).click();
    await vi.waitFor(() => expect(ui.router.currentRoute.value.path).toBe(`/courier/tugas/${idOk}`), { timeout: 6000 });
    await ui.waitText('Validasi lapangan');
    type(ui.field('Volume aktual'), '4');
    ui.submit(); await tick();
    expect(norm(ui.dialog().textContent)).toContain('Validasi setoran ini?');
    await ui.confirm('Ya, validasi');
    await ui.waitText('Setoran divalidasi');

    const w1 = await walletOf(cust.token);
    expect(w1.cashBalance).toBe(Math.round(4 * price.currentBuyPrice * 100) / 100);
    expect(w1.pointsBalance).toBe(Math.floor(4 * price.pointsPerLiter));
    expect((await raw('GET', `/deposits/${idOk}`, cust.token)).body.data.deposit.status).toBe('completed');

    // tolak: tercampur air
    await ui.go(`/courier/tugas/${idBad}`);
    await ui.waitText('Ambil tugas ini');
    ui.btn('Ambil tugas ini').click();
    await ui.waitText('Validasi lapangan');
    type(ui.field('Volume aktual'), '3');
    const radio = ui.root.querySelector('input[name=quality][value=tercampur_air]');
    radio.checked = true; radio.dispatchEvent(new Event('change', { bubbles: true })); await tick();
    type(ui.field('Alasan penolakan'), 'Ada lapisan air di dasar');
    ui.submit(); await tick();
    expect(norm(ui.dialog().textContent)).toContain('tidak mendapat saldo maupun poin');
    await ui.confirm('Ya, tolak setoran');
    await ui.waitText('Setoran ditolak');

    expect(await walletOf(cust.token)).toEqual(w1); // tidak ada saldo/poin tambahan
    const rejected = (await raw('GET', `/deposits/${idBad}`, cust.token)).body.data.deposit;
    expect(rejected).toMatchObject({ status: 'rejected', quality: 'tercampur_air', courierNotes: 'Ada lapisan air di dasar' });
  });

  it('ADMIN pengaturan: ubah harga lewat UI -> berlaku untuk setoran berikutnya, setoran lama tetap', { timeout: 90_000 }, async () => {
    const admin = await tokenFor('admin@jelantahku.test');
    const kurir = await tokenFor('kurir1@jelantahku.test');
    const cust = await newCustomer('harga');
    const original = (await raw('GET', '/admin/settings', admin)).body.data;

    const before = await newDeposit(cust.token, 2);
    const doneBefore = await raw('POST', `/courier/tasks/${before}/complete`, kurir, { actualLiters: 2, quality: 'layak' });
    const oldCash = doneBefore.body.data.reward.cash;

    const ui = await open('/masuk');
    try {
      await loginUi(ui, 'admin@jelantahku.test');
      await ui.go('/admin/kelola/pengaturan');
      await ui.waitText('Harga dan insentif');
      type(ui.field('Harga beli per liter'), '7000');
      ui.submit(); await tick();
      expect(norm(ui.dialog().textContent)).toContain('→ Rp 7.000/liter');
      await ui.confirm('Ya, simpan');
      await ui.waitText('Pengaturan disimpan');
      expect((await raw('GET', '/admin/settings', admin)).body.data.currentBuyPrice).toBe(7000);

      const after = await newDeposit(cust.token, 2);
      const doneAfter = await raw('POST', `/courier/tasks/${after}/complete`, kurir, { actualLiters: 2, quality: 'layak' });
      expect(doneAfter.body.data.reward.cash).toBe(14000);
      const oldDep = (await raw('GET', `/deposits/${before}`, cust.token)).body.data.deposit;
      expect(oldDep.buyPriceSnapshot).toBe(original.currentBuyPrice); // setoran lama tidak berubah
      expect(oldDep.cashAwarded).toBe(oldCash);
    } finally {
      await raw('PUT', '/admin/settings', admin, { currentBuyPrice: original.currentBuyPrice }); // pulihkan
    }
    expect((await raw('GET', '/admin/settings', admin)).body.data.currentBuyPrice).toBe(original.currentBuyPrice);
  });

  it('ADMIN penarikan & voucher: tolak (saldo kembali), cairkan, tandai voucher terpakai lewat UI', { timeout: 90_000 }, async () => {
    const admin = await tokenFor('admin@jelantahku.test');
    const kurir = await tokenFor('kurir1@jelantahku.test');
    const cust = await newCustomer('uang');
    const s = (await raw('GET', '/settings/public', cust.token)).body.data;

    // modal: setoran 20 L -> saldo dan poin cukup
    const dep = await newDeposit(cust.token, 20);
    await raw('POST', `/courier/tasks/${dep}/complete`, kurir, { actualLiters: 20, quality: 'layak' });
    const start = await walletOf(cust.token);
    expect(start.cashBalance).toBeGreaterThanOrEqual(s.minWithdrawalAmount * 2);

    const wd = (n) => raw('POST', '/wallet/withdrawals', cust.token, { amount: n, destinationType: 'bank', destinationProvider: 'BRI', accountName: cust.name, accountNumber: `99${String(stamp).slice(-8)}` });
    const w1 = (await wd(s.minWithdrawalAmount)).body.data.withdrawal.id;
    const w2 = (await wd(s.minWithdrawalAmount)).body.data.withdrawal.id;
    expect((await walletOf(cust.token)).cashBalance).toBe(start.cashBalance - 2 * s.minWithdrawalAmount);

    const ui = await open('/masuk');
    await loginUi(ui, 'admin@jelantahku.test');
    await ui.go('/admin/penarikan');
    await ui.waitText(cust.name);
    expect(ui.page()).toContain(`99${String(stamp).slice(-8)}`); // nomor lengkap terlihat untuk admin

    // tolak w1 -> saldo kembali
    ui.root.querySelector(`button[aria-label="Tolak penarikan ${w1}"]`).click(); await tick();
    await ui.confirm('Ya, tolak');
    // Tunggu toast hasil (BUKAN teks dialog yang masih terbuka dan juga memuat kata "dikembalikan")
    await ui.waitText('Penarikan ditolak');
    await ui.waitFor(() => expect(ui.dialog()).toBeNull());
    await ui.settle();
    expect((await walletOf(cust.token)).cashBalance).toBe(start.cashBalance - s.minWithdrawalAmount);
    // cairkan w2
    await ui.waitFor(() => expect(ui.root.querySelector(`button[aria-label="Tandai penarikan ${w2} sudah dicairkan"]`)).not.toBeNull());
    ui.root.querySelector(`button[aria-label="Tandai penarikan ${w2} sudah dicairkan"]`).click(); await tick();
    await ui.confirm('Ya, sudah dicairkan');
    await ui.waitText('Penarikan ditandai sudah dicairkan');
    const list = (await raw('GET', '/wallet/withdrawals?limit=10', cust.token)).body.data.items;
    expect(list.find((x) => x.id === w1).status).toBe('rejected');
    expect(list.find((x) => x.id === w2).status).toBe('paid');
    expect((await walletOf(cust.token)).cashBalance).toBe(start.cashBalance - s.minWithdrawalAmount); // dicairkan: tidak dikembalikan

    // voucher: reward khusus uji, ditukar via API, ditandai terpakai via UI
    const reward = (await raw('POST', '/admin/rewards', admin, { name: `Reward Uji ${stamp}`, pointsCost: 10, stock: 2 })).body.data;
    const red = await raw('POST', `/rewards/${reward.id}/redeem`, cust.token);
    const code = red.body.data.voucher.code;
    await ui.go('/admin/voucher');
    await ui.waitText(code);
    type(ui.field('Kode voucher'), code.toLowerCase());
    ui.submit();
    await ui.settle();
    await ui.waitFor(() => expect(ui.root.querySelector(`button[aria-label="Tandai voucher ${code} terpakai"]`)).not.toBeNull());
    ui.root.querySelector(`button[aria-label="Tandai voucher ${code} terpakai"]`).click(); await tick();
    await ui.confirm('Ya, tandai terpakai');
    await ui.waitText('ditandai terpakai');
    const mine = (await raw('GET', '/rewards/redemptions', cust.token)).body.data.items.find((v) => v.code === code);
    expect(mine.status).toBe('used');
  });

  it('ADMIN kelola: titik pengumpulan, reward, dan akun staf lewat UI terlihat oleh pengguna lain', { timeout: 90_000 }, async () => {
    const admin = await tokenFor('admin@jelantahku.test');
    const cust = await newCustomer('kelola');
    const ui = await open('/masuk');
    await loginUi(ui, 'admin@jelantahku.test');

    // Titik pengumpulan
    const dpName = `Titik UI ${stamp}`;
    await ui.go('/admin/kelola/titik');
    await ui.waitText('Titik pengumpulan');
    ui.btn('Tambah titik').click(); await tick();
    type(ui.field('Nama'), dpName); type(ui.field('Alamat'), 'Jl. Uji Kelola No. 7');
    ui.submit();
    await ui.waitText('Titik pengumpulan ditambahkan');
    const seenAfterCreate = (await raw('GET', '/drop-points', cust.token)).body.data.items;
    expect(seenAfterCreate.some((d) => d.name === dpName)).toBe(true);
    ui.root.querySelector(`button[aria-label="Nonaktifkan ${dpName}"]`).click();
    await ui.waitText('dinonaktifkan');
    expect((await raw('GET', '/drop-points', cust.token)).body.data.items.some((d) => d.name === dpName)).toBe(false);

    // Reward
    const rwName = `Reward UI ${stamp}`;
    await ui.go('/admin/kelola/reward');
    await ui.waitText('Katalog penukaran');
    ui.btn('Tambah reward').click(); await tick();
    type(ui.field('Nama reward'), rwName); type(ui.field('Harga (Green Points)'), '7'); type(ui.field('Stok'), '3');
    ui.submit();
    await ui.waitText('Reward ditambahkan');
    const rw = (await raw('GET', '/rewards', cust.token)).body.data.items.find((r) => r.name === rwName);
    expect(rw).toMatchObject({ pointsCost: 7, stock: 3, available: true });
    ui.root.querySelector(`button[aria-label="Ubah ${rwName}"]`).click(); await tick();
    type(ui.field('Stok'), '0');
    ui.submit();
    await ui.waitText('Reward diperbarui');
    expect((await raw('GET', '/rewards', cust.token)).body.data.items.find((r) => r.name === rwName)).toMatchObject({ stock: 0, available: false });

    // Akun staf: kurir baru dapat login dan mengakses area kurir, tetapi bukan area admin
    const email = `kurir-ui-${stamp}@x.com`;
    await ui.go('/admin/kelola/staf');
    await ui.waitText('Akun staf');
    type(ui.field('Nama lengkap'), 'Kurir UI'); type(ui.field('Email'), email); type(ui.field('Password awal'), 'rahasia123');
    ui.submit();
    await ui.waitText('Akun berhasil dibuat');
    const kt = await tokenFor(email, 'rahasia123');
    expect((await raw('GET', '/courier/tasks', kt)).status).toBe(200);
    expect((await raw('GET', '/admin/analytics/summary', kt)).status).toBe(403);
    expect(admin).toBeTruthy();
  });

  it('ADMIN beranda & transaksi: angka di layar sama dengan API', { timeout: 60_000 }, async () => {
    const admin = await tokenFor('admin@jelantahku.test');
    const summary = (await raw('GET', '/admin/analytics/summary', admin)).body.data;
    const ui = await open('/masuk');
    await loginUi(ui, 'admin@jelantahku.test');
    await ui.go('/admin');
    await ui.waitText('Total Jelantah Terkumpul');
    await ui.waitText(formatLiters(summary.collected.totalLiters));
    expect(ui.page()).toContain('Estimasi Margin Kotor');
    expect(ui.root.querySelectorAll('figure table tbody tr').length).toBe(summary.monthly.length);
    expect(ui.page()).toContain(`${summary.pendingWithdrawals.count} penarikan menunggu diproses`);

    await ui.go('/admin/transaksi?status=rejected');
    await ui.waitFor(() => expect(ui.root.querySelector('button[aria-pressed=true]')?.textContent.trim()).toBe('Ditolak'));
    await ui.waitText('Alasan:'); // setoran ditolak dari uji kurir di atas
  });
});
