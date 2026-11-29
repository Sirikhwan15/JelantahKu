<script setup>
import { onMounted, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { ClipboardCheck, MapPin, RefreshCw, Truck } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppPagination from '@/components/ui/AppPagination.vue';
import AppTabs from '@/components/ui/AppTabs.vue';
import EmptyState from '@/components/shared/EmptyState.vue';
import { usePagedList } from '@/composables/usePagedList';
import { api } from '@/services/api';
import { useToastStore } from '@/stores/toast';
import { formatDateTime, formatLiters } from '@/utils/format';

const router = useRouter();
const toast = useToastStore();

const tab = ref('antrean');
const tabs = [{ id: 'antrean', label: 'Antrean' }, { id: 'saya', label: 'Tugas saya' }];
const statusOf = () => (tab.value === 'antrean' ? 'pending' : 'scheduled');

const list = usePagedList((page, limit) => api.get(`/courier/tasks?status=${statusOf()}&page=${page}&limit=${limit}`));
const claiming = ref(null);

watch(tab, () => list.load(1));
onMounted(() => list.load(1));

async function claim(task) {
  claiming.value = task.id;
  try {
    await api.post(`/courier/tasks/${task.id}/claim`);
    toast.push('Tugas diambil. Lanjutkan dengan memvalidasi di lapangan.');
    await router.push(`/courier/tugas/${task.id}`);
  } catch (err) {
    toast.push(err.message, 'error');
    await list.load(); // kemungkinan sudah diambil kurir lain
  } finally {
    claiming.value = null;
  }
}

const where = (t) => (t.method === 'pickup' ? t.pickupAddress : `${t.dropPoint?.name ?? 'Titik mitra'} · ${t.dropPoint?.address ?? ''}`);
</script>

<template>
  <div>
    <h1 class="text-2xl font-extrabold sm:text-3xl">Tugas</h1>
    <p class="mt-1 text-muted">Ambil tugas dari antrean, lalu validasi volume dan kualitas minyak di lapangan.</p>

    <div class="mt-6"><AppTabs v-model="tab" name="tugas" label="Daftar tugas" :tabs="tabs" /></div>

    <section :id="`tugas-panel-${tab}`" role="tabpanel" :aria-labelledby="`tugas-tab-${tab}`" class="mt-6">
      <AppAlert v-if="list.error.value" tone="error">
        <p>{{ list.error.value }}</p>
        <AppButton variant="secondary" class="mt-3" @click="list.load()"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
      </AppAlert>
      <div v-else-if="list.loading.value" class="space-y-3" aria-busy="true" aria-label="Memuat tugas"><div v-for="n in 3" :key="n" class="card h-28 animate-pulse motion-reduce:animate-none bg-line/60"></div></div>
      <EmptyState v-else-if="!list.items.value.length" :icon="ClipboardCheck" :title="tab === 'antrean' ? 'Antrean kosong' : 'Belum ada tugas yang Anda ambil'" :text="tab === 'antrean' ? 'Belum ada setoran baru yang menunggu kurir.' : 'Ambil tugas dari tab Antrean untuk memulai.'" />

      <ul v-else class="space-y-3">
        <li v-for="t in list.items.value" :key="t.id" class="card p-4 sm:p-5">
          <RouterLink :to="`/courier/tugas/${t.id}`" class="block rounded-lg">
            <div class="flex items-start gap-3">
              <span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-800">
                <Truck v-if="t.method === 'pickup'" class="size-5" aria-hidden="true" />
                <MapPin v-else class="size-5" aria-hidden="true" />
              </span>
              <div class="min-w-0">
                <p class="font-bold">Setoran #{{ t.id }} · {{ formatLiters(t.estimatedLiters) }} <span class="font-normal text-muted">(estimasi)</span></p>
                <p class="text-sm font-semibold">{{ t.method === 'pickup' ? 'Jemput' : 'Terima di titik mitra' }} · {{ t.customer.name }}</p>
                <p class="mt-1 break-words text-sm text-muted">{{ where(t) }}</p>
                <p v-if="t.preferredAt" class="mt-1 text-sm text-muted">Diinginkan: {{ formatDateTime(t.preferredAt) }}</p>
              </div>
            </div>
          </RouterLink>
          <div class="mt-3 flex justify-end">
            <AppButton v-if="t.status === 'pending'" :loading="claiming === t.id" :disabled="claiming !== null" :aria-label="`Ambil tugas setoran ${t.id}`" @click="claim(t)">Ambil tugas</AppButton>
            <AppButton v-else :to="`/courier/tugas/${t.id}`" variant="secondary">Validasi</AppButton>
          </div>
        </li>
      </ul>

      <AppPagination :page="list.page.value" :total-pages="list.totalPages.value" :total="list.total.value" :disabled="list.loading.value" @change="list.load" />
    </section>
  </div>
</template>
