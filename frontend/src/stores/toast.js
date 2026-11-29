import { ref } from 'vue';
import { defineStore } from 'pinia';

export const useToastStore = defineStore('toast', () => {
  const items = ref([]);
  let seq = 0;

  function dismiss(id) {
    items.value = items.value.filter((t) => t.id !== id);
  }

  /** tone: success | error | info. timeout 0 = tidak hilang otomatis. */
  function push(message, tone = 'success', timeout = 5000) {
    const id = ++seq;
    items.value.push({ id, message, tone });
    if (timeout) setTimeout(() => dismiss(id), timeout);
    return id;
  }

  return { items, push, dismiss };
});
