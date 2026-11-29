<script setup>
defineProps({
  modelValue: { type: [String, Number], default: '' },
  value: { type: [String, Number], required: true },
  name: { type: String, required: true },
  label: { type: String, required: true },
  desc: { type: String, default: '' },
  icon: { type: [Object, Function], default: null },
});
defineEmits(['update:modelValue']);
</script>

<template>
  <label
    class="flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors duration-150 has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-700"
    :class="modelValue === value ? 'border-brand-700 bg-brand-50' : 'border-field bg-card hover:border-brand-700'"
  >
    <input type="radio" :name="name" :value="value" :checked="modelValue === value" class="sr-only" @change="$emit('update:modelValue', value)" />
    <span v-if="icon" class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-800"><component :is="icon" class="size-5" aria-hidden="true" /></span>
    <span class="min-w-0"><span class="block font-semibold">{{ label }}</span><span v-if="desc" class="block text-sm text-muted">{{ desc }}</span></span>
  </label>
</template>
