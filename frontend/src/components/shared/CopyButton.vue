<script setup>
import { onBeforeUnmount, ref } from 'vue';
import { Check, Copy } from 'lucide-vue-next';
import { useToastStore } from '@/stores/toast';

const props = defineProps({
  text: { type: String, required: true },
  label: { type: String, default: 'Salin' },
});
const toast = useToastStore();
const copied = ref(false);
let timer = null;

async function copy() {
  try {
    await navigator.clipboard.writeText(props.text);
    copied.value = true;
    clearTimeout(timer);
    timer = setTimeout(() => { copied.value = false; }, 2000);
  } catch {
    toast.push('Tidak dapat menyalin otomatis. Silakan salin secara manual.', 'error');
  }
}
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <button type="button" class="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line-strong bg-card px-4 font-semibold text-brand-800 transition-colors duration-150 hover:bg-brand-50" @click="copy">
    <Check v-if="copied" class="size-5" aria-hidden="true" />
    <Copy v-else class="size-5" aria-hidden="true" />
    <span aria-live="polite">{{ copied ? 'Tersalin' : label }}</span>
  </button>
</template>
