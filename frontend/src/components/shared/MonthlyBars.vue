<script setup>
import { computed } from 'vue';
import { formatLiters } from '@/utils/format';

const props = defineProps({
  months: { type: Array, default: () => [] }, // [{ month: 'YYYY-MM', liters, deposits }]
  title: { type: String, default: 'Jelantah terkumpul per bulan' },
});

const monthLabel = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
};
const max = computed(() => Math.max(...props.months.map((m) => m.liters), 0));
const heightPct = (liters) => (max.value > 0 ? Math.max(4, Math.round((liters / max.value) * 100)) : 0);
</script>

<template>
  <figure class="card p-5">
    <figcaption class="font-bold">{{ title }}</figcaption>
    <p v-if="!months.length" class="mt-3 text-muted">Belum ada setoran yang selesai.</p>
    <template v-else>
      <!-- Batang bersifat visual; pembaca layar memakai tabel di bawahnya -->
      <div class="mt-4 flex h-44 items-end gap-2 sm:gap-3" aria-hidden="true">
        <div v-for="m in months" :key="m.month" class="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
          <span class="text-xs font-semibold text-ink">{{ formatLiters(m.liters) }}</span>
          <div class="w-full rounded-t-lg bg-brand-700" :style="{ height: heightPct(m.liters) + '%' }"></div>
          <span class="text-xs text-muted">{{ monthLabel(m.month) }}</span>
        </div>
      </div>
      <table class="sr-only">
        <caption>{{ title }}</caption>
        <thead><tr><th scope="col">Bulan</th><th scope="col">Volume</th><th scope="col">Setoran selesai</th></tr></thead>
        <tbody>
          <tr v-for="m in months" :key="m.month"><th scope="row">{{ monthLabel(m.month) }}</th><td>{{ formatLiters(m.liters) }}</td><td>{{ m.deposits }}</td></tr>
        </tbody>
      </table>
    </template>
  </figure>
</template>
