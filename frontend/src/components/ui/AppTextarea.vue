<script setup>
import { computed, useId } from 'vue';

const props = defineProps({
  modelValue: { type: String, default: '' },
  label: { type: String, required: true },
  error: { type: String, default: '' },
  hint: { type: String, default: '' },
  optional: { type: Boolean, default: false },
  rows: { type: Number, default: 3 },
  maxlength: { type: Number, default: undefined },
  placeholder: { type: String, default: undefined },
});
const emit = defineEmits(['update:modelValue']);

const id = useId();
const hintId = `${id}-hint`;
const errorId = `${id}-error`;
const describedBy = computed(() => [props.error ? errorId : null, props.hint ? hintId : null].filter(Boolean).join(' ') || undefined);
</script>

<template>
  <div>
    <label :for="id" class="mb-1.5 block text-sm font-semibold text-ink">
      {{ label }}
      <span v-if="optional" class="font-normal text-muted">(opsional)</span>
    </label>
    <textarea
      :id="id"
      :value="modelValue"
      :rows="rows"
      :maxlength="maxlength"
      :placeholder="placeholder"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      class="w-full rounded-xl border bg-card px-4 py-3 text-base text-ink placeholder:text-muted/85 transition-colors duration-150 hover:border-ink focus:border-brand-700"
      :class="error ? 'border-danger-700' : 'border-field'"
      @input="emit('update:modelValue', $event.target.value)"
    ></textarea>
    <p v-if="hint" :id="hintId" class="mt-1.5 text-sm text-muted">{{ hint }}</p>
    <p v-if="error" :id="errorId" class="mt-1.5 text-sm font-medium text-danger-700" aria-live="polite">{{ error }}</p>
  </div>
</template>
