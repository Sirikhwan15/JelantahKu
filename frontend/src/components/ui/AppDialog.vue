<script setup>
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue';
import AppButton from './AppButton.vue';

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  confirmLabel: { type: String, default: 'Ya, lanjutkan' },
  cancelLabel: { type: String, default: 'Batal' },
  tone: { type: String, default: 'primary' }, // primary | danger
  loading: { type: Boolean, default: false },
  hideConfirm: { type: Boolean, default: false },
});
const emit = defineEmits(['update:modelValue', 'confirm']);

const titleId = useId();
const descId = useId();
const panel = ref(null);
let opener = null;

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const focusables = () => (panel.value ? [...panel.value.querySelectorAll(FOCUSABLE)] : []);

function close() {
  if (!props.loading) emit('update:modelValue', false);
}

// Esc menutup; Tab berputar di dalam dialog (fokus tidak bocor ke halaman di belakangnya).
function onKeydown(e) {
  if (e.key === 'Escape') {
    e.stopPropagation();
    close();
    return;
  }
  if (e.key !== 'Tab') return;
  const items = focusables();
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

watch(
  () => props.modelValue,
  async (open) => {
    if (open) {
      opener = document.activeElement;
      document.body.style.overflow = 'hidden';
      await nextTick();
      (panel.value?.querySelector('[data-autofocus]') ?? focusables()[0])?.focus();
    } else {
      document.body.style.overflow = '';
      opener?.focus?.(); // kembalikan fokus ke pemicu
      opener = null;
    }
  },
);

onBeforeUnmount(() => {
  document.body.style.overflow = '';
});
</script>

<template>
  <div v-if="modelValue" class="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 sm:items-center" @mousedown.self="close">
    <div
      ref="panel"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="titleId"
      :aria-describedby="description ? descId : undefined"
      class="card max-h-[90vh] w-full max-w-md overflow-y-auto p-6"
      @keydown="onKeydown"
    >
      <h2 :id="titleId" class="text-xl font-extrabold">{{ title }}</h2>
      <p v-if="description" :id="descId" class="mt-2 text-muted">{{ description }}</p>
      <div class="mt-3"><slot /></div>
      <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <AppButton variant="secondary" :disabled="loading" data-autofocus @click="close">{{ cancelLabel }}</AppButton>
        <AppButton v-if="!hideConfirm" :variant="tone === 'danger' ? 'danger' : 'primary'" :loading="loading" @click="emit('confirm')">{{ confirmLabel }}</AppButton>
      </div>
    </div>
  </div>
</template>
