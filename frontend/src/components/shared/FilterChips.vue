<script setup>
defineProps({
  modelValue: { type: String, default: '' },
  options: { type: Array, required: true }, // [{ value, label }]
  label: { type: String, required: true },
});
defineEmits(['update:modelValue']);
</script>

<template>
  <div class="flex flex-wrap gap-2" role="group" :aria-label="label">
    <button
      v-for="o in options"
      :key="o.value"
      type="button"
      :aria-pressed="modelValue === o.value"
      class="min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors duration-150"
      :class="modelValue === o.value ? 'border-brand-700 bg-brand-700 text-white' : 'border-field bg-card text-ink hover:bg-brand-50'"
      @click="$emit('update:modelValue', o.value)"
    >
      {{ o.label }}
    </button>
  </div>
</template>
