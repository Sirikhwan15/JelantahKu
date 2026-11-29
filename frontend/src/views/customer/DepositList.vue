<script setup>
import { onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { Droplets, MapPin, Plus, RefreshCw, Truck } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppPagination from '@/components/ui/AppPagination.vue';
import EmptyState from '@/components/shared/EmptyState.vue';
import StatusBadge from '@/components/shared/StatusBadge.vue';
import { usePagedList } from '@/composables/usePagedList';
import { api } from '@/services/api';
import { DEPOSIT_STATUS } from '@/utils/status';
import { formatDateTime, formatLiters, formatPoints, formatRupiah } from '@/utils/format';

const status = ref('');
const filters = [{ value: '', label: 'Semua' }, ...Object.entries(DEPOSIT_STATUS).map(([value, c]) => ({ value, label: c.label }))];

const list = usePagedList((page, limit) => {
  const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (status.value) qs.set('status', status.value);
  return api.get(`/deposits?${qs}`);
});

function setStatus(value) {
  status.value = value;
  list.load(1);
}

onMounted(() => list.load(1));
</script>

<template>
  <div>
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-2xl font-extrabold sm:text-3xl">Setoran saya</h1>
        <p class="mt-1 text-muted">Pantau status setoran jelantah Anda.</p>
      </div>
      <AppButton to="/customer/setoran/baru"><Plus class="size-5" aria-hidden="true" /> Ajukan setoran</AppButton>
    </div>

    <div class="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filter status setoran">
      <button
        v-for="f in filters"
        :key="f.value"
        type="button"
        :aria-pressed="status === f.value"
        class="min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors duration-150"
        :class="status === f.value ? 'border-brand-700 bg-brand-700 text-white' : 'border-field bg-card text-ink hover:bg-brand-50'"
        @click="setStatus(f.value)"
      >
        {{ f.label }}
      </button>
    </div>

    <AppAlert v-if="list.error.value" tone="error" class="mt-6">
      <p>{{ list.error.value }}</p>
      <AppButton variant="secondary" class="mt-3" @click="list.load()"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
    </AppAlert>

    <div v-else-if="list.loading.value" class="mt-6 space-y-3" aria-busy="true" aria-label="Memuat setoran">
      <div v-for="n in 3" :key="n" class="card h-24 animate-pulse motion-reduce:animate-none bg-line/60"></div>
    </div>

    <EmptyState v-else-if="!list.items.value.length" class="mt-6" :icon="Droplets" :title="status ? 'Tidak ada setoran dengan status ini' : 'Belum ada setoran'" :text="status ? 'Coba pilih filter lain.' : 'Ajukan setoran pertama Anda untuk mulai mengumpulkan saldo dan Green Points.'">
      <AppButton v-if="!status" to="/customer/setoran/baru">Ajukan setoran</AppButton>
    </EmptyState>

    <ul v-else class="mt-6 space-y-3">
      <li v-for="d in list.items.value" :key="d.id">
        <RouterLink :to="`/customer/setoran/${d.id}`" class="card block p-4 transition-colors duration-150 hover:border-brand-700 sm:p-5">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="flex items-center gap-3">
              <span class="flex size-10 items-center justify-center rounded-xl bg-brand-100 text-brand-800">
                <Truck v-if="d.method === 'pickup'" class="size-5" aria-hidden="true" />
                <MapPin v-else class="size-5" aria-hidden="true" />
              </span>
              <div>
                <p class="font-bold">Setoran #{{ d.id }} · {{ formatLiters(d.actualLiters ?? d.estimatedLiters) }}<span v-if="d.actualLiters === null" class="font-normal text-muted"> (estimasi)</span></p>
                <p class="text-sm text-muted">{{ d.method === 'pickup' ? 'Dijemput kurir' : `Antar ke ${d.dropPoint?.name ?? 'titik mitra'}` }} · {{ formatDateTime(d.createdAt) }}</p>
              </div>
            </div>
            <StatusBadge :status="d.status" />
          </div>
          <p v-if="d.status === 'completed'" class="mt-3 text-sm font-semibold text-brand-800">+ {{ formatRupiah(d.cashAwarded) }} dan {{ formatPoints(d.pointsAwarded) }}</p>
        </RouterLink>
      </li>
    </ul>

    <AppPagination :page="list.page.value" :total-pages="list.totalPages.value" :total="list.total.value" :disabled="list.loading.value" @change="list.load" />
  </div>
</template>
