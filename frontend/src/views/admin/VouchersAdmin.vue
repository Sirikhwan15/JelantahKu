<script setup>
import { onMounted, ref } from 'vue';
import { RefreshCw, Search, Ticket } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppDialog from '@/components/ui/AppDialog.vue';
import AppInput from '@/components/ui/AppInput.vue';
import AppPagination from '@/components/ui/AppPagination.vue';
import EmptyState from '@/components/shared/EmptyState.vue';
import FilterChips from '@/components/shared/FilterChips.vue';
import StatusBadge from '@/components/shared/StatusBadge.vue';
import { usePagedList } from '@/composables/usePagedList';
import { api } from '@/services/api';
import { useToastStore } from '@/stores/toast';
import { formatDate, formatDateTime, formatPoints } from '@/utils/format';

const toast = useToastStore();

const status = ref('');
const code = ref('');
const codeError = ref('');
const options = [{ value: '', label: 'Semua' }, { value: 'active', label: 'Aktif' }, { value: 'used', label: 'Terpakai' }, { value: 'expired', label: 'Kedaluwarsa' }];

const list = usePagedList((page, limit) => {
  const qs = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (status.value) qs.set('status', status.value);
  if (code.value.trim()) qs.set('code', code.value.trim().toUpperCase());
  return api.get(`/admin/vouchers?${qs}`);
});

function search() {
  codeError.value = '';
  if (code.value.trim() && !/^[A-Za-z0-9-]{1,20}$/.test(code.value.trim())) {
    codeError.value = 'Kode hanya boleh huruf, angka, dan tanda hubung';
    return;
  }
  list.load(1);
}
function setStatus(v) {
  status.value = v;
  search();
}

const target = ref(null);
const confirmOpen = ref(false);
const processing = ref(false);

function ask(v) {
  target.value = v;
  confirmOpen.value = true;
}

async function markUsed() {
  processing.value = true;
  try {
    await api.post(`/admin/vouchers/${target.value.code}/use`);
    toast.push(`Voucher ${target.value.code} ditandai terpakai.`);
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
    <h1 class="text-2xl font-extrabold sm:text-3xl">Voucher</h1>
    <p class="mt-1 text-muted">Cari kode voucher pelanggan dan tandai terpakai saat sudah ditukarkan.</p>

    <form class="mt-6 flex flex-col gap-3 sm:flex-row sm:items-start" novalidate @submit.prevent="search">
      <div class="flex-1"><AppInput v-model="code" label="Kode voucher" placeholder="Contoh: JLK-ABCD-2345" :error="codeError" hint="Boleh sebagian kode; huruf besar/kecil tidak berpengaruh." /></div>
      <AppButton type="submit" class="sm:mt-7"><Search class="size-5" aria-hidden="true" /> Cari</AppButton>
    </form>
    <div class="mt-4"><FilterChips :model-value="status" :options="options" label="Filter status voucher" @update:model-value="setStatus" /></div>

    <AppAlert v-if="list.error.value" tone="error" class="mt-6">
      <p>{{ list.error.value }}</p>
      <AppButton variant="secondary" class="mt-3" @click="list.load()"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
    </AppAlert>
    <div v-else-if="list.loading.value" class="mt-6 space-y-3" aria-busy="true" aria-label="Memuat voucher"><div v-for="n in 3" :key="n" class="card h-28 animate-pulse motion-reduce:animate-none bg-line/60"></div></div>
    <EmptyState v-else-if="!list.items.value.length" class="mt-6" :icon="Ticket" title="Voucher tidak ditemukan" text="Periksa kembali kode atau ubah filter." />

    <ul v-else class="mt-6 space-y-3">
      <li v-for="v in list.items.value" :key="v.id" class="card p-4 sm:p-5">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p class="font-mono text-xl font-extrabold tracking-wider">{{ v.code }}</p>
            <p class="font-semibold">{{ v.rewardName }}<span v-if="v.partnerName" class="font-normal text-muted"> · {{ v.partnerName }}</span></p>
          </div>
          <StatusBadge :status="v.status" kind="voucher" />
        </div>
        <p class="mt-2 text-sm text-muted">Pelanggan: {{ v.customer.name }} ({{ v.customer.email }}) · {{ formatPoints(v.pointsSpent) }} · ditukar {{ formatDateTime(v.createdAt) }} · berlaku sampai {{ formatDate(v.expiresAt) }}<span v-if="v.usedAt"> · dipakai {{ formatDateTime(v.usedAt) }}</span></p>
        <div v-if="v.status === 'active'" class="mt-3 flex justify-end"><AppButton :aria-label="`Tandai voucher ${v.code} terpakai`" @click="ask(v)">Tandai terpakai</AppButton></div>
      </li>
    </ul>

    <AppPagination :page="list.page.value" :total-pages="list.totalPages.value" :total="list.total.value" :disabled="list.loading.value" @change="list.load" />

    <AppDialog v-model="confirmOpen" title="Tandai voucher terpakai?" confirm-label="Ya, tandai terpakai" :loading="processing" @confirm="markUsed">
      <p v-if="target">Voucher <strong class="font-mono">{{ target.code }}</strong> ({{ target.rewardName }}) milik {{ target.customer.name }} akan ditandai terpakai. Pastikan pelanggan sudah menukarkannya. Tindakan ini tidak dapat dibatalkan.</p>
    </AppDialog>
  </div>
</template>
