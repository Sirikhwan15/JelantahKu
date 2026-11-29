<script setup>
import { onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { BanknoteArrowDown, RefreshCw } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppDialog from '@/components/ui/AppDialog.vue';
import AppPagination from '@/components/ui/AppPagination.vue';
import EmptyState from '@/components/shared/EmptyState.vue';
import FilterChips from '@/components/shared/FilterChips.vue';
import StatusBadge from '@/components/shared/StatusBadge.vue';
import { usePagedList } from '@/composables/usePagedList';
import { api } from '@/services/api';
import { useToastStore } from '@/stores/toast';
import { WITHDRAWAL_STATUS } from '@/utils/status';
import { formatDateTime, formatRupiah } from '@/utils/format';

const route = useRoute();
const toast = useToastStore();

// Bawaan "menunggu diproses" karena itu yang perlu ditindak admin.
const status = ref(typeof route.query.status === 'string' && (route.query.status === '' || WITHDRAWAL_STATUS[route.query.status]) ? route.query.status : 'pending');
const options = [{ value: 'pending', label: 'Menunggu diproses' }, { value: 'paid', label: 'Sudah dicairkan' }, { value: 'rejected', label: 'Ditolak' }, { value: '', label: 'Semua' }];

const list = usePagedList((page, limit) => {
  const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (status.value) qs.set('status', status.value);
  return api.get(`/admin/withdrawals?${qs}`);
});

const target = ref(null);
const action = ref('paid');
const confirmOpen = ref(false);
const processing = ref(false);

function setStatus(v) {
  status.value = v;
  list.load(1);
}
function ask(w, a) {
  target.value = w;
  action.value = a;
  confirmOpen.value = true;
}

async function process() {
  processing.value = true;
  try {
    await api.patch(`/admin/withdrawals/${target.value.id}`, { status: action.value });
    toast.push(action.value === 'paid' ? 'Penarikan ditandai sudah dicairkan.' : 'Penarikan ditolak dan saldo dikembalikan ke pelanggan.');
  } catch (err) {
    toast.push(err.message, 'error');
  } finally {
    processing.value = false;
    confirmOpen.value = false;
    await list.load();
  }
}
onMounted(() => list.load(1));
</script>

<template>
  <div>
    <h1 class="text-2xl font-extrabold sm:text-3xl">Penarikan dana</h1>
    <p class="mt-1 text-muted">Proses permintaan tarik dana pelanggan (simulasi: tidak ada transfer nyata).</p>
    <div class="mt-6"><FilterChips :model-value="status" :options="options" label="Filter status penarikan" @update:model-value="setStatus" /></div>

    <AppAlert v-if="list.error.value" tone="error" class="mt-6">
      <p>{{ list.error.value }}</p>
      <AppButton variant="secondary" class="mt-3" @click="list.load()"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
    </AppAlert>
    <div v-else-if="list.loading.value" class="mt-6 space-y-3" aria-busy="true" aria-label="Memuat penarikan"><div v-for="n in 3" :key="n" class="card h-28 animate-pulse motion-reduce:animate-none bg-line/60"></div></div>
    <EmptyState v-else-if="!list.items.value.length" class="mt-6" :icon="BanknoteArrowDown" :title="status === 'pending' ? 'Tidak ada penarikan yang menunggu' : 'Tidak ada data'" :text="status === 'pending' ? 'Semua permintaan sudah diproses.' : ''" />

    <ul v-else class="mt-6 space-y-3">
      <li v-for="w in list.items.value" :key="w.id" class="card p-4 sm:p-5">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p class="text-xl font-extrabold">{{ formatRupiah(w.amount) }}</p>
            <p class="text-sm font-semibold">{{ w.user.name }} <span class="font-normal text-muted">({{ w.user.email }})</span></p>
          </div>
          <StatusBadge :status="w.status" kind="withdrawal" />
        </div>
        <dl class="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div><dt class="text-muted">Tujuan</dt><dd class="font-semibold">{{ w.destinationType === 'bank' ? 'Bank' : 'E-wallet' }} {{ w.destinationProvider }}</dd></div>
          <div><dt class="text-muted">Atas nama</dt><dd class="font-semibold">{{ w.accountName }}</dd></div>
          <div><dt class="text-muted">Nomor</dt><dd class="font-semibold">{{ w.accountNumber }}</dd></div>
          <div><dt class="text-muted">Diajukan</dt><dd class="font-semibold">{{ formatDateTime(w.createdAt) }}</dd></div>
          <div v-if="w.processedAt"><dt class="text-muted">Diproses</dt><dd class="font-semibold">{{ formatDateTime(w.processedAt) }}</dd></div>
        </dl>
        <div v-if="w.status === 'pending'" class="mt-4 flex flex-wrap justify-end gap-2">
          <AppButton variant="secondary" :aria-label="`Tolak penarikan ${w.id}`" @click="ask(w, 'rejected')">Tolak</AppButton>
          <AppButton :aria-label="`Tandai penarikan ${w.id} sudah dicairkan`" @click="ask(w, 'paid')">Tandai dicairkan</AppButton>
        </div>
      </li>
    </ul>

    <AppPagination :page="list.page.value" :total-pages="list.totalPages.value" :total="list.total.value" :disabled="list.loading.value" @change="list.load" />

    <AppDialog
      v-model="confirmOpen"
      :title="action === 'paid' ? 'Tandai sudah dicairkan?' : 'Tolak penarikan ini?'"
      :confirm-label="action === 'paid' ? 'Ya, sudah dicairkan' : 'Ya, tolak'"
      :tone="action === 'paid' ? 'primary' : 'danger'"
      :loading="processing"
      @confirm="process"
    >
      <template v-if="target">
        <p v-if="action === 'paid'">Pastikan {{ formatRupiah(target.amount) }} sudah ditransfer ke {{ target.destinationProvider }} {{ target.accountNumber }} a.n. {{ target.accountName }}. Status tidak dapat diubah lagi.</p>
        <p v-else>Permintaan {{ formatRupiah(target.amount) }} milik {{ target.user.name }} ditolak dan saldo <strong>dikembalikan ke pelanggan</strong>. Status tidak dapat diubah lagi.</p>
      </template>
    </AppDialog>
  </div>
</template>
