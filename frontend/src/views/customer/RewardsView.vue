<script setup>
import { onMounted, ref, watch } from 'vue';
import { Coins, Gift, RefreshCw, Ticket } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppDialog from '@/components/ui/AppDialog.vue';
import AppPagination from '@/components/ui/AppPagination.vue';
import AppTabs from '@/components/ui/AppTabs.vue';
import CopyButton from '@/components/shared/CopyButton.vue';
import EmptyState from '@/components/shared/EmptyState.vue';
import StatCard from '@/components/shared/StatCard.vue';
import StatusBadge from '@/components/shared/StatusBadge.vue';
import { usePagedList } from '@/composables/usePagedList';
import { api } from '@/services/api';
import { useToastStore } from '@/stores/toast';
import { formatDate, formatPoints } from '@/utils/format';

const toast = useToastStore();

const tab = ref('katalog');
const tabs = [{ id: 'katalog', label: 'Katalog' }, { id: 'voucher', label: 'Voucher saya' }];

const rewards = ref([]);
const points = ref(0);
const loading = ref(true);
const error = ref('');
const target = ref(null);
const confirmOpen = ref(false);
const redeeming = ref(false);
const latest = ref(null);

const vouchers = usePagedList((page, limit) => api.get(`/rewards/redemptions?page=${page}&limit=${limit}`), { limit: 10 });

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const [r, w] = await Promise.all([api.get('/rewards'), api.get('/wallet')]);
    rewards.value = r.items;
    points.value = w.wallet.pointsBalance;
  } catch (err) {
    error.value = err.message;
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  load();
  vouchers.load(1);
});

// Status voucher bisa berubah di luar halaman ini (mis. admin menandai terpakai): muat ulang tiap tab dibuka.
watch(tab, (t) => {
  if (t === 'voucher') vouchers.load(1);
});

// Alasan tombol dinonaktifkan ditampilkan sebagai teks (bukan hanya tombol abu-abu).
function blockedReason(r) {
  if (!r.available) return 'Stok habis';
  if (points.value < r.pointsCost) return `Kurang ${new Intl.NumberFormat('id-ID').format(r.pointsCost - points.value)} poin`;
  return '';
}

function ask(r) {
  target.value = r;
  confirmOpen.value = true;
}

async function redeem() {
  redeeming.value = true;
  try {
    const data = await api.post(`/rewards/${target.value.id}/redeem`);
    latest.value = data.voucher;
    points.value = data.wallet.pointsBalance;
    confirmOpen.value = false;
    toast.push('Penukaran berhasil. Simpan kode voucher Anda.');
    await Promise.all([load(), vouchers.load(1)]);
  } catch (err) {
    confirmOpen.value = false;
    toast.push(err.message, 'error');
    await load(); // stok/poin mungkin sudah berubah
  } finally {
    redeeming.value = false;
  }
}
</script>

<template>
  <div>
    <h1 class="text-2xl font-extrabold sm:text-3xl">Reward</h1>
    <p class="mt-1 text-muted">Tukarkan Green Points dengan voucher dan produk UMKM mitra.</p>

    <div class="mt-6 max-w-sm"><StatCard label="Green Points Anda" :value="formatPoints(points)" :icon="Coins" tone="accent" /></div>

    <AppAlert v-if="latest" tone="success" title="Voucher berhasil ditukar" class="mt-6">
      <p>{{ latest.rewardName }}<span v-if="latest.partnerName"> · {{ latest.partnerName }}</span></p>
      <p class="mt-2 font-mono text-2xl font-extrabold tracking-wider" aria-label="Kode voucher">{{ latest.code }}</p>
      <p class="mt-1 text-sm text-muted">Berlaku sampai {{ formatDate(latest.expiresAt) }}. Tunjukkan kode ini saat menukarkan voucher.</p>
      <div class="mt-3"><CopyButton :text="latest.code" label="Salin kode" /></div>
    </AppAlert>

    <div class="mt-8"><AppTabs v-model="tab" name="reward" label="Bagian reward" :tabs="tabs" /></div>

    <section v-if="tab === 'katalog'" id="reward-panel-katalog" role="tabpanel" aria-labelledby="reward-tab-katalog" class="mt-6">
      <AppAlert v-if="error" tone="error">
        <p>{{ error }}</p>
        <AppButton variant="secondary" class="mt-3" @click="load"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
      </AppAlert>
      <div v-else-if="loading" class="grid gap-4 sm:grid-cols-2" aria-busy="true" aria-label="Memuat katalog"><div v-for="n in 4" :key="n" class="card h-40 animate-pulse motion-reduce:animate-none bg-line/60"></div></div>
      <EmptyState v-else-if="!rewards.length" :icon="Gift" title="Belum ada reward" text="Katalog reward akan segera diisi oleh admin." />
      <ul v-else class="grid gap-4 sm:grid-cols-2">
        <li v-for="r in rewards" :key="r.id" class="card flex flex-col p-5">
          <p v-if="r.partnerName" class="text-sm font-semibold text-accent-700">{{ r.partnerName }}</p>
          <h2 class="mt-1 text-lg font-bold">{{ r.name }}</h2>
          <p v-if="r.description" class="mt-1 flex-1 text-sm text-muted">{{ r.description }}</p>
          <div v-else class="flex-1"></div>
          <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p class="text-xl font-extrabold text-accent-900">{{ formatPoints(r.pointsCost) }}</p>
              <p class="text-sm text-muted">Stok: {{ r.stock }}</p>
            </div>
            <div class="text-right">
              <AppButton :disabled="!!blockedReason(r)" :aria-label="`Tukar ${r.name}`" @click="ask(r)">Tukar</AppButton>
              <p v-if="blockedReason(r)" class="mt-1 text-sm font-medium text-danger-700">{{ blockedReason(r) }}</p>
            </div>
          </div>
        </li>
      </ul>
    </section>

    <section v-else id="reward-panel-voucher" role="tabpanel" aria-labelledby="reward-tab-voucher" class="mt-6">
      <AppAlert v-if="vouchers.error.value" tone="error">{{ vouchers.error.value }}</AppAlert>
      <div v-else-if="vouchers.loading.value" class="space-y-3" aria-busy="true" aria-label="Memuat voucher"><div v-for="n in 2" :key="n" class="card h-24 animate-pulse motion-reduce:animate-none bg-line/60"></div></div>
      <EmptyState v-else-if="!vouchers.items.value.length" :icon="Ticket" title="Belum ada voucher" text="Voucher yang Anda tukar akan muncul di sini beserta kodenya." />
      <ul v-else class="space-y-3">
        <li v-for="v in vouchers.items.value" :key="v.id" class="card p-4 sm:p-5">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p class="font-bold">{{ v.rewardName }}</p>
              <p v-if="v.partnerName" class="text-sm text-muted">{{ v.partnerName }}</p>
            </div>
            <StatusBadge :status="v.status" kind="voucher" />
          </div>
          <p class="mt-3 font-mono text-xl font-extrabold tracking-wider">{{ v.code }}</p>
          <p class="mt-1 text-sm text-muted">{{ formatPoints(v.pointsSpent) }} · berlaku sampai {{ formatDate(v.expiresAt) }}<span v-if="v.usedAt"> · dipakai {{ formatDate(v.usedAt) }}</span></p>
          <div v-if="v.status === 'active'" class="mt-3"><CopyButton :text="v.code" label="Salin kode" /></div>
        </li>
      </ul>
      <AppPagination :page="vouchers.page.value" :total-pages="vouchers.totalPages.value" :total="vouchers.total.value" :disabled="vouchers.loading.value" @change="vouchers.load" />
    </section>

    <AppDialog v-model="confirmOpen" title="Tukar poin?" :confirm-label="`Ya, tukar ${target ? formatPoints(target.pointsCost) : ''}`" :loading="redeeming" @confirm="redeem">
      <p v-if="target">Anda akan menukar <strong>{{ formatPoints(target.pointsCost) }}</strong> dengan <strong>{{ target.name }}</strong>. Penukaran tidak dapat dibatalkan.</p>
    </AppDialog>
  </div>
</template>
