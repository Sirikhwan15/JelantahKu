<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ArrowLeft, ExternalLink, Phone, RefreshCw } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppDialog from '@/components/ui/AppDialog.vue';
import AppInput from '@/components/ui/AppInput.vue';
import AppTextarea from '@/components/ui/AppTextarea.vue';
import RadioCard from '@/components/shared/RadioCard.vue';
import StatusBadge from '@/components/shared/StatusBadge.vue';
import { useFormErrors } from '@/composables/useFormErrors';
import { api } from '@/services/api';
import { useToastStore } from '@/stores/toast';
import { formatDateTime, formatLiters, formatPoints, formatRupiah } from '@/utils/format';
import { parseDecimal } from '@/utils/parse';

const route = useRoute();
const toast = useToastStore();
const errors = useFormErrors();

const task = ref(null);
const settings = ref(null);
const loading = ref(true);
const error = ref('');
const notFound = ref(false);
const claiming = ref(false);
const confirmOpen = ref(false);
const submitting = ref(false);
const result = ref(null);

const form = reactive({ actualLiters: '', quality: 'layak', notes: '' });
const liters = computed(() => parseDecimal(form.actualLiters));
const isReject = computed(() => form.quality === 'tercampur_air');
const canComplete = computed(() => task.value?.status === 'scheduled');
const preview = computed(() => {
  if (!settings.value || !Number.isFinite(liters.value) || liters.value <= 0 || isReject.value) return null;
  return {
    cash: Math.round(liters.value * settings.value.currentBuyPrice * 100) / 100,
    points: Math.floor(liters.value * settings.value.pointsPerLiter),
  };
});

const mapsUrl = computed(() => {
  const t = task.value;
  if (!t) return null;
  const q = t.method === 'pickup' ? t.pickupAddress : [t.dropPoint?.name, t.dropPoint?.address].filter(Boolean).join(' ');
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null;
});

function resetState() {
  // Komponen dipakai ulang saat berpindah dari satu tugas ke tugas lain: jangan bawa hasil/isian tugas sebelumnya.
  result.value = null;
  confirmOpen.value = false;
  Object.assign(form, { actualLiters: '', quality: 'layak', notes: '' });
  errors.clear();
}

async function load() {
  resetState();
  loading.value = true;
  error.value = '';
  notFound.value = false;
  try {
    const [t, s] = await Promise.all([api.get(`/courier/tasks/${route.params.id}`), api.get('/settings/public')]);
    task.value = t.task;
    settings.value = s;
    if (t.task.estimatedLiters && !form.actualLiters) form.actualLiters = String(t.task.estimatedLiters).replace('.', ',');
  } catch (err) {
    if (err.status === 404 || err.status === 400) notFound.value = true;
    else error.value = err.message;
  } finally {
    loading.value = false;
  }
}
onMounted(load);
watch(() => route.params.id, load);

async function claim() {
  claiming.value = true;
  try {
    const data = await api.post(`/courier/tasks/${task.value.id}/claim`);
    task.value = data.task;
    toast.push('Tugas diambil.');
  } catch (err) {
    toast.push(err.message, 'error');
    await load();
  } finally {
    claiming.value = false;
  }
}

function validate() {
  errors.clear();
  if (!form.actualLiters.trim()) errors.set('actualLiters', 'Volume aktual wajib diisi');
  else if (!Number.isFinite(liters.value)) errors.set('actualLiters', 'Isi angka, maksimal 2 desimal (contoh: 2,5)');
  else if (liters.value < 0.01) errors.set('actualLiters', 'Minimal 0,01 liter');
  else if (liters.value > 1000) errors.set('actualLiters', 'Maksimal 1.000 liter');
  if (isReject.value && form.notes.trim().length < 3) errors.set('notes', 'Tulis alasan penolakan singkat agar pelanggan paham');
  return !errors.hasErrors();
}

function review() {
  if (validate()) confirmOpen.value = true;
}

async function submit() {
  submitting.value = true;
  try {
    const body = { actualLiters: liters.value, quality: form.quality };
    if (form.notes.trim()) body.notes = form.notes.trim();
    const data = await api.post(`/courier/tasks/${task.value.id}/complete`, body);
    result.value = data;
    task.value = data.deposit;
    confirmOpen.value = false;
    toast.push(data.outcome === 'completed' ? 'Setoran divalidasi. Saldo dan poin pelanggan sudah masuk.' : 'Setoran ditolak.', data.outcome === 'completed' ? 'success' : 'info');
  } catch (err) {
    confirmOpen.value = false;
    errors.fromApiError(err);
    if (err.status === 409 || err.status === 403) await load(); // status tugas sudah berubah
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <RouterLink to="/courier/tugas" class="inline-flex min-h-11 items-center gap-1 font-semibold text-brand-800"><ArrowLeft class="size-5" aria-hidden="true" /> Daftar tugas</RouterLink>

    <div v-if="loading" class="card mt-4 h-64 animate-pulse motion-reduce:animate-none bg-line/60" aria-busy="true" aria-label="Memuat tugas"></div>
    <AppAlert v-else-if="error" tone="error" class="mt-4">
      <p>{{ error }}</p>
      <AppButton variant="secondary" class="mt-3" @click="load"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
    </AppAlert>
    <div v-else-if="notFound" class="card mt-4 p-8 text-center">
      <h1 class="text-xl font-bold">Tugas tidak ditemukan</h1>
      <p class="mt-1 text-muted">Tugas ini tidak ada, sudah diambil kurir lain, atau bukan milik Anda.</p>
      <AppButton to="/courier/tugas" class="mt-4">Kembali ke daftar</AppButton>
    </div>

    <template v-else-if="task">
      <div class="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-extrabold sm:text-3xl">Setoran #{{ task.id }}</h1>
        <StatusBadge :status="task.status" />
      </div>

      <section aria-labelledby="info" class="card mt-5 p-5">
        <h2 id="info" class="font-bold">Informasi tugas</h2>
        <dl class="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div><dt class="text-muted">Pelanggan</dt><dd class="font-semibold">{{ task.customer.name }}</dd></div>
          <div>
            <dt class="text-muted">Telepon</dt>
            <dd v-if="task.customer.phone"><a :href="`tel:${task.customer.phone}`" class="inline-flex min-h-11 items-center gap-2 font-semibold text-brand-800 underline underline-offset-4"><Phone class="size-4" aria-hidden="true" /> {{ task.customer.phone }}</a></dd>
            <dd v-else-if="task.status === 'pending'" class="text-muted">Terlihat setelah Anda mengambil tugas</dd>
            <dd v-else class="text-muted">Pelanggan tidak mencantumkan nomor telepon</dd>
          </div>
          <div><dt class="text-muted">Cara menyetor</dt><dd class="font-semibold">{{ task.method === 'pickup' ? 'Jemput ke alamat' : 'Terima di titik mitra' }}</dd></div>
          <div><dt class="text-muted">Estimasi volume</dt><dd class="font-semibold">{{ formatLiters(task.estimatedLiters) }}</dd></div>
          <div class="sm:col-span-2">
            <dt class="text-muted">{{ task.method === 'pickup' ? 'Alamat penjemputan' : 'Titik pengumpulan' }}</dt>
            <dd class="font-semibold">{{ task.method === 'pickup' ? task.pickupAddress : task.dropPoint?.name }}<span v-if="task.method === 'dropoff'" class="block font-normal text-muted">{{ task.dropPoint?.address }}</span></dd>
            <dd v-if="mapsUrl" class="mt-1"><a :href="mapsUrl" target="_blank" rel="noopener noreferrer" class="inline-flex min-h-11 items-center gap-1 font-semibold text-brand-800 underline underline-offset-4">Buka di peta <ExternalLink class="size-4" aria-hidden="true" /><span class="sr-only"> (tab baru)</span></a></dd>
          </div>
          <div v-if="task.preferredAt"><dt class="text-muted">Waktu diinginkan</dt><dd class="font-semibold">{{ formatDateTime(task.preferredAt) }}</dd></div>
          <div v-if="task.notes" class="sm:col-span-2"><dt class="text-muted">Catatan pelanggan</dt><dd class="font-semibold">{{ task.notes }}</dd></div>
        </dl>
      </section>

      <!-- Menunggu diambil -->
      <AppButton v-if="task.status === 'pending'" size="lg" block class="mt-6" :loading="claiming" @click="claim">Ambil tugas ini</AppButton>

      <!-- Hasil validasi -->
      <AppAlert v-if="result" :tone="result.outcome === 'completed' ? 'success' : 'warning'" :title="result.outcome === 'completed' ? 'Setoran divalidasi' : 'Setoran ditolak'" class="mt-6">
        <template v-if="result.outcome === 'completed'">
          <p>Pelanggan menerima {{ formatRupiah(result.reward.cash) }} dan {{ formatPoints(result.reward.points) }}.</p>
          <p v-if="result.badgeAwarded" class="mt-1 font-semibold">Green Merchant Badge otomatis diberikan kepada usaha ini.</p>
        </template>
        <p v-else>Minyak tercampur air. Tidak ada saldo maupun poin yang dikreditkan.</p>
        <AppButton to="/courier/tugas" variant="secondary" class="mt-3">Kembali ke daftar tugas</AppButton>
      </AppAlert>

      <!-- Hasil sebelumnya (tugas sudah selesai/ditolak) -->
      <section v-else-if="['completed', 'rejected'].includes(task.status)" aria-labelledby="hasil" class="card mt-6 p-5">
        <h2 id="hasil" class="font-bold">Hasil validasi</h2>
        <dl class="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div><dt class="text-muted">Volume aktual</dt><dd class="font-semibold">{{ formatLiters(task.actualLiters) }}</dd></div>
          <div><dt class="text-muted">Kualitas</dt><dd class="font-semibold">{{ task.quality === 'layak' ? 'Layak' : 'Tercampur air' }}</dd></div>
          <div v-if="task.cashAwarded !== null"><dt class="text-muted">Saldo pelanggan</dt><dd class="font-semibold">{{ formatRupiah(task.cashAwarded) }} + {{ formatPoints(task.pointsAwarded) }}</dd></div>
          <div v-if="task.courierNotes" class="sm:col-span-2"><dt class="text-muted">Catatan</dt><dd class="font-semibold">{{ task.courierNotes }}</dd></div>
        </dl>
      </section>

      <!-- Form validasi -->
      <form v-else-if="canComplete" class="card mt-6 space-y-5 p-5 sm:p-6" novalidate @submit.prevent="review">
        <h2 class="text-lg font-bold">Validasi lapangan</h2>
        <AppAlert v-if="errors.general.value" tone="error">{{ errors.general.value }}</AppAlert>

        <AppInput v-model="form.actualLiters" label="Volume aktual (liter)" inputmode="decimal" hint="Hasil timbang/ukur di lapangan; ini yang dibayarkan." :error="errors.fields.actualLiters" @update:model-value="errors.clear('actualLiters')" />

        <fieldset>
          <legend class="mb-2 text-sm font-semibold">Kualitas minyak</legend>
          <div class="grid gap-3 sm:grid-cols-2">
            <RadioCard v-model="form.quality" name="quality" value="layak" label="Layak" desc="Dibayar: saldo + poin" />
            <RadioCard v-model="form.quality" name="quality" value="tercampur_air" label="Tercampur air" desc="Ditolak: tanpa saldo/poin" />
          </div>
        </fieldset>

        <div v-if="preview" class="rounded-xl bg-brand-50 p-4 text-sm">
          <p class="font-semibold text-brand-900">Pelanggan akan menerima ≈ {{ formatRupiah(preview.cash) }} dan {{ formatPoints(preview.points) }}</p>
          <p class="mt-1 text-muted">Perkiraan; nilai pasti dihitung server saat disimpan, dengan harga yang berlaku saat itu.</p>
        </div>
        <AppAlert v-if="isReject" tone="warning">Setoran akan <strong>ditolak</strong>. Pelanggan tidak mendapat saldo maupun poin untuk setoran ini.</AppAlert>

        <AppTextarea v-model="form.notes" :label="isReject ? 'Alasan penolakan' : 'Catatan'" :optional="!isReject" :rows="2" :maxlength="500" :placeholder="isReject ? 'Contoh: ada lapisan air di dasar wadah' : undefined" :error="errors.fields.notes" @update:model-value="errors.clear('notes')" />

        <AppButton type="submit" size="lg" block :variant="isReject ? 'danger' : 'primary'">{{ isReject ? 'Tinjau penolakan' : 'Tinjau validasi' }}</AppButton>
      </form>

      <AppDialog
        v-model="confirmOpen"
        :title="isReject ? 'Tolak setoran ini?' : 'Validasi setoran ini?'"
        :confirm-label="isReject ? 'Ya, tolak setoran' : 'Ya, validasi'"
        :tone="isReject ? 'danger' : 'primary'"
        :loading="submitting"
        @confirm="submit"
      >
        <p v-if="isReject">Minyak <strong>tercampur air</strong> akan ditolak: pelanggan <strong>tidak mendapat saldo maupun poin</strong>. Tindakan ini tidak dapat dibatalkan.</p>
        <p v-else>Volume <strong>{{ formatLiters(liters) }}</strong>, kualitas <strong>layak</strong>. Saldo<span v-if="preview"> ≈ {{ formatRupiah(preview.cash) }} dan {{ formatPoints(preview.points) }}</span> langsung masuk ke akun {{ task?.customer.name }}. Tindakan ini tidak dapat dibatalkan.</p>
      </AppDialog>
    </template>
  </div>
</template>
