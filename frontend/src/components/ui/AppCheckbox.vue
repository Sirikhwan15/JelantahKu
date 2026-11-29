<script setup>
import { useId } from 'vue';

defineProps({
  modelValue: { type: Boolean, default: false },
  label: { type: String, required: true },
  hint: { type: String, default: '' },
});
defineEmits(['update:modelValue']);
const id = useId();
</script>

<template>
  <div>
    <label :for="id" class="flex min-h-11 items-center gap-3 font-semibold">
      <input :id="id" type="checkbox" :checked="modelValue" class="size-5 accent-brand-700" @change="$emit('update:modelValue', $event.target.checked)" />
      {{ label }}
    </label>
    <p v-if="hint" class="ml-8 text-sm text-muted">{{ hint }}</p>
  </div>
</template>
