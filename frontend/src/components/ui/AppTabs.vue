<script setup>
import { nextTick, ref } from 'vue';

// Pola tab ARIA: panah kiri/kanan, Home, End berpindah tab. Panel dibuat oleh pemakai dengan
// id `${name}-panel-${id}` dan aria-labelledby `${name}-tab-${id}`.
const props = defineProps({
  name: { type: String, required: true },
  label: { type: String, required: true },
  tabs: { type: Array, required: true }, // [{ id, label }]
  modelValue: { type: String, required: true },
});
const emit = defineEmits(['update:modelValue']);
const list = ref(null);

async function select(id, focus = false) {
  emit('update:modelValue', id);
  if (focus) {
    await nextTick();
    list.value?.querySelector(`#${props.name}-tab-${id}`)?.focus();
  }
}

function onKeydown(e) {
  const i = props.tabs.findIndex((t) => t.id === props.modelValue);
  let next = null;
  if (e.key === 'ArrowRight') next = (i + 1) % props.tabs.length;
  else if (e.key === 'ArrowLeft') next = (i - 1 + props.tabs.length) % props.tabs.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = props.tabs.length - 1;
  if (next !== null) {
    e.preventDefault();
    select(props.tabs[next].id, true);
  }
}
</script>

<template>
  <div ref="list" role="tablist" :aria-label="label" class="flex gap-1 rounded-xl border border-line bg-card p-1" @keydown="onKeydown">
    <button
      v-for="t in tabs"
      :id="`${name}-tab-${t.id}`"
      :key="t.id"
      type="button"
      role="tab"
      :aria-selected="modelValue === t.id"
      :aria-controls="`${name}-panel-${t.id}`"
      :tabindex="modelValue === t.id ? 0 : -1"
      class="min-h-11 flex-1 rounded-lg px-4 text-base font-semibold transition-colors duration-150"
      :class="modelValue === t.id ? 'bg-brand-700 text-white' : 'text-muted hover:bg-brand-50 hover:text-ink'"
      @click="select(t.id)"
    >
      {{ t.label }}
    </button>
  </div>
</template>
