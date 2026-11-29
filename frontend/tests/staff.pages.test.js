import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/api', () => {
  class ApiError extends Error {
    constructor(status, message, details = null) { super(message); this.status = status; this.details = details; }
  }
  return { ApiError, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn() }, configureApi: vi.fn(), request: vi.fn() };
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
const paged = (items, page = 1, totalPages = 1, total = items.length) => ({ items, pagination: { page, limit: 10, total, totalPages } });
const SETTINGS = { currentBuyPrice: 6000, pointsPerLiter: 10, minWithdrawalAmount: 10000, umkmBadgeMinLiters: 50 };

const courier = () => userOf('courier', { name: 'Kurir Satu' });
const admin = () => userOf('admin', { name: 'Admin' });

const task = (o = {}) => ({
  id: 7, method: 'pickup', status: 'pending', estimatedLiters: 2.5, actualLiters: null, quality: null, pickupAddress: 'Jl. Uji No. 1, Padang', dropPoint: null,
  preferredAt: null, notes: null, courier: null, courierNotes: null, buyPriceSnapshot: null, pointsPerLiterSnapshot: null, cashAwarded: null, pointsAwarded: null,
  completedAt: null, createdAt: '2026-11-24T03:00:00Z', customer: { name: 'Budi', phone: null }, ...o,
});

describe('Kurir: daftar tugas', () => {
  it('antrean menampilkan tugas tanpa telepon; ganti tab memanggil status scheduled', async () => {
    const calls = [];
    prepare({ token: 't', me: courier(), handlers: { '/courier/tasks?': async (path) => { calls.push(qs(path)); return qs(path).status === 'pending' ? paged([task(), task({ id: 8, method: 'dropoff', pickupAddress: null, dropPoint: { id: 1, name: 'Titik A', address: 'Jl. A' } })]) : paged([task({ id: 9, status: 'scheduled', courier: { id: 1, name: 'Kurir Satu' } })]); } } });
    ctx = await mountAt('/courier/tugas');
    await waitText('Setoran #7');
    expect(calls[0].status).toBe('pending');
    expect(pageText()).toContain('2,5 L (estimasi)');
    expect(pageText()).toContain('Jl. Uji No. 1, Padang');
    expect(pageText()).toContain('Terima di titik mitra');
    expect(pageText()).toContain('Titik A');
    expect(pageText()).not.toContain('08');
    expect(ctx.root.querySelector('button[aria-label="Ambil tugas setoran 7"]')).not.toBeNull();
    ctx.root.querySelector('#tugas-tab-saya').click();
    await waitText('Setoran #9');
    expect(calls.at(-1).status).toBe('scheduled');
    expect(buttonByText('Validasi')).toBeDefined();
    expect(ctx.root.querySelector('button[aria-label^="Ambil tugas"]')).toBeNull();
    expect(ctx.consoleIssues()).toEqual([]);
  });

  it('antrean kosong dan tab saya kosong punya pesan yang berbeda', async () => {
    prepare({ token: 't', me: courier(), handlers: { '/courier/tasks?': async () => paged([]) } });
    ctx = await mountAt('/courier/tugas');
    await waitText('Antrean kosong');
    ctx.root.querySelector('#tugas-tab-saya').click();
    await waitText('Belum ada tugas yang Anda ambil');
  });

  it('ambil tugas: memanggil API lalu membuka detail; gagal (409) menampilkan pesan dan memuat ulang', async () => {
    let n = 0;
    prepare({ token: 't', me: courier(), handlers: { '/courier/tasks/7': async () => ({ task: task({ status: 'scheduled', customer: { name: 'Budi', phone: '0812' } }) }), '/settings/public': async () => SETTINGS, '/courier/tasks?': async () => { n += 1; return paged([task()]); } } });
    api.post.mockResolvedValueOnce({ task: task({ status: 'scheduled' }) });
    ctx = await mountAt('/courier/tugas');
    await waitText('Setoran #7');
    ctx.root.querySelector('button[aria-label="Ambil tugas setoran 7"]').click();
    await vi.waitFor(() => expect(ctx.router.currentRoute.value.path).toBe('/courier/tugas/7'), { timeout: 4000 });
    expect(api.post).toHaveBeenCalledWith('/courier/tasks/7/claim');
    ctx.router.push('/courier/tugas'); await vi.waitFor(() => expect(ctx.router.currentRoute.value.path).toBe('/courier/tugas'));
    await waitText('Setoran #7');
    const before = n;
    api.post.mockRejectedValueOnce(new ApiError(409, 'Tugas sudah diambil kurir lain atau tidak tersedia'));
    ctx.root.querySelector('button[aria-label="Ambil tugas setoran 7"]').click();
    await waitText('Tugas sudah diambil kurir lain');
    await vi.waitFor(() => expect(n).toBeGreaterThan(before));
  });
});

describe('Kurir: detail & validasi lapangan', () => {
  const handlers = (t) => ({ '/courier/tasks/7': async () => ({ task: t }), '/settings/public': async () => SETTINGS });

  it('tugas pending: telepon disembunyikan; mengambil tugas memunculkan telepon (tel:) dan formulir; tautan peta aman', async () => {
    prepare({ token: 't', me: courier(), handlers: handlers(task()) });
    api.post.mockResolvedValue({ task: task({ status: 'scheduled', customer: { name: 'Budi', phone: '081200000003' } }) });
    ctx = await mountAt('/courier/tugas/7');
    await waitText('Setoran #7');
    expect(pageText()).toContain('Terlihat setelah Anda mengambil tugas');
    expect(ctx.root.querySelector('form')).toBeNull();
    const maps = ctx.root.querySelector('a[href^="https://www.google.com/maps"]');
    expect(maps.getAttribute('href')).toContain(encodeURIComponent('Jl. Uji No. 1, Padang'));
    expect(maps.getAttribute('target')).toBe('_blank');
    expect(maps.getAttribute('rel')).toContain('noopener');
    buttonByText('Ambil tugas ini').click();
    await waitText('Validasi lapangan');
    expect(ctx.root.querySelector('a[href="tel:081200000003"]')).not.toBeNull();
    expect(fieldByLabel('Volume aktual').value).toBe('2,5'); // terisi dari estimasi
    expect(ctx.consoleIssues()).toEqual([]);
  });

  const scheduled = () => task({ status: 'scheduled', courier: { id: 1, name: 'Kurir Satu' }, customer: { name: 'Budi', phone: '081200000003' } });

  it('validasi: volume wajib/angka/batas; tercampur air wajib alasan; tidak mengirim apa pun', async () => {
    prepare({ token: 't', me: courier(), handlers: handlers(scheduled()) });
    ctx = await mountAt('/courier/tugas/7');
    await waitText('Validasi lapangan');
    type(fieldByLabel('Volume aktual'), ''); submit(); await tick();
    expect(pageText()).toContain('Volume aktual wajib diisi');
    type(fieldByLabel('Volume aktual'), '2,555'); submit(); await tick();
    expect(pageText()).toContain('maksimal 2 desimal');
    type(fieldByLabel('Volume aktual'), '1001'); submit(); await tick();
    expect(pageText()).toContain('Maksimal 1.000 liter');
    type(fieldByLabel('Volume aktual'), '2'); 
    const radio = ctx.root.querySelector('input[name=quality][value=tercampur_air]');
    radio.checked = true; radio.dispatchEvent(new Event('change', { bubbles: true })); await tick();
    submit(); await tick();
    expect(pageText()).toContain('Tulis alasan penolakan');
    expect(api.post).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });

  it('layak: perkiraan, konfirmasi, payload, hasil + badge; dialog tidak mengirim sebelum konfirmasi', async () => {
    prepare({ token: 't', me: courier(), handlers: handlers(scheduled()) });
    api.post.mockResolvedValue({ outcome: 'completed', deposit: task({ status: 'completed', actualLiters: 12.5, quality: 'layak', cashAwarded: 75000, pointsAwarded: 125, customer: { name: 'Budi', phone: '081200000003' } }), reward: { cash: 75000, points: 125 }, badgeAwarded: true });
    ctx = await mountAt('/courier/tugas/7');
    await waitText('Validasi lapangan');
    type(fieldByLabel('Volume aktual'), '12,5'); await tick();
    expect(pageText()).toContain('≈ Rp 75.000 dan 125 poin');
    expect(pageText()).toContain('Perkiraan; nilai pasti dihitung server');
    type(fieldByLabel('Catatan'), 'Bersih'); submit(); await tick();
    expect(norm(dialog().textContent)).toContain('Validasi setoran ini?');
    expect(norm(dialog().textContent)).toContain('tidak dapat dibatalkan');
    expect(api.post).not.toHaveBeenCalled();
    buttonByText('Ya, validasi', dialog()).click();
    await waitText('Setoran divalidasi');
    expect(api.post).toHaveBeenCalledWith('/courier/tasks/7/complete', { actualLiters: 12.5, quality: 'layak', notes: 'Bersih' });
    expect(pageText()).toContain('Pelanggan menerima Rp 75.000 dan 125 poin');
    expect(pageText()).toContain('Green Merchant Badge otomatis diberikan');
    expect(ctx.root.querySelector('form')).toBeNull(); // formulir hilang setelah selesai
    expect(dialog()).toBeNull();
  });

  it('tercampur air: dialog berbahaya menyebut penolakan tanpa saldo/poin; payload memuat alasan; hasil ditolak', async () => {
    prepare({ token: 't', me: courier(), handlers: handlers(scheduled()) });
    api.post.mockResolvedValue({ outcome: 'rejected', deposit: task({ status: 'rejected', actualLiters: 6, quality: 'tercampur_air', courierNotes: 'Ada lapisan air' }), reward: null, badgeAwarded: false });
    ctx = await mountAt('/courier/tugas/7');
    await waitText('Validasi lapangan');
    type(fieldByLabel('Volume aktual'), '6');
    const radio = ctx.root.querySelector('input[name=quality][value=tercampur_air]');
    radio.checked = true; radio.dispatchEvent(new Event('change', { bubbles: true })); await tick();
    expect(ctx.root.querySelector('[role=status]')?.textContent ?? pageText()).toContain('ditolak');
    expect(pageText()).not.toContain('Pelanggan akan menerima');
    type(fieldByLabel('Alasan penolakan'), 'Ada lapisan air'); submit(); await tick();
    expect(norm(dialog().textContent)).toContain('Tolak setoran ini?');
    expect(norm(dialog().textContent)).toContain('tidak mendapat saldo maupun poin');
    buttonByText('Ya, tolak setoran', dialog()).click();
    await waitText('Setoran ditolak');
    expect(api.post).toHaveBeenCalledWith('/courier/tasks/7/complete', { actualLiters: 6, quality: 'tercampur_air', notes: 'Ada lapisan air' });
    expect(pageText()).toContain('Tidak ada saldo maupun poin yang dikreditkan');
  });

  it('konflik saat validasi (409): pesan server, dialog tertutup, status dimuat ulang', async () => {
    let status = 'scheduled';
    prepare({ token: 't', me: courier(), handlers: { '/courier/tasks/7': async () => ({ task: status === 'scheduled' ? scheduled() : task({ status: 'completed', actualLiters: 2, quality: 'layak', cashAwarded: 12000, pointsAwarded: 20 }) }), '/settings/public': async () => SETTINGS } });
    api.post.mockImplementation(async () => { status = 'completed'; throw new ApiError(409, 'Setoran ini sudah berstatus "completed"'); });
    ctx = await mountAt('/courier/tugas/7');
    await waitText('Validasi lapangan');
    type(fieldByLabel('Volume aktual'), '2'); submit(); await tick();
    buttonByText('Ya, validasi', dialog()).click();
    await vi.waitFor(() => expect(pageText()).toContain('Hasil validasi'), { timeout: 4000 });
    expect(dialog()).toBeNull();
  });

  it('pelanggan tanpa telepon: setelah tugas diambil pesan berubah (bukan "terlihat setelah diambil")', async () => {
    prepare({ token: 't', me: courier(), handlers: handlers(task({ status: 'scheduled', courier: { id: 1, name: 'Kurir Satu' }, customer: { name: 'Budi', phone: null } })) });
    ctx = await mountAt('/courier/tugas/7');
    await waitText('Validasi lapangan');
    expect(pageText()).toContain('Pelanggan tidak mencantumkan nomor telepon');
    expect(pageText()).not.toContain('Terlihat setelah Anda mengambil tugas');
  });

  it('berpindah dari tugas selesai ke tugas lain: hasil dan isian lama tidak terbawa', async () => {
    const tasks = { 7: scheduled(), 8: { ...scheduled(), id: 8, estimatedLiters: 3 } };
    prepare({ token: 't', me: courier(), handlers: { '/courier/tasks/': async (path) => ({ task: tasks[path.split('/').pop()] }), '/settings/public': async () => SETTINGS } });
    api.post.mockResolvedValue({ outcome: 'completed', deposit: task({ status: 'completed', actualLiters: 2.5, quality: 'layak', cashAwarded: 15000, pointsAwarded: 25 }), reward: { cash: 15000, points: 25 }, badgeAwarded: false });
    ctx = await mountAt('/courier/tugas/7');
    await waitText('Validasi lapangan');
    type(fieldByLabel('Volume aktual'), '2,5'); submit(); await tick();
    buttonByText('Ya, validasi', dialog()).click();
    await waitText('Setoran divalidasi');
    expect(ctx.root.querySelector('form')).toBeNull();
    // pindah ke tugas lain TANPA memuat ulang aplikasi (komponen yang sama dipakai ulang)
    await ctx.router.push('/courier/tugas/8');
    await waitText('Setoran #8');
    await vi.waitFor(() => expect(ctx.root.querySelector('form')).not.toBeNull(), { timeout: 4000 });
    expect(buttonByText('Kembali ke daftar tugas')).toBeUndefined(); // panel hasil tugas sebelumnya sudah hilang
    expect(fieldByLabel('Volume aktual').value).toBe('3'); // terisi dari estimasi tugas BARU
  });

  it('tugas yang sudah selesai: hasil tanpa formulir; tidak ada tugas: pesan tidak ditemukan', async () => {
    prepare({ token: 't', me: courier(), handlers: handlers(task({ status: 'completed', actualLiters: 12.5, quality: 'layak', cashAwarded: 75000, pointsAwarded: 125 })) });
    ctx = await mountAt('/courier/tugas/7');
    await waitText('Hasil validasi');
    expect(pageText()).toContain('12,5 L');
    expect(ctx.root.querySelector('form')).toBeNull();
    ctx.unmount();
    prepare({ token: 't', me: courier(), handlers: { '/courier/tasks/7': async () => { throw new ApiError(404, 'Tugas tidak ditemukan'); }, '/settings/public': async () => SETTINGS } });
    ctx = await mountAt('/courier/tugas/7');
    await waitText('Tugas tidak ditemukan');
  });
});

describe('Admin: beranda', () => {
  const summary = () => ({ collected: { totalLiters: 45.9 }, deposits: { pending: 1, scheduled: 2, completed: 5, rejected: 1, cancelled: 0 }, payouts: { cashPaid: 276509.99, pointsIssued: 448 }, marginSimulation: { isSimulation: true, factorySellPricePerLiter: 8000, estimatedRevenue: 367200, cashCost: 276509.99, estimatedMargin: 90690.01, estimatedMarginPercent: 24.7 }, environmentalImpact: { totalLiters: 45.9, estimatedWaterProtectedLiters: 45900, estimatedCo2AvoidedKg: 91.8, assumptions: { waterLitersPerLiterOil: 1000, co2KgPerLiter: 2 } }, users: { household: 3, umkm: 1, courier: 2, admin: 1 }, pendingWithdrawals: { count: 2, amount: 30000 }, monthly: [{ month: '2026-10', liters: 10, deposits: 2 }, { month: '2026-11', liters: 35.9, deposits: 4 }] });

  it('label keputusan, penjelasan margin, tautan tindakan, grafik dengan tabel untuk pembaca layar', async () => {
    prepare({ token: 't', me: admin(), handlers: { '/admin/analytics/summary': async () => summary() } });
    ctx = await mountAt('/admin');
    await waitText('Total Jelantah Terkumpul');
    const t = pageText();
    expect(t).toContain('45,9 L');
    expect(t).toContain('Estimasi Margin Kotor');
    expect(t).toContain('Rp 90.690,01');
    expect(t).toContain('Simulasi · 24,7% dari pendapatan');
    expect(t).toContain('Rp 8.000/liter');
    expect(t).toContain('Belum termasuk biaya kurir');
    expect(t).toContain('448 poin');
    expect(t).toContain('2 penarikan menunggu diproses');
    expect(ctx.root.querySelector('a[href="/admin/penarikan?status=pending"]')).not.toBeNull();
    expect(ctx.root.querySelector('a[href="/admin/transaksi?status=rejected"]')).not.toBeNull();
    const rows = ctx.root.querySelectorAll('figure table tbody tr');
    expect(rows.length).toBe(2);
    expect(ctx.root.querySelector('figure [aria-hidden="true"]')).not.toBeNull(); // batang visual disembunyikan dari pembaca layar
    expect(t).toContain('Rumah tangga');
    expect(ctx.consoleIssues()).toEqual([]);
  });

  it('gagal memuat: pesan + coba lagi', async () => {
    let fail = true;
    prepare({ token: 't', me: admin(), handlers: { '/admin/analytics/summary': async () => { if (fail) throw new ApiError(0, 'Tidak dapat terhubung ke server.'); return summary(); } } });
    ctx = await mountAt('/admin');
    await vi.waitFor(() => expect(ctx.root.querySelector('[role=alert]')).not.toBeNull());
    fail = false;
    buttonByText('Coba lagi').click();
    await waitText('Total Jelantah Terkumpul');
  });
});

describe('Admin: transaksi, penarikan, voucher', () => {
  it('transaksi: filter awal dari ?status, data pelanggan, alasan penolakan', async () => {
    const calls = [];
    prepare({ token: 't', me: admin(), handlers: { '/admin/deposits?': async (path) => { calls.push(qs(path)); return paged([{ ...task({ id: 5, status: 'rejected', quality: 'tercampur_air', actualLiters: 6, courierNotes: 'Ada air', courier: { id: 2, name: 'Kurir Satu' } }), customer: { id: 3, name: 'Budi', email: 'budi@x.com', role: 'household' } }]); } } });
    ctx = await mountAt('/admin/transaksi?status=rejected');
    await waitText('Budi');
    expect(calls[0].status).toBe('rejected');
    expect(ctx.root.querySelector('button[aria-pressed=true]').textContent.trim()).toBe('Ditolak');
    expect(pageText()).toContain('budi@x.com');
    expect(pageText()).toContain('Alasan: Ada air');
    expect(pageText()).toContain('Kurir Kurir Satu');
    buttonByText('Semua').click();
    await vi.waitFor(() => expect(calls.at(-1).status).toBeUndefined());
  });

  const wd = (o = {}) => ({ id: 4, amount: 50000, destinationType: 'bank', destinationProvider: 'BRI', accountName: 'Budi', accountNumber: '1234567890', status: 'pending', createdAt: '2026-11-24T03:00:00Z', processedAt: null, user: { id: 3, name: 'Budi', email: 'budi@x.com' }, ...o });

  it('penarikan: bawaan "menunggu", nomor lengkap untuk admin, tandai dicairkan dengan konfirmasi', async () => {
    const calls = [];
    prepare({ token: 't', me: admin(), handlers: { '/admin/withdrawals?': async (path) => { calls.push(qs(path)); return paged(calls.length > 1 ? [] : [wd()]); } } });
    api.patch.mockResolvedValue({ withdrawal: wd({ status: 'paid' }) });
    ctx = await mountAt('/admin/penarikan');
    await waitText('Rp 50.000');
    expect(calls[0].status).toBe('pending');
    expect(pageText()).toContain('1234567890'); // admin perlu nomor lengkap untuk transfer
    ctx.root.querySelector('button[aria-label="Tandai penarikan 4 sudah dicairkan"]').click(); await tick();
    expect(norm(dialog().textContent)).toContain('sudah ditransfer ke BRI 1234567890 a.n. Budi');
    expect(api.patch).not.toHaveBeenCalled();
    buttonByText('Ya, sudah dicairkan', dialog()).click();
    await waitText('Penarikan ditandai sudah dicairkan');
    expect(api.patch).toHaveBeenCalledWith('/admin/withdrawals/4', { status: 'paid' });
    await waitText('Tidak ada penarikan yang menunggu');
  });

  it('penarikan: tolak -> dialog berbahaya menyebut saldo dikembalikan; konflik 409 ditampilkan', async () => {
    prepare({ token: 't', me: admin(), handlers: { '/admin/withdrawals?': async () => paged([wd()]) } });
    api.patch.mockRejectedValue(new ApiError(409, 'Permintaan ini sudah berstatus "paid"'));
    ctx = await mountAt('/admin/penarikan?status=pending');
    await waitText('Rp 50.000');
    ctx.root.querySelector('button[aria-label="Tolak penarikan 4"]').click(); await tick();
    expect(norm(dialog().textContent)).toContain('dikembalikan ke pelanggan');
    buttonByText('Ya, tolak', dialog()).click();
    await waitText('sudah berstatus "paid"');
    expect(api.patch).toHaveBeenCalledWith('/admin/withdrawals/4', { status: 'rejected' });
    expect(dialog()).toBeNull();
  });

  const vch = (o = {}) => ({ id: 1, code: 'JLK-ABCD-2345', status: 'active', rewardName: 'Voucher Kopi', partnerName: 'Kafe Hijau', pointsSpent: 100, customer: { id: 3, name: 'Budi', email: 'budi@x.com' }, expiresAt: '2026-12-25T00:00:00Z', usedAt: null, createdAt: '2026-11-25T00:00:00Z', ...o });

  it('voucher: kode dinormalkan huruf besar, kode tidak valid ditolak tanpa API, tandai terpakai lewat dialog', async () => {
    const calls = [];
    prepare({ token: 't', me: admin(), handlers: { '/admin/vouchers?': async (path) => { calls.push(qs(path)); return paged([vch()]); } } });
    api.post.mockResolvedValue({ voucher: vch({ status: 'used' }) });
    ctx = await mountAt('/admin/voucher');
    await waitText('JLK-ABCD-2345');
    const n = calls.length;
    type(fieldByLabel('Kode voucher'), 'jlk%'); submit(); await tick();
    expect(pageText()).toContain('Kode hanya boleh huruf, angka, dan tanda hubung');
    expect(calls.length).toBe(n);
    type(fieldByLabel('Kode voucher'), ' jlk-abcd '); submit();
    await vi.waitFor(() => expect(calls.at(-1).code).toBe('JLK-ABCD'));
    buttonByText('Terpakai').click();
    await vi.waitFor(() => expect(calls.at(-1).status).toBe('used'));
    await vi.waitFor(() => expect(ctx.root.querySelector('button[aria-label="Tandai voucher JLK-ABCD-2345 terpakai"]')).not.toBeNull(), { timeout: 4000 }); // daftar dimuat ulang
    ctx.root.querySelector('button[aria-label="Tandai voucher JLK-ABCD-2345 terpakai"]').click(); await tick();
    expect(norm(dialog().textContent)).toContain('tidak dapat dibatalkan');
    buttonByText('Ya, tandai terpakai', dialog()).click();
    await waitText('ditandai terpakai');
    expect(api.post).toHaveBeenCalledWith('/admin/vouchers/JLK-ABCD-2345/use');
  });

  it('voucher: sudah terpakai (409) tampil sebagai pesan error', async () => {
    prepare({ token: 't', me: admin(), handlers: { '/admin/vouchers?': async () => paged([vch()]) } });
    api.post.mockRejectedValue(new ApiError(409, 'Voucher ini sudah terpakai'));
    ctx = await mountAt('/admin/voucher');
    await waitText('JLK-ABCD-2345');
    ctx.root.querySelector('button[aria-label^="Tandai voucher"]').click(); await tick();
    buttonByText('Ya, tandai terpakai', dialog()).click();
    await waitText('Voucher ini sudah terpakai');
  });
});

describe('Admin: kelola', () => {
  const settings = { currentBuyPrice: 6333.33, pointsPerLiter: 10, waterLitersPerLiterOil: 1000, co2KgPerLiter: 2, umkmBadgeMinLiters: 50, minWithdrawalAmount: 10000, factorySellPricePerLiter: 8000, updatedAt: '2026-11-25T00:00:00Z' };

  it('pengaturan: terisi, tanpa perubahan -> info, perubahan -> dialog selisih -> PUT hanya field berubah', async () => {
    prepare({ token: 't', me: admin(), handlers: { '/admin/settings': async () => settings } });
    api.put.mockResolvedValue({ ...settings, currentBuyPrice: 6500.5, pointsPerLiter: 12 });
    ctx = await mountAt('/admin/kelola/pengaturan');
    await waitText('Harga dan insentif');
    expect(fieldByLabel('Harga beli per liter').value).toBe('6333,33');
    expect(fieldByLabel('Emisi CO₂').value).toBe('2');
    submit(); await tick();
    expect(pageText()).toContain('Tidak ada perubahan untuk disimpan');
    expect(dialog()).toBeNull();
    type(fieldByLabel('Harga beli per liter'), '6500,5');
    type(fieldByLabel('Green Points per liter'), '12');
    submit(); await tick();
    const d = norm(dialog().textContent);
    expect(d).toContain('Rp 6.333,33/liter → Rp 6.500,50/liter');
    expect(d).toContain('10 poin/liter → 12 poin/liter');
    expect(d).toContain('setoran yang sudah divalidasi tidak berubah');
    expect(api.put).not.toHaveBeenCalled();
    buttonByText('Ya, simpan', dialog()).click();
    await waitText('Pengaturan disimpan');
    expect(api.put).toHaveBeenCalledWith('/admin/settings', { currentBuyPrice: 6500.5, pointsPerLiter: 12 });
    expect(fieldByLabel('Green Points per liter').value).toBe('12');
  });

  it('pengaturan: validasi (kosong, desimal berlebih, pemisah ribuan ambigu, di atas batas)', async () => {
    prepare({ token: 't', me: admin(), handlers: { '/admin/settings': async () => settings } });
    ctx = await mountAt('/admin/kelola/pengaturan');
    await waitText('Harga dan insentif');
    type(fieldByLabel('Harga beli per liter'), ''); type(fieldByLabel('Green Points per liter'), '1,5');
    type(fieldByLabel('Ambang badge'), '2.500'); type(fieldByLabel('Penarikan minimal'), '999999999');
    submit(); await tick();
    expect(pageText()).toContain('Wajib diisi');
    expect(pageText()).toContain('bilangan bulat');
    expect(pageText()).toContain('maksimal 2 desimal'); // "2.500" ambigu -> ditolak, bukan salah baca sebagai 2,5
    expect(pageText()).toContain('Maksimal 100.000.000');
    expect(api.put).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });

  const dp = (o = {}) => ({ id: 1, name: 'Titik A', address: 'Jl. A No. 1', operatingHours: '08.00-20.00', contactPhone: '081200000011', isActive: true, ...o });

  it('titik pengumpulan: daftar aktif/nonaktif, tambah (opsional kosong tidak dikirim), ubah (kosong = hapus), nonaktifkan', async () => {
    let items = [dp(), dp({ id: 2, name: 'Titik B', isActive: false, operatingHours: null, contactPhone: null })];
    prepare({ token: 't', me: admin(), handlers: { '/admin/drop-points': async () => ({ items }) } });
    api.post.mockResolvedValue(dp({ id: 3 }));
    api.put.mockResolvedValue(dp());
    ctx = await mountAt('/admin/kelola/titik');
    await waitText('Titik A');
    expect(pageText()).toContain('Nonaktif');
    buttonByText('Tambah titik').click(); await tick();
    submit(); await tick();
    expect(pageText()).toContain('Nama minimal 2 karakter');
    expect(pageText()).toContain('Alamat minimal 5 karakter');
    expect(api.post).not.toHaveBeenCalled();
    type(fieldByLabel('Nama'), 'Titik Baru'); type(fieldByLabel('Alamat'), 'Jl. Baru No. 9');
    submit();
    await waitText('Titik pengumpulan ditambahkan');
    expect(api.post).toHaveBeenCalledWith('/admin/drop-points', { name: 'Titik Baru', address: 'Jl. Baru No. 9' });
    // ubah: kosongkan jam operasional
    ctx.root.querySelector('button[aria-label="Ubah Titik A"]').click(); await tick();
    expect(fieldByLabel('Nama').value).toBe('Titik A');
    type(fieldByLabel('Jam operasional'), '');
    submit();
    await waitText('Titik pengumpulan diperbarui');
    expect(api.put).toHaveBeenCalledWith('/admin/drop-points/1', { name: 'Titik A', address: 'Jl. A No. 1', operatingHours: '', contactPhone: '081200000011' });
    // nonaktifkan
    ctx.root.querySelector('button[aria-label="Nonaktifkan Titik A"]').click();
    await vi.waitFor(() => expect(api.put).toHaveBeenLastCalledWith('/admin/drop-points/1', { isActive: false }));
    await waitText('dinonaktifkan');
  });

  const rw = (o = {}) => ({ id: 1, name: 'Voucher Kopi', description: 'Enak', partnerName: 'Kafe Hijau', pointsCost: 100, stock: 5, available: true, isActive: true, ...o });

  it('reward: status stok habis/nonaktif, validasi harga, tambah, ubah termasuk nonaktifkan', async () => {
    prepare({ token: 't', me: admin(), handlers: { '/admin/rewards': async () => ({ items: [rw(), rw({ id: 2, name: 'Tote', stock: 0, available: false }), rw({ id: 3, name: 'Lama', isActive: false })] }) } });
    api.post.mockResolvedValue(rw({ id: 9 }));
    api.put.mockResolvedValue(rw());
    ctx = await mountAt('/admin/kelola/reward');
    await waitText('Voucher Kopi');
    expect(pageText()).toContain('Aktif · stok habis');
    expect(pageText()).toContain('Nonaktif');
    buttonByText('Tambah reward').click(); await tick();
    type(fieldByLabel('Nama reward'), 'Stiker'); type(fieldByLabel('Harga (Green Points)'), '0'); type(fieldByLabel('Stok'), '-1');
    submit(); await tick();
    expect(pageText()).toContain('bilangan bulat minimal 1');
    expect(pageText()).toContain('minimal 0');
    expect(api.post).not.toHaveBeenCalled();
    type(fieldByLabel('Harga (Green Points)'), '50'); type(fieldByLabel('Stok'), '9');
    submit();
    await waitText('Reward ditambahkan');
    expect(api.post).toHaveBeenCalledWith('/admin/rewards', { name: 'Stiker', pointsCost: 50, stock: 9, isActive: true });
    ctx.root.querySelector('button[aria-label="Ubah Voucher Kopi"]').click(); await tick();
    expect(fieldByLabel('Harga (Green Points)').value).toBe('100');
    const cb = fieldByLabel('Aktif');
    cb.checked = false; cb.dispatchEvent(new Event('change', { bubbles: true }));
    type(fieldByLabel('Stok'), '12');
    submit();
    await waitText('Reward diperbarui');
    expect(api.put).toHaveBeenCalledWith('/admin/rewards/1', { name: 'Voucher Kopi', description: 'Enak', partnerName: 'Kafe Hijau', pointsCost: 100, stock: 12, isActive: false });
  });

  it('akun staf: validasi, peringatan untuk admin, payload, hasil, formulir dibersihkan, konflik email', async () => {
    prepare({ token: 't', me: admin() });
    api.post.mockResolvedValueOnce({ user: { id: 9, name: 'Kurir Dua', email: 'kurir2@x.com', role: 'courier' } });
    ctx = await mountAt('/admin/kelola/staf');
    await waitText('Akun staf');
    submit(); await tick();
    ['Nama minimal 2 karakter', 'Format email tidak valid', 'Password minimal 8 karakter'].forEach((m) => expect(pageText()).toContain(m));
    expect(api.post).not.toHaveBeenCalled();
    const admRadio = ctx.root.querySelector('input[name=role][value=admin]');
    admRadio.checked = true; admRadio.dispatchEvent(new Event('change', { bubbles: true })); await tick();
    expect(pageText()).toContain('akses penuh');
    const crRadio = ctx.root.querySelector('input[name=role][value=courier]');
    crRadio.checked = true; crRadio.dispatchEvent(new Event('change', { bubbles: true })); await tick();
    type(fieldByLabel('Nama lengkap'), 'Kurir Dua'); type(fieldByLabel('Email'), 'Kurir2@X.com'); type(fieldByLabel('Password awal'), 'rahasia123');
    submit();
    await waitText('Akun berhasil dibuat');
    expect(api.post).toHaveBeenCalledWith('/users/staff', { role: 'courier', name: 'Kurir Dua', email: 'kurir2@x.com', password: 'rahasia123' });
    expect(fieldByLabel('Nama lengkap').value).toBe('');
    api.post.mockRejectedValueOnce(new ApiError(409, 'Email sudah terdaftar'));
    type(fieldByLabel('Nama lengkap'), 'Kurir Dua'); type(fieldByLabel('Email'), 'kurir2@x.com'); type(fieldByLabel('Password awal'), 'rahasia123');
    submit();
    await vi.waitFor(() => expect(ctx.root.querySelector('[role=alert]')?.textContent).toContain('Email sudah terdaftar'), { timeout: 4000 });
  });
});

describe('Navigasi & akses 5C', () => {
  it('admin: sidebar memuat semua halaman kelola; navigasi bawah tepat 5 dengan "Kelola"', async () => {
    prepare({ token: 't', me: admin(), handlers: { '/admin/analytics/summary': async () => ({ collected: { totalLiters: 0 }, deposits: {}, payouts: { cashPaid: 0, pointsIssued: 0 }, marginSimulation: { estimatedMargin: 0, estimatedMarginPercent: null, factorySellPricePerLiter: 0, estimatedRevenue: 0, cashCost: 0 }, environmentalImpact: { estimatedWaterProtectedLiters: 0, estimatedCo2AvoidedKg: 0, assumptions: { waterLitersPerLiterOil: 1000, co2KgPerLiter: 2 } }, users: {}, pendingWithdrawals: { count: 0, amount: 0 }, monthly: [] }) } });
    ctx = await mountAt('/admin');
    expect([...ctx.root.querySelectorAll('aside nav a')].map((a) => a.textContent.trim())).toEqual(['Beranda', 'Transaksi', 'Penarikan', 'Voucher', 'Pengaturan', 'Titik pengumpulan', 'Reward', 'Akun staf']);
    expect([...ctx.root.querySelectorAll('nav[aria-label="Navigasi aplikasi"]:not(aside nav) li a')].map((a) => a.textContent.trim())).toEqual(['Beranda', 'Transaksi', 'Penarikan', 'Voucher', 'Kelola']);
  });

  it('di halaman kelola, tab "Kelola" ponsel dan item sidebar yang sesuai aktif', async () => {
    prepare({ token: 't', me: admin(), handlers: { '/admin/settings': async () => ({ currentBuyPrice: 6000, pointsPerLiter: 10, waterLitersPerLiterOil: 1000, co2KgPerLiter: 2, umkmBadgeMinLiters: 50, minWithdrawalAmount: 10000, factorySellPricePerLiter: 8000 }) } });
    ctx = await mountAt('/admin/kelola/pengaturan');
    await waitText('Harga dan insentif');
    expect(ctx.root.querySelector('aside nav a[aria-current="page"]').textContent).toContain('Pengaturan');
    const kelola = [...ctx.root.querySelectorAll('nav:not(aside nav) a')].find((a) => a.textContent.includes('Kelola'));
    expect(kelola.getAttribute('class')).toContain('text-brand-800');
  });

  it('hub kelola menautkan empat halaman', async () => {
    prepare({ token: 't', me: admin() });
    ctx = await mountAt('/admin/kelola');
    const hrefs = [...ctx.root.querySelectorAll('main a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/admin/kelola/pengaturan', '/admin/kelola/titik', '/admin/kelola/reward', '/admin/kelola/staf']);
  });

  it('kurir: dua menu; role lain ditolak ke halaman 403', async () => {
    prepare({ token: 't', me: courier(), handlers: { '/courier/tasks?': async () => paged([]) } });
    ctx = await mountAt('/courier/tugas');
    expect([...ctx.root.querySelectorAll('aside nav a')].map((a) => a.textContent.trim())).toEqual(['Beranda', 'Tugas']);
    ctx.unmount();
    for (const [role, path] of [['household', '/courier/tugas'], ['umkm', '/courier/tugas/7'], ['admin', '/courier/tugas'], ['courier', '/admin/transaksi'], ['courier', '/admin/kelola/staf'], ['household', '/admin/voucher'], ['umkm', '/admin/kelola/pengaturan']]) {
      prepare({ token: 't', me: userOf(role) });
      ctx = await mountAt(path);
      expect(ctx.router.currentRoute.value.name, `${role} ke ${path}`).toBe('forbidden');
      ctx.unmount();
    }
    ctx = null;
  });
});
