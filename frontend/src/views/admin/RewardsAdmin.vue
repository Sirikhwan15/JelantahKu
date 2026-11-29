<script setup>
import { nextTick, onMounted, reactive, ref } from 'vue';
import { Gift, Pencil, Plus, RefreshCw } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppCheckbox from '@/components/ui/AppCheckbox.vue';
import AppInput from '@/components/ui/AppInput.vue';
import AppTextarea from '@/components/ui/AppTextarea.vue';
import EmptyState from '@/components/shared/EmptyState.vue';
import { useFormErrors } from '@/composables/useFormErrors';
import { api } from '@/services/api';
import { useToastStore } from '@/stores/toast';
import { formatPoints } from '@/utils/format';
import { parseDigits } from '@/utils/parse';

const toast = useToastStore();
const errors = useFormErrors();

const items = ref([]);
const loading = ref(true);
const error = ref('');
const editing = ref(null); // null | 'new' | id
const saving = ref(false);
const panel = ref(null);
const form = reactive({ name: '', description: '', partnerName: '', pointsCost: '', stock: '', isActive: true });

async function load() {
  loading.value = true;
  error.value = '';
  try {
    items.value = (await api.get('/admin/rewards')).items;
  } catch (err) {
    error.value = err.message;
  } finally {
    loading.value = false;
  }
}
onMounted(load);

async function open(r) {
  errors.clear();
  editing.value = r ? r.id : 'new';
  Object.assign(form, { name: r?.name ?? '', description: r?.description ?? '', partnerName: r?.partnerName ?? '', pointsCost: r ? String(r.pointsCost) : '', stock: r ? String(r.stock) : '', isActive: r ? r.isActive : true });
  await nextTick();
  panel.value?.querySelector('input')?.focus();
}
function close() {
  editing.value = null;
  errors.clear();
}

function validate() {
  errors.clear();
  if (form.name.trim().length < 2) errors.set('name', 'Nama minimal 2 karakter');
  const cost = parseDigits(form.pointsCost);
  if (!Number.isFinite(cost) || cost < 1) errors.set('pointsCost', 'Isi bilangan bulat minimal 1');
  else if (cost > 10_000_000) errors.set('pointsCost', 'Terlalu besar');
  const stock = parseDigits(form.stock);
  if (!Number.isFinite(stock) || stock < 0) errors.set('stock', 'Isi bilangan bulat, minimal 0');
  else if (stock > 1_000_000) errors.set('stock', 'Terlalu besar');
  if (form.description.length > 1000) errors.set('description', 'Maksimal 1000 karakter');
  return !errors.hasErrors();
}

async function save() {
  if (!validate()) return;
  saving.value = true;
  try {
    const body = {
      name: form.name.trim(),
      description: form.description.trim(),
      partnerName: form.partnerName.trim(),
      pointsCost: parseDigits(form.pointsCost),
      stock: parseDigits(form.stock),
      isActive: form.isActive,
    };
    if (editing.value === 'new') {
      if (!body.description) delete body.description;
      if (!body.partnerName) delete body.partnerName;
      await api.post('/admin/rewards', body);
      toast.push('Reward ditambahkan.');
    } else {
      await api.put(`/admin/rewards/${editing.value}`, body);
      toast.push('Reward diperbarui.');
    }
    close();
    await load();
  } catch (err) {
    errors.fromApiError(err);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-2xl font-extrabold sm:text-3xl">Reward</h1>
        <p class="mt-1 text-muted">Katalog penukaran Green Points.</p>
      </div>
      <AppButton v-if="editing === null" @click="open(null)"><Plus class="size-5" aria-hidden="true" /> Tambah reward</AppButton>
    </div>

    <form v-if="editing !== null" ref="panel" class="card mt-6 space-y-5 p-5 sm:p-6" novalidate @submit.prevent="save">
      <h2 class="text-lg font-bold">{{ editing === 'new' ? 'Reward baru' : 'Ubah reward' }}</h2>
      <AppAlert v-if="errors.general.value" tone="error">{{ errors.general.value }}</AppAlert>
      <AppInput v-model="form.name" label="Nama reward" :error="errors.fields.name" @update:model-value="errors.clear('name')" />
      <AppInput v-model="form.partnerName" label="UMKM mitra penyedia" optional />
      <AppTextarea v-model="form.description" label="Deskripsi" optional :rows="2" :maxlength="1000" :error="errors.fields.description" @update:model-value="errors.clear('description')" />
      <div class="grid gap-5 sm:grid-cols-2">
        <AppInput v-model="form.pointsCost" label="Harga (Green Points)" inputmode="numeric" :error="errors.fields.pointsCost" @update:model-value="errors.clear('pointsCost')" />
        <AppInput v-model="form.stock" label="Stok" inputmode="numeric" :error="errors.fields.stock" @update:model-value="errors.clear('stock')" />
      </div>
      <AppCheckbox v-model="form.isActive" label="Aktif (tampil di katalog pelanggan)" />
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <AppButton variant="secondary" :disabled="saving" @click="close">Batal</AppButton>
        <AppButton type="submit" :loading="saving">Simpan</AppButton>
      </div>
    </form>

    <AppAlert v-if="error" tone="error" class="mt-6">
      <p>{{ error }}</p>
      <AppButton variant="secondary" class="mt-3" @click="load"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
    </AppAlert>
    <div v-else-if="loading" class="mt-6 space-y-3" aria-busy="true" aria-label="Memuat reward"><div v-for="n in 3" :key="n" class="card h-24 animate-pulse motion-reduce:animate-none bg-line/60"></div></div>
    <EmptyState v-else-if="!items.length" class="mt-6" :icon="Gift" title="Belum ada reward" text="Tambahkan reward agar pelanggan bisa menukar poin." />
    <ul v-else class="mt-6 space-y-3">
      <li v-for="r in items" :key="r.id" class="card p-4 sm:p-5" :class="r.isActive ? '' : 'bg-surface'">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="font-bold">{{ r.name }}</p>
            <p class="text-sm text-muted">{{ r.partnerName || 'Tanpa mitra' }} · {{ formatPoints(r.pointsCost) }} · stok {{ r.stock }}</p>
          </div>
          <span class="rounded-full border px-2.5 py-1 text-sm font-semibold" :class="r.isActive ? 'border-success-700/30 bg-success-50 text-success-700' : 'border-line-strong bg-line text-ink'">{{ r.isActive ? (r.stock > 0 ? 'Aktif' : 'Aktif · stok habis') : 'Nonaktif' }}</span>
        </div>
        <div class="mt-3 flex justify-end"><AppButton variant="secondary" :aria-label="`Ubah ${r.name}`" @click="open(r)"><Pencil class="size-4" aria-hidden="true" /> Ubah</AppButton></div>
      </li>
    </ul>
  </div>
</template>
