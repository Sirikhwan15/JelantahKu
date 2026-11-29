<script setup>
import { nextTick, onMounted, reactive, ref } from 'vue';
import { MapPin, Pencil, Plus, RefreshCw } from 'lucide-vue-next';
import AppAlert from '@/components/ui/AppAlert.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppInput from '@/components/ui/AppInput.vue';
import EmptyState from '@/components/shared/EmptyState.vue';
import { useFormErrors } from '@/composables/useFormErrors';
import { api } from '@/services/api';
import { useToastStore } from '@/stores/toast';

const toast = useToastStore();
const errors = useFormErrors();

const items = ref([]);
const loading = ref(true);
const error = ref('');
const editing = ref(null); // null | 'new' | id
const saving = ref(false);
const panel = ref(null);
const form = reactive({ name: '', address: '', operatingHours: '', contactPhone: '' });

async function load() {
  loading.value = true;
  error.value = '';
  try {
    items.value = (await api.get('/admin/drop-points')).items;
  } catch (err) {
    error.value = err.message;
  } finally {
    loading.value = false;
  }
}
onMounted(load);

async function open(dp) {
  errors.clear();
  editing.value = dp ? dp.id : 'new';
  Object.assign(form, { name: dp?.name ?? '', address: dp?.address ?? '', operatingHours: dp?.operatingHours ?? '', contactPhone: dp?.contactPhone ?? '' });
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
  if (form.address.trim().length < 5) errors.set('address', 'Alamat minimal 5 karakter');
  if (form.contactPhone.trim() && !/^\+?[0-9]{8,15}$/.test(form.contactPhone.trim())) errors.set('contactPhone', 'Nomor telepon tidak valid (8-15 digit)');
  return !errors.hasErrors();
}

async function save() {
  if (!validate()) return;
  saving.value = true;
  try {
    const body = { name: form.name.trim(), address: form.address.trim(), operatingHours: form.operatingHours.trim(), contactPhone: form.contactPhone.trim() };
    if (editing.value === 'new') {
      // Pembuatan: field opsional kosong tidak dikirim
      if (!body.operatingHours) delete body.operatingHours;
      if (!body.contactPhone) delete body.contactPhone;
      await api.post('/admin/drop-points', body);
      toast.push('Titik pengumpulan ditambahkan.');
    } else {
      await api.put(`/admin/drop-points/${editing.value}`, body); // string kosong = hapus isian
      toast.push('Titik pengumpulan diperbarui.');
    }
    close();
    await load();
  } catch (err) {
    errors.fromApiError(err);
  } finally {
    saving.value = false;
  }
}

async function toggle(dp) {
  try {
    await api.put(`/admin/drop-points/${dp.id}`, { isActive: !dp.isActive });
    toast.push(dp.isActive ? `${dp.name} dinonaktifkan. Pelanggan tidak lagi melihatnya.` : `${dp.name} diaktifkan.`, 'info');
    await load();
  } catch (err) {
    toast.push(err.message, 'error');
  }
}
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-2xl font-extrabold sm:text-3xl">Titik pengumpulan</h1>
        <p class="mt-1 text-muted">Lokasi mitra tempat pelanggan mengantar jelantah.</p>
      </div>
      <AppButton v-if="editing === null" @click="open(null)"><Plus class="size-5" aria-hidden="true" /> Tambah titik</AppButton>
    </div>

    <form v-if="editing !== null" ref="panel" class="card mt-6 space-y-5 p-5 sm:p-6" novalidate @submit.prevent="save">
      <h2 class="text-lg font-bold">{{ editing === 'new' ? 'Titik baru' : 'Ubah titik' }}</h2>
      <AppAlert v-if="errors.general.value" tone="error">{{ errors.general.value }}</AppAlert>
      <AppInput v-model="form.name" label="Nama" :error="errors.fields.name" @update:model-value="errors.clear('name')" />
      <AppInput v-model="form.address" label="Alamat" autocomplete="off" :error="errors.fields.address" @update:model-value="errors.clear('address')" />
      <AppInput v-model="form.operatingHours" label="Jam operasional" optional placeholder="Contoh: 08.00-20.00" />
      <AppInput v-model="form.contactPhone" label="Telepon kontak" optional type="tel" inputmode="tel" :error="errors.fields.contactPhone" @update:model-value="errors.clear('contactPhone')" />
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <AppButton variant="secondary" :disabled="saving" @click="close">Batal</AppButton>
        <AppButton type="submit" :loading="saving">Simpan</AppButton>
      </div>
    </form>

    <AppAlert v-if="error" tone="error" class="mt-6">
      <p>{{ error }}</p>
      <AppButton variant="secondary" class="mt-3" @click="load"><RefreshCw class="size-4" aria-hidden="true" /> Coba lagi</AppButton>
    </AppAlert>
    <div v-else-if="loading" class="mt-6 space-y-3" aria-busy="true" aria-label="Memuat titik pengumpulan"><div v-for="n in 3" :key="n" class="card h-24 animate-pulse motion-reduce:animate-none bg-line/60"></div></div>
    <EmptyState v-else-if="!items.length" class="mt-6" :icon="MapPin" title="Belum ada titik pengumpulan" text="Tambahkan titik agar pelanggan bisa memilih antar sendiri." />
    <ul v-else class="mt-6 space-y-3">
      <li v-for="dp in items" :key="dp.id" class="card p-4 sm:p-5" :class="dp.isActive ? '' : 'bg-surface'">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="font-bold">{{ dp.name }}</p>
            <p class="text-sm text-muted">{{ dp.address }}</p>
            <p v-if="dp.operatingHours || dp.contactPhone" class="text-sm text-muted">{{ [dp.operatingHours, dp.contactPhone].filter(Boolean).join(' · ') }}</p>
          </div>
          <span class="rounded-full border px-2.5 py-1 text-sm font-semibold" :class="dp.isActive ? 'border-success-700/30 bg-success-50 text-success-700' : 'border-line-strong bg-line text-ink'">{{ dp.isActive ? 'Aktif' : 'Nonaktif' }}</span>
        </div>
        <div class="mt-3 flex flex-wrap justify-end gap-2">
          <AppButton variant="secondary" :aria-label="`Ubah ${dp.name}`" @click="open(dp)"><Pencil class="size-4" aria-hidden="true" /> Ubah</AppButton>
          <AppButton variant="secondary" :aria-label="`${dp.isActive ? 'Nonaktifkan' : 'Aktifkan'} ${dp.name}`" @click="toggle(dp)">{{ dp.isActive ? 'Nonaktifkan' : 'Aktifkan' }}</AppButton>
        </div>
      </li>
    </ul>
  </div>
</template>
