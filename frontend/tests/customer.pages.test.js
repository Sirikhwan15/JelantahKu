import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/api', () => {
  class ApiError extends Error {
    constructor(status, message, details = null) { super(message); this.status = status; this.details = details; }
  }
  return { ApiError, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() }, configureApi: vi.fn(), request: vi.fn() };
});

import { ApiError, api } from '@/services/api';
import { mountAt, prepare, text, tick, type, userOf } from './helpers';

let ctx;
afterEach(() => { ctx?.unmount(); ctx = null; document.body.replaceChildren(); document.body.style.overflow = ''; });

const norm = (s) => s.replace(/\s/g, ' ');
const pageText = () => norm(text(ctx.root));
const fieldByLabel = (label) => ctx.root.querySelector(`#${[...ctx.root.querySelectorAll('label')].find((l) => l.textContent.trim().startsWith(label)).getAttribute('for')}`);
const buttonByText = (label, root = ctx.root) => [...root.querySelectorAll('button, a')].find((b) => b.textContent.replace(/\s+/g, ' ').trim().includes(label));
const submit = () => ctx.root.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
const waitText = (t) => vi.waitFor(() => expect(pageText()).toContain(t), { timeout: 4000 });
const qs = (path) => Object.fromEntries(new URLSearchParams(path.split('?')[1] ?? ''));
const dialog = () => document.querySelector('[role=dialog]');

const customer = (extra = {}) => userOf('household', { name: 'Budi', wallet: { cashBalance: 150000, pointsBalance: 70 }, ...extra });
const SETTINGS = { currentBuyPrice: 6000, pointsPerLiter: 10, minWithdrawalAmount: 10000, umkmBadgeMinLiters: 50 };
const DP = [{ id: 1, name: 'Titik Mitra A', address: 'Jl. Contoh No. 1', operatingHours: '08.00-20.00' }, { id: 2, name: 'Titik Mitra B', address: 'Jl. Contoh No. 2', operatingHours: null }];

const dep = (o = {}) => ({
  id: 7, method: 'pickup', status: 'pending', estimatedLiters: 2.5, actualLiters: null, quality: null, pickupAddress: 'Jl. Uji No. 1', dropPoint: null,
  preferredAt: null, notes: null, courier: null, courierNotes: null, buyPriceSnapshot: null, pointsPerLiterSnapshot: null, cashAwarded: null, pointsAwarded: null,
  completedAt: null, createdAt: '2026-11-24T03:00:00Z', ...o,
});
const paged = (items, page = 1, totalPages = 1, total = items.length) => ({ items, pagination: { page, limit: 10, total, totalPages } });

describe('Navigasi customer', () => {
  it('household 4 menu, umkm 5 menu (batas navigasi bawah ponsel)', async () => {
    prepare({ token: 't', me: customer(), handlers: { '/impact': async () => ({ impact: { totalLiters: 0, completedDeposits: 0, estimatedWaterProtectedLiters: 0, estimatedCo2AvoidedKg: 0, assumptions: { waterLitersPerLiterOil: 1000, co2KgPerLiter: 2 }, badge: null } }) } });
    ctx = await mountAt('/customer');
    const labels = [...ctx.root.querySelectorAll('aside nav a')].map((a) => a.textContent.trim());
    expect(labels).toEqual(['Beranda', 'Setoran', 'Dompet', 'Reward']);
    ctx.unmount();
    prepare({ token: 't', me: customer({ role: 'umkm' }), handlers: { '/impact': async () => ({ impact: { totalLiters: 0, completedDeposits: 0, estimatedWaterProtectedLiters: 0, estimatedCo2AvoidedKg: 0, assumptions: { waterLitersPerLiterOil: 1000, co2KgPerLiter: 2 }, badge: { verified: false, requiredLiters: 50, progressLiters: 0, remainingLiters: 50 } } }) } });
    ctx = await mountAt('/customer');
    expect([...ctx.root.querySelectorAll('aside nav a')].map((a) => a.textContent.trim())).toEqual(['Beranda', 'Setoran', 'Dompet', 'Reward', 'Usaha']);
    expect(ctx.root.querySelectorAll('nav[aria-label="Navigasi aplikasi"]:not(aside nav) li').length).toBe(5);
  });

  it('household tidak boleh membuka /customer/usaha', async () => {
    prepare({ token: 't', me: customer() });
    ctx = await mountAt('/customer/usaha');
    expect(ctx.router.currentRoute.value.name).toBe('forbidden');
  });
});

describe('Ajukan setoran', () => {
  const handlers = () => ({ '/settings/public': async () => SETTINGS, '/drop-points': async () => ({ items: DP }), '/deposits/7': async () => ({ deposit: dep() }) });

  it('menampilkan perkiraan insentif berlabel estimasi', async () => {
    prepare({ token: 't', me: customer(), handlers: handlers() });
    ctx = await mountAt('/customer/setoran/baru');
    type(fieldByLabel('Estimasi volume'), '2,5');
    await tick();
    expect(pageText()).toContain('Perkiraan insentif: Rp 15.000 dan 25 poin');
    expect(pageText()).toContain('hanya estimasi');
    expect(ctx.consoleIssues()).toEqual([]);
  });

  it('validasi sisi klien: kosong, desimal berlebih, di atas batas, alamat, titik', async () => {
    prepare({ token: 't', me: customer(), handlers: handlers() });
    ctx = await mountAt('/customer/setoran/baru');
    submit(); await tick();
    expect(pageText()).toContain('Estimasi volume wajib diisi');
    expect(pageText()).toContain('Alamat penjemputan minimal 5 karakter');
    type(fieldByLabel('Estimasi volume'), '2,555'); submit(); await tick();
    expect(pageText()).toContain('maksimal 2 desimal');
    type(fieldByLabel('Estimasi volume'), '501'); submit(); await tick();
    expect(pageText()).toContain('Maksimal 500 liter');
    expect(api.post).not.toHaveBeenCalled();
    const dropoff = ctx.root.querySelector('input[name=method][value=dropoff]');
    dropoff.checked = true; dropoff.dispatchEvent(new Event('change', { bubbles: true })); await tick();
    type(fieldByLabel('Estimasi volume'), '3'); submit(); await tick();
    expect(pageText()).toContain('Pilih titik pengumpulan');
    expect(api.post).not.toHaveBeenCalled();
  });

  it('kirim pickup: payload benar (liter angka, waktu ISO) lalu menuju detail', async () => {
    prepare({ token: 't', me: customer(), handlers: handlers() });
    api.post.mockResolvedValue({ deposit: dep() });
    ctx = await mountAt('/customer/setoran/baru');
    type(fieldByLabel('Estimasi volume'), '2,5');
    type(fieldByLabel('Alamat penjemputan'), '  Jl. Uji No. 1  ');
    type(fieldByLabel('Waktu yang diinginkan'), '2030-01-01T10:00');
    type(fieldByLabel('Catatan untuk kurir'), 'Dua botol');
    submit();
    await vi.waitFor(() => expect(ctx.router.currentRoute.value.path).toBe('/customer/setoran/7'), { timeout: 4000 });
    expect(api.post).toHaveBeenCalledWith('/deposits', { method: 'pickup', estimatedLiters: 2.5, pickupAddress: 'Jl. Uji No. 1', preferredAt: new Date('2030-01-01T10:00').toISOString(), notes: 'Dua botol' });
    await waitText('Setoran #7');
    expect(pageText()).toContain('Pengajuan setoran dibuat');
  });

  it('kirim dropoff: dropPointId berupa angka, tanpa field alamat', async () => {
    prepare({ token: 't', me: customer(), handlers: handlers() });
    api.post.mockResolvedValue({ deposit: dep({ id: 7, method: 'dropoff' }) });
    ctx = await mountAt('/customer/setoran/baru');
    const dropoff = ctx.root.querySelector('input[name=method][value=dropoff]');
    dropoff.checked = true; dropoff.dispatchEvent(new Event('change', { bubbles: true })); await tick();
    expect(pageText()).toContain('Titik Mitra A');
    const dp2 = ctx.root.querySelector('input[name=dropPointId][value="2"]');
    dp2.checked = true; dp2.dispatchEvent(new Event('change', { bubbles: true })); await tick();
    type(fieldByLabel('Estimasi volume'), '4');
    submit();
    await vi.waitFor(() => expect(api.post).toHaveBeenCalled(), { timeout: 4000 });
    expect(api.post).toHaveBeenCalledWith('/deposits', { method: 'dropoff', estimatedLiters: 4, dropPointId: 2 });
  });

  it('galat server (batas pengajuan aktif) tampil sebagai alert, form tetap terbuka', async () => {
    prepare({ token: 't', me: customer(), handlers: handlers() });
    api.post.mockRejectedValue(new ApiError(409, 'Anda masih memiliki 5 pengajuan aktif. Selesaikan atau batalkan dulu.'));
    ctx = await mountAt('/customer/setoran/baru');
    type(fieldByLabel('Estimasi volume'), '2'); type(fieldByLabel('Alamat penjemputan'), 'Jl. Uji No. 1');
    submit(); await tick(4);
    expect(ctx.root.querySelector('[role=alert]').textContent).toContain('5 pengajuan aktif');
    expect(ctx.router.currentRoute.value.path).toBe('/customer/setoran/baru');
    expect(ctx.root.querySelector('button[type=submit]').disabled).toBe(false);
  });
});

describe('Daftar & detail setoran', () => {
  it('daftar: status berikon+teks, estimasi vs aktual, filter dan paginasi memanggil API yang benar', async () => {
    const calls = [];
    prepare({
      token: 't', me: customer(),
      handlers: {
        '/deposits?': async (path) => {
          calls.push(qs(path));
          const q = qs(path);
          if (q.status === 'completed') return paged([dep({ id: 3, status: 'completed', actualLiters: 5, cashAwarded: 30000, pointsAwarded: 50 })]);
          if (q.page === '2') return paged([dep({ id: 1, status: 'cancelled' })], 2, 2, 11);
          return paged([dep({ id: 9 }), dep({ id: 8, status: 'rejected', method: 'dropoff', dropPoint: DP[0] })], 1, 2, 11);
        },
      },
    });
    ctx = await mountAt('/customer/setoran');
    await waitText('Setoran #9');
    expect(pageText()).toContain('2,5 L (estimasi)');
    expect(pageText()).toContain('Menunggu kurir');
    expect(pageText()).toContain('Ditolak');
    expect(pageText()).toContain('Antar ke Titik Mitra A');
    buttonByText('Berikutnya').click();
    await waitText('Setoran #1');
    expect(calls.at(-1).page).toBe('2');
    buttonByText('Selesai').click();
    await waitText('Setoran #3');
    expect(calls.at(-1)).toMatchObject({ status: 'completed', page: '1' });
    expect(pageText()).toContain('+ Rp 30.000 dan 50 poin');
    expect(ctx.root.querySelector('button[aria-pressed=true]').textContent.trim()).toBe('Selesai');
    expect(ctx.consoleIssues()).toEqual([]);
  });

  it('daftar kosong: pesan + ajakan; gagal muat: coba lagi berfungsi', async () => {
    let fail = true;
    prepare({ token: 't', me: customer(), handlers: { '/deposits?': async () => { if (fail) throw new ApiError(0, 'Tidak dapat terhubung ke server.'); return paged([]); } } });
    ctx = await mountAt('/customer/setoran');
    await vi.waitFor(() => expect(ctx.root.querySelector('[role=alert]')).not.toBeNull());
    fail = false;
    buttonByText('Coba lagi').click();
    await waitText('Belum ada setoran');
    expect(ctx.root.querySelector('[role=alert]')).toBeNull();
  });

  it('detail selesai: insentif dan harga snapshot', async () => {
    prepare({ token: 't', me: customer(), handlers: { '/deposits/3': async () => ({ deposit: dep({ id: 3, status: 'completed', actualLiters: 12.5, quality: 'layak', courier: { id: 2, name: 'Kurir Satu' }, buyPriceSnapshot: 6000, pointsPerLiterSnapshot: 10, cashAwarded: 75000, pointsAwarded: 125, completedAt: '2026-11-24T05:00:00Z' }) }) } });
    ctx = await mountAt('/customer/setoran/3');
    await waitText('Insentif yang diterima');
    expect(pageText()).toContain('Rp 75.000');
    expect(pageText()).toContain('125 poin');
    expect(pageText()).toContain('12,5 L × Rp 6.000/liter');
    expect(pageText()).toContain('Kurir Satu');
    expect(buttonByText('Batalkan pengajuan')).toBeUndefined();
  });

  it('detail ditolak (tercampur air): penjelasan tanpa saldo/poin + catatan kurir', async () => {
    prepare({ token: 't', me: customer(), handlers: { '/deposits/5': async () => ({ deposit: dep({ id: 5, status: 'rejected', quality: 'tercampur_air', actualLiters: 6, courierNotes: 'Ada lapisan air' }) }) } });
    ctx = await mountAt('/customer/setoran/5');
    await waitText('tercampur air');
    expect(pageText()).toContain('tidak ada saldo maupun poin');
    expect(pageText()).toContain('Ada lapisan air');
    expect(pageText()).not.toContain('Insentif yang diterima');
  });

  it('batalkan: dialog konfirmasi, Esc tidak membatalkan, konfirmasi memanggil API', async () => {
    prepare({ token: 't', me: customer(), handlers: { '/deposits/7': async () => ({ deposit: dep() }) } });
    api.post.mockResolvedValue({ deposit: dep({ status: 'cancelled' }) });
    ctx = await mountAt('/customer/setoran/7');
    await waitText('Setoran #7');
    const opener = buttonByText('Batalkan pengajuan');
    opener.focus(); opener.click(); await tick();
    expect(dialog()).not.toBeNull();
    expect(dialog().getAttribute('aria-modal')).toBe('true');
    expect(dialog().getAttribute('aria-labelledby')).toBeTruthy();
    expect(document.body.style.overflow).toBe('hidden');
    expect(dialog().contains(document.activeElement)).toBe(true); // fokus pindah ke dalam dialog
    dialog().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await tick();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(opener); // fokus kembali ke pemicu
    expect(document.body.style.overflow).toBe('');
    expect(api.post).not.toHaveBeenCalled();
    opener.click(); await tick();
    buttonByText('Ya, batalkan', dialog()).click();
    await waitText('Pengajuan ini dibatalkan');
    expect(api.post).toHaveBeenCalledWith('/deposits/7/cancel');
    expect(buttonByText('Batalkan pengajuan')).toBeUndefined();
  });

  it('fokus dialog terkunci: Tab dari tombol terakhir kembali ke yang pertama', async () => {
    prepare({ token: 't', me: customer(), handlers: { '/deposits/7': async () => ({ deposit: dep() }) } });
    ctx = await mountAt('/customer/setoran/7');
    await waitText('Setoran #7');
    buttonByText('Batalkan pengajuan').click(); await tick();
    const btns = [...dialog().querySelectorAll('button')];
    btns.at(-1).focus();
    const ev = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    dialog().dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(btns[0]);
  });

  it('setoran milik orang lain / tidak ada -> pesan tidak ditemukan', async () => {
    prepare({ token: 't', me: customer(), handlers: { '/deposits/99': async () => { throw new ApiError(404, 'Setoran tidak ditemukan'); } } });
    ctx = await mountAt('/customer/setoran/99');
    await waitText('Setoran tidak ditemukan');
  });
});

describe('Dompet', () => {
  const txs = [
    { id: 2, asset: 'cash', type: 'deposit_reward', amount: 75000, balanceAfter: 105000, description: 'Setoran jelantah #7', createdAt: '2026-11-24T05:00:00Z' },
    { id: 1, asset: 'cash', type: 'withdrawal', amount: -20000, balanceAfter: 85000, description: 'Penarikan dana #1', createdAt: '2026-11-24T06:00:00Z' },
  ];
  const wdItems = [{ id: 1, amount: 20000, destinationType: 'bank', destinationProvider: 'BRI', accountName: 'Budi', accountNumber: '1234567890', status: 'pending', createdAt: '2026-11-24T06:00:00Z' }];
  const handlers = (txCalls = []) => ({
    '/wallet/transactions': async (path) => { txCalls.push(qs(path)); return paged(qs(path).asset === 'points' ? [{ id: 5, asset: 'points', type: 'deposit_reward', amount: 125, balanceAfter: 175, description: 'x', createdAt: '2026-11-24T05:00:00Z' }] : txs); },
    '/wallet/withdrawals': async () => paged(wdItems),
    '/wallet': async () => ({ wallet: { cashBalance: 150000, pointsBalance: 70 } }),
    '/settings/public': async () => SETTINGS,
  });

  it('saldo, mutasi bertanda +/− dan filter aset', async () => {
    const calls = [];
    prepare({ token: 't', me: customer(), handlers: handlers(calls) });
    ctx = await mountAt('/customer/dompet');
    await waitText('Hadiah setoran');
    expect(pageText()).toContain('Rp 150.000');
    expect(pageText()).toContain('70 poin');
    expect(pageText()).toContain('+Rp 75.000');
    expect(pageText()).toContain('−Rp 20.000');
    buttonByText('Green Points').click();
    await waitText('+125 poin');
    expect(calls.at(-1).asset).toBe('points');
    expect(ctx.consoleIssues()).toEqual([]);
  });

  it('tab dapat dioperasikan dengan keyboard (panah kanan)', async () => {
    prepare({ token: 't', me: customer(), handlers: handlers() });
    ctx = await mountAt('/customer/dompet');
    await waitText('Hadiah setoran');
    const first = ctx.root.querySelector('#wallet-tab-mutasi');
    expect(first.getAttribute('aria-selected')).toBe('true');
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await tick(3);
    expect(ctx.root.querySelector('#wallet-tab-tarik').getAttribute('aria-selected')).toBe('true');
    expect(ctx.root.querySelector('#wallet-panel-tarik[role=tabpanel]')).not.toBeNull();
    expect(document.activeElement.id).toBe('wallet-tab-tarik');
  });

  async function openWithdraw() {
    prepare({ token: 't', me: customer(), handlers: handlers() });
    ctx = await mountAt('/customer/dompet');
    await waitText('Hadiah setoran');
    ctx.root.querySelector('#wallet-tab-tarik').click();
    await tick(3);
  }

  it('tarik dana: validasi minimal, melebihi saldo, rekening', async () => {
    await openWithdraw();
    type(fieldByLabel('Nominal penarikan'), '5000'); submit(); await tick();
    expect(pageText()).toContain('Penarikan minimal Rp 10.000');
    type(fieldByLabel('Nominal penarikan'), '200.000'); submit(); await tick();
    expect(pageText()).toContain('Melebihi saldo tersedia (Rp 150.000)');
    type(fieldByLabel('Nominal penarikan'), '20,5'); submit(); await tick();
    expect(pageText()).toContain('angka bulat');
    type(fieldByLabel('Nominal penarikan'), '50.000'); type(fieldByLabel('Nomor rekening'), 'abc'); submit(); await tick();
    expect(pageText()).toContain('6-25 digit');
    expect(pageText()).toContain('Nama bank wajib diisi');
    expect(api.post).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });

  it('tarik dana valid: konfirmasi dulu, lalu kirim angka bulat, saldo diperbarui, nomor disamarkan', async () => {
    await openWithdraw();
    api.post.mockResolvedValue({ withdrawal: { id: 2 }, wallet: { cashBalance: 100000, pointsBalance: 70 } });
    type(fieldByLabel('Nominal penarikan'), '50.000');
    type(fieldByLabel('Nama bank'), 'BRI'); type(fieldByLabel('Nama pemilik'), 'Budi'); type(fieldByLabel('Nomor rekening'), '1234567890');
    submit(); await tick();
    expect(dialog()).not.toBeNull();
    expect(norm(dialog().textContent)).toContain('Rp 50.000');
    expect(api.post).not.toHaveBeenCalled(); // belum dikirim sebelum konfirmasi
    buttonByText('Ya, tarik dana', dialog()).click();
    await vi.waitFor(() => expect(api.post).toHaveBeenCalled(), { timeout: 4000 });
    expect(api.post).toHaveBeenCalledWith('/wallet/withdrawals', { amount: 50000, destinationType: 'bank', destinationProvider: 'BRI', accountName: 'Budi', accountNumber: '1234567890' });
    await waitText('Permintaan penarikan dibuat');
    expect(pageText()).toContain('Rp 100.000');
    expect(pageText()).toContain('•••• 7890');
    expect(pageText()).not.toContain('1234567890');
  });

  it('galat server saat tarik dana ditampilkan, dialog tertutup', async () => {
    await openWithdraw();
    api.post.mockRejectedValue(new ApiError(400, 'Saldo tidak mencukupi'));
    type(fieldByLabel('Nominal penarikan'), '50000'); type(fieldByLabel('Nama bank'), 'BRI'); type(fieldByLabel('Nama pemilik'), 'Budi'); type(fieldByLabel('Nomor rekening'), '1234567890');
    submit(); await tick();
    buttonByText('Ya, tarik dana', dialog()).click();
    await vi.waitFor(() => expect(ctx.root.querySelector('[role=alert]')?.textContent).toContain('Saldo tidak mencukupi'), { timeout: 4000 });
    expect(dialog()).toBeNull();
  });
});

describe('Reward', () => {
  const rewards = [
    { id: 1, name: 'Voucher Kopi', description: 'Satu gelas', partnerName: 'Kafe Hijau', pointsCost: 100, stock: 5, available: true },
    { id: 2, name: 'Tote Bag', description: null, partnerName: 'Bank Sampah', pointsCost: 30, stock: 0, available: false },
    { id: 3, name: 'Stiker', description: null, partnerName: null, pointsCost: 50, stock: 9, available: true },
  ];
  const base = (points) => ({
    '/rewards/redemptions': async () => paged([{ id: 1, code: 'JLK-AAAA-BBBB', status: 'active', rewardName: 'Voucher Kopi', partnerName: 'Kafe Hijau', pointsSpent: 100, expiresAt: '2026-12-25T00:00:00Z', usedAt: null }, { id: 2, code: 'JLK-CCCC-DDDD', status: 'used', rewardName: 'Stiker', partnerName: null, pointsSpent: 50, expiresAt: '2026-12-25T00:00:00Z', usedAt: '2026-11-26T00:00:00Z' }]),
    '/rewards': async () => ({ items: rewards }),
    '/wallet': async () => ({ wallet: { cashBalance: 0, pointsBalance: points } }),
  });

  it('tombol nonaktif disertai alasan tertulis (poin kurang / stok habis)', async () => {
    prepare({ token: 't', me: customer(), handlers: base(70) });
    ctx = await mountAt('/customer/reward');
    await waitText('Voucher Kopi');
    expect(pageText()).toContain('Kurang 30 poin');
    expect(pageText()).toContain('Stok habis');
    expect(ctx.root.querySelector('button[aria-label="Tukar Voucher Kopi"]').disabled).toBe(true);
    expect(ctx.root.querySelector('button[aria-label="Tukar Tote Bag"]').disabled).toBe(true);
    expect(ctx.root.querySelector('button[aria-label="Tukar Stiker"]').disabled).toBe(false);
    expect(ctx.consoleIssues()).toEqual([]);
  });

  it('tukar: konfirmasi -> kode voucher tampil + tombol salin menyalin ke clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    prepare({ token: 't', me: customer(), handlers: base(300) });
    api.post.mockResolvedValue({ voucher: { id: 9, code: 'JLK-XYZW-2345', status: 'active', expiresAt: '2026-12-25T00:00:00Z', rewardName: 'Voucher Kopi', partnerName: 'Kafe Hijau', pointsSpent: 100 }, wallet: { cashBalance: 0, pointsBalance: 200 } });
    ctx = await mountAt('/customer/reward');
    await waitText('Voucher Kopi');
    ctx.root.querySelector('button[aria-label="Tukar Voucher Kopi"]').click(); await tick();
    expect(norm(dialog().textContent)).toContain('100 poin');
    expect(api.post).not.toHaveBeenCalled();
    buttonByText('Ya, tukar', dialog()).click();
    await waitText('JLK-XYZW-2345');
    expect(api.post).toHaveBeenCalledWith('/rewards/1/redeem');
    expect(pageText()).toContain('Voucher berhasil ditukar');
    buttonByText('Salin kode').click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith('JLK-XYZW-2345'));
    await waitText('Tersalin');
  });

  it('gagal tukar (stok habis saat dikonfirmasi) -> pesan server, bukan voucher', async () => {
    prepare({ token: 't', me: customer(), handlers: base(300) });
    api.post.mockRejectedValue(new ApiError(409, 'Stok reward habis'));
    ctx = await mountAt('/customer/reward');
    await waitText('Voucher Kopi');
    ctx.root.querySelector('button[aria-label="Tukar Stiker"]').click(); await tick();
    buttonByText('Ya, tukar', dialog()).click();
    await waitText('Stok reward habis');
    expect(pageText()).not.toContain('Voucher berhasil ditukar');
  });

  it('membuka tab voucher memuat ulang daftar (status bisa berubah di luar halaman)', async () => {
    let status = 'active';
    prepare({ token: 't', me: customer(), handlers: { '/rewards/redemptions': async () => paged([{ id: 1, code: 'JLK-AAAA-BBBB', status, rewardName: 'Voucher Kopi', partnerName: null, pointsSpent: 100, expiresAt: '2026-12-25T00:00:00Z', usedAt: null }]), '/rewards': async () => ({ items: rewards }), '/wallet': async () => ({ wallet: { cashBalance: 0, pointsBalance: 70 } }) } });
    ctx = await mountAt('/customer/reward');
    await waitText('Voucher Kopi');
    status = 'used'; // admin menandai terpakai saat pengguna masih di halaman
    ctx.root.querySelector('#reward-tab-voucher').click();
    await waitText('Terpakai');
  });

  it('tab voucher saya: kode, status berikon+teks, salin hanya untuk yang aktif', async () => {
    prepare({ token: 't', me: customer(), handlers: base(70) });
    ctx = await mountAt('/customer/reward');
    await waitText('Voucher Kopi');
    ctx.root.querySelector('#reward-tab-voucher').click();
    await waitText('JLK-AAAA-BBBB');
    expect(pageText()).toContain('Aktif');
    expect(pageText()).toContain('Terpakai');
    expect(ctx.root.querySelectorAll('button').length).toBeGreaterThan(0);
    expect([...ctx.root.querySelectorAll('#reward-panel-voucher button')].filter((b) => b.textContent.includes('Salin kode')).length).toBe(1);
  });
});

describe('Profil usaha (UMKM)', () => {
  const profile = (o = {}) => ({ businessName: 'Warung Sari', businessType: 'Warung makan', description: 'Enak', address: 'Jl. A', contactPhone: null, contactEmail: null, slug: 'warung-sari', badgeVerified: false, ...o });
  const impact = (verified) => ({ impact: { totalLiters: 20, badge: { verified, requiredLiters: 50, progressLiters: 20, remainingLiters: 30, publicProfileSlug: verified ? 'warung-sari' : null } } });
  const me = () => customer({ role: 'umkm' });

  it('terisi dari server, peringatan publik tampil, simpan mengirim PATCH lalu toast', async () => {
    prepare({ token: 't', me: me(), handlers: { '/umkm/profile': async () => ({ profile: profile() }), '/impact': async () => impact(false) } });
    api.patch.mockResolvedValue({ profile: profile({ contactPhone: '081377788899' }) });
    ctx = await mountAt('/customer/usaha');
    await waitText('Informasi publik usaha');
    expect(fieldByLabel('Nama usaha').value).toBe('Warung Sari');
    expect(pageText()).toContain('akan tampil publik');
    expect(pageText()).toContain('20 L dari 50 L');
    expect(pageText()).toContain('tidak ditampilkan ke publik'); // badge belum aktif
    type(fieldByLabel('Telepon / WhatsApp usaha'), ' 081377788899 ');
    submit();
    await vi.waitFor(() => expect(api.patch).toHaveBeenCalled(), { timeout: 4000 });
    expect(api.patch).toHaveBeenCalledWith('/umkm/profile', { businessName: 'Warung Sari', businessType: 'Warung makan', description: 'Enak', address: 'Jl. A', contactPhone: '081377788899', contactEmail: '' });
    await waitText('Profil usaha disimpan');
  });

  it('validasi: telepon dan email tidak valid tidak dikirim', async () => {
    prepare({ token: 't', me: me(), handlers: { '/umkm/profile': async () => ({ profile: profile() }), '/impact': async () => impact(false) } });
    ctx = await mountAt('/customer/usaha');
    await waitText('Informasi publik usaha');
    type(fieldByLabel('Telepon / WhatsApp usaha'), 'abc'); type(fieldByLabel('Email usaha'), 'bukan-email'); submit(); await tick();
    expect(pageText()).toContain('Nomor kontak tidak valid');
    expect(pageText()).toContain('Format email tidak valid');
    expect(api.patch).not.toHaveBeenCalled();
  });

  it('badge aktif: tautan publik + salin tautan', async () => {
    prepare({ token: 't', me: me(), handlers: { '/umkm/profile': async () => ({ profile: profile({ badgeVerified: true }) }), '/impact': async () => impact(true) } });
    ctx = await mountAt('/customer/usaha');
    await waitText('Green Merchant Badge aktif');
    expect(pageText()).toContain('/mitra/warung-sari');
    expect(ctx.root.querySelector('a[href="/mitra/warung-sari"]')).not.toBeNull();
    expect(buttonByText('Salin tautan')).toBeDefined();
  });
});

describe('Halaman publik mitra', () => {
  const pub = { businessName: 'Warung Sari', businessType: 'Warung makan', description: 'Enak\nSehat', address: 'Jl. A No. 1, Padang', contactPhone: '081377788899', contactEmail: 'kontak@warung.id', slug: 'warung-sari', badgeVerifiedAt: '2026-11-25T00:00:00Z', memberSince: '2026-10-01T00:00:00Z', completedDeposits: 3, totalLiters: 21, estimatedWaterProtectedLiters: 21000, estimatedCo2AvoidedKg: 42, assumptions: { isEstimate: true, waterLitersPerLiterOil: 1000, co2KgPerLiter: 2 } };

  it('tamu bisa melihat; kontak berupa tautan tel/mailto; dampak berlabel estimasi; judul tab', async () => {
    prepare({ handlers: { '/public/umkm/warung-sari': async () => ({ profile: pub }) } });
    ctx = await mountAt('/mitra/warung-sari');
    await waitText('Warung Sari');
    expect(ctx.root.querySelector('a[href="tel:081377788899"]')).not.toBeNull();
    expect(ctx.root.querySelector('a[href="mailto:kontak@warung.id"]')).not.toBeNull();
    expect(pageText()).toContain('Green Merchant terverifikasi');
    expect(pageText()).toContain('21 L');
    expect(pageText()).toContain('estimasi');
    expect(document.title).toBe('Warung Sari · Green Merchant · JelantahKu');
    expect(api.get).toHaveBeenCalledWith('/public/umkm/warung-sari', { auth: false }); // tanpa token
    expect(ctx.consoleIssues()).toEqual([]);
  });

  it('tanpa kontak: pesan netral; slug tak dikenal: halaman tidak ditemukan', async () => {
    prepare({ handlers: { '/public/umkm/sepi': async () => ({ profile: { ...pub, address: null, contactPhone: null, contactEmail: null } }), '/public/umkm/hantu': async () => { throw new ApiError(404, 'Profil mitra tidak ditemukan'); } } });
    ctx = await mountAt('/mitra/sepi');
    await waitText('belum menambahkan informasi kontak');
    ctx.unmount();
    prepare({ handlers: { '/public/umkm/hantu': async () => { throw new ApiError(404, 'x'); } } });
    ctx = await mountAt('/mitra/hantu');
    await waitText('Mitra tidak ditemukan');
  });
});
