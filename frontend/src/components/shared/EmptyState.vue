<script setup>
defineProps({
  title: { type: String, required: true },
  text: { type: String, default: '' },
  icon: { type: [Object, Function], default: null },
});
</script>

<template>
  <div class="card flex flex-col items-center px-6 py-12 text-center">
    <span v-if="icon" class="flex size-14 items-center justify-center rounded-2xl bg-brand-100 text-brand-800">
      <component :is="icon" class="size-7" aria-hidden="true" />
    </span>
    <h3 class="mt-4 text-lg font-bold">{{ title }}</h3>
    <p v-if="text" class="mt-1 max-w-md text-muted">{{ text }}</p>
    <div class="mt-5"><slot /></div>
  </div>
</template>
