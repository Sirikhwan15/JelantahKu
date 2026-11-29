<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ArrowLeft, RefreshCw } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppDialog from '@/components/ui/AppDialog.vue';
import StatusBadge from '@/components/shared/StatusBadge.vue';
import { api } from '@/services/api';
import { useToastStore } from '@/stores/toast';
import { formatDateTime, formatLiters, formatPoints, formatRupiah } from '@/utils/format';

const route = useRoute();
const toast = useToastStore();

const deposit = ref(null);
const loading = ref(true);
const error = ref('');
const notFound = ref(false);
const confirmCancel = ref(false);
const cancelling = ref(false);

const canCancel = computed(() => deposit.value && ['pending', 'scheduled'].includes(deposit.value.status));

const explanation = computed(() => {
  const d = deposit.value;
  if (!d) return '';
  switch (d.status) {
    case 'pending': return 'Menunggu kurir mengambil tugas ini.';
    case 'scheduled': return `Kurir${d.courier ? ` ${d.courier.name}` : ''} akan menangani setoran ini.`;
    case 'completed': return 'Setoran sudah divalidasi dan insentif masuk ke akun Anda.';
    case 'rejected': return d.quality === 'tercampur_air'
      ? 'Minyak terdeteksi tercampur air, sehingga ditolak: tidak ada saldo maupun poin yang dikreditkan.'
      : 'Setoran ini ditolak.';
    case 'cancelled': return 'Pengajuan ini dibatalkan.';
    default: return '';
  }
});

async function load() {
  loading.value = true;
  error.value = '';
  notFound.value = false;
  try {
    const data = await api.get(`/deposits/${route.params.id}`);
    deposit.value = data.deposit;
  } catch (err) {
    if (err.status === 404 || err.status === 400) notFound.value = true;
    else error.value = err.message;
  } finally {
    loading.value = false;
  }
}

async function cancel() {
  cancelling.value = true;
  try {
    const data = await api.post(`/deposits/${deposit.value.id}/cancel`);
    deposit.value = data.deposit;
    confirmCancel.value = false;
    toast.push('Pengajuan dibatalkan.', 'info');
  } catch (err) {
    confirmCancel.value = false;
    toast.push(err.message, 'error');
    await load(); // status mungkin sudah berubah (mis. kurir baru saja mengambil)
  } finally {
    cancelling.value = false;
  }
}

onMounted(load);
watch(() => route.params.id, load);
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <RouterLink to="/customer/setoran" class="inline-flex min-h-11 items-center gap-1 font-semibold text-brand-800"><ArrowLeft class="size-5" aria-hidden="true" /> Setoran saya</RouterLink>

    <div v-if="loading" class="card mt-4 h-64 animate-pulse motion-reduce:animate-none bg-line/60" aria-busy="true" aria-label="Memuat setoran"></div>

    <AppAlert v-else-if="error" tone="error" class="mt-4">
      <p>{{ error }}</p>
      <AppButton variant="secondary" class="mt-3" @click="load"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
    </AppAlert>

    <div v-else-if="notFound" class="card mt-4 p-8 text-center">
      <h1 class="text-xl font-bold">Setoran tidak ditemukan</h1>
      <p class="mt-1 text-muted">Setoran ini tidak ada atau bukan milik akun Anda.</p>
      <AppButton to="/customer/setoran" class="mt-4">Kembali ke daftar</AppButton>
    </div>

    <template v-else-if="deposit">
      <div class="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-extrabold sm:text-3xl">Setoran #{{ deposit.id }}</h1>
        <StatusBadge :status="deposit.status" />
      </div>
      <p class="mt-2 text-muted">{{ explanation }}</p>

      <AppAlert v-if="deposit.status === 'rejected' && deposit.courierNotes" tone="warning" title="Catatan kurir" class="mt-4">{{ deposit.courierNotes }}</AppAlert>

      <section v-if="deposit.status === 'completed'" aria-labelledby="hasil" class="card mt-6 p-5">
        <h2 id="hasil" class="font-bold">Insentif yang diterima</h2>
        <p class="mt-2 text-2xl font-extrabold text-brand-800">{{ formatRupiah(deposit.cashAwarded) }} <span class="text-accent-700">+ {{ formatPoints(deposit.pointsAwarded) }}</span></p>
        <p class="mt-1 text-sm text-muted">{{ formatLiters(deposit.actualLiters) }} × {{ formatRupiah(deposit.buyPriceSnapshot) }}/liter, {{ deposit.pointsPerLiterSnapshot }} poin/liter (harga saat divalidasi).</p>
      </section>

      <section aria-labelledby="rincian" class="card mt-6 p-5">
        <h2 id="rincian" class="font-bold">Rincian</h2>
        <dl class="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div><dt class="text-muted">Cara menyetor</dt><dd class="font-semibold">{{ deposit.method === 'pickup' ? 'Dijemput kurir' : 'Antar ke titik mitra' }}</dd></div>
          <div><dt class="text-muted">Estimasi volume</dt><dd class="font-semibold">{{ formatLiters(deposit.estimatedLiters) }}</dd></div>
          <div v-if="deposit.method === 'pickup'" class="sm:col-span-2"><dt class="text-muted">Alamat penjemputan</dt><dd class="font-semibold">{{ deposit.pickupAddress }}</dd></div>
          <div v-else-if="deposit.dropPoint" class="sm:col-span-2"><dt class="text-muted">Titik pengumpulan</dt><dd class="font-semibold">{{ deposit.dropPoint.name }}<span class="block font-normal text-muted">{{ deposit.dropPoint.address }}</span></dd></div>
          <div v-if="deposit.preferredAt"><dt class="text-muted">Waktu diinginkan</dt><dd class="font-semibold">{{ formatDateTime(deposit.preferredAt) }}</dd></div>
          <div v-if="deposit.notes" class="sm:col-span-2"><dt class="text-muted">Catatan Anda</dt><dd class="font-semibold">{{ deposit.notes }}</dd></div>
          <div v-if="deposit.courier"><dt class="text-muted">Kurir</dt><dd class="font-semibold">{{ deposit.courier.name }}</dd></div>
          <div v-if="deposit.actualLiters !== null"><dt class="text-muted">Volume aktual</dt><dd class="font-semibold">{{ formatLiters(deposit.actualLiters) }}</dd></div>
          <div v-if="deposit.quality"><dt class="text-muted">Kualitas</dt><dd class="font-semibold">{{ deposit.quality === 'layak' ? 'Layak' : 'Tercampur air' }}</dd></div>
          <div><dt class="text-muted">Diajukan</dt><dd class="font-semibold">{{ formatDateTime(deposit.createdAt) }}</dd></div>
          <div v-if="deposit.completedAt"><dt class="text-muted">Divalidasi</dt><dd class="font-semibold">{{ formatDateTime(deposit.completedAt) }}</dd></div>
        </dl>
      </section>

      <AppButton v-if="canCancel" variant="secondary" class="mt-6" @click="confirmCancel = true">Batalkan pengajuan</AppButton>

      <AppDialog v-model="confirmCancel" title="Batalkan pengajuan ini?" description="Pengajuan yang dibatalkan tidak bisa diaktifkan kembali. Anda dapat membuat pengajuan baru kapan saja." confirm-label="Ya, batalkan" cancel-label="Tidak jadi" tone="danger" :loading="cancelling" @confirm="cancel" />
    </template>
  </div>
</template>
