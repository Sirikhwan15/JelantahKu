<script setup>
import { CircleCheck, CircleX, Info, X } from 'lucide-vue-next';
import { useToastStore } from '@/stores/toast';

const toast = useToastStore();
const icons = { success: CircleCheck, error: CircleX, info: Info };
const tones = {
  success: 'border-success-700/40 bg-success-50',
  error: 'border-danger-700/40 bg-danger-50',
  info: 'border-info-700/40 bg-info-50',
};
const iconTone = { success: 'text-success-700', error: 'text-danger-700', info: 'text-info-700' };
</script>

<template>
  <!-- Wilayah live selalu ada agar pembaca layar mengumumkan pesan baru -->
  <div aria-live="polite" class="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:px-6">
    <div v-for="t in toast.items" :key="t.id" role="status" class="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border p-4 shadow-lg" :class="tones[t.tone]">
      <component :is="icons[t.tone] ?? Info" class="mt-0.5 size-5 shrink-0" :class="iconTone[t.tone]" aria-hidden="true" />
      <p class="flex-1 text-sm font-medium text-ink">{{ t.message }}</p>
      <button type="button" class="-m-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:text-ink" aria-label="Tutup pesan" @click="toast.dismiss(t.id)">
        <X class="size-5" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
