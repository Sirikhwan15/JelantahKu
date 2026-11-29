<script setup>
import { ChevronLeft, ChevronRight } from 'lucide-vue-next';
import AppButton from './AppButton.vue';

defineProps({
  page: { type: Number, required: true },
  totalPages: { type: Number, required: true },
  total: { type: Number, default: 0 },
  disabled: { type: Boolean, default: false },
});
defineEmits(['change']);
</script>

<template>
  <nav v-if="totalPages > 1" aria-label="Paginasi" class="mt-6 flex items-center justify-between gap-3">
    <AppButton variant="secondary" :disabled="disabled || page <= 1" @click="$emit('change', page - 1)">
      <ChevronLeft class="size-5" aria-hidden="true" /> Sebelumnya
    </AppButton>
    <p class="text-center text-sm text-muted" aria-live="polite">Halaman {{ page }} dari {{ totalPages }}<span v-if="total"> · {{ total }} data</span></p>
    <AppButton variant="secondary" :disabled="disabled || page >= totalPages" @click="$emit('change', page + 1)">
      Berikutnya <ChevronRight class="size-5" aria-hidden="true" />
    </AppButton>
  </nav>
</template>
