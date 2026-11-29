import { ref } from 'vue';

/**
 * Daftar berpaginasi dengan status memuat/galat. fetcher(page, limit) harus mengembalikan { items, pagination }.
 * Permintaan lama yang selesai terlambat diabaikan (mis. saat filter berganti cepat).
 */
export function usePagedList(fetcher, { limit = 10 } = {}) {
  const items = ref([]);
  const page = ref(1);
  const totalPages = ref(1);
  const total = ref(0);
  const loading = ref(true);
  const error = ref('');
  let seq = 0;

  async function load(target = page.value) {
    const mine = ++seq;
    loading.value = true;
    error.value = '';
    try {
      const data = await fetcher(target, limit);
      if (mine !== seq) return;
      items.value = data.items;
      page.value = data.pagination.page;
      totalPages.value = Math.max(1, data.pagination.totalPages);
      total.value = data.pagination.total;
    } catch (err) {
      if (mine !== seq) return;
      items.value = [];
      error.value = err.message;
    } finally {
      if (mine === seq) loading.value = false;
    }
  }

  return { items, page, totalPages, total, loading, error, load };
}
