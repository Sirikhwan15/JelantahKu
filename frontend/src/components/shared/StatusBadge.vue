<script setup>
import { computed } from 'vue';
import { STATUS_MAPS } from '@/utils/status';

const props = defineProps({
  status: { type: String, required: true },
  kind: { type: String, default: 'deposit' }, // deposit | withdrawal | voucher
});

const cfg = computed(() => STATUS_MAPS[props.kind]?.[props.status] ?? { label: props.status, tone: 'neutral', icon: null });
const tones = {
  success: 'bg-success-50 text-success-700 border-success-700/30',
  warning: 'bg-warning-50 text-warning-700 border-warning-700/30',
  info: 'bg-info-50 text-info-700 border-info-700/30',
  danger: 'bg-danger-50 text-danger-700 border-danger-700/30',
  neutral: 'bg-line text-ink border-line-strong',
};
</script>

<template>
  <span class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-semibold" :class="tones[cfg.tone]">
    <component :is="cfg.icon" v-if="cfg.icon" class="size-4" aria-hidden="true" />
    {{ cfg.label }}
  </span>
</template>
