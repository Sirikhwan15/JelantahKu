<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { RefreshCw } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppDialog from '@/components/ui/AppDialog.vue';
import AppInput from '@/components/ui/AppInput.vue';
import { useFormErrors } from '@/composables/useFormErrors';
import { api } from '@/services/api';
import { useToastStore } from '@/stores/toast';
import { formatNumber, formatRupiah } from '@/utils/format';
import { parseDecimal, parseDigits, toInputNumber } from '@/utils/parse';

const toast = useToastStore();
const errors = useFormErrors();

// kind: int | decimal. max mengikuti batas di server.
const FIELDS = [
  { group: 'Harga dan insentif', key: 'currentBuyPrice', label: 'Harga beli per liter (Rp)', kind: 'decimal', decimals: 2, max: 1_000_000, fmt: (v) => `${formatRupiah(v)}/liter`, hint: 'Berlaku untuk setoran yang divalidasi SETELAH disimpan; setoran lama tetap memakai harga saat itu.' },
  { group: 'Harga dan insentif', key: 'pointsPerLiter', label: 'Green Points per liter', kind: 'int', max: 10_000, fmt: (v) => `${formatNumber(v)} poin/liter` },
  { group: 'Harga dan insentif', key: 'minWithdrawalAmount', label: 'Penarikan minimal (Rp)', kind: 'int', max: 100_000_000, fmt: formatRupiah },
  { group: 'Green Merchant Badge', key: 'umkmBadgeMinLiters', label: 'Ambang badge UMKM (liter)', kind: 'decimal', decimals: 2, max: 1_000_000, fmt: (v) => `${formatNumber(v)} L`, hint: 'Badge yang sudah diberikan tidak dicabut bila ambang dinaikkan.' },
  { group: 'Simulasi margin', key: 'factorySellPricePerLiter', label: 'Harga jual ke pabrik per liter (Rp)', kind: 'decimal', decimals: 2, max: 1_000_000, fmt: (v) => `${formatRupiah(v)}/liter`, hint: 'Hanya dipakai untuk "Estimasi Margin Kotor" di beranda admin.' },
  { group: 'Faktor dampak lingkungan (estimasi)', key: 'waterLitersPerLiterOil', label: 'Air terlindungi per liter minyak (L)', kind: 'decimal', decimals: 2, max: 100_000, fmt: (v) => `${formatNumber(v)} L air`, hint: 'Angka umum yang dikutip; tetap sebuah estimasi.' },
  { group: 'Faktor dampak lingkungan (estimasi)', key: 'co2KgPerLiter', label: 'Emisi CO₂ terhindar per liter minyak (kg)', kind: 'decimal', decimals: 4, max: 100, fmt: (v) => `${formatNumber(v)} kg CO₂`, hint: 'Gunakan angka dari rujukan yang dapat dikutip (mis. studi LCA biodiesel dari minyak jelantah) dan cantumkan sumbernya di laporan.' },
];
const groups = [...new Set(FIELDS.map((f) => f.group))];

const current = ref(null);
const form = reactive({});
const loading = ref(true);
const loadError = ref('');
const confirmOpen = ref(false);
const saving = ref(false);
const noChange = ref(false);

function fill(s) {
  current.value = s;
  FIELDS.forEach((f) => { form[f.key] = toInputNumber(s[f.key]); });
}

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    fill(await api.get('/admin/settings'));
  } catch (err) {
    loadError.value = err.message;
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const parseField = (f) => (f.kind === 'int' ? parseDigits(form[f.key]) : parseDecimal(form[f.key], f.decimals));

const changes = computed(() => {
  if (!current.value) return [];
  return FIELDS.map((f) => ({ f, next: parseField(f) })).filter(({ f, next }) => Number.isFinite(next) && next !== current.value[f.key]);
});

function validate() {
  errors.clear();
  FIELDS.forEach((f) => {
    const n = parseField(f);
    if (!String(form[f.key]).trim()) errors.set(f.key, 'Wajib diisi');
    else if (!Number.isFinite(n)) errors.set(f.key, f.kind === 'int' ? 'Isi bilangan bulat (tanpa desimal)' : `Isi angka, maksimal ${f.decimals} desimal (pakai koma, tanpa pemisah ribuan)`);
    else if (n < 0) errors.set(f.key, 'Tidak boleh negatif');
    else if (n > f.max) errors.set(f.key, `Maksimal ${formatNumber(f.max)}`);
  });
  return !errors.hasErrors();
}

function review() {
  noChange.value = false;
  if (!validate()) return;
  if (!changes.value.length) {
    noChange.value = true;
    return;
  }
  confirmOpen.value = true;
}

async function save() {
  saving.value = true;
  try {
    const body = Object.fromEntries(changes.value.map(({ f, next }) => [f.key, next]));
    fill(await api.put('/admin/settings', body));
    toast.push('Pengaturan disimpan.');
  } catch (err) {
    errors.fromApiError(err);
  } finally {
    saving.value = false;
    confirmOpen.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <h1 class="text-2xl font-extrabold sm:text-3xl">Pengaturan</h1>
    <p class="mt-1 text-muted">Perubahan langsung berlaku untuk transaksi berikutnya.</p>

    <AppAlert v-if="loadError" tone="error" class="mt-6">
      <p>{{ loadError }}</p>
      <AppButton variant="secondary" class="mt-3" @click="load"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
    </AppAlert>
    <div v-else-if="loading" class="card mt-6 h-96 animate-pulse motion-reduce:animate-none bg-line/60" aria-busy="true" aria-label="Memuat pengaturan"></div>

    <form v-else class="mt-6 space-y-6" novalidate @submit.prevent="review">
      <AppAlert v-if="errors.general.value" tone="error">{{ errors.general.value }}</AppAlert>
      <AppAlert v-if="noChange" tone="info">Tidak ada perubahan untuk disimpan.</AppAlert>

      <fieldset v-for="g in groups" :key="g" class="card space-y-5 p-5 sm:p-6">
        <legend class="px-1 text-lg font-bold">{{ g }}</legend>
        <AppInput
          v-for="f in FIELDS.filter((x) => x.group === g)"
          :key="f.key"
          v-model="form[f.key]"
          :label="f.label"
          inputmode="decimal"
          :hint="f.hint"
          :error="errors.fields[f.key]"
          @update:model-value="errors.clear(f.key); noChange = false"
        />
      </fieldset>

      <AppButton type="submit" size="lg" block>Tinjau perubahan</AppButton>
    </form>

    <AppDialog v-model="confirmOpen" title="Simpan perubahan ini?" confirm-label="Ya, simpan" :loading="saving" @confirm="save">
      <ul class="space-y-2 text-sm">
        <li v-for="c in changes" :key="c.f.key"><span class="font-semibold">{{ c.f.label }}</span><br />{{ c.f.fmt(current[c.f.key]) }} → <strong>{{ c.f.fmt(c.next) }}</strong></li>
      </ul>
      <p class="mt-3 text-sm text-muted">Berlaku untuk transaksi berikutnya; setoran yang sudah divalidasi tidak berubah.</p>
    </AppDialog>
  </div>
</template>
