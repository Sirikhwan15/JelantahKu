<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { ArrowLeft, MapPin, RefreshCw, Truck } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppInput from '@/components/ui/AppInput.vue';
import AppTextarea from '@/components/ui/AppTextarea.vue';
import RadioCard from '@/components/shared/RadioCard.vue';
import { useFormErrors } from '@/composables/useFormErrors';
import { api } from '@/services/api';
import { useToastStore } from '@/stores/toast';
import { formatPoints, formatRupiah } from '@/utils/format';
import { localDateTimeToIso, parseDecimal } from '@/utils/parse';

const router = useRouter();
const toast = useToastStore();
const errors = useFormErrors();

const settings = ref(null);
const dropPoints = ref([]);
const loading = ref(true);
const loadError = ref('');
const submitting = ref(false);

const form = reactive({
  method: 'pickup',
  estimatedLiters: '',
  pickupAddress: '',
  dropPointId: null,
  preferredAt: '',
  notes: '',
});

const liters = computed(() => parseDecimal(form.estimatedLiters));
const preview = computed(() => {
  if (!settings.value || !Number.isFinite(liters.value) || liters.value <= 0) return null;
  return {
    cash: Math.round(liters.value * settings.value.currentBuyPrice * 100) / 100,
    points: Math.floor(liters.value * settings.value.pointsPerLiter),
  };
});

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    const [s, dp] = await Promise.all([api.get('/settings/public'), api.get('/drop-points')]);
    settings.value = s;
    dropPoints.value = dp.items;
  } catch (err) {
    loadError.value = err.message;
  } finally {
    loading.value = false;
  }
}
onMounted(load);

function validate() {
  errors.clear();
  if (!form.estimatedLiters.trim()) errors.set('estimatedLiters', 'Estimasi volume wajib diisi');
  else if (!Number.isFinite(liters.value)) errors.set('estimatedLiters', 'Isi angka, maksimal 2 desimal (contoh: 2,5)');
  else if (liters.value < 0.01) errors.set('estimatedLiters', 'Minimal 0,01 liter');
  else if (liters.value > 500) errors.set('estimatedLiters', 'Maksimal 500 liter per pengajuan');

  if (form.method === 'pickup' && form.pickupAddress.trim().length < 5) errors.set('pickupAddress', 'Alamat penjemputan minimal 5 karakter');
  if (form.method === 'dropoff' && !form.dropPointId) errors.set('dropPointId', 'Pilih titik pengumpulan');

  if (form.preferredAt) {
    const iso = localDateTimeToIso(form.preferredAt);
    if (!iso) errors.set('preferredAt', 'Waktu tidak valid');
    else if (new Date(iso).getTime() < Date.now() - 5 * 60 * 1000) errors.set('preferredAt', 'Waktu tidak boleh di masa lalu');
  }
  return !errors.hasErrors();
}

function buildPayload() {
  const payload = { method: form.method, estimatedLiters: liters.value };
  if (form.method === 'pickup') payload.pickupAddress = form.pickupAddress.trim();
  else payload.dropPointId = Number(form.dropPointId);
  const iso = localDateTimeToIso(form.preferredAt);
  if (iso) payload.preferredAt = iso;
  if (form.notes.trim()) payload.notes = form.notes.trim();
  return payload;
}

async function submit() {
  if (!validate()) return;
  submitting.value = true;
  try {
    const data = await api.post('/deposits', buildPayload());
    toast.push('Pengajuan setoran dibuat. Menunggu kurir.');
    await router.push(`/customer/setoran/${data.deposit.id}`);
  } catch (err) {
    errors.fromApiError(err);
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <RouterLink to="/customer/setoran" class="inline-flex min-h-11 items-center gap-1 font-semibold text-brand-800"><ArrowLeft class="size-5" aria-hidden="true" /> Setoran saya</RouterLink>
    <h1 class="mt-2 text-2xl font-extrabold sm:text-3xl">Ajukan setoran jelantah</h1>
    <p class="mt-1 text-muted">Kurir akan memvalidasi volume dan kualitas minyak, lalu insentif masuk ke akun Anda.</p>

    <AppAlert v-if="loadError" tone="error" class="mt-6">
      <p>{{ loadError }}</p>
      <AppButton variant="secondary" class="mt-3" @click="load"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
    </AppAlert>

    <div v-else-if="loading" class="card mt-6 h-64 animate-pulse motion-reduce:animate-none bg-line/60" aria-busy="true" aria-label="Memuat formulir"></div>

    <form v-else class="card mt-6 space-y-6 p-5 sm:p-6" novalidate @submit.prevent="submit">
      <AppAlert v-if="errors.general.value" tone="error">{{ errors.general.value }}</AppAlert>

      <fieldset>
        <legend class="mb-2 text-sm font-semibold">Cara menyetor</legend>
        <div class="grid gap-3 sm:grid-cols-2">
          <RadioCard v-model="form.method" name="method" value="pickup" label="Dijemput kurir" desc="Kurir datang ke alamat Anda" :icon="Truck" />
          <RadioCard v-model="form.method" name="method" value="dropoff" label="Antar sendiri" desc="Bawa ke titik mitra terdekat" :icon="MapPin" />
        </div>
      </fieldset>

      <AppInput v-model="form.estimatedLiters" label="Estimasi volume (liter)" inputmode="decimal" placeholder="Contoh: 2,5" hint="Kurir akan menimbang ulang di lapangan; yang dibayar adalah volume aktual." :error="errors.fields.estimatedLiters" @update:model-value="errors.clear('estimatedLiters')" />

      <div v-if="preview" class="rounded-xl bg-brand-50 p-4 text-sm">
        <p class="font-semibold text-brand-900">Perkiraan insentif: {{ formatRupiah(preview.cash) }} dan {{ formatPoints(preview.points) }}</p>
        <p class="mt-1 text-muted">Ini hanya estimasi. Nilai akhir mengikuti volume aktual dan harga saat divalidasi, dan hanya minyak yang layak yang dibayar (minyak tercampur air ditolak).</p>
      </div>

      <AppTextarea v-if="form.method === 'pickup'" v-model="form.pickupAddress" label="Alamat penjemputan" :rows="3" :maxlength="500" hint="Cantumkan patokan agar kurir mudah menemukan." :error="errors.fields.pickupAddress" @update:model-value="errors.clear('pickupAddress')" />

      <fieldset v-else>
        <legend class="mb-2 text-sm font-semibold">Titik pengumpulan</legend>
        <p v-if="!dropPoints.length" class="rounded-xl border border-line bg-surface p-4 text-muted">Belum ada titik pengumpulan aktif. Silakan pilih penjemputan oleh kurir.</p>
        <div v-else class="grid gap-3">
          <RadioCard v-for="dp in dropPoints" :key="dp.id" v-model="form.dropPointId" name="dropPointId" :value="dp.id" :label="dp.name" :desc="[dp.address, dp.operatingHours].filter(Boolean).join(' · ')" :icon="MapPin" @update:model-value="errors.clear('dropPointId')" />
        </div>
        <p v-if="errors.fields.dropPointId" class="mt-1.5 text-sm font-medium text-danger-700" aria-live="polite">{{ errors.fields.dropPointId }}</p>
      </fieldset>

      <AppInput v-model="form.preferredAt" label="Waktu yang diinginkan" type="datetime-local" optional :error="errors.fields.preferredAt" @update:model-value="errors.clear('preferredAt')" />
      <AppTextarea v-model="form.notes" label="Catatan untuk kurir" optional :rows="2" :maxlength="500" placeholder="Contoh: minyak dalam 2 botol bekas" />

      <AppButton type="submit" size="lg" block :loading="submitting">Kirim pengajuan</AppButton>
    </form>
  </div>
</template>
