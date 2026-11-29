<script setup>
import { onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ClipboardList, MapPin, RefreshCw, Truck } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppPagination from '@/components/ui/AppPagination.vue';
import EmptyState from '@/components/shared/EmptyState.vue';
import FilterChips from '@/components/shared/FilterChips.vue';
import StatusBadge from '@/components/shared/StatusBadge.vue';
import { usePagedList } from '@/composables/usePagedList';
import { api } from '@/services/api';
import { DEPOSIT_STATUS } from '@/utils/status';
import { formatDateTime, formatLiters, formatPoints, formatRupiah } from '@/utils/format';

const route = useRoute();
const status = ref(typeof route.query.status === 'string' && DEPOSIT_STATUS[route.query.status] ? route.query.status : '');
const options = [{ value: '', label: 'Semua' }, ...Object.entries(DEPOSIT_STATUS).map(([value, c]) => ({ value, label: c.label }))];

const list = usePagedList((page, limit) => {
  const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (status.value) qs.set('status', status.value);
  return api.get(`/admin/deposits?${qs}`);
});

function setStatus(v) {
  status.value = v;
  list.load(1);
}
onMounted(() => list.load(1));
const roleLabel = { household: 'Rumah tangga', umkm: 'UMKM' };
</script>

<template>
  <div>
    <h1 class="text-2xl font-extrabold sm:text-3xl">Transaksi setoran</h1>
    <p class="mt-1 text-muted">Semua setoran dari seluruh pelanggan.</p>
    <div class="mt-6"><FilterChips :model-value="status" :options="options" label="Filter status setoran" @update:model-value="setStatus" /></div>

    <AppAlert v-if="list.error.value" tone="error" class="mt-6">
      <p>{{ list.error.value }}</p>
      <AppButton variant="secondary" class="mt-3" @click="list.load()"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
    </AppAlert>
    <div v-else-if="list.loading.value" class="mt-6 space-y-3" aria-busy="true" aria-label="Memuat transaksi"><div v-for="n in 4" :key="n" class="card h-24 animate-pulse motion-reduce:animate-none bg-line/60"></div></div>
    <EmptyState v-else-if="!list.items.value.length" class="mt-6" :icon="ClipboardList" title="Tidak ada setoran" :text="status ? 'Tidak ada setoran dengan status ini.' : 'Belum ada setoran.'" />

    <ul v-else class="mt-6 space-y-3">
      <li v-for="d in list.items.value" :key="d.id" class="card p-4 sm:p-5">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="flex items-start gap-3">
            <span class="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-800">
              <Truck v-if="d.method === 'pickup'" class="size-5" aria-hidden="true" />
              <MapPin v-else class="size-5" aria-hidden="true" />
            </span>
            <div>
              <p class="font-bold">#{{ d.id }} · {{ formatLiters(d.actualLiters ?? d.estimatedLiters) }}<span v-if="d.actualLiters === null" class="font-normal text-muted"> (estimasi)</span></p>
              <p class="text-sm font-semibold">{{ d.customer.name }} <span class="font-normal text-muted">({{ roleLabel[d.customer.role] ?? d.customer.role }} · {{ d.customer.email }})</span></p>
              <p class="text-sm text-muted">{{ d.method === 'pickup' ? 'Jemput' : `Antar ke ${d.dropPoint?.name ?? 'titik mitra'}` }} · {{ formatDateTime(d.createdAt) }}<span v-if="d.courier"> · Kurir {{ d.courier.name }}</span></p>
            </div>
          </div>
          <StatusBadge :status="d.status" />
        </div>
        <p v-if="d.status === 'completed'" class="mt-2 text-sm font-semibold text-brand-800">{{ formatRupiah(d.cashAwarded) }} + {{ formatPoints(d.pointsAwarded) }} ({{ formatRupiah(d.buyPriceSnapshot) }}/L)</p>
        <p v-if="d.status === 'rejected' && d.courierNotes" class="mt-2 text-sm text-muted">Alasan: {{ d.courierNotes }}</p>
      </li>
    </ul>

    <AppPagination :page="list.page.value" :total-pages="list.totalPages.value" :total="list.total.value" :disabled="list.loading.value" @change="list.load" />
  </div>
</template>
