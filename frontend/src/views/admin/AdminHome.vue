<script setup>
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { BanknoteArrowDown, Coins, Droplets, Leaf, RefreshCw, TrendingUp, Wallet } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import MonthlyBars from '@/components/shared/MonthlyBars.vue';
import StatCard from '@/components/shared/StatCard.vue';
import { api } from '@/services/api';
import { useAuthStore } from '@/stores/auth';
import { formatKg, formatLiters, formatNumber, formatPoints, formatRupiah } from '@/utils/format';
import { DEPOSIT_STATUS } from '@/utils/status';

const auth = useAuthStore();
const summary = ref(null);
const loading = ref(true);
const error = ref('');

const margin = computed(() => summary.value?.marginSimulation ?? null);
const roleLabels = { household: 'Rumah tangga', umkm: 'UMKM', courier: 'Kurir', admin: 'Admin' };

async function load() {
  loading.value = true;
  error.value = '';
  try {
    summary.value = await api.get('/admin/analytics/summary');
  } catch (err) {
    error.value = err.message;
  } finally {
    loading.value = false;
  }
}
onMounted(load);
</script>

<template>
  <div>
    <h1 class="text-2xl font-extrabold sm:text-3xl">Halo, {{ auth.user?.name }}</h1>
    <p class="mt-1 text-muted">Ringkasan bisnis JelantahKu.</p>

    <AppAlert v-if="error" tone="error" class="mt-6">
      <p>{{ error }}</p>
      <AppButton variant="secondary" class="mt-3" @click="load"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
    </AppAlert>

    <div v-else-if="loading" class="mt-8 grid gap-4 sm:grid-cols-3" aria-busy="true" aria-label="Memuat ringkasan">
      <div v-for="n in 6" :key="n" class="card h-32 animate-pulse motion-reduce:animate-none bg-line/60"></div>
    </div>

    <template v-else-if="summary">
      <section aria-labelledby="bisnis" class="mt-8">
        <h2 id="bisnis" class="text-lg font-bold">Bisnis</h2>
        <div class="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total Jelantah Terkumpul" :value="formatLiters(summary.collected.totalLiters)" hint="Kumulatif; belum dikurangi penjualan ke pabrik" :icon="Droplets" />
          <StatCard label="Total saldo dibayarkan" :value="formatRupiah(summary.payouts.cashPaid)" :icon="Wallet" tone="accent" />
          <StatCard label="Green Points diterbitkan" :value="formatPoints(summary.payouts.pointsIssued)" :icon="Coins" tone="accent" />
          <StatCard label="Estimasi Margin Kotor" :value="formatRupiah(margin.estimatedMargin)" :hint="margin.estimatedMarginPercent === null ? 'Simulasi' : `Simulasi · ${formatNumber(margin.estimatedMarginPercent)}% dari pendapatan`" :icon="TrendingUp" tone="neutral" />
        </div>
        <AppAlert tone="info" title="Cara membaca estimasi margin" class="mt-3">
          Simulasi = (volume terkumpul × harga jual pabrik {{ formatRupiah(margin.factorySellPricePerLiter) }}/liter = {{ formatRupiah(margin.estimatedRevenue) }})
          dikurangi saldo tunai yang dibayarkan ({{ formatRupiah(margin.cashCost) }}). Belum termasuk biaya kurir, operasional, dan nilai Green Points.
        </AppAlert>
      </section>

      <section aria-labelledby="tindak" class="mt-8">
        <h2 id="tindak" class="text-lg font-bold">Perlu tindakan</h2>
        <RouterLink to="/admin/penarikan?status=pending" class="card mt-3 flex items-center gap-4 p-5 transition-colors duration-150 hover:border-brand-700">
          <span class="flex size-11 items-center justify-center rounded-xl bg-accent-100 text-accent-900"><BanknoteArrowDown class="size-6" aria-hidden="true" /></span>
          <span>
            <span class="block font-bold">{{ summary.pendingWithdrawals.count }} penarikan menunggu diproses</span>
            <span class="block text-sm text-muted">Total {{ formatRupiah(summary.pendingWithdrawals.amount) }}</span>
          </span>
        </RouterLink>
      </section>

      <section aria-labelledby="status" class="mt-8">
        <h2 id="status" class="text-lg font-bold">Status setoran</h2>
        <ul class="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <li v-for="(cfg, key) in DEPOSIT_STATUS" :key="key">
            <RouterLink :to="`/admin/transaksi?status=${key}`" class="card block p-4 transition-colors duration-150 hover:border-brand-700">
              <span class="block text-2xl font-extrabold">{{ summary.deposits[key] }}</span>
              <span class="text-sm text-muted">{{ cfg.label }}</span>
            </RouterLink>
          </li>
        </ul>
      </section>

      <div class="mt-8"><MonthlyBars :months="summary.monthly" /></div>

      <section aria-labelledby="dampak" class="mt-8">
        <h2 id="dampak" class="text-lg font-bold">Dampak lingkungan (estimasi)</h2>
        <div class="mt-3 grid gap-4 sm:grid-cols-2">
          <StatCard label="Estimasi air terlindungi" :value="`${formatNumber(summary.environmentalImpact.estimatedWaterProtectedLiters)} L`" :icon="Leaf" />
          <StatCard label="Estimasi emisi CO₂ terhindar" :value="formatKg(summary.environmentalImpact.estimatedCo2AvoidedKg)" :icon="Leaf" />
        </div>
        <p class="mt-3 text-sm text-muted">Memakai faktor {{ formatNumber(summary.environmentalImpact.assumptions.waterLitersPerLiterOil) }} L air dan {{ formatNumber(summary.environmentalImpact.assumptions.co2KgPerLiter) }} kg CO₂ per liter. Ubah dan dokumentasikan sumbernya di Kelola › Pengaturan.</p>
      </section>

      <section aria-labelledby="pengguna" class="mt-8">
        <h2 id="pengguna" class="text-lg font-bold">Pengguna</h2>
        <ul class="mt-3 grid gap-3 sm:grid-cols-4">
          <li v-for="(label, role) in roleLabels" :key="role" class="card p-4"><span class="block text-2xl font-extrabold">{{ summary.users[role] ?? 0 }}</span><span class="text-sm text-muted">{{ label }}</span></li>
        </ul>
      </section>
    </template>
  </div>
</template>
