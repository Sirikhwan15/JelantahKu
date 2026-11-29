// Uji full-stack: antarmuka (jsdom) -> API nyata -> database nyata. Dilewati kecuali API_INTEGRATION=1.
// PERHATIAN: MENGUBAH DATA dan bergantung pada seed.sql yang masih segar. Hanya untuk database lokal/dev yang baru di-seed.
// Jalankan: API_INTEGRATION=1 VITE_API_BASE_URL=http://localhost:5000/api npx vitest run tests/integration/fullstack
// Server backend harus hidup dan AUTH_RATE_LIMIT_MAX di backend/.env dinaikkan (mis. 1000).
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createApp } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory } from 'vue-router';
import { configureApi } from '@/services/api';
import { createAppRouter } from '@/router';
import { useAuthStore } from '@/stores/auth';
import App from '@/App.vue';
import { text, tick, type } from '../helpers';

const run = process.env.API_INTEGRATION === '1';
const API = (process.env.VITE_API_BASE_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const norm = (s) => s.replace(/\s/g, ' ');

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
    waitPath: (p) => vi.waitFor(() => expect(router.currentRoute.value.path).toBe(p), { timeout: 6000 }),
    go: async (p) => { await router.push(p); await tick(); },
    dialog: () => document.querySelector('[role=dialog]'),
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

describe.skipIf(!run)('full-stack: UI <-> API <-> DB', () => {
  it('customer: login lewat UI, ajukan setoran, batalkan, tarik dana', { timeout: 60_000 }, async () => {
    const ui = await open('/masuk');
    await loginUi(ui, 'budi@jelantahku.test');
    await ui.waitPath('/customer');
    await ui.waitText('Rp 30.000'); // saldo seed
    await ui.waitText('50 poin');

    // Ajukan setoran
    await ui.go('/customer/setoran/baru');
    await ui.waitText('Cara menyetor');
    type(ui.field('Estimasi volume'), '3,5');
    await tick();
    expect(ui.page()).toContain('Perkiraan insentif: Rp 21.000 dan 35 poin');
    type(ui.field('Alamat penjemputan'), 'Jl. Uji Full-stack No. 1, Padang');
    ui.submit();
    await vi.waitFor(() => expect(ui.router.currentRoute.value.name).toBe('deposit-detail'), { timeout: 6000 });
    await ui.waitText('Menunggu kurir');
    const id = ui.router.currentRoute.value.params.id;

    // Muncul di daftar
    await ui.go('/customer/setoran');
    await ui.waitText(`Setoran #${id}`);
    expect(ui.page()).toContain('3,5 L (estimasi)');

    // Batalkan lewat dialog
    await ui.go(`/customer/setoran/${id}`);
    await ui.waitText('Batalkan pengajuan');
    ui.btn('Batalkan pengajuan').click(); await tick();
    ui.btn('Ya, batalkan', ui.dialog()).click();
    await ui.waitText('Pengajuan ini dibatalkan');

    // Tarik dana Rp10.000 -> saldo 20.000, mutasi, riwayat tersamar
    await ui.go('/customer/dompet');
    await ui.waitText('Hadiah setoran');
    ui.root.querySelector('#wallet-tab-tarik').click(); await tick(3);
    type(ui.field('Nominal penarikan'), '10.000'); type(ui.field('Nama bank'), 'BRI'); type(ui.field('Nama pemilik'), 'Budi'); type(ui.field('Nomor rekening'), '1234567890');
    ui.submit(); await tick();
    ui.btn('Ya, tarik dana', ui.dialog()).click();
    await ui.waitText('Permintaan penarikan dibuat');
    await ui.waitText('Rp 20.000');
    await ui.waitText('•••• 7890');
    const wallet = (await raw('GET', '/wallet', ui.auth.token)).body.data.wallet;
    expect(wallet.cashBalance).toBe(20000);
  });

  it('angka di layar = angka di database setelah kurir menyelesaikan setoran; tukar reward; admin menandai voucher', { timeout: 60_000 }, async () => {
    const budiToken = await tokenFor('budi@jelantahku.test');
    const kurir = await tokenFor('kurir1@jelantahku.test');
    const admin = await tokenFor('admin@jelantahku.test');

    // Setoran 12 L dibuat & divalidasi lewat API (peran kurir), UI customer hanya membaca
    const dep = await raw('POST', '/deposits', budiToken, { method: 'pickup', estimatedLiters: 12, pickupAddress: 'Jl. Uji No. 2, Padang' });
    const done = await raw('POST', `/courier/tasks/${dep.body.data.deposit.id}/complete`, kurir, { actualLiters: 12, quality: 'layak' });
    expect(done.body.data.reward).toMatchObject({ cash: 72000, points: 120 });

    const ui = await open('/masuk');
    await loginUi(ui, 'budi@jelantahku.test');
    await ui.go('/customer/dompet');
    await ui.waitText('Rp 92.000'); // 20.000 + 72.000
    await ui.waitText('170 poin'); // 50 + 120
    expect(ui.page()).toContain('+Rp 72.000');
    expect(ui.page()).toContain('−Rp 10.000');

    // Tukar kopi (100 poin) lewat UI
    await ui.go('/customer/reward');
    await ui.waitText('Voucher Kopi Gratis');
    ui.root.querySelector('button[aria-label="Tukar Voucher Kopi Gratis"]').click(); await tick();
    ui.btn('Ya, tukar', ui.dialog()).click();
    await vi.waitFor(() => expect(ui.page()).toMatch(/JLK-[A-Z2-9]{4}-[A-Z2-9]{4}/), { timeout: 6000 });
    const code = ui.page().match(/JLK-[A-Z2-9]{4}-[A-Z2-9]{4}/)[0];
    await ui.waitText('70 poin');
    expect((await raw('GET', '/wallet', budiToken)).body.data.wallet.pointsBalance).toBe(70);

    // Admin menandai terpakai (API) -> UI menampilkan "Terpakai"
    expect((await raw('POST', `/admin/vouchers/${code}/use`, admin)).status).toBe(200);
    ui.root.querySelector('#reward-tab-voucher').click();
    await ui.waitText(code);
    await vi.waitFor(() => expect(ui.page()).toContain('Terpakai'), { timeout: 6000 });
  });

  it('UMKM: edit profil lewat UI, badge aktif, halaman publik tampil tanpa data akun', { timeout: 60_000 }, async () => {
    const admin = await tokenFor('admin@jelantahku.test');
    const kurir = await tokenFor('kurir1@jelantahku.test');
    expect((await raw('GET', '/public/umkm/warung-sari-rasa')).status).toBe(404); // belum ada badge

    const ui = await open('/masuk');
    await loginUi(ui, 'warung@jelantahku.test');
    await ui.go('/customer/usaha');
    await ui.waitText('Informasi publik usaha');
    type(ui.field('Deskripsi usaha'), 'Warung makan keluarga, bahan segar tiap hari.');
    type(ui.field('Alamat usaha'), 'Jl. Contoh No. 10, Padang');
    type(ui.field('Telepon / WhatsApp usaha'), '081377788899');
    type(ui.field('Email usaha'), 'Kontak@Warung.id');
    ui.submit();
    await ui.waitText('Profil usaha disimpan');

    // Badge: turunkan ambang lalu validasi setoran seed UMKM (20 L)
    expect((await raw('PUT', '/admin/settings', admin, { umkmBadgeMinLiters: 20 })).status).toBe(200);
    const done = await raw('POST', '/courier/tasks/2/complete', kurir, { actualLiters: 20, quality: 'layak' });
    expect(done.body.data.badgeAwarded).toBe(true);

    await ui.go('/customer'); // pindah halaman dulu: push ke rute yang sama tidak memuat ulang komponen
    await ui.go('/customer/usaha');
    await ui.waitText('Green Merchant Badge aktif');
    expect(ui.page()).toContain('/mitra/warung-sari-rasa');

    // Halaman publik sebagai TAMU
    const guest = await open('/mitra/warung-sari-rasa');
    await guest.waitText('Warung Sari Rasa');
    expect(guest.page()).toContain('Green Merchant terverifikasi');
    expect(guest.page()).toContain('Warung makan keluarga');
    expect(guest.page()).toContain('081377788899');
    expect(guest.page()).toContain('kontak@warung.id');
    expect(guest.page()).toContain('20 L');
    expect(guest.page()).not.toContain('warung@jelantahku.test'); // email akun tidak bocor
    expect(guest.page()).not.toContain('081200000004'); // telepon akun tidak bocor
  });
});
