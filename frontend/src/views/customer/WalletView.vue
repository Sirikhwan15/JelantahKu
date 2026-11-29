<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { ArrowDownLeft, ArrowUpRight, Coins, Landmark, RefreshCw, Smartphone, Wallet } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppDialog from '@/components/ui/AppDialog.vue';
import AppInput from '@/components/ui/AppInput.vue';
import AppPagination from '@/components/ui/AppPagination.vue';
import AppTabs from '@/components/ui/AppTabs.vue';
import EmptyState from '@/components/shared/EmptyState.vue';
import RadioCard from '@/components/shared/RadioCard.vue';
import StatCard from '@/components/shared/StatCard.vue';
import StatusBadge from '@/components/shared/StatusBadge.vue';
import { useFormErrors } from '@/composables/useFormErrors';
import { usePagedList } from '@/composables/usePagedList';
import { api } from '@/services/api';
import { useToastStore } from '@/stores/toast';
import { TX_TYPE_LABEL } from '@/utils/status';
import { formatDateTime, formatPoints, formatRupiah } from '@/utils/format';
import { parseDigits } from '@/utils/parse';

const toast = useToastStore();
const errors = useFormErrors();

const tab = ref('mutasi');
const tabs = [{ id: 'mutasi', label: 'Mutasi' }, { id: 'tarik', label: 'Tarik dana' }];

const wallet = ref(null);
const minWithdrawal = ref(0);
const loading = ref(true);
const loadError = ref('');

const asset = ref('');
const assetFilters = [{ value: '', label: 'Semua' }, { value: 'cash', label: 'Saldo Rupiah' }, { value: 'points', label: 'Green Points' }];

const txList = usePagedList((page, limit) => {
  const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (asset.value) qs.set('asset', asset.value);
  return api.get(`/wallet/transactions?${qs}`);
});
const wdList = usePagedList((page, limit) => api.get(`/wallet/withdrawals?page=${page}&limit=${limit}`), { limit: 5 });

const form = reactive({ amount: '', destinationType: 'bank', destinationProvider: '', accountName: '', accountNumber: '' });
const confirmOpen = ref(false);
const submitting = ref(false);
const amountNumber = computed(() => parseDigits(form.amount));

async function loadWallet() {
  try {
    const [w, s] = await Promise.all([api.get('/wallet'), api.get('/settings/public')]);
    wallet.value = w.wallet;
    minWithdrawal.value = s.minWithdrawalAmount;
  } catch (err) {
    loadError.value = err.message;
  }
}

async function loadAll() {
  loading.value = true;
  loadError.value = '';
  await Promise.all([loadWallet(), txList.load(1), wdList.load(1)]);
  loading.value = false;
}
onMounted(loadAll);

function setAsset(value) {
  asset.value = value;
  txList.load(1);
}

function validate() {
  errors.clear();
  const n = amountNumber.value;
  if (!form.amount.trim()) errors.set('amount', 'Nominal wajib diisi');
  else if (!Number.isFinite(n) || n <= 0) errors.set('amount', 'Isi nominal dengan angka bulat (contoh: 50000)');
  else if (n < minWithdrawal.value) errors.set('amount', `Penarikan minimal ${formatRupiah(minWithdrawal.value)}`);
  else if (wallet.value && n > wallet.value.cashBalance) errors.set('amount', `Melebihi saldo tersedia (${formatRupiah(wallet.value.cashBalance)})`);
  if (form.destinationProvider.trim().length < 2) errors.set('destinationProvider', form.destinationType === 'bank' ? 'Nama bank wajib diisi' : 'Nama e-wallet wajib diisi');
  if (form.accountName.trim().length < 2) errors.set('accountName', 'Nama pemilik rekening wajib diisi');
  if (!/^\d{6,25}$/.test(form.accountNumber.trim())) errors.set('accountNumber', 'Nomor harus 6-25 digit angka');
  return !errors.hasErrors();
}

function review() {
  if (validate()) confirmOpen.value = true;
}

async function submit() {
  submitting.value = true;
  try {
    const data = await api.post('/wallet/withdrawals', {
      amount: amountNumber.value,
      destinationType: form.destinationType,
      destinationProvider: form.destinationProvider.trim(),
      accountName: form.accountName.trim(),
      accountNumber: form.accountNumber.trim(),
    });
    wallet.value = data.wallet;
    confirmOpen.value = false;
    Object.assign(form, { amount: '', destinationProvider: '', accountName: '', accountNumber: '' });
    toast.push('Permintaan penarikan dibuat. Saldo ditahan sampai admin memprosesnya.');
    await Promise.all([txList.load(1), wdList.load(1)]);
  } catch (err) {
    confirmOpen.value = false;
    errors.fromApiError(err);
  } finally {
    submitting.value = false;
  }
}

const maskAccount = (n) => `•••• ${String(n).slice(-4)}`;
</script>

<template>
  <div>
    <h1 class="text-2xl font-extrabold sm:text-3xl">Dompet</h1>
    <p class="mt-1 text-muted">Saldo Rupiah dan Green Points Anda.</p>

    <AppAlert v-if="loadError" tone="error" class="mt-6">
      <p>{{ loadError }}</p>
      <AppButton variant="secondary" class="mt-3" @click="loadAll"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
    </AppAlert>

    <div class="mt-6 grid gap-4 sm:grid-cols-2">
      <StatCard label="Saldo Rupiah" :value="wallet ? formatRupiah(wallet.cashBalance) : '…'" :icon="Wallet" />
      <StatCard label="Green Points" :value="wallet ? formatPoints(wallet.pointsBalance) : '…'" :icon="Coins" tone="accent" />
    </div>

    <div class="mt-8"><AppTabs v-model="tab" name="wallet" label="Bagian dompet" :tabs="tabs" /></div>

    <!-- Mutasi -->
    <section v-if="tab === 'mutasi'" id="wallet-panel-mutasi" role="tabpanel" aria-labelledby="wallet-tab-mutasi" class="mt-6">
      <div class="flex flex-wrap gap-2" role="group" aria-label="Filter jenis mutasi">
        <button v-for="f in assetFilters" :key="f.value" type="button" :aria-pressed="asset === f.value" class="min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors duration-150" :class="asset === f.value ? 'border-brand-700 bg-brand-700 text-white' : 'border-field bg-card text-ink hover:bg-brand-50'" @click="setAsset(f.value)">{{ f.label }}</button>
      </div>

      <AppAlert v-if="txList.error.value" tone="error" class="mt-4">{{ txList.error.value }}</AppAlert>
      <div v-else-if="txList.loading.value" class="mt-4 space-y-3" aria-busy="true" aria-label="Memuat mutasi"><div v-for="n in 3" :key="n" class="card h-16 animate-pulse motion-reduce:animate-none bg-line/60"></div></div>
      <EmptyState v-else-if="!txList.items.value.length" class="mt-4" :icon="Wallet" title="Belum ada mutasi" text="Mutasi saldo dan poin akan muncul di sini setelah setoran Anda divalidasi." />
      <ul v-else class="mt-4 space-y-3">
        <li v-for="t in txList.items.value" :key="t.id" class="card flex items-center gap-3 p-4">
          <span class="flex size-10 shrink-0 items-center justify-center rounded-xl" :class="t.amount > 0 ? 'bg-success-50 text-success-700' : 'bg-line text-ink'">
            <ArrowDownLeft v-if="t.amount > 0" class="size-5" aria-hidden="true" />
            <ArrowUpRight v-else class="size-5" aria-hidden="true" />
          </span>
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold">{{ TX_TYPE_LABEL[t.type] ?? t.type }}</p>
            <p class="truncate text-sm text-muted">{{ t.description || '—' }} · {{ formatDateTime(t.createdAt) }}</p>
          </div>
          <div class="text-right">
            <p class="font-extrabold" :class="t.amount > 0 ? 'text-success-700' : 'text-ink'">
              {{ t.amount > 0 ? '+' : '−' }}{{ t.asset === 'cash' ? formatRupiah(Math.abs(t.amount)) : formatPoints(Math.abs(t.amount)) }}
            </p>
            <p class="text-xs text-muted">Saldo: {{ t.asset === 'cash' ? formatRupiah(t.balanceAfter) : formatPoints(t.balanceAfter) }}</p>
          </div>
        </li>
      </ul>
      <AppPagination :page="txList.page.value" :total-pages="txList.totalPages.value" :total="txList.total.value" :disabled="txList.loading.value" @change="txList.load" />
    </section>

    <!-- Tarik dana -->
    <section v-else id="wallet-panel-tarik" role="tabpanel" aria-labelledby="wallet-tab-tarik" class="mt-6">
      <AppAlert tone="info" title="Fitur simulasi" class="mb-4">Penarikan ini belum mentransfer uang sungguhan. Saldo ditahan sampai admin menandainya dicairkan atau menolaknya (saldo kembali).</AppAlert>

      <form class="card space-y-5 p-5 sm:p-6" novalidate @submit.prevent="review">
        <AppAlert v-if="errors.general.value" tone="error">{{ errors.general.value }}</AppAlert>
        <AppInput v-model="form.amount" label="Nominal penarikan (Rp)" inputmode="numeric" placeholder="Contoh: 50000" :hint="`Minimal ${formatRupiah(minWithdrawal)}.`" :error="errors.fields.amount" @update:model-value="errors.clear('amount')" />

        <fieldset>
          <legend class="mb-2 text-sm font-semibold">Tujuan</legend>
          <div class="grid gap-3 sm:grid-cols-2">
            <RadioCard v-model="form.destinationType" name="destinationType" value="bank" label="Rekening bank" :icon="Landmark" />
            <RadioCard v-model="form.destinationType" name="destinationType" value="ewallet" label="E-wallet" :icon="Smartphone" />
          </div>
        </fieldset>

        <AppInput v-model="form.destinationProvider" :label="form.destinationType === 'bank' ? 'Nama bank' : 'Nama e-wallet'" :placeholder="form.destinationType === 'bank' ? 'Contoh: BRI' : 'Contoh: DANA'" :error="errors.fields.destinationProvider" @update:model-value="errors.clear('destinationProvider')" />
        <AppInput v-model="form.accountName" label="Nama pemilik" autocomplete="name" :error="errors.fields.accountName" @update:model-value="errors.clear('accountName')" />
        <AppInput v-model="form.accountNumber" label="Nomor rekening / e-wallet" inputmode="numeric" :error="errors.fields.accountNumber" @update:model-value="errors.clear('accountNumber')" />
        <AppButton type="submit" size="lg" block>Tinjau penarikan</AppButton>
      </form>

      <h2 class="mt-8 text-lg font-bold">Riwayat penarikan</h2>
      <AppAlert v-if="wdList.error.value" tone="error" class="mt-3">{{ wdList.error.value }}</AppAlert>
      <EmptyState v-else-if="!wdList.loading.value && !wdList.items.value.length" class="mt-3" :icon="Landmark" title="Belum ada penarikan" />
      <ul v-else class="mt-3 space-y-3">
        <li v-for="w in wdList.items.value" :key="w.id" class="card flex flex-wrap items-center justify-between gap-2 p-4">
          <div>
            <p class="font-bold">{{ formatRupiah(w.amount) }}</p>
            <p class="text-sm text-muted">{{ w.destinationProvider }} {{ maskAccount(w.accountNumber) }} · {{ formatDateTime(w.createdAt) }}</p>
          </div>
          <StatusBadge :status="w.status" kind="withdrawal" />
        </li>
      </ul>
      <AppPagination :page="wdList.page.value" :total-pages="wdList.totalPages.value" :total="wdList.total.value" :disabled="wdList.loading.value" @change="wdList.load" />
    </section>

    <AppDialog v-model="confirmOpen" title="Konfirmasi penarikan" confirm-label="Ya, tarik dana" :loading="submitting" @confirm="submit">
      <dl class="space-y-2 text-sm">
        <div class="flex justify-between gap-4"><dt class="text-muted">Nominal</dt><dd class="font-bold">{{ formatRupiah(amountNumber) }}</dd></div>
        <div class="flex justify-between gap-4"><dt class="text-muted">Tujuan</dt><dd class="text-right font-semibold">{{ form.destinationProvider }} · {{ form.accountName }}</dd></div>
        <div class="flex justify-between gap-4"><dt class="text-muted">Nomor</dt><dd class="font-semibold">{{ form.accountNumber }}</dd></div>
      </dl>
      <p class="mt-3 text-sm text-muted">Saldo langsung ditahan. Pastikan data di atas sudah benar.</p>
    </AppDialog>
  </div>
</template>
